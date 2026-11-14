from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import viewsets, generics
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from .models import HEAD_OF_FAMILY, DocumentType, Family, Member, RelationshipType
from .serializers import (
    DocumentTypeSerializer,
    FamilySerializer,
    RelationshipTypeSerializer,
)

MEMBERSHIP_PREFIX = 'CTKC'
MAX_ACTIVE_MEMBERS = 10


def next_membership_number():
    """Return the next free ``CTKC###`` number.

    Parsed numerically (not lexicographically) so that ``CTKC100`` sorts above
    ``CTKC099``. Archived rows are included deliberately: a number is never
    reissued once it has been printed on a membership card.
    """
    values = Family.objects.filter(
        membership_number__startswith=MEMBERSHIP_PREFIX
    ).values_list('membership_number', flat=True)
    highest = 0
    for value in values:
        tail = value[len(MEMBERSHIP_PREFIX):]
        if tail.isdigit():
            highest = max(highest, int(tail))
    return f'{MEMBERSHIP_PREFIX}{highest + 1:03d}'


def _check_member_rows(rows):
    """Refuse names and phone numbers the screens already block, with a message.

    Runs before anything is written, so a refused save changes nothing.
    """
    for m in rows:
        name = (m.get('name') or '').strip()
        label = name or 'A member'
        if name and not Member.name_validator.regex.fullmatch(name):
            raise ValidationError({'members': f'{label}: Name must contain only letters, dots, and spaces.'})
        for field, field_label in (('phone_number', 'Phone number'), ('whatsapp_number', 'WhatsApp number')):
            value = m.get(field)
            if value and not Member.phone_validator.regex.fullmatch(str(value)):
                raise ValidationError({'members': f'{label}: {field_label} must be exactly 10 digits.'})


def _norm_member(m):
    return {
        'member_id': m.get('member_id'),
        'sl_no': m.get('sl_no'),
        'name': (m.get('name') or '').strip(),
        'relationship_id': m.get('relationship_id'),
        'gender': m.get('gender') or None,
        'dob': m.get('dob'),
        'dow': m.get('dow'),
        'occupation': m.get('occupation'),
        'baptism_place': m.get('baptism_place'),
        'baptism_date': m.get('baptism_date'),
        'is_baptised': m.get('is_baptised'),
        'confirmation_place': m.get('confirmation_place'),
        'confirmation_date': m.get('confirmation_date'),
        'is_confirmed': m.get('is_confirmed'),
        'membership_type': m.get('membership_type') or 'Regular',
        'membership_start_date': m.get('membership_start_date'),
        'membership_start_year': m.get('membership_start_year'),
        'membership_end_date': m.get('membership_end_date'),
        'is_expired': bool(m.get('is_expired')),
        'dod': m.get('dod'),
        'photo_url': m.get('photo_url'),
        'phone_number': m.get('phone_number'),
        'whatsapp_number': m.get('whatsapp_number'),
        'email': m.get('email'),
        'primary_contact_type': m.get('primary_contact_type'),
        'transfer_status': m.get('transfer_status') or 'None',
        'transfer_church_name': m.get('transfer_church_name'),
        'transfer_date': m.get('transfer_date'),
        'transfer_reason': m.get('transfer_reason'),
        'transfer_reference_no': m.get('transfer_reference_no'),
        'transfer_in_document_url': m.get('transfer_in_document_url'),
        'transfer_out_document_url': m.get('transfer_out_document_url') or None,
    }


class FamilyViewSet(viewsets.ModelViewSet):
    queryset = (
        Family.objects.filter(is_deleted=False)
        .prefetch_related('members__relationship', 'documents__document_type')
        .order_by('family_id')
    )
    serializer_class = FamilySerializer

    @transaction.atomic
    def perform_create(self, serializer):
        members = self.request.data.pop('members', [])
        documents = self.request.data.pop('documents', [])
        family = serializer.save()
        self._assign_membership_number(family)
        self._sync_members(family, members)
        self._sync_documents(family, documents)

    @transaction.atomic
    def perform_update(self, serializer):
        members = self.request.data.pop('members', None)
        documents = self.request.data.pop('documents', None)
        family = serializer.save()
        self._assign_membership_number(family)
        if members is not None:
            self._sync_members(family, members)
        if documents is not None:
            self._sync_documents(family, documents)

    @transaction.atomic
    def perform_destroy(self, instance):
        """Soft-delete: never hard-delete a family (see backend/AGENTS.md).

        The queryset already filters ``is_deleted=False``, so an archived family
        disappears from listings, lookup and receipt identification, while its
        row (and any membership number) is retained for audit.
        """
        instance.is_deleted = True
        instance.deleted_at = timezone.now()
        instance.deleted_by = self.request.headers.get('X-Actor') or 'admin'
        instance.save(update_fields=['is_deleted', 'deleted_at', 'deleted_by', 'updated_at'])

    def get_object(self):
        """Allow retrieving soft-deleted families by PK so the detail page can
        display the archived state and offer a Restore button.  The list
        queryset remains filtered to is_deleted=False.
        """
        pk = self.kwargs.get('pk')
        queryset = Family.objects.prefetch_related(
            'members__relationship', 'documents__document_type'
        )
        obj = queryset.filter(pk=pk).first()
        if obj is None:
            raise NotFound()
        self.check_object_permissions(self.request, obj)
        return obj

    def _assign_membership_number(self, family):
        """Allocate a CTKC number the first time a family is genuinely approved.

        Requires an approval document (the DB check constraint enforces the same
        pair). Unapproved families are left with ``membership_number = NULL``.
        Retries on the unique constraint so two concurrent approvals can't
        collide.
        """
        if family.membership_number:
            return family
        if not (family.is_approved and family.approval_document_url):
            return family
        for _ in range(5):
            try:
                with transaction.atomic():
                    family.membership_number = next_membership_number()
                    family.save(update_fields=['membership_number', 'updated_at'])
                break
            except IntegrityError:
                continue
        return family

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        """Undo an archive (soft-delete)."""
        family = Family.objects.filter(pk=pk).first()
        if family is None:
            return Response({'detail': 'Not found.'}, status=404)
        family.is_deleted = False
        family.deleted_at = None
        family.deleted_by = None
        family.save(update_fields=['is_deleted', 'deleted_at', 'deleted_by', 'updated_at'])
        return Response(FamilySerializer(family, context=self.get_serializer_context()).data)

    def _sync_members(self, family, members):
        rows = [m for m in members if not m.get('is_deleted')]
        _check_member_rows(rows)
        current = Member.objects.filter(family=family)
        had_head = current.active().filter(relationship__name__iexact=HEAD_OF_FAMILY).exists()

        # Soft-delete first so removed members give up their slots. Former
        # members are never in the payload and must not be swept up here.
        kept_ids = [m['member_id'] for m in rows if m.get('member_id')]
        current.active().exclude(member_id__in=kept_ids).update(
            is_deleted=True, deleted_at=timezone.now()
        )

        try:
            with transaction.atomic():
                new_rows = []
                for m in rows:
                    data = _norm_member(m)
                    member_id = data.pop('member_id')
                    data.pop('sl_no')
                    if member_id:
                        current.filter(pk=member_id).update(**data)
                    else:
                        new_rows.append(data)

                taken = set(current.active().values_list('sl_no', flat=True))
                free = [sl for sl in range(1, MAX_ACTIVE_MEMBERS + 1) if sl not in taken]
                if len(new_rows) > len(free):
                    raise ValidationError(
                        {'members': f'A family can have at most {MAX_ACTIVE_MEMBERS} active members.'}
                    )
                for data, sl_no in zip(new_rows, free):
                    Member.objects.create(family=family, sl_no=sl_no, **data)
        except IntegrityError:
            raise ValidationError({
                'members': 'Could not save members. Expired or transferred-out members need a '
                           'membership end date, and transferred members need a church name '
                           'and transfer date.'
            })

        remaining = current.active()
        if had_head and remaining.exists() and not remaining.filter(
            relationship__name__iexact=HEAD_OF_FAMILY
        ).exists():
            raise ValidationError(
                {'members': 'This family would be left without a Head of the Family. '
                            'Choose a new head before saving.'}
            )

    def _sync_documents(self, family, documents):
        from .models import FamilyDocument
        keep_ids = []
        for d in documents:
            document_id = d.get('document_id')
            payload = {
                'document_type_id': d.get('document_type_id'),
                'file_url': d.get('file_url') or '',
                'issued_date': d.get('issued_date'),
                'description': d.get('description'),
            }
            if document_id:
                FamilyDocument.objects.filter(pk=document_id, family=family).update(**payload)
                keep_ids.append(document_id)
            elif payload['file_url']:
                obj = FamilyDocument.objects.create(family=family, **payload)
                keep_ids.append(obj.document_id)
        if keep_ids:
            FamilyDocument.objects.filter(family=family).exclude(document_id__in=keep_ids).update(
                is_deleted=True, deleted_at=timezone.now()
            )
        else:
            FamilyDocument.objects.filter(family=family, is_deleted=False).update(
                is_deleted=True, deleted_at=timezone.now()
            )

    @action(detail=False, methods=['get'], url_path='lookup/(?P<membership_number>[^/.]+)')
    def lookup(self, request, membership_number=None):
        fam = self.get_queryset().filter(membership_number__iexact=membership_number).first()
        if not fam:
            return Response({'detail': 'Not found.'}, status=404)
        return Response(FamilySerializer(fam).data)


class RelationshipTypeList(generics.ListAPIView):
    queryset = RelationshipType.objects.all().order_by('relationship_id')
    serializer_class = RelationshipTypeSerializer


class DocumentTypeList(generics.ListAPIView):
    queryset = DocumentType.objects.all().order_by('document_type_id')
    serializer_class = DocumentTypeSerializer

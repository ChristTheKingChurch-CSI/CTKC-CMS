from datetime import date

from rest_framework import serializers

from .models import HEAD_OF_FAMILY, DocumentType, Family, FamilyDocument, Member, RelationshipType


class RelationshipTypeSerializer(serializers.ModelSerializer):
    relationship_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = RelationshipType
        fields = ['relationship_id', 'name']


class DocumentTypeSerializer(serializers.ModelSerializer):
    document_type_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = DocumentType
        fields = ['document_type_id', 'name']


class MemberSerializer(serializers.ModelSerializer):
    relationship_id = serializers.PrimaryKeyRelatedField(
        source='relationship', queryset=RelationshipType.objects.all()
    )
    relationship_name = serializers.CharField(source='relationship.name', read_only=True)
    family_id = serializers.IntegerField(read_only=True)
    member_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Member
        fields = [
            'member_id', 'family_id', 'sl_no', 'name',
            'relationship_id', 'relationship_name',
            'gender', 'dob', 'dow', 'occupation',
            'baptism_place', 'baptism_date', 'is_baptised',
            'confirmation_place', 'confirmation_date', 'is_confirmed',
            'membership_type', 'membership_start_date', 'membership_start_year',
            'membership_end_date', 'is_expired', 'dod', 'photo_url',
            'transfer_status', 'transfer_church_name', 'transfer_date',
            'transfer_reason', 'transfer_reference_no',
            'transfer_in_document_url', 'transfer_out_document_url',
            'phone_number', 'whatsapp_number', 'email', 'primary_contact_type',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, attrs):
        # keep sl_no unique within family friendly
        return attrs


class MemberWriteSerializer(MemberSerializer):
    """Nested create/update support handled in FamilySerializer."""

    member_id = serializers.IntegerField(required=False)


class FamilyDocumentSerializer(serializers.ModelSerializer):
    family_id = serializers.IntegerField(read_only=True)
    document_id = serializers.IntegerField(read_only=True)
    document_type_id = serializers.PrimaryKeyRelatedField(
        source='document_type', queryset=DocumentType.objects.all()
    )
    document_type_name = serializers.CharField(source='document_type.name', read_only=True)

    class Meta:
        model = FamilyDocument
        fields = [
            'document_id', 'family_id', 'document_type_id', 'document_type_name',
            'file_url', 'issued_date', 'description', 'uploaded_at', 'uploaded_by',
        ]
        read_only_fields = ['uploaded_at']


class FamilySerializer(serializers.ModelSerializer):
    family_id = serializers.IntegerField(read_only=True)
    # Never client-writable: assigned server-side on approval only.
    membership_number = serializers.CharField(read_only=True)
    address = serializers.CharField(max_length=500, allow_blank=True)
    # Method fields so soft-deleted rows are excluded from nested output.
    members = serializers.SerializerMethodField()
    documents = serializers.SerializerMethodField()
    former_members = serializers.SerializerMethodField()
    head_of_family_name = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Family
        fields = [
            'family_id', 'membership_number', 'address', 'google_maps_link',
            'subscription_amount', 'any_other_info', 'is_approved',
            'approval_document_url', 'is_active', 'is_deleted', 'deleted_at', 'deleted_by',
            'members', 'former_members', 'documents', 'head_of_family_name', 'member_count',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at', 'is_deleted', 'deleted_at', 'deleted_by']

    def validate(self, attrs):
        # Approval is permanent once given: the membership number may already be
        # printed on a card, so an ordinary save can never take it away.
        if self.instance is not None and self.instance.is_approved and attrs.get('is_approved') is False:
            raise serializers.ValidationError(
                {'is_approved': 'This family is already approved, and approval cannot be removed by editing.'}
            )
        approved = attrs.get('is_approved', self.instance.is_approved if self.instance else False)
        document = attrs.get(
            'approval_document_url', self.instance.approval_document_url if self.instance else None
        )
        if approved and not document:
            raise serializers.ValidationError(
                {'approval_document_url': 'Upload the approval document before approving this family.'}
            )
        return attrs

    def validate_address(self, value):
        # Migrated families may have no address on file and stay editable while
        # they are proof-checked. New families need one, and none can lose theirs.
        recorded_blank = self.instance is not None and not self.instance.address.strip()
        if not value.strip() and not recorded_blank:
            raise serializers.ValidationError('Family address is required.')
        return value

    # The family list loads every family's members and documents in two
    # prefetch queries. These helpers sort and filter that prefetched data in
    # Python (matching Member.objects.active() / .former()), so listing
    # families costs a fixed number of queries however many there are. If the
    # data wasn't prefetched they fall back to ordinary queries.

    @staticmethod
    def _prefetched(obj, name):
        return name in getattr(obj, '_prefetched_objects_cache', {})

    @staticmethod
    def _left_by_transfer(member):
        return member.transfer_status == 'Transferred Out' and member.transfer_out_document_url is not None

    def _active_members(self, obj):
        if not self._prefetched(obj, 'members'):
            return list(obj.members.active().order_by('sl_no'))
        return sorted(
            (m for m in obj.members.all() if not m.is_deleted and not self._left_by_transfer(m)),
            key=lambda m: m.sl_no,
        )

    def get_members(self, obj):
        return MemberSerializer(self._active_members(obj), many=True, context=self.context).data

    def get_former_members(self, obj):
        if not self._prefetched(obj, 'members'):
            former = obj.members.former().order_by('transfer_date', 'member_id')
        else:
            former = sorted(
                (m for m in obj.members.all() if not m.is_deleted and self._left_by_transfer(m)),
                # NULL transfer dates sort last, as in PostgreSQL's ascending order.
                key=lambda m: (m.transfer_date is None, m.transfer_date or date.min, m.member_id),
            )
        return MemberSerializer(former, many=True, context=self.context).data

    def get_documents(self, obj):
        if not self._prefetched(obj, 'documents'):
            documents = obj.documents.filter(is_deleted=False).order_by('document_id')
        else:
            documents = sorted((d for d in obj.documents.all() if not d.is_deleted), key=lambda d: d.document_id)
        return FamilyDocumentSerializer(documents, many=True, context=self.context).data

    def get_head_of_family_name(self, obj):
        # Same rule as Family.head_member(): the active Head of the Family
        # (lowest member_id if several), else the active member with the lowest SL.
        active = self._active_members(obj)
        heads = [m for m in active if m.relationship.name.lower() == HEAD_OF_FAMILY.lower()]
        if heads:
            return min(heads, key=lambda m: m.member_id).name
        return active[0].name if active else None

    def get_member_count(self, obj):
        return len(self._active_members(obj))


class MemberDirectorySerializer(serializers.Serializer):
    """One row of the Members page: a member with their family, and, when
    filtering by birthday or anniversary, the day it falls on that week."""
    member_id = serializers.IntegerField()
    name = serializers.CharField()
    relationship_name = serializers.CharField(source='relationship.name')
    gender = serializers.CharField(allow_null=True)
    dob = serializers.DateField(allow_null=True)
    dow = serializers.DateField(allow_null=True)
    family_id = serializers.IntegerField()
    membership_number = serializers.CharField(source='family.membership_number', allow_null=True)
    head_of_family_name = serializers.SerializerMethodField()
    occasion_date = serializers.SerializerMethodField()
    years = serializers.SerializerMethodField()

    def get_head_of_family_name(self, obj):
        heads = self.context.setdefault('heads', {})
        if obj.family_id not in heads:
            head = obj.family.head_member()
            heads[obj.family_id] = head.name if head else None
        return heads[obj.family_id]

    def _occasion(self, obj):
        return self.context.get('occasions', {}).get(obj.member_id)

    def get_occasion_date(self, obj):
        occasion = self._occasion(obj)
        return occasion[0].isoformat() if occasion else None

    def get_years(self, obj):
        occasion = self._occasion(obj)
        return occasion[1] if occasion else None

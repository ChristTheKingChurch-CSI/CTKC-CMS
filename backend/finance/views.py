from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework import generics, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from .filters import filter_receipts, wants_cancelled
from .models import ContributionCategory, Receipt, Treasurer
from .serializers import (
    ContributionCategorySerializer,
    ReceiptSerializer,
    TreasurerSerializer,
)


class ContributionCategoryList(generics.ListAPIView):
    queryset = ContributionCategory.objects.all().order_by('category_id')
    serializer_class = ContributionCategorySerializer


class TreasurerViewSet(viewsets.ModelViewSet):
    """Manage treasurers (name + signature).

    The `treasurers` table already carries the archive flag (``is_active``), so
    archiving needs no schema change: the default queryset hides archived rows
    from the receipt flow, while ``?include_archived=true`` lets the management
    page list them so they can be restored. Nothing is ever hard-deleted —
    ``Receipt.treasurer`` is ``on_delete=PROTECT``, so receipts keep pointing at
    the treasurer who signed them.
    """
    serializer_class = TreasurerSerializer

    def get_queryset(self):
        qs = Treasurer.objects.all().order_by('treasurer_id')
        include_archived = str(
            self.request.query_params.get('include_archived', '')
        ).strip().lower() in ('1', 'true', 'yes', 'on')
        if not include_archived:
            qs = qs.filter(is_active=True)
        return qs

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=['is_active'])

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        """Un-archive a treasurer."""
        treasurer = Treasurer.objects.filter(pk=pk).first()
        if treasurer is None:
            return Response({'detail': 'Not found.'}, status=404)
        treasurer.is_active = True
        treasurer.save(update_fields=['is_active'])
        return Response(TreasurerSerializer(treasurer).data)


class ReceiptViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Issue, read and reprint receipts.

    A receipt is locked the moment it is issued, so there is deliberately no
    update or delete route. A wrong receipt is cancelled with a reason: its row
    and number are kept for audit, and a corrected receipt is issued instead.
    """
    queryset = Receipt.objects.select_related(
        'family', 'treasurer'
    ).prefetch_related('line_items__category').order_by('-receipt_date', '-receipt_id')
    serializer_class = ReceiptSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        # Filters apply to browsing only; a single receipt can always be opened.
        if self.action in ('list', 'summary'):
            queryset = filter_receipts(queryset, self.request.query_params)
        if self.action == 'list' and not wants_cancelled(self.request.query_params):
            queryset = queryset.filter(is_cancelled=False)
        return queryset

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """Count and total of the receipts matching the filters.

        Cancelled receipts are never added in; how many were left out is reported.
        """
        queryset = self.get_queryset()
        counted = queryset.filter(is_cancelled=False).aggregate(
            count=Count('receipt_id'), total=Sum('total_amount'),
        )
        total = counted['total'] or Decimal('0')
        return Response({
            'count': counted['count'],
            'total_amount': f'{total:.2f}',
            'cancelled_not_counted': queryset.filter(is_cancelled=True).count(),
        })

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user.username)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        if not str(pk).isdigit():
            raise NotFound()
        reason = str(request.data.get('reason') or '').strip()
        if not reason:
            raise ValidationError({'reason': 'Enter the reason for cancelling this receipt.'})
        if len(reason) > 200:
            raise ValidationError({'reason': 'Keep the reason to 200 characters or fewer.'})

        with transaction.atomic():
            receipt = Receipt.objects.select_for_update().filter(pk=pk).first()
            if receipt is None:
                raise NotFound()
            if receipt.is_cancelled:
                raise ValidationError({'detail': f'Receipt {receipt.receipt_number} is already cancelled.'})
            receipt.is_cancelled = True
            receipt.cancelled_at = timezone.now()
            receipt.cancelled_by = request.user.username
            receipt.cancellation_reason = reason
            receipt.save(update_fields=['is_cancelled', 'cancelled_at', 'cancelled_by', 'cancellation_reason'])
        return Response(self.get_serializer(receipt).data)

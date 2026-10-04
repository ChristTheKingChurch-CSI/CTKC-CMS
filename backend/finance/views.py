from django.utils import timezone
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from membership.models import Family
from .models import ContributionCategory, Receipt, Treasurer
from .serializers import (
    ContributionCategorySerializer,
    ReceiptLineItemSerializer,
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


class ReceiptViewSet(viewsets.ModelViewSet):
    queryset = Receipt.objects.select_related(
        'family', 'treasurer'
    ).prefetch_related('line_items__category').order_by('-receipt_date', '-receipt_id')
    serializer_class = ReceiptSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['line_items'] = self.request.data.get('line_items', [])
        return ctx

from django.db.models import Max
from rest_framework import serializers

from membership.models import Family
from .models import ContributionCategory, Receipt, ReceiptLineItem, Treasurer


class ContributionCategorySerializer(serializers.ModelSerializer):
    category_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = ContributionCategory
        fields = ['category_id', 'name']


class TreasurerSerializer(serializers.ModelSerializer):
    treasurer_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Treasurer
        fields = ['treasurer_id', 'name', 'signature_url', 'is_active']


class ReceiptLineItemSerializer(serializers.ModelSerializer):
    line_item_id = serializers.IntegerField(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        source='category', queryset=ContributionCategory.objects.all()
    )
    category_name = serializers.CharField(source='category.name', read_only=True)

    class Meta:
        model = ReceiptLineItem
        fields = ['line_item_id', 'category_id', 'category_name', 'amount']


class ReceiptSerializer(serializers.ModelSerializer):
    receipt_id = serializers.IntegerField(read_only=True)
    receipt_number = serializers.CharField(read_only=True)
    total_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    family_id = serializers.PrimaryKeyRelatedField(source='family', queryset=Family.objects.all())
    treasurer_id = serializers.PrimaryKeyRelatedField(source='treasurer', queryset=Treasurer.objects.all())
    membership_number = serializers.CharField(source='family.membership_number', read_only=True)
    head_of_family_name = serializers.SerializerMethodField()
    address = serializers.CharField(source='family.address', read_only=True)
    treasurer_name = serializers.CharField(source='treasurer.name', read_only=True)
    signature_url = serializers.CharField(source='treasurer.signature_url', read_only=True)
    line_items = ReceiptLineItemSerializer(many=True, read_only=True)

    class Meta:
        model = Receipt
        fields = [
            'receipt_id', 'receipt_number', 'family_id', 'membership_number',
            'head_of_family_name', 'address', 'treasurer_id', 'treasurer_name',
            'signature_url', 'receipt_date', 'total_amount', 'line_items', 'created_at',
        ]

    def get_head_of_family_name(self, obj):
        head = obj.family.members.filter(
            relationship__name__iexact='Head of the Family', is_deleted=False
        ).first()
        if not head:
            head = obj.family.members.filter(is_deleted=False).order_by('sl_no').first()
        return head.name if head else None

    def validate(self, attrs):
        # Allow client to omit total_amount; computed from line items in create()
        return attrs

    def create(self, validated_data):
        raw_items = self.context.get('line_items') or []
        line_items = [
            {'category': ContributionCategory.objects.get(pk=li['category_id']), 'amount': li['amount']}
            for li in raw_items if li.get('amount')
        ]
        total = sum(li['amount'] for li in line_items)
        validated_data['total_amount'] = total
        if not validated_data.get('receipt_number'):
            last = Receipt.objects.aggregate(Max('receipt_id'))['receipt_id__max'] or 0
            validated_data['receipt_number'] = f"RCT-{last + 1:05d}"
        receipt = Receipt.objects.create(**validated_data)
        for li in line_items:
            ReceiptLineItem.objects.create(receipt=receipt, **li)
        return receipt

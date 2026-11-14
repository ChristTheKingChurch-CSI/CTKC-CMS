import calendar
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from membership.models import Family
from .models import ContributionCategory, Receipt, ReceiptLineItem, Treasurer

RECEIPT_PREFIX = 'RCT-'
MAX_RECEIPT_TOTAL = Decimal('99999999.99')
DOUBLE_SUBMIT_WINDOW = timedelta(seconds=10)


def next_receipt_number():
    """Return the next free ``RCT-#####`` number.

    Cancelled receipts are included deliberately: a number is never reissued
    once it has been printed.
    """
    values = Receipt.objects.filter(
        receipt_number__startswith=RECEIPT_PREFIX
    ).values_list('receipt_number', flat=True)
    highest = 0
    for value in values:
        tail = value[len(RECEIPT_PREFIX):]
        if tail.isdigit():
            highest = max(highest, int(tail))
    return f'{RECEIPT_PREFIX}{highest + 1:05d}'


def _is_subscription(category):
    name = category.name.lower()
    return 'subscription' in name or 'monthly' in name


def _is_whole_months(period_from, period_to):
    last_day = calendar.monthrange(period_to.year, period_to.month)[1]
    return period_from.day == 1 and period_to.day == last_day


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


class ReceiptLineItemInputSerializer(serializers.Serializer):
    category_id = serializers.PrimaryKeyRelatedField(
        source='category', queryset=ContributionCategory.objects.all()
    )
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0'))


class ReceiptSerializer(serializers.ModelSerializer):
    receipt_id = serializers.IntegerField(read_only=True)
    receipt_number = serializers.CharField(read_only=True)
    receipt_date = serializers.DateField(read_only=True)
    total_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    family_id = serializers.PrimaryKeyRelatedField(
        source='family',
        queryset=Family.objects.filter(is_deleted=False, is_approved=True),
        error_messages={'does_not_exist': 'This family is archived or not yet approved.'},
    )
    treasurer_id = serializers.PrimaryKeyRelatedField(
        source='treasurer',
        queryset=Treasurer.objects.filter(is_active=True),
        error_messages={'does_not_exist': 'This treasurer is archived.'},
    )
    membership_number = serializers.CharField(source='family.membership_number', read_only=True)
    head_of_family_name = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()
    treasurer_name = serializers.SerializerMethodField()
    signature_url = serializers.SerializerMethodField()
    payment_mode = serializers.ChoiceField(choices=Receipt.PAYMENT_MODE_CHOICES)
    remarks = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=200)
    period_from = serializers.DateField(required=False, allow_null=True)
    period_to = serializers.DateField(required=False, allow_null=True)
    payment_timing = serializers.SerializerMethodField()
    line_items = ReceiptLineItemSerializer(many=True, read_only=True)

    class Meta:
        model = Receipt
        fields = [
            'receipt_id', 'receipt_number', 'family_id', 'membership_number',
            'head_of_family_name', 'address', 'treasurer_id', 'treasurer_name',
            'signature_url', 'receipt_date', 'total_amount', 'line_items',
            'payment_mode', 'remarks', 'period_from', 'period_to', 'payment_timing',
            'is_cancelled', 'cancelled_at', 'cancelled_by', 'cancellation_reason',
            'created_at',
        ]
        read_only_fields = ['is_cancelled', 'cancelled_at', 'cancelled_by', 'cancellation_reason']

    # Receipts issued before the snapshot columns existed fall back to live values.
    def get_head_of_family_name(self, obj):
        if obj.head_of_family_name:
            return obj.head_of_family_name
        head = obj.family.head_member()
        return head.name if head else None

    def get_address(self, obj):
        return obj.address if obj.address is not None else obj.family.address

    def get_treasurer_name(self, obj):
        return obj.treasurer_name or obj.treasurer.name

    def get_signature_url(self, obj):
        return obj.signature_url or obj.treasurer.signature_url

    def get_payment_timing(self, obj):
        if not obj.period_from:
            return None
        month_start = obj.receipt_date.replace(day=1)
        last_day = calendar.monthrange(month_start.year, month_start.month)[1]
        month_end = month_start.replace(day=last_day)
        parts = []
        if obj.period_from < month_start:
            parts.append('Arrears')
        if obj.period_from <= month_end and obj.period_to >= month_start:
            parts.append('Current')
        if obj.period_to > month_end:
            parts.append('Advance')
        return ' + '.join(parts)

    def validate(self, attrs):
        attrs['line_items'] = self._validated_line_items()
        attrs['remarks'] = attrs.get('remarks') or None
        self._validate_period(attrs)
        return attrs

    def _validated_line_items(self):
        lines = ReceiptLineItemInputSerializer(data=self.initial_data.get('line_items') or [], many=True)
        if not lines.is_valid():
            raise serializers.ValidationError({'line_items': lines.errors})

        items = [item for item in lines.validated_data if item['amount'] > 0]
        if not items:
            raise serializers.ValidationError({'line_items': 'Enter at least one contribution amount.'})
        categories = [item['category'].pk for item in items]
        if len(categories) != len(set(categories)):
            raise serializers.ValidationError({'line_items': 'Each category can appear only once on a receipt.'})
        if sum(item['amount'] for item in items) > MAX_RECEIPT_TOTAL:
            raise serializers.ValidationError({'line_items': 'The receipt total is too large.'})
        return items

    def _validate_period(self, attrs):
        period_from = attrs.get('period_from')
        period_to = attrs.get('period_to')

        if not any(_is_subscription(item['category']) for item in attrs['line_items']):
            if period_from or period_to:
                raise serializers.ValidationError(
                    {'period_from': 'A period can only be set when there is a Monthly Subscription amount.'}
                )
            return

        if not (period_from and period_to):
            raise serializers.ValidationError(
                {'period_from': 'Choose the months this Monthly Subscription payment covers.'}
            )
        if period_from > period_to:
            raise serializers.ValidationError({'period_from': 'The start month must not be after the end month.'})
        if not _is_whole_months(period_from, period_to):
            raise serializers.ValidationError(
                {'period_from': 'The period must start on the first day of a month and end on the last day of a month.'}
            )

    def create(self, validated_data):
        line_items = validated_data.pop('line_items')
        family = validated_data['family']
        treasurer = validated_data['treasurer']

        with transaction.atomic():
            # Locks the family row so two simultaneous requests are checked one after the other.
            Family.objects.select_for_update().get(pk=family.pk)
            total = sum(item['amount'] for item in line_items)
            self._reject_double_submit(validated_data, line_items, total)

            head = family.head_member()
            validated_data.update(
                receipt_date=timezone.localdate(),
                total_amount=total,
                head_of_family_name=head.name if head else None,
                address=family.address,
                treasurer_name=treasurer.name,
                signature_url=treasurer.signature_url,
            )
            receipt = self._create_with_unique_number(validated_data)
            for item in line_items:
                ReceiptLineItem.objects.create(receipt=receipt, **item)
        return receipt

    def _reject_double_submit(self, data, line_items, total):
        """Stop a double-click on Confirm from issuing the same receipt twice.

        Repeat payments for one month are allowed, so an identical receipt can
        only be told apart from a deliberate one by how quickly it arrives.
        """
        recent = Receipt.objects.filter(
            family=data['family'], treasurer=data['treasurer'],
            payment_mode=data['payment_mode'], remarks=data.get('remarks'),
            period_from=data.get('period_from'), period_to=data.get('period_to'),
            total_amount=total, is_cancelled=False,
            created_at__gte=timezone.now() - DOUBLE_SUBMIT_WINDOW,
        ).prefetch_related('line_items')
        wanted = sorted((item['category'].pk, item['amount']) for item in line_items)
        for earlier in recent:
            if sorted((line.category_id, line.amount) for line in earlier.line_items.all()) == wanted:
                raise serializers.ValidationError({
                    'detail': (
                        f'An identical receipt, {earlier.receipt_number}, was only just issued. '
                        'If you meant to issue another, wait a few seconds and try again.'
                    )
                })

    def _create_with_unique_number(self, validated_data):
        """Retries on the unique constraint so two concurrent receipts can't collide."""
        for attempt in range(5):
            validated_data['receipt_number'] = next_receipt_number()
            try:
                with transaction.atomic():
                    return Receipt.objects.create(**validated_data)
            except IntegrityError:
                if attempt == 4:
                    raise

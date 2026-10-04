from django.db import models
from django.utils import timezone


class ContributionCategory(models.Model):
    category_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=50, unique=True)

    class Meta:
        db_table = 'contribution_categories'

    def __str__(self):
        return self.name


class Treasurer(models.Model):
    treasurer_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=50)
    signature_url = models.CharField(max_length=255, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'treasurers'

    def __str__(self):
        return self.name


class Receipt(models.Model):
    receipt_id = models.AutoField(primary_key=True)
    receipt_number = models.CharField(max_length=20, unique=True)
    family = models.ForeignKey(
        'membership.Family',
        on_delete=models.PROTECT,
        db_column='family_id',
        related_name='receipts'
    )
    treasurer = models.ForeignKey(
        Treasurer,
        on_delete=models.PROTECT,
        db_column='treasurer_id',
        related_name='receipts'
    )
    receipt_date = models.DateField()
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(default=timezone.now)
    created_by = models.CharField(max_length=50, null=True, blank=True)

    class Meta:
        db_table = 'receipts'
        indexes = [
            models.Index(fields=['family'], name='idx_receipts_family_id')
        ]

    def __str__(self):
        return f"Receipt #{self.receipt_number} ({self.total_amount})"


class ReceiptLineItem(models.Model):
    line_item_id = models.AutoField(primary_key=True)
    receipt = models.ForeignKey(
        Receipt,
        on_delete=models.CASCADE,
        db_column='receipt_id',
        related_name='line_items'
    )
    category = models.ForeignKey(
        ContributionCategory,
        on_delete=models.PROTECT,
        db_column='category_id',
        related_name='receipt_line_items'
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = 'receipt_line_items'
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name='chk_receipt_line_item_amount'
            )
        ]
        indexes = [
            models.Index(fields=['receipt'], name='idx_rcpt_line_items_rcpt_id')
        ]

    def __str__(self):
        return f"LineItem {self.line_item_id} - Receipt {self.receipt_id}: {self.amount}"

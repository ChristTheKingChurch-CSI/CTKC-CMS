"""Query-string filters shared by the receipt list and the receipt summary.

Both endpoints call ``filter_receipts`` so the rows listed and the totals shown
can never disagree. Related rows are matched with ``Exists`` subqueries rather
than joins, so a receipt is never returned twice.
"""

import calendar
from datetime import datetime

from django.db.models import Exists, OuterRef, Q
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError

from membership.models import Member
from .models import ReceiptLineItem

TRUE_VALUES = ('1', 'true', 'yes', 'on')


def _number(params, key):
    raw = (params.get(key) or '').strip()
    if not raw:
        return None
    try:
        return int(raw)
    except ValueError:
        raise ValidationError({key: 'Must be a number.'})


def _day(params, key):
    raw = (params.get(key) or '').strip()
    if not raw:
        return None
    try:
        value = parse_date(raw)
    except ValueError:
        value = None
    if value is None:
        raise ValidationError({key: 'Use a date in the form YYYY-MM-DD.'})
    return value


def _month(params, key):
    raw = (params.get(key) or '').strip()
    if not raw:
        return None
    try:
        return datetime.strptime(raw, '%Y-%m').date()
    except ValueError:
        raise ValidationError({key: 'Use a month in the form YYYY-MM.'})


def wants_cancelled(params):
    return str(params.get('include_cancelled') or '').strip().lower() in TRUE_VALUES


def filter_receipts(queryset, params):
    """Apply every filter except the cancelled/not-cancelled choice."""
    q = (params.get('q') or '').strip()
    if q:
        member_match = Member.objects.filter(
            family=OuterRef('family_id'), is_deleted=False, name__icontains=q,
        )
        queryset = queryset.filter(
            Q(receipt_number__icontains=q)
            | Q(family__membership_number__icontains=q)
            | Q(head_of_family_name__icontains=q)
            | Exists(member_match)
        )

    date_from = _day(params, 'date_from')
    if date_from:
        queryset = queryset.filter(receipt_date__gte=date_from)
    date_to = _day(params, 'date_to')
    if date_to:
        queryset = queryset.filter(receipt_date__lte=date_to)

    treasurer = _number(params, 'treasurer')
    if treasurer is not None:
        queryset = queryset.filter(treasurer_id=treasurer)

    payment_mode = (params.get('payment_mode') or '').strip()
    if payment_mode:
        queryset = queryset.filter(payment_mode=payment_mode)

    category = _number(params, 'category')
    if category is not None:
        queryset = queryset.filter(
            Exists(ReceiptLineItem.objects.filter(receipt=OuterRef('pk'), category_id=category))
        )

    month = _month(params, 'month')
    if month:
        last_day = month.replace(day=calendar.monthrange(month.year, month.month)[1])
        queryset = queryset.filter(period_from__lte=last_day, period_to__gte=month)

    return queryset

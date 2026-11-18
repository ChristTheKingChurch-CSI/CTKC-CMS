from datetime import date, datetime, timedelta, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from membership.models import Family, Member, RelationshipType
from .models import ContributionCategory, Receipt, ReceiptLineItem, Treasurer

TODAY = date(2026, 11, 5)


class ReceiptTestCase(TestCase):
    # Set to None to let a test use the real clock.
    fixed_today = TODAY

    def setUp(self):
        self.user = get_user_model().objects.create_user('office', password='x')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

        if self.fixed_today:
            patcher = patch('finance.serializers.timezone.localdate', return_value=self.fixed_today)
            patcher.start()
            self.addCleanup(patcher.stop)

        self.subscription = ContributionCategory.objects.get_or_create(name='Monthly Subscription')[0]
        self.building = ContributionCategory.objects.get_or_create(name='Building Fund')[0]
        self.treasurer = Treasurer.objects.create(name='Grace', signature_url='/media/signatures/a.png')
        self.family = Family.objects.create(
            address='1 Church Road',
            subscription_amount=Decimal('500'),
            is_approved=True,
            approval_document_url='/media/approvals/a.pdf',
            membership_number='CTKC001',
        )
        head = RelationshipType.objects.get_or_create(name='Head of the Family')[0]
        self.head = Member.objects.create(
            family=self.family, sl_no=1, name='Aaron', relationship=head,
            membership_start_year=2000,
        )

    def payload(self, **overrides):
        data = {
            'family_id': self.family.family_id,
            'treasurer_id': self.treasurer.treasurer_id,
            'payment_mode': 'Cash',
            'period_from': '2026-11-01',
            'period_to': '2026-11-30',
            'line_items': [{'category_id': self.subscription.category_id, 'amount': 500}],
        }
        data.update(overrides)
        return data

    def issue(self, **overrides):
        return self.client.post('/api/receipts', self.payload(**overrides), format='json')

    def issued(self, **overrides):
        response = self.issue(**overrides)
        self.assertEqual(response.status_code, 201, response.data)
        return response.data


class ReceiptDateTests(ReceiptTestCase):
    def test_receipt_date_is_always_today_on_the_server(self):
        receipt = self.issued(receipt_date='2020-01-01')
        self.assertEqual(receipt['receipt_date'], '2026-11-05')


class ReceiptClockTests(TestCase):
    def test_today_uses_indian_time_not_utc(self):
        # 20:00 UTC on the 5th is already 01:30 on the 6th in India.
        late_evening_utc = datetime(2026, 11, 5, 20, 0, tzinfo=dt_timezone.utc)
        from django.conf import settings
        from django.utils import timezone
        self.assertEqual(settings.TIME_ZONE, 'Asia/Kolkata')
        with patch('django.utils.timezone.now', return_value=late_evening_utc):
            self.assertEqual(timezone.localdate(), date(2026, 11, 6))


class ReceiptFieldTests(ReceiptTestCase):
    def test_remarks_are_saved_and_returned(self):
        receipt = self.issued(remarks='Paid by son on behalf of parents')
        self.assertEqual(receipt['remarks'], 'Paid by son on behalf of parents')

    def test_remarks_are_optional(self):
        self.assertIsNone(self.issued()['remarks'])

    def test_payment_mode_is_saved(self):
        self.assertEqual(self.issued(payment_mode='UPI / QR')['payment_mode'], 'UPI / QR')

    def test_payment_mode_is_required(self):
        payload = self.payload()
        del payload['payment_mode']
        response = self.client.post('/api/receipts', payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('payment_mode', response.data)

    def test_unknown_payment_mode_is_rejected(self):
        self.assertEqual(self.issue(payment_mode='Barter').status_code, 400)

    def test_created_by_records_the_logged_in_user(self):
        receipt = self.issued()
        self.assertEqual(Receipt.objects.get(pk=receipt['receipt_id']).created_by, 'office')


class SubscriptionPeriodTests(ReceiptTestCase):
    def test_subscription_needs_a_period(self):
        response = self.issue(period_from=None, period_to=None)
        self.assertEqual(response.status_code, 400)
        self.assertIn('period_from', response.data)

    def test_other_categories_do_not_need_a_period(self):
        receipt = self.issued(
            period_from=None, period_to=None,
            line_items=[{'category_id': self.building.category_id, 'amount': 100}],
        )
        self.assertIsNone(receipt['period_from'])
        self.assertIsNone(receipt['payment_timing'])

    def test_period_without_subscription_is_rejected(self):
        response = self.issue(line_items=[{'category_id': self.building.category_id, 'amount': 100}])
        self.assertEqual(response.status_code, 400)

    def test_start_after_end_is_rejected(self):
        response = self.issue(period_from='2026-12-01', period_to='2026-11-30')
        self.assertEqual(response.status_code, 400)

    def test_period_must_be_whole_months(self):
        self.assertEqual(self.issue(period_from='2026-11-05').status_code, 400)
        self.assertEqual(self.issue(period_to='2026-11-29').status_code, 400)

    def test_current_month_is_labelled_current(self):
        self.assertEqual(self.issued()['payment_timing'], 'Current')

    def test_future_months_are_labelled_advance(self):
        receipt = self.issued(period_from='2026-12-01', period_to='2027-02-28')
        self.assertEqual(receipt['payment_timing'], 'Advance')

    def test_past_months_are_labelled_arrears(self):
        receipt = self.issued(period_from='2026-08-01', period_to='2026-09-30')
        self.assertEqual(receipt['payment_timing'], 'Arrears')

    def test_range_across_today_names_every_part(self):
        receipt = self.issued(period_from='2026-10-01', period_to='2027-01-31')
        self.assertEqual(receipt['payment_timing'], 'Arrears + Current + Advance')

    def test_advance_period_crosses_year_boundary_correctly(self):
        receipt = self.issued(period_from='2026-12-01', period_to='2027-01-31')
        self.assertEqual(receipt['period_to'], '2027-01-31')
        self.assertEqual(receipt['payment_timing'], 'Advance')

    def test_february_end_in_a_leap_year_is_a_whole_month(self):
        self.issued(period_from='2028-02-01', period_to='2028-02-29')


class ReadOnlyTests(ReceiptTestCase):
    def test_issued_receipt_cannot_be_edited(self):
        receipt = self.issued()
        url = f"/api/receipts/{receipt['receipt_id']}"
        self.assertEqual(self.client.patch(url, {'remarks': 'x'}, format='json').status_code, 405)
        self.assertEqual(self.client.put(url, self.payload(), format='json').status_code, 405)

    def test_issued_receipt_cannot_be_deleted(self):
        receipt = self.issued()
        response = self.client.delete(f"/api/receipts/{receipt['receipt_id']}")
        self.assertEqual(response.status_code, 405)
        self.assertTrue(Receipt.objects.filter(pk=receipt['receipt_id']).exists())

    def test_issued_receipt_can_be_fetched_for_reprint(self):
        receipt = self.issued()
        response = self.client.get(f"/api/receipts/{receipt['receipt_id']}")
        self.assertEqual(response.status_code, 200)

    def test_reprint_is_unchanged_after_family_and_treasurer_change(self):
        receipt = self.issued()
        Family.objects.filter(pk=self.family.pk).update(address='9 New Street')
        Member.objects.filter(pk=self.head.pk).update(name='Somebody Else')
        Treasurer.objects.filter(pk=self.treasurer.pk).update(
            name='New Treasurer', signature_url='/media/signatures/b.png',
        )
        reprint = self.client.get(f"/api/receipts/{receipt['receipt_id']}").data
        self.assertEqual(reprint['address'], '1 Church Road')
        self.assertEqual(reprint['head_of_family_name'], 'Aaron')
        self.assertEqual(reprint['treasurer_name'], 'Grace')
        self.assertEqual(reprint['signature_url'], '/media/signatures/a.png')

    def test_receipts_saved_before_this_change_still_show_family_details(self):
        legacy = Receipt.objects.create(
            receipt_number='RCT-00001', family=self.family, treasurer=self.treasurer,
            receipt_date=date(2026, 1, 1), total_amount=Decimal('500'),
        )
        data = self.client.get(f'/api/receipts/{legacy.pk}').data
        self.assertEqual(data['address'], '1 Church Road')
        self.assertEqual(data['head_of_family_name'], 'Aaron')
        self.assertEqual(data['treasurer_name'], 'Grace')


class CancelTests(ReceiptTestCase):
    def cancel(self, receipt, reason='wrong amount'):
        return self.client.post(f"/api/receipts/{receipt['receipt_id']}/cancel", {'reason': reason}, format='json')

    def test_cancel_keeps_the_record_and_number(self):
        receipt = self.issued()
        response = self.cancel(receipt)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['is_cancelled'])
        self.assertEqual(response.data['cancellation_reason'], 'wrong amount')
        self.assertEqual(response.data['receipt_number'], receipt['receipt_number'])
        self.assertEqual(response.data['total_amount'], receipt['total_amount'])
        saved = Receipt.objects.get(pk=receipt['receipt_id'])
        self.assertEqual(saved.cancelled_by, 'office')
        self.assertIsNotNone(saved.cancelled_at)

    def test_cancel_needs_a_reason(self):
        receipt = self.issued()
        self.assertEqual(self.cancel(receipt, reason='   ').status_code, 400)
        self.assertFalse(Receipt.objects.get(pk=receipt['receipt_id']).is_cancelled)

    def test_cannot_cancel_twice(self):
        receipt = self.issued()
        self.cancel(receipt)
        response = self.cancel(receipt, reason='changing the reason')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Receipt.objects.get(pk=receipt['receipt_id']).cancellation_reason, 'wrong amount')

    def test_cancel_with_a_bad_id_is_not_found(self):
        response = self.client.post('/api/receipts/abc/cancel', {'reason': 'typo'}, format='json')
        self.assertEqual(response.status_code, 404)

    def test_cancelled_number_is_never_reused(self):
        first = self.issued()
        self.cancel(first)
        second = self.issued()
        self.assertNotEqual(first['receipt_number'], second['receipt_number'])


class ReceiptValidationTests(ReceiptTestCase):
    def test_negative_amount_is_rejected_and_nothing_is_saved(self):
        response = self.issue(line_items=[
            {'category_id': self.subscription.category_id, 'amount': 500},
            {'category_id': self.building.category_id, 'amount': -50},
        ])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Receipt.objects.count(), 0)

    def test_receipt_with_no_amounts_is_rejected(self):
        self.assertEqual(self.issue(period_from=None, period_to=None, line_items=[]).status_code, 400)
        self.assertEqual(
            self.issue(line_items=[{'category_id': self.subscription.category_id, 'amount': 0}]).status_code,
            400,
        )

    def test_unknown_category_is_rejected(self):
        response = self.issue(line_items=[{'category_id': 99999, 'amount': 10}])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Receipt.objects.count(), 0)

    def test_duplicate_category_is_rejected(self):
        response = self.issue(line_items=[
            {'category_id': self.subscription.category_id, 'amount': 100},
            {'category_id': self.subscription.category_id, 'amount': 100},
        ])
        self.assertEqual(response.status_code, 400)

    def test_zero_lines_are_left_off_and_total_is_exact(self):
        receipt = self.issued(line_items=[
            {'category_id': self.subscription.category_id, 'amount': '100.10'},
            {'category_id': self.building.category_id, 'amount': '200.20'},
        ])
        self.assertEqual(receipt['total_amount'], '300.30')
        zero = self.issued(
            period_from='2026-12-01', period_to='2026-12-31',
            line_items=[
                {'category_id': self.subscription.category_id, 'amount': 500},
                {'category_id': self.building.category_id, 'amount': 0},
            ],
        )
        self.assertEqual(len(zero['line_items']), 1)

    def test_failure_while_saving_lines_leaves_no_partial_receipt(self):
        with patch('finance.serializers.ReceiptLineItem.objects.create', side_effect=RuntimeError('boom')):
            with self.assertRaises(RuntimeError):
                self.issue()
        self.assertEqual(Receipt.objects.count(), 0)

    def test_archived_family_is_rejected(self):
        Family.objects.filter(pk=self.family.pk).update(is_deleted=True)
        self.assertEqual(self.issue().status_code, 400)

    def test_unapproved_family_is_rejected(self):
        pending = Family.objects.create(address='3 Church Road')
        self.assertEqual(self.issue(family_id=pending.family_id).status_code, 400)

    def test_archived_treasurer_is_rejected(self):
        Treasurer.objects.filter(pk=self.treasurer.pk).update(is_active=False)
        self.assertEqual(self.issue().status_code, 400)


class ReceiptNumberTests(ReceiptTestCase):
    def test_numbers_continue_after_the_highest_existing_number(self):
        Receipt.objects.create(
            receipt_number='RCT-00041', family=self.family, treasurer=self.treasurer,
            receipt_date=date(2026, 1, 1), total_amount=Decimal('1'),
        )
        self.assertEqual(self.issued()['receipt_number'], 'RCT-00042')

    def test_a_number_taken_at_the_same_moment_is_retried(self):
        Receipt.objects.create(
            receipt_number='RCT-00041', family=self.family, treasurer=self.treasurer,
            receipt_date=date(2026, 1, 1), total_amount=Decimal('1'),
        )
        with patch('finance.serializers.next_receipt_number', side_effect=['RCT-00041', 'RCT-00042']):
            self.assertEqual(self.issued()['receipt_number'], 'RCT-00042')


class InstalmentTests(ReceiptTestCase):
    """The treasurer enters every amount and month range; nothing is checked against the family."""

    def pay(self, amount, period_from='2026-11-01', period_to='2026-11-30', **overrides):
        return self.issue(
            period_from=period_from, period_to=period_to,
            line_items=[{'category_id': self.subscription.category_id, 'amount': amount}],
            **overrides,
        )

    def test_a_month_can_be_paid_in_any_number_of_instalments(self):
        for amount in (500, 100, 110, 300, 50):
            self.assertEqual(self.pay(amount).status_code, 201)

    def test_overlapping_ranges_are_allowed(self):
        self.assertEqual(self.pay(1500, '2026-11-01', '2027-01-31').status_code, 201)
        self.assertEqual(self.pay(1500, '2027-01-01', '2027-03-31').status_code, 201)

    def test_family_subscription_amount_is_never_consulted(self):
        for recorded in (None, 0, 10, 500, 5000):
            family = Family.objects.create(
                address='Another Road', is_approved=True, subscription_amount=recorded,
                approval_document_url='/media/approvals/x.pdf',
            )
            for amount in (500, 501, 1):
                response = self.pay(amount, family_id=family.family_id)
                self.assertEqual(response.status_code, 201, (recorded, amount, response.data))

    def test_amount_is_saved_exactly_as_entered_whatever_the_subscription_amount(self):
        receipt = self.pay(123)
        self.assertEqual(receipt.data['total_amount'], '123.00')


class ReceiptListTestCase(ReceiptTestCase):
    """Two families and two treasurers, with a helper to issue varied receipts."""

    def setUp(self):
        super().setUp()
        self.hope = Treasurer.objects.create(name='Hope')
        self.bravo = Family.objects.create(
            address='2 Church Road', is_approved=True,
            approval_document_url='/media/approvals/b.pdf', membership_number='CTKC002',
        )
        Member.objects.create(
            family=self.bravo, sl_no=1, name='Bethany', relationship=self.head.relationship,
            membership_start_year=2001,
        )
        self.counter = 0

    def make(self, family=None, treasurer=None, mode='Cash', when=None, category=None, period=None, **extra):
        """Issue a receipt. Amounts differ each time so none counts as a repeat."""
        self.counter += 1
        category = category or self.building
        if category == self.subscription and period is None:
            period = ('2026-11-01', '2026-11-30')
        body = dict(
            family_id=(family or self.family).family_id,
            treasurer_id=(treasurer or self.treasurer).treasurer_id,
            payment_mode=mode,
            period_from=period[0] if period else None,
            period_to=period[1] if period else None,
            line_items=[{'category_id': category.category_id, 'amount': 100 + self.counter}],
        )
        body.update(extra)
        receipt = self.issued(**body)
        if when:
            Receipt.objects.filter(pk=receipt['receipt_id']).update(receipt_date=when)
        return receipt

    def make_legacy(self, family=None, number='RCT-00001', when=date(2026, 1, 1)):
        receipt = Receipt.objects.create(
            receipt_number=number, family=family or self.family, treasurer=self.treasurer,
            receipt_date=when, total_amount=Decimal('250'),
        )
        ReceiptLineItem.objects.create(receipt=receipt, category=self.building, amount=Decimal('250'))
        return receipt

    def issue_amount(self, amount):
        return self.issued(
            period_from=None, period_to=None,
            line_items=[{'category_id': self.building.category_id, 'amount': amount}],
        )

    def listed(self, **params):
        response = self.client.get('/api/receipts', params)
        self.assertEqual(response.status_code, 200, response.data)
        return [receipt['receipt_number'] for receipt in response.data]

    def summary(self, **params):
        response = self.client.get('/api/receipts/summary', params)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def cancel(self, receipt):
        self.client.post(f"/api/receipts/{receipt['receipt_id']}/cancel", {'reason': 'test'}, format='json')


class ReceiptListFilterTests(ReceiptListTestCase):
    def test_lists_every_receipt_newest_first(self):
        old = self.make(when=date(2026, 9, 1))
        new = self.make(when=date(2026, 11, 1))
        mid = self.make(when=date(2026, 10, 1))
        self.assertEqual(self.listed(), [new['receipt_number'], mid['receipt_number'], old['receipt_number']])

    def test_search_by_receipt_number(self):
        first = self.make()
        self.make()
        self.assertEqual(self.listed(q=first['receipt_number'].lower()), [first['receipt_number']])

    def test_search_by_membership_number(self):
        self.make()
        bravo = self.make(family=self.bravo)
        self.assertEqual(self.listed(q='ctkc002'), [bravo['receipt_number']])

    def test_search_by_head_of_family_name(self):
        self.make()
        bravo = self.make(family=self.bravo)
        self.assertEqual(self.listed(q='beth'), [bravo['receipt_number']])

    def test_search_by_any_current_member_name(self):
        Member.objects.create(
            family=self.bravo, sl_no=2, name='Zachariah', relationship=self.head.relationship,
            membership_start_year=2001,
        )
        self.make()
        bravo = self.make(family=self.bravo)
        self.assertEqual(self.listed(q='zacha'), [bravo['receipt_number']])

    def test_search_matching_two_members_lists_the_receipt_once(self):
        for sl_no, name in ((2, 'Aaron Jr'), (3, 'Aaron Sr')):
            Member.objects.create(
                family=self.family, sl_no=sl_no, name=name, relationship=self.head.relationship,
                membership_start_year=2000,
            )
        receipt = self.make()
        self.assertEqual(self.listed(q='Aaron'), [receipt['receipt_number']])
        self.assertEqual(self.summary(q='Aaron')['count'], 1)

    def test_search_still_finds_a_receipt_after_the_head_is_renamed(self):
        receipt = self.make()
        Member.objects.filter(pk=self.head.pk).update(name='Renamed')
        self.assertEqual(self.listed(q='Aaron'), [receipt['receipt_number']])

    def test_blank_search_changes_nothing(self):
        self.make()
        self.assertEqual(len(self.listed(q='   ')), 1)

    def test_dates_include_both_ends(self):
        for day in (date(2026, 10, 31), date(2026, 11, 1), date(2026, 11, 30), date(2026, 12, 1)):
            self.make(when=day)
        rows = self.client.get('/api/receipts', {'date_from': '2026-11-01', 'date_to': '2026-11-30'}).data
        self.assertEqual([r['receipt_date'] for r in rows], ['2026-11-30', '2026-11-01'])

    def test_a_single_day_can_be_chosen(self):
        self.make(when=date(2026, 11, 1))
        self.make(when=date(2026, 11, 2))
        self.assertEqual(len(self.listed(date_from='2026-11-02', date_to='2026-11-02')), 1)

    def test_filter_by_treasurer(self):
        self.make()
        hope = self.make(treasurer=self.hope)
        self.assertEqual(self.listed(treasurer=self.hope.treasurer_id), [hope['receipt_number']])

    def test_filter_by_payment_mode(self):
        self.make()
        upi = self.make(mode='UPI / QR')
        self.assertEqual(self.listed(payment_mode='UPI / QR'), [upi['receipt_number']])

    def test_filter_by_category(self):
        self.make()
        sub = self.make(category=self.subscription)
        self.assertEqual(self.listed(category=self.subscription.category_id), [sub['receipt_number']])

    def test_month_filter_finds_receipts_whose_period_covers_it(self):
        long = self.make(category=self.subscription, period=('2026-11-01', '2027-01-31'))
        self.make(category=self.subscription, period=('2027-02-01', '2027-02-28'))
        self.assertEqual(self.listed(month='2027-01'), [long['receipt_number']])

    def test_month_filter_includes_a_range_that_only_touches_it(self):
        edge = self.make(category=self.subscription, period=('2026-10-01', '2026-11-30'))
        self.assertEqual(self.listed(month='2026-11'), [edge['receipt_number']])
        self.assertEqual(self.listed(month='2026-12'), [])
        self.assertEqual(self.listed(month='2026-09'), [])

    def test_month_filter_leaves_out_receipts_with_no_period(self):
        self.make()
        self.assertEqual(self.listed(month='2026-11'), [])

    def test_filters_combine(self):
        self.make(mode='UPI / QR')
        match = self.make(mode='UPI / QR', treasurer=self.hope, family=self.bravo)
        self.make(treasurer=self.hope, family=self.bravo)
        self.assertEqual(
            self.listed(q='bethany', treasurer=self.hope.treasurer_id, payment_mode='UPI / QR'),
            [match['receipt_number']],
        )

    def test_receipts_from_before_these_fields_were_recorded_are_still_listed(self):
        legacy = self.make_legacy()
        self.assertEqual(self.listed(), [legacy.receipt_number])
        self.assertEqual(self.listed(q='aaron'), [legacy.receipt_number])
        self.assertEqual(self.listed(q='CTKC001'), [legacy.receipt_number])
        self.assertEqual(self.listed(date_from='2026-01-01', date_to='2026-01-01'), [legacy.receipt_number])
        self.assertEqual(self.listed(treasurer=self.treasurer.treasurer_id), [legacy.receipt_number])
        self.assertEqual(self.listed(category=self.building.category_id), [legacy.receipt_number])

    def test_receipts_of_an_archived_family_are_still_listed(self):
        receipt = self.make()
        Family.objects.filter(pk=self.family.pk).update(is_deleted=True)
        self.assertEqual(self.listed(), [receipt['receipt_number']])

    def test_cancelled_receipts_are_hidden_unless_asked_for(self):
        kept = self.make()
        gone = self.make()
        self.cancel(gone)
        self.assertEqual(self.listed(), [kept['receipt_number']])
        self.assertCountEqual(
            self.listed(include_cancelled='true'), [kept['receipt_number'], gone['receipt_number']]
        )

    def test_cancelled_receipts_show_as_cancelled_when_included(self):
        receipt = self.make()
        self.cancel(receipt)
        row = self.client.get('/api/receipts', {'include_cancelled': 'true'}).data[0]
        self.assertTrue(row['is_cancelled'])

    def test_a_single_receipt_can_always_be_fetched_even_if_cancelled(self):
        receipt = self.make()
        self.cancel(receipt)
        self.assertEqual(self.client.get(f"/api/receipts/{receipt['receipt_id']}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/receipts/{receipt['receipt_id']}", {'q': 'nomatch'}).status_code, 200)

    def test_unusable_filter_values_give_a_message_not_an_error(self):
        for params in (
            {'date_from': 'nope'}, {'date_to': '2026-02-30'}, {'treasurer': 'abc'},
            {'category': 'x'}, {'month': '2026-13'}, {'month': 'nov'},
        ):
            self.assertEqual(self.client.get('/api/receipts', params).status_code, 400, params)
            self.assertEqual(self.client.get('/api/receipts/summary', params).status_code, 400, params)

    def test_must_be_logged_in(self):
        anonymous = APIClient()
        self.assertEqual(anonymous.get('/api/receipts').status_code, 401)
        self.assertEqual(anonymous.get('/api/receipts/summary').status_code, 401)


class ReceiptSummaryTests(ReceiptListTestCase):
    def test_counts_and_adds_up_the_receipts(self):
        self.issue_amount(100)
        self.issue_amount(250)
        self.assertEqual(self.summary(), {'count': 2, 'total_amount': '350.00', 'cancelled_not_counted': 0})

    def test_total_is_exact_to_the_paisa(self):
        for amount in ('0.10', '0.20', '100.10'):
            self.issue_amount(amount)
        self.assertEqual(self.summary()['total_amount'], '100.40')

    def test_cancelled_receipts_are_not_added_in_and_are_reported(self):
        self.make()
        self.cancel(self.make())
        result = self.summary()
        self.assertEqual(result['count'], 1)
        self.assertEqual(result['total_amount'], '101.00')
        self.assertEqual(result['cancelled_not_counted'], 1)

    def test_cancelled_receipts_stay_out_even_when_the_list_includes_them(self):
        self.make()
        self.cancel(self.make())
        result = self.summary(include_cancelled='true')
        self.assertEqual((result['count'], result['total_amount']), (1, '101.00'))

    def test_total_matches_the_filtered_list(self):
        self.make(treasurer=self.hope)
        self.make(treasurer=self.hope)
        self.make()
        filters = {'treasurer': self.hope.treasurer_id}
        rows = self.client.get('/api/receipts', filters).data
        result = self.summary(**filters)
        self.assertEqual(result['count'], len(rows))
        self.assertEqual(Decimal(result['total_amount']), sum(Decimal(r['total_amount']) for r in rows))

    def test_cancelled_count_follows_the_other_filters(self):
        self.cancel(self.make(treasurer=self.hope))
        self.cancel(self.make())
        self.assertEqual(self.summary(treasurer=self.hope.treasurer_id)['cancelled_not_counted'], 1)

    def test_nothing_matching_gives_zero(self):
        self.make()
        self.assertEqual(self.summary(q='nobody'), {'count': 0, 'total_amount': '0.00', 'cancelled_not_counted': 0})

    def test_receipts_from_before_these_fields_are_counted(self):
        self.make_legacy()
        result = self.summary()
        self.assertEqual((result['count'], result['total_amount']), (1, '250.00'))


class DoubleSubmitTests(ReceiptTestCase):
    """A double-click on Confirm must not issue two identical receipts."""

    def test_an_identical_receipt_straight_after_is_rejected(self):
        first = self.issued()
        response = self.issue()
        self.assertEqual(response.status_code, 400)
        self.assertIn(first['receipt_number'], str(response.data))
        self.assertEqual(Receipt.objects.count(), 1)

    def test_the_same_line_items_in_another_order_still_count_as_identical(self):
        lines = [
            {'category_id': self.subscription.category_id, 'amount': 500},
            {'category_id': self.building.category_id, 'amount': 100},
        ]
        self.issued(line_items=lines)
        self.assertEqual(self.issue(line_items=list(reversed(lines))).status_code, 400)

    def test_the_same_receipt_is_allowed_again_after_ten_seconds(self):
        first = self.issued()
        Receipt.objects.filter(pk=first['receipt_id']).update(
            created_at=timezone.now() - timedelta(seconds=11)
        )
        self.assertEqual(self.issue().status_code, 201)

    def test_any_difference_makes_it_a_separate_receipt(self):
        self.issued()
        other_family = Family.objects.create(
            address='2 Road', is_approved=True, approval_document_url='/media/a.pdf',
            membership_number='CTKC002',
        )
        other_treasurer = Treasurer.objects.create(name='Hope')
        different = [
            {'family_id': other_family.family_id},
            {'treasurer_id': other_treasurer.treasurer_id},
            {'payment_mode': 'Cheque'},
            {'remarks': 'for the building'},
            {'period_from': '2026-12-01', 'period_to': '2026-12-31'},
            {'line_items': [{'category_id': self.subscription.category_id, 'amount': 501}]},
        ]
        for change in different:
            self.assertEqual(self.issue(**change).status_code, 201, change)

    def test_a_cancelled_receipt_does_not_block_its_replacement(self):
        first = self.issued()
        self.client.post(f"/api/receipts/{first['receipt_id']}/cancel", {'reason': 'typo'}, format='json')
        self.assertEqual(self.issue().status_code, 201)


class ReceiptClockEdgeTests(ReceiptTestCase):
    fixed_today = None  # use the real clock logic, with `now` controlled below

    def issue_at(self, utc_moment):
        with patch('django.utils.timezone.now', return_value=utc_moment):
            return self.issued(period_from='2026-11-01', period_to='2026-11-30')

    def test_a_receipt_after_midnight_in_india_gets_the_new_day(self):
        # 19:00 UTC on 5 Nov is 00:30 on 6 Nov in India.
        receipt = self.issue_at(datetime(2026, 11, 5, 19, 0, tzinfo=dt_timezone.utc))
        self.assertEqual(receipt['receipt_date'], '2026-11-06')

    def test_a_receipt_just_before_midnight_in_india_keeps_the_day(self):
        # 18:29 UTC on 5 Nov is 23:59 on 5 Nov in India.
        receipt = self.issue_at(datetime(2026, 11, 5, 18, 29, tzinfo=dt_timezone.utc))
        self.assertEqual(receipt['receipt_date'], '2026-11-05')

    def test_the_label_follows_the_indian_date(self):
        # Late on 30 Nov in UTC is already December in India, so November is Arrears.
        receipt = self.issue_at(datetime(2026, 11, 30, 19, 0, tzinfo=dt_timezone.utc))
        self.assertEqual(receipt['receipt_date'], '2026-12-01')
        self.assertEqual(receipt['payment_timing'], 'Arrears')


class CategoryListTests(TestCase):
    def test_contribution_categories_exist_from_migrations(self):
        self.assertEqual(
            set(ContributionCategory.objects.values_list('name', flat=True)),
            {'Monthly Subscription', 'Building Fund', 'Thanks Offering', 'Poor Fund',
             'Death Relief Fund', 'H/F Auction Due', 'Special Offerings'},
        )

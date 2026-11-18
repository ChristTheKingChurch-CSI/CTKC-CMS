from datetime import date
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from .celebrations import occasion_in_week, week_monday, years_at
from .models import Family, Member, RelationshipType

CLEARANCE = '/media/transfers/clearance.pdf'


class FamilyTestCase(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_user('office', password='x')
        self.client = APIClient()
        self.client.force_authenticate(user)
        self.head_type = RelationshipType.objects.get_or_create(name='Head of the Family')[0]
        self.wife_type = RelationshipType.objects.get_or_create(name='Wife')[0]
        self.son_type = RelationshipType.objects.get_or_create(name='Son')[0]
        self.family = Family.objects.create(address='1 Church Road')
        self.head = self.add_member(1, 'Aaron', self.head_type)
        self.wife = self.add_member(2, 'Kamalam', self.wife_type)
        self.son = self.add_member(3, 'Prince', self.son_type)

    def add_member(self, sl_no, name, relationship):
        return Member.objects.create(
            family=self.family, sl_no=sl_no, name=name, relationship=relationship,
            membership_start_year=2000,
        )

    def row(self, member, **overrides):
        data = {
            'member_id': member.member_id,
            'name': member.name,
            'relationship_id': member.relationship_id,
            'membership_start_year': 2000,
        }
        data.update(overrides)
        return data

    def new_row(self, name='Newcomer', **overrides):
        data = {'name': name, 'relationship_id': self.son_type.relationship_id, 'membership_start_year': 2020, 'gender': 'Male'}
        data.update(overrides)
        return data

    def transferred(self, member, **overrides):
        return self.row(
            member,
            transfer_status='Transferred Out',
            transfer_church_name='St Marks',
            transfer_date='2026-10-01',
            membership_end_date='2026-10-01',
            transfer_out_document_url=CLEARANCE,
            **overrides,
        )

    def save(self, members):
        return self.client.patch(f'/api/families/{self.family.family_id}', {'members': members}, format='json')

    def saved(self, members):
        response = self.save(members)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def names(self, data):
        return [member['name'] for member in data['members']]


class RemoveMemberTests(FamilyTestCase):
    def test_removing_a_middle_member_saves(self):
        data = self.saved([self.row(self.head), self.row(self.son)])
        self.assertEqual(self.names(data), ['Aaron', 'Prince'])
        self.wife.refresh_from_db()
        self.assertTrue(self.wife.is_deleted)

    def test_removed_member_is_soft_deleted_not_erased(self):
        self.saved([self.row(self.head), self.row(self.wife)])
        self.assertTrue(Member.objects.filter(pk=self.son.pk, is_deleted=True).exists())

    def test_adding_after_removing_the_last_member_saves(self):
        self.saved([self.row(self.head), self.row(self.wife)])
        data = self.saved([self.row(self.head), self.row(self.wife), self.new_row()])
        self.assertEqual(self.names(data), ['Aaron', 'Kamalam', 'Newcomer'])

    def test_removing_and_adding_in_the_same_save_works(self):
        data = self.saved([self.row(self.head), self.row(self.son), self.new_row()])
        self.assertCountEqual(self.names(data), ['Aaron', 'Prince', 'Newcomer'])

    def test_eleventh_member_is_rejected_with_a_message(self):
        rows = [self.row(self.head), self.row(self.wife), self.row(self.son)]
        rows += [self.new_row(f'Child {letter}') for letter in 'ABCDEFGH']
        response = self.save(rows)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Member.objects.filter(family=self.family, is_deleted=False).count(), 3)

    def test_slots_of_removed_members_can_fill_up_to_ten(self):
        self.saved([self.row(self.head)])
        rows = [self.row(self.head)] + [self.new_row(f'Child {letter}') for letter in 'ABCDEFGHI']
        self.assertEqual(len(self.saved(rows)['members']), 10)


class TransferOutTests(FamilyTestCase):
    def test_status_and_document_together_remove_member_from_family_lists(self):
        data = self.saved([self.row(self.head), self.row(self.wife), self.transferred(self.son)])
        self.assertEqual(self.names(data), ['Aaron', 'Kamalam'])
        self.assertEqual(data['member_count'], 2)

    def test_transferred_member_is_kept_as_former_member(self):
        data = self.saved([self.row(self.head), self.row(self.wife), self.transferred(self.son)])
        self.assertEqual([m['name'] for m in data['former_members']], ['Prince'])
        self.son.refresh_from_db()
        self.assertFalse(self.son.is_deleted)

    def test_status_without_document_stays_active(self):
        data = self.saved([
            self.row(self.head), self.row(self.wife),
            self.transferred(self.son) | {'transfer_out_document_url': None},
        ])
        self.assertIn('Prince', self.names(data))
        self.assertEqual(data['former_members'], [])

    def test_document_without_status_stays_active(self):
        data = self.saved([
            self.row(self.head), self.row(self.wife),
            self.row(self.son, transfer_out_document_url=CLEARANCE),
        ])
        self.assertIn('Prince', self.names(data))

    def test_later_edit_does_not_delete_a_former_member(self):
        self.saved([self.row(self.head), self.row(self.wife), self.transferred(self.son)])
        data = self.saved([self.row(self.head), self.row(self.wife)])
        self.son.refresh_from_db()
        self.assertFalse(self.son.is_deleted)
        self.assertEqual([m['name'] for m in data['former_members']], ['Prince'])

    def test_former_member_is_not_in_family_list_or_lookup(self):
        Family.objects.filter(pk=self.family.pk).update(
            is_approved=True, approval_document_url='/media/a.pdf', membership_number='CTKC001',
        )
        self.saved([self.row(self.head), self.row(self.wife), self.transferred(self.son)])
        listed = self.client.get('/api/families').data[0]
        looked_up = self.client.get('/api/families/lookup/CTKC001').data
        self.assertNotIn('Prince', self.names(listed))
        self.assertNotIn('Prince', self.names(looked_up))

    def test_former_member_frees_a_slot_for_a_new_member(self):
        rows = [self.row(self.head), self.row(self.wife), self.row(self.son)]
        rows += [self.new_row(f'Child {letter}') for letter in 'ABCDEFG']
        self.saved(rows)
        current = self.client.get(f'/api/families/{self.family.family_id}').data['members']
        leaving = next(m for m in current if m['name'] == 'Child A')
        keep = [
            {k: m[k] for k in ('member_id', 'name', 'relationship_id', 'membership_start_year')}
            for m in current if m['name'] != 'Child A'
        ]
        leaving_row = {k: leaving[k] for k in ('member_id', 'name', 'relationship_id', 'membership_start_year')}
        leaving_row.update(
            transfer_status='Transferred Out', transfer_church_name='St Marks',
            transfer_date='2026-10-01', membership_end_date='2026-10-01',
            transfer_out_document_url=CLEARANCE,
        )
        self.saved(keep + [leaving_row])
        data = self.saved(keep + [self.new_row('Replacement')])
        self.assertEqual(len(data['members']), 10)

    def test_head_leaving_without_a_new_head_is_rejected(self):
        response = self.save([self.transferred(self.head), self.row(self.wife), self.row(self.son)])
        self.assertEqual(response.status_code, 400)
        self.assertIn('head', str(response.data).lower())
        self.head.refresh_from_db()
        self.assertEqual(self.head.transfer_status, 'None')

    def test_head_leaving_with_a_new_head_saves(self):
        data = self.saved([
            self.transferred(self.head),
            self.row(self.wife, relationship_id=self.head_type.relationship_id),
            self.row(self.son),
        ])
        self.assertEqual(data['head_of_family_name'], 'Kamalam')

    def test_whole_family_leaving_saves(self):
        data = self.saved([self.transferred(self.head), self.transferred(self.wife), self.transferred(self.son)])
        self.assertEqual(data['members'], [])
        self.assertEqual(len(data['former_members']), 3)

    def test_family_that_never_had_a_head_can_still_be_edited(self):
        Member.objects.filter(pk=self.head.pk).update(relationship=self.wife_type)
        self.saved([self.row(self.head, relationship_id=self.wife_type.relationship_id), self.row(self.wife)])

    def test_transfer_out_without_end_date_gives_a_message_not_a_crash(self):
        response = self.save([
            self.row(self.head), self.row(self.wife),
            self.transferred(self.son) | {'membership_end_date': None},
        ])
        self.assertEqual(response.status_code, 400)
        self.son.refresh_from_db()
        self.assertEqual(self.son.transfer_status, 'None')


class ProofCheckingTests(FamilyTestCase):
    """Migrated records have gaps, and must stay editable while they are proof-checked."""

    def patch_address(self, address):
        return self.client.patch(f'/api/families/{self.family.family_id}', {'address': address}, format='json')

    def test_family_with_a_blank_address_can_still_be_edited(self):
        Family.objects.filter(pk=self.family.pk).update(address='')
        response = self.client.patch(
            f'/api/families/{self.family.family_id}',
            {'address': '', 'subscription_amount': 500},
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['subscription_amount'], '500.00')

    def test_recorded_address_cannot_be_blanked_out(self):
        self.assertEqual(self.patch_address('   ').status_code, 400)
        self.family.refresh_from_db()
        self.assertEqual(self.family.address, '1 Church Road')

    def test_new_family_still_needs_an_address(self):
        response = self.client.post('/api/families', {'address': ''}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('address', response.data)

    def test_member_without_a_gender_can_be_saved(self):
        data = self.saved([self.row(self.head, gender=None, occupation='Teacher'), self.row(self.wife), self.row(self.son)])
        self.assertIsNone(data['members'][0]['gender'])
        self.assertEqual(data['members'][0]['occupation'], 'Teacher')

    def test_gender_left_on_the_blank_option_is_saved_as_unknown(self):
        data = self.saved([self.row(self.head, gender=''), self.row(self.wife), self.row(self.son)])
        self.assertIsNone(data['members'][0]['gender'])


class ServerSideValidationTests(FamilyTestCase):
    """The screens already block these; the API must refuse them with a message too."""

    def create_body(self, **overrides):
        body = {'address': '9 New Road', 'members': [self.new_row('Newhead')]}
        body.update(overrides)
        return body

    def test_approving_without_a_document_is_refused_with_a_message(self):
        response = self.client.post('/api/families', self.create_body(is_approved=True), format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('approval_document_url', response.data)
        self.assertFalse(Family.objects.filter(address='9 New Road').exists())

    def test_approving_an_existing_family_without_a_document_is_refused(self):
        response = self.client.patch(f'/api/families/{self.family.family_id}', {'is_approved': True}, format='json')
        self.assertEqual(response.status_code, 400)
        self.family.refresh_from_db()
        self.assertFalse(self.family.is_approved)

    def test_removing_the_document_from_an_approved_family_is_refused(self):
        Family.objects.filter(pk=self.family.pk).update(is_approved=True, approval_document_url='/media/a.pdf')
        response = self.client.patch(f'/api/families/{self.family.family_id}', {'approval_document_url': None}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_an_approved_family_with_its_document_still_saves(self):
        Family.objects.filter(pk=self.family.pk).update(is_approved=True, approval_document_url='/media/a.pdf')
        response = self.client.patch(f'/api/families/{self.family.family_id}', {'any_other_info': 'note'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)

    def test_names_must_be_letters_dots_and_spaces(self):
        for bad in ('Bad123', 'No_Underscore', 'Semi;colon'):
            response = self.client.post('/api/families', self.create_body(members=[self.new_row(bad)]), format='json')
            self.assertEqual(response.status_code, 400, bad)
            self.assertIn('Name', str(response.data))
        self.assertFalse(Family.objects.filter(address='9 New Road').exists())

    def test_names_used_in_the_migrated_data_are_accepted(self):
        for good in ('Aaron.A', 'Prince Aasir', 'Dr. A B Cee'):
            response = self.client.post('/api/families', self.create_body(address=f'Road {good}', members=[self.new_row(good)]), format='json')
            self.assertEqual(response.status_code, 201, (good, response.data))

    def test_a_bad_name_when_editing_changes_nothing(self):
        response = self.client.patch(
            f'/api/families/{self.family.family_id}',
            {'address': 'Changed', 'members': [self.row(self.head), self.row(self.wife, name='Bad123'), self.row(self.son)]},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.family.refresh_from_db()
        self.wife.refresh_from_db()
        self.assertEqual((self.family.address, self.wife.name, self.wife.is_deleted), ('1 Church Road', 'Kamalam', False))

    def test_phone_numbers_must_be_ten_digits(self):
        for field in ('phone_number', 'whatsapp_number'):
            for bad in ('12345678901', '123456789', 'abcdefghij'):
                response = self.client.post(
                    '/api/families', self.create_body(members=[self.new_row(**{field: bad})]), format='json'
                )
                self.assertEqual(response.status_code, 400, (field, bad, response.data))

    def test_blank_or_valid_phone_numbers_are_accepted(self):
        for value in (None, '', '9876543210'):
            response = self.client.post(
                '/api/families',
                self.create_body(address=f'Road {value}', members=[self.new_row(phone_number=value, whatsapp_number=value)]),
                format='json',
            )
            self.assertEqual(response.status_code, 201, (value, response.data))


class LookupListTests(TestCase):
    """A fresh database must have the lookup lists from migrations alone."""

    def test_relationship_types_exist(self):
        self.assertEqual(
            set(RelationshipType.objects.values_list('name', flat=True)),
            {'Head of the Family', 'Husband', 'Wife', 'Son', 'Daughter', 'Son-in-law', 'Daughter-in-law',
             'Grandson', 'Granddaughter', 'Father', 'Mother', 'Brother', 'Sister', 'Guardian'},
        )

    def test_document_types_exist(self):
        from .models import DocumentType
        self.assertEqual(
            set(DocumentType.objects.values_list('name', flat=True)),
            {'Membership Certificate', 'Baptism Certificate', 'Confirmation Certificate',
             'Transfer Certificate', 'General Letter', 'Other'},
        )


class ApprovalStaysTests(FamilyTestCase):
    def setUp(self):
        super().setUp()
        Family.objects.filter(pk=self.family.pk).update(
            is_approved=True, approval_document_url='/media/approvals/a.pdf', membership_number='CTKC001',
        )

    def test_an_approved_family_cannot_be_unapproved_by_a_save(self):
        response = self.client.patch(f'/api/families/{self.family.family_id}', {'is_approved': False}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('is_approved', response.data)
        self.family.refresh_from_db()
        self.assertTrue(self.family.is_approved)
        self.assertEqual(self.family.approval_document_url, '/media/approvals/a.pdf')

    def test_the_approval_document_can_be_replaced(self):
        response = self.client.patch(
            f'/api/families/{self.family.family_id}', {'approval_document_url': '/media/approvals/b.pdf'}, format='json'
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['membership_number'], 'CTKC001')

    def test_saving_an_approved_family_as_approved_is_fine(self):
        response = self.client.patch(
            f'/api/families/{self.family.family_id}', {'is_approved': True, 'any_other_info': 'x'}, format='json'
        )
        self.assertEqual(response.status_code, 200, response.data)


class NewVersusExistingMemberTests(FamilyTestCase):
    """Existing records stay editable with gaps; new members follow the strict rules."""

    def test_a_new_member_needs_a_gender(self):
        response = self.save([self.row(self.head), self.row(self.wife), self.row(self.son),
                              self.new_row('Nogender', gender=None)])
        self.assertEqual(response.status_code, 400)
        self.assertIn('gender', str(response.data).lower())
        self.assertFalse(Member.objects.filter(name='Nogender').exists())

    def test_a_new_family_needs_a_gender_for_every_member(self):
        response = self.client.post(
            '/api/families', {'address': '5 Road', 'members': [self.new_row('Nogender', gender='')]}, format='json'
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Family.objects.filter(address='5 Road').exists())

    def test_an_existing_member_without_a_gender_still_saves(self):
        Member.objects.filter(pk=self.wife.pk).update(gender=None)
        data = self.saved([self.row(self.head), self.row(self.wife, phone_number='9876543210'), self.row(self.son)])
        wife = next(m for m in data['members'] if m['name'] == 'Kamalam')
        self.assertEqual((wife['gender'], wife['phone_number']), (None, '9876543210'))

    def test_every_member_needs_a_name(self):
        response = self.save([self.row(self.head), self.row(self.wife, name='  '), self.row(self.son)])
        self.assertEqual(response.status_code, 400)
        self.wife.refresh_from_db()
        self.assertEqual(self.wife.name, 'Kamalam')

    def test_every_member_needs_a_relationship(self):
        response = self.save([self.row(self.head), self.row(self.wife, relationship_id=None), self.row(self.son)])
        self.assertEqual(response.status_code, 400)
        self.assertIn('relationship', str(response.data).lower())


class CelebrationMathTests(SimpleTestCase):
    def test_week_monday(self):
        self.assertEqual(week_monday(date(2026, 11, 18)), date(2026, 11, 16))
        self.assertEqual(week_monday(date(2026, 11, 16)), date(2026, 11, 16))

    def test_occasion_inside_week(self):
        self.assertEqual(occasion_in_week(date(1990, 11, 19), date(2026, 11, 16)), date(2026, 11, 19))

    def test_occasion_outside_week(self):
        self.assertIsNone(occasion_in_week(date(1990, 11, 24), date(2026, 11, 16)))

    def test_week_crossing_new_year(self):
        self.assertEqual(occasion_in_week(date(1980, 1, 2), date(2025, 12, 29)), date(2026, 1, 2))
        self.assertEqual(occasion_in_week(date(1980, 12, 30), date(2025, 12, 29)), date(2025, 12, 30))

    def test_feb_29_non_leap(self):
        self.assertEqual(occasion_in_week(date(2000, 2, 29), date(2026, 2, 23)), date(2026, 2, 28))

    def test_feb_29_leap(self):
        self.assertEqual(occasion_in_week(date(2000, 2, 29), date(2028, 2, 28)), date(2028, 2, 29))

    def test_feb_28_leap_not_doubled(self):
        self.assertEqual(occasion_in_week(date(2001, 2, 28), date(2028, 2, 28)), date(2028, 2, 28))

    def test_years_at(self):
        self.assertEqual(years_at(date(1990, 11, 19), date(2026, 11, 19)), 36)


@mock.patch('membership.views.timezone.localdate', return_value=date(2026, 11, 18))
class MemberDirectoryTests(FamilyTestCase):
    def setUp(self):
        super().setUp()
        Member.objects.filter(pk=self.head.pk).update(dob=date(1990, 11, 19))
        Member.objects.filter(pk=self.wife.pk).update(dow=date(2000, 11, 21))
        Member.objects.filter(pk=self.son.pk).update(dob=date(2010, 5, 5))

    def get(self, query=''):
        return self.client.get(f'/api/members{query}')

    def names(self, response):
        self.assertEqual(response.status_code, 200, getattr(response, 'data', None))
        return [row['name'] for row in response.data]

    def test_lists_active_members_only(self, _today):
        Member.objects.filter(pk=self.add_member(4, 'Departed', self.son_type).pk).update(dod=date(2020, 1, 1))
        Member.objects.filter(pk=self.add_member(5, 'Lapsed', self.son_type).pk).update(is_expired=True, membership_end_date=date(2020, 1, 1))
        Member.objects.filter(pk=self.add_member(6, 'Moved', self.son_type).pk).update(
            transfer_status='Transferred Out', transfer_church_name='St Marks', transfer_date=date(2026, 10, 1),
            membership_end_date=date(2026, 10, 1), transfer_out_document_url=CLEARANCE)
        Member.objects.filter(pk=self.add_member(7, 'Removed', self.son_type).pk).update(is_deleted=True)
        gone = Family.objects.create(address='2 Old Road', is_deleted=True)
        Member.objects.create(family=gone, sl_no=1, name='Archived', relationship=self.head_type, membership_start_year=2000)
        self.assertEqual(sorted(self.names(self.get())), ['Aaron', 'Kamalam', 'Prince'])

    def test_search_by_name(self, _today):
        self.assertEqual(self.names(self.get('?search=kam')), ['Kamalam'])

    def test_birthdays_this_week_default(self, _today):
        response = self.get('?celebration=birthday')
        self.assertEqual(self.names(response), ['Aaron'])
        self.assertEqual(response.data[0]['occasion_date'], '2026-11-19')
        self.assertEqual(response.data[0]['years'], 36)
        self.assertEqual(response['X-Week-Start'], '2026-11-16')

    def test_anniversaries_week(self, _today):
        response = self.get('?celebration=anniversary&week_start=2026-11-16')
        self.assertEqual(self.names(response), ['Kamalam'])
        self.assertEqual(response.data[0]['years'], 26)

    def test_week_start_snaps_to_monday(self, _today):
        response = self.get('?celebration=birthday&week_start=2026-11-20')
        self.assertEqual(response['X-Week-Start'], '2026-11-16')

    def test_bad_params(self, _today):
        self.assertEqual(self.get('?celebration=birthday&week_start=abc').status_code, 400)
        self.assertEqual(self.get('?celebration=xmas').status_code, 400)

    def test_sorted_by_occasion(self, _today):
        Member.objects.filter(pk=self.add_member(4, 'Early', self.son_type).pk).update(dob=date(1995, 11, 17))
        self.assertEqual(self.names(self.get('?celebration=birthday')), ['Early', 'Aaron'])

    def test_family_fields(self, _today):
        row = next(r for r in self.get().data if r['name'] == 'Prince')
        self.assertEqual(row['family_id'], self.family.family_id)
        self.assertEqual(row['head_of_family_name'], 'Aaron')
        self.assertIsNone(row['membership_number'])
        self.assertIsNone(row['occasion_date'])

    def test_requires_login(self, _today):
        self.assertEqual(APIClient().get('/api/members').status_code, 401)


class ReviewFixTests(FamilyTestCase):
    def add_family(self, n):
        family = Family.objects.create(address=f'{n} Extra Street')
        Member.objects.create(family=family, sl_no=1, name='Head', relationship=self.head_type, membership_start_year=2000)
        Member.objects.create(family=family, sl_no=2, name='Spouse', relationship=self.wife_type, membership_start_year=2000)
        Member.objects.create(
            family=family, sl_no=3, name='Left', relationship=self.son_type, membership_start_year=2000,
            transfer_status='Transferred Out', transfer_church_name='St Marks', transfer_date='2026-10-01',
            membership_end_date='2026-10-01', transfer_out_document_url=CLEARANCE,
        )
        return family

    def list_queries(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/families')
        self.assertEqual(response.status_code, 200)
        return len(queries), response.data

    def test_family_list_queries_do_not_grow_with_families(self):
        for n in range(3):
            self.add_family(n)
        few, _ = self.list_queries()
        for n in range(3, 10):
            self.add_family(n)
        many, data = self.list_queries()
        self.assertEqual(few, many)
        extra = next(f for f in data if f['address'] == '5 Extra Street')
        self.assertEqual([m['name'] for m in extra['members']], ['Head', 'Spouse'])
        self.assertEqual([m['name'] for m in extra['former_members']], ['Left'])
        self.assertEqual(extra['head_of_family_name'], 'Head')
        self.assertEqual(extra['member_count'], 2)

    def test_editing_a_member_removed_elsewhere_is_refused(self):
        Member.objects.filter(pk=self.son.pk).update(is_deleted=True)
        response = self.save([self.row(self.head), self.row(self.wife), self.row(self.son, occupation='Pilot')])
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn('reload', str(response.data['members']).lower())

    def test_member_from_another_family_is_refused(self):
        other = self.add_family(99)
        stranger = other.members.get(name='Spouse')
        response = self.save([self.row(self.head), self.row(self.wife), self.row(self.son), self.row(stranger)])
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(Member.objects.get(pk=stranger.pk).family_id, other.family_id)

    def test_too_long_value_is_refused_not_crashed(self):
        response = self.save([self.row(self.head), self.row(self.wife), self.row(self.son, occupation='x' * 51)])
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(Member.objects.get(pk=self.son.pk).occupation, None)

    def test_too_long_name_is_refused(self):
        response = self.save([self.row(self.head), self.row(self.wife), self.row(self.son, name='A' * 51)])
        self.assertEqual(response.status_code, 400, response.data)

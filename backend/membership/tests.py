from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Family, Member, RelationshipType

CLEARANCE = '/media/transfers/clearance.pdf'


class FamilyTestCase(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_user('office', password='x')
        self.client = APIClient()
        self.client.force_authenticate(user)
        self.head_type = RelationshipType.objects.create(name='Head of the Family')
        self.wife_type = RelationshipType.objects.create(name='Wife')
        self.son_type = RelationshipType.objects.create(name='Son')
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
        data = {'name': name, 'relationship_id': self.son_type.relationship_id, 'membership_start_year': 2020}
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

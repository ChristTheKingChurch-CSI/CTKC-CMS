import os
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

User = get_user_model()


def seed(**options):
    call_command('seed_admin', stdout=StringIO(), **options)


@patch.dict(os.environ, {}, clear=False)
class SeedAdminTests(TestCase):
    def setUp(self):
        os.environ.pop('CTKC_ADMIN_PASSWORD', None)

    @override_settings(DEBUG=False)
    def test_live_system_refuses_to_create_the_login_without_a_password(self):
        with self.assertRaises(CommandError):
            seed()
        self.assertFalse(User.objects.filter(username='admin').exists())

    @override_settings(DEBUG=False)
    def test_live_system_refuses_the_published_default_password(self):
        with self.assertRaises(CommandError):
            seed(password='ctkc-admin')
        self.assertFalse(User.objects.filter(username='admin').exists())

    @override_settings(DEBUG=False)
    def test_live_system_accepts_a_chosen_password(self):
        seed(password='a-long-chosen-password')
        user = User.objects.get(username='admin')
        self.assertTrue(user.check_password('a-long-chosen-password'))
        self.assertTrue(user.is_superuser)

    @override_settings(DEBUG=False)
    def test_password_can_come_from_the_settings_file(self):
        os.environ['CTKC_ADMIN_PASSWORD'] = 'from-the-env-file'
        seed()
        self.assertTrue(User.objects.get(username='admin').check_password('from-the-env-file'))

    @override_settings(DEBUG=False)
    def test_rerunning_without_a_password_leaves_an_existing_login_alone(self):
        seed(password='first-password')
        seed()
        self.assertTrue(User.objects.get(username='admin').check_password('first-password'))

    @override_settings(DEBUG=False)
    def test_resetting_needs_a_password_on_a_live_system(self):
        seed(password='first-password')
        with self.assertRaises(CommandError):
            seed(reset_password=True)
        self.assertTrue(User.objects.get(username='admin').check_password('first-password'))

    @override_settings(DEBUG=True)
    def test_development_laptop_may_still_use_the_default(self):
        seed()
        self.assertTrue(User.objects.get(username='admin').check_password('ctkc-admin'))

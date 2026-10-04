"""Seed the parish admin account.

Credentials are read from the environment so the committed default can be
overridden without touching code. This exists because, for now, the login is
backed by a single hardcoded admin row rather than a user-management UI.
"""

import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

DEFAULT_USERNAME = 'admin'
DEFAULT_PASSWORD = 'ctkc-admin'


class Command(BaseCommand):
    help = 'Create or update the parish admin account used to log in.'

    def add_arguments(self, parser):
        parser.add_argument('--username', default=os.environ.get('CTKC_ADMIN_USER', DEFAULT_USERNAME))
        parser.add_argument('--password', default=os.environ.get('CTKC_ADMIN_PASSWORD', DEFAULT_PASSWORD))
        parser.add_argument('--email', default=os.environ.get('CTKC_ADMIN_EMAIL', ''))
        parser.add_argument(
            '--reset-password',
            action='store_true',
            help='Overwrite the password even if the account already exists.',
        )

    def handle(self, *args, **options):
        User = get_user_model()
        username = options['username']
        password = options['password']

        user, created = User.objects.get_or_create(
            username=username,
            defaults={'email': options['email']},
        )
        if created:
            user.set_password(password)
        elif options['reset_password']:
            user.set_password(password)

        # The admin manages the console through the API, so keep the flags on.
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.save()

        action = 'Created' if created else 'Updated'
        if not created and not options['reset_password']:
            self.stdout.write(
                f'{action} admin "{username}" (password left unchanged; '
                f'pass --reset-password to overwrite).'
            )
        else:
            self.stdout.write(self.style.SUCCESS(f'{action} admin "{username}".'))

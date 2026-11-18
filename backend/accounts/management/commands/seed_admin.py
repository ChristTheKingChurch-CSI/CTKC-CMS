"""Seed the parish admin account.

The password comes from ``--password`` or ``CTKC_ADMIN_PASSWORD`` (for example
in backend/.env). On the live system (debug off) one of them is required and the
published development default is refused, so the login is never left guessable.
"""

import os

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

DEFAULT_USERNAME = 'admin'
# Development laptops only; refused when DEBUG is off.
DEFAULT_PASSWORD = 'ctkc-admin'


class Command(BaseCommand):
    help = 'Create or update the parish admin account used to log in.'

    def add_arguments(self, parser):
        parser.add_argument('--username', default=os.environ.get('CTKC_ADMIN_USER', DEFAULT_USERNAME))
        parser.add_argument('--password', default=None)
        parser.add_argument('--email', default=os.environ.get('CTKC_ADMIN_EMAIL', ''))
        parser.add_argument(
            '--reset-password',
            action='store_true',
            help='Overwrite the password even if the account already exists.',
        )

    def _password(self, given):
        password = given or os.environ.get('CTKC_ADMIN_PASSWORD') or None
        if settings.DEBUG:
            return password or DEFAULT_PASSWORD
        if not password:
            raise CommandError(
                'Give the admin password with --password or CTKC_ADMIN_PASSWORD in backend/.env.'
            )
        if password == DEFAULT_PASSWORD:
            raise CommandError('That is the published development password. Choose a different one.')
        return password

    def handle(self, *args, **options):
        User = get_user_model()
        username = options['username']
        exists = User.objects.filter(username=username).exists()
        sets_password = not exists or options['reset_password']
        # Check the password before touching the database, so a refusal changes nothing.
        password = self._password(options['password']) if sets_password else None

        user, created = User.objects.get_or_create(
            username=username,
            defaults={'email': options['email']},
        )
        if sets_password:
            user.set_password(password)

        # The admin manages the console through the API, so keep the flags on.
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.save()

        action = 'Created' if created else 'Updated'
        if not sets_password:
            self.stdout.write(
                f'{action} admin "{username}" (password left unchanged; '
                f'pass --reset-password to overwrite).'
            )
        else:
            self.stdout.write(self.style.SUCCESS(f'{action} admin "{username}".'))

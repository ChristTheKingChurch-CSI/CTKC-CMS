"""Start-up settings, checked in a fresh Python process each time.

Each case starts Django with a controlled environment and no .env file
(unless the test provides one), the way a server process starts.
"""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parent.parent
PROBE = (
    "import json, django; django.setup(); from django.conf import settings; "
    "print(json.dumps({'debug': settings.DEBUG, 'db': settings.DATABASES['default'], "
    "'media': str(settings.MEDIA_ROOT)}))"
)


class StartupSettingsTests(SimpleTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def start(self, code=PROBE, **env_overrides):
        env = {k: v for k, v in os.environ.items() if not k.startswith(('DJANGO_', 'DB_', 'CTKC_'))}
        env['DJANGO_SETTINGS_MODULE'] = 'cms_backend.settings'
        env['CTKC_ENV_FILE'] = os.path.join(self.tmp.name, 'missing.env')
        env['CTKC_LOG_DIR'] = os.path.join(self.tmp.name, 'logs')
        env.update(env_overrides)
        return subprocess.run([sys.executable, '-c', code], cwd=BACKEND, env=env, capture_output=True, text=True)

    def settings_seen(self, **env_overrides):
        result = self.start(**env_overrides)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout.strip().splitlines()[-1])

    def test_debug_is_off_unless_switched_on(self):
        self.assertFalse(self.settings_seen(DJANGO_SECRET_KEY='x' * 60)['debug'])

    def test_refuses_to_start_without_a_secret_key_when_debug_is_off(self):
        result = self.start()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('DJANGO_SECRET_KEY', result.stderr)

    def test_development_mode_runs_without_a_secret_key(self):
        self.assertTrue(self.settings_seen(DJANGO_DEBUG='true')['debug'])

    def test_database_login_comes_from_the_environment(self):
        db = self.settings_seen(
            DJANGO_SECRET_KEY='x' * 60, DB_NAME='church', DB_USER='ctkc', DB_PASSWORD='pw',
            DB_HOST='dbhost', DB_PORT='5433',
        )['db']
        self.assertEqual((db['NAME'], db['USER'], db['PASSWORD'], db['HOST'], db['PORT']),
                         ('church', 'ctkc', 'pw', 'dbhost', '5433'))

    def test_database_defaults_still_suit_a_development_laptop(self):
        db = self.settings_seen(DJANGO_DEBUG='true')['db']
        self.assertEqual((db['NAME'], db['USER'], db['HOST'], db['PORT']), ('cms', 'postgres', 'localhost', '5432'))

    def test_settings_file_is_read(self):
        env_file = Path(self.tmp.name) / 'church.env'
        env_file.write_text('DJANGO_DEBUG=true\nDB_NAME=fromfile\n', encoding='utf-8')
        seen = self.settings_seen(CTKC_ENV_FILE=str(env_file))
        self.assertEqual((seen['debug'], seen['db']['NAME']), (True, 'fromfile'))

    def test_real_environment_wins_over_the_settings_file(self):
        env_file = Path(self.tmp.name) / 'church.env'
        env_file.write_text('DJANGO_DEBUG=true\nDB_NAME=fromfile\n', encoding='utf-8')
        self.assertEqual(self.settings_seen(CTKC_ENV_FILE=str(env_file), DB_NAME='fromenv')['db']['NAME'], 'fromenv')

    def test_uploaded_files_folder_can_be_moved(self):
        target = os.path.join(self.tmp.name, 'media')
        self.assertEqual(self.settings_seen(DJANGO_DEBUG='true', CTKC_MEDIA_ROOT=target)['media'], target)

    def test_errors_are_written_to_a_log_file_when_debug_is_off(self):
        code = "import django, logging; django.setup(); logging.getLogger('django.request').error('probe-error-123')"
        result = self.start(code=code, DJANGO_SECRET_KEY='x' * 60)
        self.assertEqual(result.returncode, 0, result.stderr)
        log = Path(self.tmp.name) / 'logs' / 'django-errors.log'
        self.assertTrue(log.exists())
        self.assertIn('probe-error-123', log.read_text(encoding='utf-8'))

    def test_ordinary_requests_are_not_logged_as_errors(self):
        code = "import django, logging; django.setup(); logging.getLogger('django.request').info('routine-info')"
        self.start(code=code, DJANGO_SECRET_KEY='x' * 60)
        log = Path(self.tmp.name) / 'logs' / 'django-errors.log'
        self.assertNotIn('routine-info', log.read_text(encoding='utf-8') if log.exists() else '')

"""Create the seven contribution categories listed in schema.sql.

Uses get_or_create by name, so it is safe on databases that already have them.
"""

from django.db import migrations

CATEGORIES = [
    'Monthly Subscription', 'Building Fund', 'Thanks Offering', 'Poor Fund',
    'Death Relief Fund', 'H/F Auction Due', 'Special Offerings',
]


def seed(apps, schema_editor):
    ContributionCategory = apps.get_model('finance', 'ContributionCategory')
    for name in CATEGORIES:
        ContributionCategory.objects.get_or_create(name=name)


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0002_receipt_lock_period_cancel'),
    ]

    operations = [
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]

"""Create the relationship types and document types listed in schema.sql.

Uses get_or_create by name, so it is safe on databases that already have them
(for example ones filled by the Batch 1 loader).
"""

from django.db import migrations

RELATIONSHIP_TYPES = [
    'Head of the Family', 'Husband', 'Wife', 'Son', 'Daughter', 'Son-in-law', 'Daughter-in-law',
    'Grandson', 'Granddaughter', 'Father', 'Mother', 'Brother', 'Sister', 'Guardian',
]
DOCUMENT_TYPES = [
    'Membership Certificate', 'Baptism Certificate', 'Confirmation Certificate',
    'Transfer Certificate', 'General Letter', 'Other',
]


def seed(apps, schema_editor):
    RelationshipType = apps.get_model('membership', 'RelationshipType')
    DocumentType = apps.get_model('membership', 'DocumentType')
    for name in RELATIONSHIP_TYPES:
        RelationshipType.objects.get_or_create(name=name)
    for name in DOCUMENT_TYPES:
        DocumentType.objects.get_or_create(name=name)


class Migration(migrations.Migration):

    dependencies = [
        ('membership', '0003_member_slot_ignores_removed_and_former'),
    ]

    operations = [
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]

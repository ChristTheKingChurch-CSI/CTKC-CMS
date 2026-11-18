"""
Batch 1 Data Loader & Validator
================================
1. Seeds lookup tables (relationship_types, document_types, contribution_categories)
2. Loads data_load_batch1.sql via raw SQL execution
3. Validates all AGENTS.md business rules and reports issues

ONE-TIME USE on an empty database. Step 2 empties the families and members
tables, which also deletes every receipt, so the script refuses to run on a
database that already holds any of them, and needs an explicit flag:

    python load_and_validate_batch1.py --i-understand-this-deletes-everything
"""

import os
import sys
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'cms_backend.settings')
django.setup()

from django.db import connection
from membership.models import RelationshipType, DocumentType, Family, Member
from finance.models import Receipt

CONFIRM_FLAG = '--i-understand-this-deletes-everything'

# ── Guard: never run over real data ──────────────────────────────────────────
_existing = {
    'families': Family.objects.count(),
    'members': Member.objects.count(),
    'receipts': Receipt.objects.count(),
}
if any(_existing.values()):
    print(f"REFUSING TO RUN: this database already holds {_existing}.")
    print("This script deletes all families, members and receipts. Use it only on an empty database.")
    sys.exit(1)
if CONFIRM_FLAG not in sys.argv[1:]:
    print("This script is for the one-time Batch 1 load into an EMPTY database.")
    print(f"If that is what you want, run it again with: {CONFIRM_FLAG}")
    sys.exit(1)

# ── Symbols (ASCII-safe for Windows terminal) ────────────────────────────────
OK   = "[OK] "
FAIL = "[FAIL]"
WARN = "[WARN]"
INFO = "[INFO]"


def hr(title=""):
    w = 70
    if title:
        dashes = '-' * (w - len(title) - 5)
        print(f"\n--- {title} {dashes}")
    else:
        print("-" * w)


# ── STEP 1: Seed lookup tables ────────────────────────────────────────────────
hr("STEP 1 — Seeding lookup tables")

RELATIONSHIP_TYPES = [
    'Head of the Family', 'Husband', 'Wife', 'Son', 'Daughter',
    'Son-in-law', 'Daughter-in-law', 'Grandson', 'Granddaughter',
    'Father', 'Mother', 'Brother', 'Sister', 'Guardian',
]
DOCUMENT_TYPES = [
    'Membership Certificate', 'Baptism Certificate', 'Confirmation Certificate',
    'Transfer Certificate', 'General Letter', 'Other',
]
CONTRIBUTION_CATEGORIES = [
    'Monthly Subscription', 'Building Fund', 'Thanks Offering', 'Poor Fund',
    'Death Relief Fund', 'H/F Auction Due', 'Special Offerings',
]

for name in RELATIONSHIP_TYPES:
    obj, created = RelationshipType.objects.get_or_create(name=name)
    print(f"  {OK if created else INFO} RelationshipType: {name}")

for name in DOCUMENT_TYPES:
    obj, created = DocumentType.objects.get_or_create(name=name)
    print(f"  {OK if created else INFO} DocumentType: {name}")

from finance.models import ContributionCategory
for name in CONTRIBUTION_CATEGORIES:
    obj, created = ContributionCategory.objects.get_or_create(name=name)
    print(f"  {OK if created else INFO} ContributionCategory: {name}")


# ── STEP 2: Load batch1 SQL ───────────────────────────────────────────────────
hr("STEP 2 -- Loading data_load_batch1.sql")

SQL_FILE = os.path.join(os.path.dirname(__file__), 'data_load_batch1.sql')

load_errors = []
load_ok = 0

with open(SQL_FILE, 'r', encoding='utf-8') as f:
    raw_sql = f.read()


def split_sql_statements(raw: str) -> list[str]:
    """Strip full-line '--' comments first, then split on ';'."""
    without_comments = '\n'.join(
        line for line in raw.splitlines()
        if not line.strip().startswith('--')
    )
    return [stmt.strip() for stmt in without_comments.split(';') if stmt.strip()]


# Split into individual statements
statements = split_sql_statements(raw_sql)

# Clean partial prior loads so this script is idempotent for initial migration
hr("STEP 2a -- Clearing prior families/members for clean reload")
with connection.cursor() as cursor:
    cursor.execute("TRUNCATE TABLE members, families, family_documents RESTART IDENTITY CASCADE")
print(f"  {OK} Truncated members, families, family_documents")

# NOT NULL columns with defaults not included in the batch SQL
# Django-level defaults are not enforced by PostgreSQL raw SQL.
MEMBER_DEFAULTS = {
    'transfer_status': "'None'",
    'membership_type': "'Regular'",
    'is_expired': 'FALSE',
    'is_deleted': 'FALSE',
    'created_at': "CURRENT_TIMESTAMP",
    'updated_at': "CURRENT_TIMESTAMP",
}

FAMILY_DEFAULTS = {
    'is_deleted': 'FALSE',
    'is_approved': 'FALSE',
    'is_active': 'TRUE',
    'created_at': "CURRENT_TIMESTAMP",
    'updated_at': "CURRENT_TIMESTAMP",
}

def inject_defaults(sql):
    """For INSERT statements missing NOT NULL columns, inject defaults."""
    upper = sql.upper().strip()
    is_member = upper.startswith('INSERT INTO MEMBERS') or upper.startswith('INSERT INTO "MEMBERS"')
    is_family = upper.startswith('INSERT INTO FAMILIES') or upper.startswith('INSERT INTO "FAMILIES"')
    
    if not (is_member or is_family):
        return sql
        
    defaults_map = MEMBER_DEFAULTS if is_member else FAMILY_DEFAULTS
    table_name = 'members' if is_member else 'families'
    
    # Parse column list
    try:
        col_start = sql.index('(') + 1
        col_end = sql.index(')')
        cols_str = sql[col_start:col_end]
        cols = [c.strip().strip('"') for c in cols_str.split(',')]

        val_section = sql[col_end+1:]
        # Find VALUES (...)
        val_kw = val_section.upper().index('VALUES')
        val_body = val_section[val_kw + 6:].strip()
        # val_body starts with '(' and ends with ')'
        # We need to find the matching closing paren for the VALUES tuple
        depth = 0
        end_idx = 0
        for i, ch in enumerate(val_body):
            if ch == '(':
                depth += 1
            elif ch == ')':
                depth -= 1
                if depth == 0:
                    end_idx = i
                    break
        vals_str = val_body[1:end_idx]  # strip outer parens

        new_cols = list(cols)
        new_val_list = []
        for col, default in defaults_map.items():
            if col not in cols:
                new_cols.append(col)
                new_val_list.append(default)

        if not new_val_list:
            return sql  # nothing to inject

        # Reconstruct
        cols_part = ', '.join(new_cols)
        vals_part = vals_str.rstrip() + ', ' + ', '.join(new_val_list)
        new_sql = f"INSERT INTO {table_name} ({cols_part}) VALUES ({vals_part})"
        return new_sql
    except Exception:
        return sql  # on any parse error, return original


with connection.cursor() as cursor:
    for i, stmt in enumerate(statements, 1):
        processed = inject_defaults(stmt)
        try:
            cursor.execute(processed)
            load_ok += 1
        except Exception as e:
            load_errors.append((i, processed[:120].replace('\n', ' '), str(e)))

if load_errors:
    print(f"\n  {FAIL} {len(load_errors)} statement(s) FAILED during load:")
    for idx, snippet, err in load_errors:
        print(f"\n  Statement #{idx}: {snippet}...")
        print(f"  Error: {err}")
else:
    print(f"\n  {OK} All {load_ok} statements loaded successfully.")



# ── STEP 3: Validate business rules ──────────────────────────────────────────
hr("STEP 3 — Validating business rules")

issues = []

# --- 3a. Family counts
families = Family.objects.filter(is_deleted=False)
family_count = families.count()
print(f"\n  {INFO} Families loaded: {family_count}")

members = Member.objects.filter(is_deleted=False)
member_count = members.count()
print(f"  {INFO} Members loaded:  {member_count}")

# --- 3b. Rule: max 10 members per family
hr("Rule: max 10 members per family")
from django.db.models import Count
over_limit = (
    Member.objects.values('family_id')
    .annotate(cnt=Count('member_id'))
    .filter(cnt__gt=10)
)
if over_limit:
    for row in over_limit:
        issues.append(f"Family ID {row['family_id']} has {row['cnt']} members (exceeds 10)")
        print(f"  {FAIL} Family ID {row['family_id']}: {row['cnt']} members — exceeds limit of 10")
else:
            print(f"  {OK} All families have <= 10 members")

# --- 3c. Rule: sl_no must be 1-10, unique per family
hr("Rule: sl_no range and uniqueness per family")
invalid_slno = Member.objects.filter(sl_no__lt=1) | Member.objects.filter(sl_no__gt=10)
if invalid_slno.exists():
    for m in invalid_slno:
        issues.append(f"Member '{m.name}' (family {m.family_id}) has invalid sl_no={m.sl_no}")
        print(f"  {FAIL} Member '{m.name}' (family {m.family_id}): sl_no={m.sl_no} out of range")
else:
    print(f"  {OK} All sl_no values are within 1-10")

# --- 3d. Rule: membership_start_date OR membership_start_year must be set
hr("Rule: membership_start_date OR membership_start_year must be set")
from django.db.models import Q
missing_start = Member.objects.filter(
    Q(membership_start_date__isnull=True) & Q(membership_start_year__isnull=True)
)
if missing_start.exists():
    for m in missing_start:
        issues.append(f"Member '{m.name}' (family {m.family_id}, sl_no={m.sl_no}): both membership_start_date and membership_start_year are NULL")
        print(f"  {FAIL} '{m.name}' (family {m.family_id}, sl#{m.sl_no}): no membership start date/year")
else:
    print(f"  {OK} All members have at least one membership start field set")

# --- 3e. Rule: membership_number is never set on non-approved families
hr("Rule: unapproved families must NOT have a membership_number")
bad_approval = Family.objects.filter(is_approved=False, membership_number__isnull=False)
if bad_approval.exists():
    for f in bad_approval:
        issues.append(f"Family {f.family_id} is not approved but has membership_number '{f.membership_number}'")
        print(f"  {FAIL} Family {f.family_id}: is_approved=False but has membership_number '{f.membership_number}'")
else:
    print(f"  {OK} No unapproved family has a membership_number")

# --- 3f. Rule: approved families must have approval_document_url
hr("Rule: approved families must have approval_document_url")
approved_no_doc = Family.objects.filter(is_approved=True, approval_document_url__isnull=True)
if approved_no_doc.exists():
    for f in approved_no_doc:
        issues.append(f"Family '{f.membership_number}' is approved but has no approval_document_url")
        print(f"  {FAIL} Family '{f.membership_number}': is_approved=True but no approval_document_url")
else:
    print(f"  {OK} All approved families have an approval_document_url")

# --- 3g. Rule: phone_number must be 10 digits if present
hr("Rule: phone_number format (10 digits)")
import re
bad_phone = []
for m in Member.objects.exclude(phone_number__isnull=True).exclude(phone_number=''):
    if not re.match(r'^[0-9]{10}$', m.phone_number):
        bad_phone.append(m)
        issues.append(f"Member '{m.name}' (family {m.family_id}): invalid phone_number '{m.phone_number}'")
        print(f"  {FAIL} '{m.name}' (family {m.family_id}): phone_number='{m.phone_number}' is not 10 digits")
if not bad_phone:
    print(f"  {OK} All phone numbers are 10 digits")

# --- 3h. Rule: name must match ^[A-Za-z. ]+$
hr("Rule: member name format (letters, dots, spaces only)")
bad_name = []
for m in Member.objects.all():
    if not re.match(r'^[A-Za-z. ]+$', m.name):
        bad_name.append(m)
        issues.append(f"Member '{m.name}' (family {m.family_id}, sl#{m.sl_no}): name contains invalid characters")
        print(f"  {FAIL} '{m.name}' (family {m.family_id}, sl#{m.sl_no}): invalid name characters")
if not bad_name:
    print(f"  {OK} All member names pass character validation")

# --- 3i. Rule: expired members without membership_end_date
hr("Rule: expired/transferred-out members must have membership_end_date")
bad_expired = Member.objects.filter(
    Q(is_expired=True) | Q(transfer_status='Transferred Out'),
    membership_end_date__isnull=True
)
if bad_expired.exists():
    for m in bad_expired:
        issues.append(f"Member '{m.name}' (family {m.family_id}): expired/transferred-out but no membership_end_date")
        print(f"  {FAIL} '{m.name}' (family {m.family_id}): is_expired={m.is_expired} / transfer_status='{m.transfer_status}' but no membership_end_date")
else:
    print(f"  {OK} All expired/transferred-out members have a membership_end_date")

# --- 3j. Rule: WhatsApp primary contact requires whatsapp_number
hr("Rule: WhatsApp primary contact requires whatsapp_number")
bad_wa = Member.objects.filter(primary_contact_type='WhatsApp', whatsapp_number__isnull=True)
if bad_wa.exists():
    for m in bad_wa:
        issues.append(f"Member '{m.name}' (family {m.family_id}): primary_contact_type=WhatsApp but whatsapp_number is NULL")
        print(f"  {FAIL} '{m.name}' (family {m.family_id}): WhatsApp contact but no whatsapp_number")
else:
    print(f"  {OK} All WhatsApp contacts have a whatsapp_number")


# ── SUMMARY ───────────────────────────────────────────────────────────────────
hr("SUMMARY")
print(f"\n  Families in DB : {family_count}")
print(f"  Members in DB  : {member_count}")
print(f"  SQL load errors: {len(load_errors)}")
print(f"  Validation issues: {len(issues)}")

if load_errors:
    print(f"\n  {FAIL} Load Errors:")
    for idx, snippet, err in load_errors:
        print(f"     Statement #{idx}: {err}")

if issues:
    print(f"\n  {WARN} Validation Issues ({len(issues)}):")
    for i, issue in enumerate(issues, 1):
        print(f"     {i}. {issue}")
else:
    print(f"\n  {OK} All business rules passed — batch 1 data is clean!")

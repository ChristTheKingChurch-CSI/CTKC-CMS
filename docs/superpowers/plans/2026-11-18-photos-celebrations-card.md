# Photos, Members page and membership card — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bigger member photos with a full-size preview, a Members page that filters birthdays and wedding anniversaries by week, and a printable 175 × 105 mm membership card with a QR code and a month-by-category signing grid.

**Architecture:**
- A pure date module (`membership/celebrations.py`) does the week maths.
- A read-only `GET /api/members` endpoint uses it.
- The frontend adds `MembersPage`, upgrades the photo tile in `FamilyDetailPage`, and rewrites the body of `MembershipCardPage`.

**Tech Stack:** Django 6.1 + DRF, React 19 + Ant Design 5 + dayjs, and the `qrcode` package (already installed).

**Spec:** `docs/superpowers/specs/2026-11-18-photos-celebrations-card-design.md`

## Global Constraints
- No new packages.
- Ant Design only.
- No layout or style changes to existing screens beyond the photo tile and one menu item.
- Celebrations and the members list cover active members only:
  - `Member.objects.active()`, with the family `is_deleted=False`, `dod` null, and `is_expired=False`.
- A week is Monday to Sunday. The default is this week's Monday in Asia/Kolkata (`timezone.localdate()`).
- 29 February counts as 28 February in non-leap years.
- Card: `@page { size: 175mm 105mm; margin: 0 }`, a single side, landscape. Months run January to December.
  - The category rows come from `/api/contribution-categories`, never hard-coded.
  - The QR code encodes exactly `family.membership_number`.
- Batch 1 gaps: members without a date just don't match; nothing errors.

## Review Focus
1. A week that crosses New Year (Mon 29 Dec 2025 – Sun 4 Jan 2026): a birthday on 2 Jan must be found, with the occasion year 2026. Tested in Task 1.
2. A 29 Feb birthday in the week of 28 Feb 2026 shows on Sat 28 Feb. In a leap year (2028) it shows on 29 Feb, not twice. Tested in Task 1.
3. A bad `week_start` (not a date) or an unknown `celebration` value gives a 400, not a 500. Tested in Task 2.
4. A `week_start` that isn't a Monday is snapped back to that week's Monday. Tested in Task 2.
5. Card on paper: the grid must not overflow 105 mm in height. Checked in Task 5 by measuring the rendered card box in the browser at 96 dpi (175 mm ≈ 661 px, 105 mm ≈ 397 px).

---

### Task 1: Week maths

**Files:**
- Create: `backend/membership/celebrations.py`
- Test: `backend/membership/tests.py` (new class `CelebrationMathTests(SimpleTestCase)`)

**Interfaces:**
- Produces:
  - `week_monday(day: date) -> date`
  - `occasion_in_week(when: date, monday: date) -> date | None`
  - `years_at(when: date, occasion: date) -> int`

- [ ] **Step 1: Write the failing tests**
  - `test_week_monday`: `week_monday(date(2026,11,18)) == date(2026,11,16)`, and `week_monday(date(2026,11,16)) == date(2026,11,16)`.
  - `test_occasion_inside_week`: `occasion_in_week(date(1990,11,19), date(2026,11,16)) == date(2026,11,19)`.
  - `test_occasion_outside_week`: `occasion_in_week(date(1990,11,24), date(2026,11,16)) is None`.
  - `test_week_crossing_new_year`: `occasion_in_week(date(1980,1,2), date(2025,12,29)) == date(2026,1,2)`, and `occasion_in_week(date(1980,12,30), date(2025,12,29)) == date(2025,12,30)`.
  - `test_feb_29_non_leap`: `occasion_in_week(date(2000,2,29), date(2026,2,23)) == date(2026,2,28)`.
  - `test_feb_29_leap`: `occasion_in_week(date(2000,2,29), date(2028,2,28)) == date(2028,2,29)`.
  - `test_feb_28_leap_not_doubled`: `occasion_in_week(date(2001,2,28), date(2028,2,28)) == date(2028,2,28)`.
  - `test_years_at`: `years_at(date(1990,11,19), date(2026,11,19)) == 36`.
- [ ] **Step 2: Run** `venv/Scripts/python manage.py test membership.tests.CelebrationMathTests` and expect an ImportError.
- [ ] **Step 3: Implement.**
  - For each of the 7 days `d` from `monday`, match `(when.month, when.day)` with `(d.month, d.day)`.
  - If `when` is 29 Feb and `d.year` isn't a leap year, use 28 Feb instead.
  - `years_at` is `occasion.year - when.year`.
- [ ] **Step 4: Run again** and expect a PASS.

### Task 2: `GET /api/members`

**Files:**
- Modify: `backend/membership/serializers.py` (add `MemberDirectorySerializer`)
- Modify: `backend/membership/views.py` (add `MemberDirectoryView(generics.ListAPIView)`)
- Modify: `backend/cms_backend/urls.py` (`path('api/members', ...)`)
- Test: `backend/membership/tests.py` (new class `MemberDirectoryTests(FamilyTestCase)`)

**Interfaces:**
- Consumes: Task 1's functions.
- Produces: JSON list rows:

  ```
  {member_id, name, relationship_name, gender, dob, dow,
   family_id, membership_number, head_of_family_name,
   occasion_date: 'YYYY-MM-DD' | null, years: int | null}
  ```

  - Query parameters: `search`, `celebration` (`birthday` | `anniversary`), `week_start` (`YYYY-MM-DD`).
  - The response header `X-Week-Start` carries the Monday used (only with `celebration`).

- [ ] **Step 1: Write the failing tests.** Patch `membership.views.timezone.localdate` to return `date(2026,11,18)`, and give Aaron `dob=1990-11-19`, Kamalam `dow=2000-11-21` and Prince `dob=2010-05-05`.
  - `test_lists_active_members_only`: add members with `dod` set, `is_expired=True`, transferred out (status plus document), `is_deleted=True`, and one in a family with `is_deleted=True`. Only Aaron, Kamalam and Prince come back.
  - `test_search_by_name`: `?search=kam` returns `['Kamalam']`.
  - `test_birthdays_this_week_default`:
    - `?celebration=birthday` returns only Aaron, with `occasion_date == '2026-11-19'` and `years == 36`;
    - the header `X-Week-Start == '2026-11-16'`.
  - `test_anniversaries_week`: `?celebration=anniversary&week_start=2026-11-16` returns Kamalam, with `years == 26`.
  - `test_week_start_snaps_to_monday`: `week_start=2026-11-20` gives `X-Week-Start == '2026-11-16'`.
  - `test_bad_params`: `week_start=abc` gives 400, and `celebration=xmas` gives 400.
  - `test_sorted_by_occasion`: add a member with `dob=1995-11-17`; birthdays come back in the order `[that member, Aaron]`.
  - `test_family_fields`: the row has `family_id`, `head_of_family_name == 'Aaron'`, and `membership_number` (None for the unapproved fixture).
  - `test_requires_login`: an unauthenticated client gets 401.
- [ ] **Step 2: Run** `... test membership.tests.MemberDirectoryTests` and expect a FAIL (404).
- [ ] **Step 3: Implement.**
  - Queryset: `Member.objects.active().filter(family__is_deleted=False, dod__isnull=True, is_expired=False).select_related('family','relationship')`, with `search` matched by `name__icontains`.
  - Without `celebration`: order by `family__membership_number`, `family_id`, `sl_no`.
  - With `celebration`: filter in Python on `dob` or `dow` via `occasion_in_week`, then sort by `(occasion_date, name)`.
  - Pass `occasion` and `years` to the serializer through a dict in the context keyed by `member_id`.
  - The head-of-family name comes from `family.head_member()`. Cache it per family within the request to avoid N+1 queries.
- [ ] **Step 4: Run** the class and then the full suite `venv/Scripts/python manage.py test`. Expect all to PASS: 143 plus the new tests.

### Task 3: Members page

**Files:**
- Modify: `frontend/src/api.ts`:
  - `export type DirectoryMember` (the fields above);
  - `listMembers(params: {search?: string; celebration?: 'birthday'|'anniversary'; week_start?: string}) => Promise<DirectoryMember[]>`.
- Create: `frontend/src/pages/MembersPage.tsx`
- Modify: `frontend/src/App.tsx` (route `members`)
- Modify: `frontend/src/layouts/AppLayout.tsx`:
  - nav item `{ key: '/members', icon: 'badge', label: 'Members', section: 'Church' }`, placed after "Families & Members";
  - `selected` handles `/members`.

**Interfaces:** consumes Task 2's endpoint.

- [ ] **Step 1: Implement `MembersPage`.** Follow `ReceiptListPage`'s header, filter bar and table styling.
  - Filter bar:
    - name search (debounced);
    - a `Select` "Show": All members / Birthdays / Wedding anniversaries;
    - a `DatePicker picker="week"`, shown only for the two celebration filters. Its value is the Monday (dayjs with `isoWeek`); send `week_start` as `YYYY-MM-DD`.
  - Count line:
    - "N members", or
    - "N birthdays · 17–23 Nov 2026" / "N wedding anniversaries · 17–23 Nov 2026".
  - Columns:
    - Name, Relationship, Family (`membership_number ?? 'Pending'` · head name, linking to `/families/:id`), then
    - for All: DOB and Wedding date (`DD MMM YYYY` or —);
    - for celebrations: "Day" (`ddd, D MMM` of `occasion_date`) and "Turns {years}" or "{ordinal(years)} anniversary".
  - Empty state: "No birthdays recorded for 17–23 Nov" (or anniversaries).
- [ ] **Step 2: Run** `npx tsc -b` and `npm run build` and expect no errors.

### Task 4: Bigger photo with preview

**Files:** Modify `frontend/src/pages/FamilyDetailPage.tsx` (`MemberRow`, the avatar block, lines ~28–53).

- [ ] **Step 1:** Change the tile to 84 × 84, `flex: '0 0 84px'`, `borderRadius: 20`, and initials `fontSize: 20`.
  - When a photo exists, render Ant Design `<Image src width={84} height={84} style={{objectFit:'cover'}} preview={{ mask: 'View' }} onError=… />` in place of the `<img>`.
  - No other styles change.
- [ ] **Step 2: Run** `npx tsc -b` and expect a PASS.

### Task 5: Membership card

**Files:**
- Modify: `frontend/src/pages/MembershipCardPage.tsx`, the card body only. Keep the loading, error and no-number states and the toolbar.
- Modify: `frontend/src/index.css` (append a `.membership-card` block and an `@media print` rule with `@page` size). Scope these to the card page with `body:has(.membership-card)` so receipt printing is unaffected.

**Interfaces:** consumes `api.listCategories()` (existing; check the exact name in `api.ts`).

- [ ] **Step 1: Implement the card.** A 175 mm × 105 mm box with a 5 mm padding.
  - **Header row:**
    - logo with "Christ the King Church" / "MEMBERSHIP CARD";
    - Family (head name), Membership No. (monospace) and "Year: ________";
    - QR at about 24 mm square on the right, generated as today.
  - **Grid:** a `<table>` with `table-layout: fixed`.
    - A first column of about 34 mm for category names, at 7.5 pt.
    - 12 month columns (Jan–Dec, short names) sharing the rest.
    - 7 category rows of about 6.5 mm.
    - A final "Treasurer's signature" row of about 9 mm.
    - Borders are a 0.3 mm navy line; the header row is navy-tinted with gold text, matching the theme.
  - The toolbar button label becomes "Print Card" (unchanged).
- [ ] **Step 2: Run** `npx tsc -b` and `npm run build` and expect a PASS.
- [ ] **Step 3: Browser check** (Playwright with Edge, approved CTKC family). Verify:
  - the card box is about 661 × 397 px;
  - 7 body rows plus a signature row;
  - 12 month headers, January to December;
  - the QR decodes to the membership number;
  - the print-to-PDF page size is 175 × 105 mm.

### Task 6: Full verification and docs
- [ ] Run the backend suite, `tsc` and the build.
- [ ] **Browser walkthrough on the dev servers:**
  - the photo preview opens;
  - the Members filters give the expected names for this week (compare against a DB query);
  - the Members menu item highlights;
  - existing screens unchanged (pixel compare for the dashboard, family list and receipts).
- [ ] **Update** `frontend/README.md` (screens table: `/members`, the card description) and `backend/README.md` (`/api/members`, test count).

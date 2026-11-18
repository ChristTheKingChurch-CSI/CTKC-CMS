# Design: bigger member photos, Members page with birthdays and anniversaries, new membership card

Date: 18 Nov 2026 · Part A, before the move to the church PC

## Why

The church office will use these from day one:
- **Photos:** recognise a member from the photo on their family's page.
- **Birthdays and wedding anniversaries:** see whose fall in a given week, so they can be wished or announced.
- **Membership card:** a physical card each family carries. The treasurer signs it month by month, and the QR code still finds the family at the counter.

The Members page is also the start of a members list that later work (Part B) will need.

## Goals
1. On the family page, a member's photo tile is about twice its current size (42 px → about 84 px), and a click opens the photo full size with zoom.
2. A new **Members** page lists every active member across all families, with:
   - search by name;
   - a filter: All members / Birthdays in a week / Wedding anniversaries in a week;
   - a week picker, defaulting to this week.
3. The **Print Card** page prints the new membership card in place of the QR-only card.

## Non-goals
- Sending wishes (SMS or WhatsApp), reminders, or a calendar export.
- Editing members from the Members page (editing stays in the family form).
- Any change to receipts, or to how membership numbers or approval work.

## Anti-goals (a failure even if it works)
- Changing the look of existing screens beyond the photo tile and the one new menu item.
- Listing deceased, transferred-out or soft-deleted members in the celebrations lists.
- A QR code that no longer scans into the receipt lookup.
- Hard-coding the contribution categories on the card.

## Constraints
- The existing frontend rules hold: Ant Design only, lookups come from the API, and dates are picked with a date picker.
- No new packages: the photo viewer is Ant Design's `Image` preview, and the QR code uses the existing `qrcode` package.
- Batch 1 data has gaps: 223 of 259 active members have a birth date and 123 have a wedding date. Members with no date simply don't appear in that filter.

## Approaches considered

**Birthdays and anniversaries.**
- **A: a new Members page with filters.** Chosen by Nesan: "we would be needing that in the future scope anyways".
- **B: a "This week" panel on the Dashboard.** Rejected: no looking ahead or searching, and it changes the Dashboard.

**Photos.** The only sensible way is a larger tile plus Ant Design's built-in full-screen preview. A tile alone doesn't solve "view the person", and a custom viewer would duplicate what Ant Design provides.

**Card.** The only sensible way is a single side, landscape 17.5 × 10.5 cm.
- Portrait 10.5 cm wide gives about 7 mm per month box, too narrow to sign.
- Nesan asked for the QR on the same card, which rules out a two-sided card.

## Design

### 1. Photos (`FamilyDetailPage.tsx`, `MemberRow`)
- The tile grows to about 84 px; its rounded corners scale to match.
- When a photo exists, it renders with Ant Design `Image` and `preview`, giving full-screen view, zoom and close. Members without a photo keep their initials, with no click action.
- The rest of the member card's layout is unchanged.

### 2. Members page

**Backend: `GET /api/members`** (authenticated, read-only)
- Returns active members only (`Member.objects.active()`), from families that are not soft-deleted, excluding members with a date of death or marked expired.
- Optional parameters:
  - `search` (name, case-insensitive);
  - `celebration=birthday|anniversary`;
  - `week_start=YYYY-MM-DD`, a Monday that defaults to this week's Monday in Asia/Kolkata.
- With `celebration` set, it returns members whose birth date (`dob`) or wedding date (`dow`) falls, by **month and day**, within Monday to Sunday of that week.
  - The week may cross New Year.
  - A 29 February date counts as 28 February in a non-leap year.
- Each row carries:
  - member id, name, relationship name, gender;
  - family id, membership number and head-of-family name;
  - `dob` and `dow`;
  - with a celebration filter, `occasion_date`, the date it falls on in that week, and `years`, the age turning or years married.
- Ordered by `occasion_date` with a celebration filter, otherwise by family then serial number.
- No pagination (about 260 rows, matching the rest of the API).

**Frontend: `MembersPage.tsx` at `/members`**
- A menu item "Members" in the Church section, after "Families & Members".
- Its look matches `ReceiptListPage` / `FamilyListPage`:
  - a header;
  - a filter bar: name search, a "Show" select (All members / Birthdays / Wedding anniversaries) and a week picker (Ant Design `DatePicker picker="week"`, Monday start), shown only for the two celebration filters;
  - a count;
  - a table.
- Table columns: Name, Relationship, Family (membership number and head; links to the family page), then either:
  - date of birth and wedding date (All), or
  - the day it falls on (for example "Wed, 19 Nov") and "Turns 34" or "15th anniversary".
- An empty state reads, for example, "No birthdays recorded for 17–23 Nov".

### 3. Membership card (`MembershipCardPage.tsx`)
- A single side, landscape, **175 mm × 105 mm**, in the existing navy and gold with the church logo.
- **Header:** the logo, "Christ the King Church", "MEMBERSHIP CARD", family (head-of-family name), membership number, and a blank "Year: ______".
- **QR code** at the top right: it encodes the plain membership number, exactly as today, so scanning still fills the receipt lookup.
- **Grid:**
  - a category column, then **January to December**;
  - **7 rows**, one per contribution category, from `/api/contribution-categories` in their stored order;
  - a final row "Treasurer's signature", one box per month.
- **Printing:**
  - `@page { size: 175mm 105mm; margin: 0 }`, and the card is drawn at exact millimetre sizes;
  - on screen it shows at true size with the Back and Print buttons, which don't print.
- The rules stay as now: only approved families (with a membership number) can open it.
- If the grid can't fit legibly, the card may grow beyond 17.5 × 10.5 cm, as Nesan allowed. The builder confirms legibility with a print preview.

## Tests
- **Backend:** tests for `/api/members`:
  - active-only filtering (deceased, transferred out, soft-deleted, expired);
  - search;
  - a birthday and an anniversary within a week;
  - a week crossing New Year;
  - 29 February in a non-leap year;
  - the `years` value;
  - the default week;
  - authentication required.
- **Frontend:** type check and build; a browser check that:
  - the photo preview opens;
  - the Members filters return the expected people for a chosen week;
  - the card prints at 175 × 105 mm with the QR code, 7 rows, 12 month columns and the signature row, and the QR decodes to the membership number.

## Builder's calls
- Exact tile size (about 84 px), font sizes on the card, and column widths.
- Whether the menu icon for Members is `badge` or similar.
- Word choices in empty states.

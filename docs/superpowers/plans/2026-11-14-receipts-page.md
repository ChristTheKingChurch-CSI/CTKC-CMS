# Receipts Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Receipts page where a treasurer can search and filter every receipt and see the count and total of what matches.

**Architecture:** `GET /api/receipts` gains optional filters and a new `GET /api/receipts/summary` adds up the same filtered set. Both share one filter function so the list and the totals can never disagree. The page reuses the Families list's existing CSS classes, so no styling changes.

**Tech Stack:** Django 6.1 + DRF, React 19 + Ant Design, existing test suite (`manage.py test`).

**Spec:** `docs/superpowers/specs/2026-11-14-receipts-page-design.md`

## Global Constraints
- Money is `Decimal`, never float; the summary total is returned as a 2-decimal string.
- No changes to `index.css` or `theme.ts`; reuse existing classes.
- `subscription_amount` is never read for receipts.
- Receipts stay locked: no edit or delete route is added.
- Cancelled receipts are never added into totals.

## Review Focus
- Receipts issued before payment mode, period and snapshots existed (16 on the real DB) still appear, are found by search, and are not hidden by unrelated filters.
- A search term matching two members of one family returns the receipt once, so totals are not double-counted.
- Date filters include both end dates; a month filter matches a range that only touches that month.
- An unparseable filter value returns 400 with a message, not a 500.
- Double-clicking "Confirm & Issue" must not produce two receipts.

---

### Task 1: Filtered list and summary (backend)
**Files:** Create `backend/finance/filters.py`; modify `backend/finance/views.py`; tests in `backend/finance/tests.py`.
**Interfaces:**
- Produces: `filter_receipts(queryset, params) -> QuerySet` (all filters except cancelled), `wants_cancelled(params) -> bool`; `GET /api/receipts/summary` returning `{count: int, total_amount: str, cancelled_not_counted: int}`.
- [ ] Failing tests: each filter alone and combined; inclusive dates; month touching a range; legacy receipt (no period/mode/snapshot) found by name via the live head; one receipt returned once when two members match `q`; archived family still listed; cancelled hidden by default, shown with `include_cancelled=true`; summary total exact for `0.10 + 0.20`, excludes cancelled, matches the filtered list, `0.00` when empty; bad date/number/month gives 400; logged-out list and summary give 401.
- [ ] Run them; confirm they fail for the right reason.
- [ ] Implement `filters.py` (use `Exists` subqueries, not joins, so rows never duplicate) and wire `get_queryset` for the `list` and `summary` actions only.
- [ ] Run the finance tests; all pass.

### Task 2: Double-submit guard and clock edge
**Files:** modify `backend/finance/serializers.py`; tests in `backend/finance/tests.py` (including changing the existing instalment tests so back-to-back receipts differ in amount).
**Interfaces:** Produces: an identical receipt (same family, treasurer, mode, period, remarks, total and line items, not cancelled) created within 10 seconds is rejected with 400 naming the earlier receipt number.
- [ ] Failing tests: identical second submit rejected; allowed after the window (set the first one's `created_at` 11 seconds back); allowed when any field differs; allowed when the first is cancelled; a receipt issued at 00:30 IST gets the new day's date.
- [ ] Implement inside `create()` after locking the family row with `select_for_update`.
- [ ] Run the finance tests; all pass.

### Task 3: Receipts page (frontend)
**Files:** modify `frontend/src/api.ts` (`ReceiptFilters`, `ReceiptSummary`, `listReceipts(filters?)`, `receiptSummary(filters?)`); create `frontend/src/pages/ReceiptListPage.tsx`; modify `App.tsx` (route `/receipts`), `layouts/AppLayout.tsx` (Finance nav item and selected-key rule), `DashboardPage.tsx` ("View all" link; keep cancelled rows by passing `include_cancelled: true`), `ReceiptPrintPage.tsx` (`?print=0` skips auto-print), `ReceiptFlowPage.tsx` (ref guard against re-entry in `handleConfirmIssue`).
- [ ] Page: search box, date range, treasurer (including archived), payment mode, category, month, "Show cancelled" switch; count and total cards; 25-row table with View and Print actions; cancelled rows marked.
- [ ] Verify: `npx tsc -b` and `npx vite build` pass.

### Task 4: Apply and test on the real database
- [ ] Back up the data to JSON, record which family was already edited, then run `manage.py migrate`.
- [ ] Exercise the existing-family edit, new-family registration, receipt issue, reprint, cancel, filters and totals through the API against the real database; add a 1,500-receipt volume check inside a transaction that is rolled back.
- [ ] Record everything created, delete it, confirm the membership number and receipt numbers are free again, and report what changed on the existing family.

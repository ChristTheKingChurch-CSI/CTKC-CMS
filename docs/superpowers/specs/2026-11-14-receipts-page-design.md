# Receipts page: design

Status: awaiting approval. Not committed.

## Intent
A treasurer needs to see every receipt, not just the latest five on the dashboard, and to search and filter them to keep track of what has been collected.

## Goals
- A "Receipts" page listing all receipts, newest first.
- Search and filters that narrow the list.
- A strip above the list showing how many receipts match and their total.
- From any row: view, reprint, and cancel (cancelling an older receipt is currently only possible from its direct link).

## Non-goals
- Download to Excel/CSV and breakdowns by category or mode: deferred to Part B (Reports).
- Editing receipts (they stay locked once issued).
- New visual styling: the page reuses the Families list's table and filter look.

## Approaches considered
1. **Find a receipt only**: search and filters, no totals. Too little for tracking.
2. **Search, filters and a totals strip (chosen).**
3. **Option 2 plus download**: overlaps with Part B, so deferred.

Filtering happens on the server, not in the browser. The backend has a test suite and the frontend does not, so the logic that decides which receipts match and what they add up to can be tested. Totals are summed as exact decimals, never floating point.

## Design
**Backend**
- `GET /api/receipts` keeps returning a plain list, so the dashboard is unaffected, and accepts optional filters:
  - `q`: matches receipt number, membership number, the head's name stored on the receipt, or any current member's name in the family.
  - `date_from`, `date_to`: receipt date, both ends inclusive.
  - `treasurer`, `payment_mode`, `category`.
  - `month`: receipts whose subscription period covers that month.
  - `include_cancelled`: default false.
- `GET /api/receipts/summary` takes the same filters and returns `count`, `total_amount` and `cancelled_not_counted`. Cancelled receipts are never added into the total.
- Receipts of archived families still appear. Receipts issued before payment mode and period were recorded appear too, and are not hidden by those filters.

**Frontend**
- New route `/receipts` and a "Receipts" entry under Finance in the sidebar.
- Table columns: receipt number, date, family and membership number, months covered, amount, payment mode, treasurer, status. Cancelled rows are marked.
- Row actions: View/Print opens the existing receipt page. Cancel is done there.
- The dashboard's "Recent contribution receipts" gets a "View all" link.

## My calls (please check)
- Cancelled receipts are hidden by default and shown with a toggle.
- Opening a receipt from the list does not auto-open the print dialog (a `?print=0` option on the existing page). Today it prints on open.
- Filtering on the server rather than in the browser, as above.
- Page size of 25 rows, with the totals covering all matches, not just the visible page.

## Left to the builder
Exact column widths, filter order, and wording of empty states.

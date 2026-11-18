# CMS Frontend — Christ the King Church

React 19 + TypeScript + Ant Design 5, built with Vite, for Part A (family and member records, contribution receipts). It talks to the Django API in `../backend`.

> **Production:** follow [docs/PROJECT_STATUS_AND_GO_LIVE.md](../docs/PROJECT_STATUS_AND_GO_LIVE.md), Section 4.

## Setup & Run (development)

1. Install Node.js 22 LTS.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server (the backend must be running on `http://localhost:8000`):
   ```bash
   npm run dev
   ```
4. Open [http://localhost:5173](http://localhost:5173) and log in.

## Checks and production build

```bash
npx tsc -b        # type-check
npm run build     # production build into dist/
```

- The API address comes from `VITE_API_BASE` (default `http://localhost:8000/api`, used by `npm run dev`). `npm run build` reads `frontend/.env.production`, which sets `VITE_API_BASE=/api` so the built website and the API share one address behind Caddy.
- There are no automated frontend tests yet.

## Screens

| Route | Purpose |
|-------|---------|
| `/login` | Sign in |
| `/` | Dashboard: counts, quick actions, collections chart, latest five receipts with "View all" |
| `/families` | Searchable family list with approval status |
| `/families/new` | Register a family (master-detail form, up to 10 members) |
| `/families/:id` | Family profile: members (click a photo to view it full size), former (transferred-out) members, documents; archive and restore |
| `/members` | Members list across all families: search by name, birthdays or wedding anniversaries in a chosen week (Monday to Sunday) |
| `/families/:id/edit` | Edit a family with the same form as registering; approval is read-only once given |
| `/families/:id/card` | Printable membership card, 175 × 105 mm landscape: QR code, family and membership number, the contribution categories against January–December, and a treasurer's signature row |
| `/receipts` | Receipts list: search, filters, count and total |
| `/receipts/new` | Collect a contribution: find the family, enter amounts and months, review, issue |
| `/receipts/:id/print` | View, reprint or cancel a receipt (`?print=0` opens it without the print dialog) |
| `/treasurers` | Add, archive and restore treasurers and their signatures |

## Notes

- **Look:** a light theme with navy (`#161b2e`) and gold (`#d4a340`) accents and the Inter and Plus Jakarta Sans fonts (`src/theme.ts`, `src/index.css`), on Ant Design 5.
- **Works without internet:** the fonts (`@fontsource/inter`, `@fontsource/plus-jakarta-sans`) and Material Symbols icons (`material-symbols`) are bundled, imported in `src/main.tsx`. Tailwind is no longer used; only its base reset remains, as `src/styles/tailwind-base.css` (from Tailwind 3.4.17). It is imported **after** `index.css` on purpose, because that is where the old Tailwind CDN script placed it, and moving it would change the layout.
- **React 19:** `src/main.tsx` first imports `@ant-design/v5-patch-for-react-19`. Without it, Ant Design's confirm dialogs and `message` toasts never appear.
- **Lookups** (relationships, document types, contribution categories) come from the API, never hard-coded. Payment modes mirror the backend's fixed list.
- **System fields** (membership number, receipt number, receipt date, totals) are read-only and set by the server.
- **Membership card printing:** the card page sets the paper to 175 × 105 mm only while it is open, and prints a copy placed outside the app layout, so receipt printing is unaffected.
- **One family form** (`FamilyFormPage.tsx`) for registering and editing. New families and newly added members follow the strict rules: address, name, relationship, gender, and a start date or year. Members already on record can be saved with gaps such as a blank gender, and a family whose address was never recorded can stay blank, while migrated data is proof-checked.
- **Unknown history:** baptism and confirmation offer Unknown / Yes / No, and "unknown" stays unknown when saved.
- `src/types.ts` and the `*.bak.mockup` files are unused leftovers from the original mockups.

See `AGENTS.md` for UI rules (a local file, not kept in Git).

# CMS Frontend — Christ the King Church

React + TypeScript + **Ant Design** (or plain JSX/Tailwind) application for Part A (family/member records & contribution receipts).

## Setup & Run

1. Ensure you have Node.js installed.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:5173](http://localhost:5173) in your browser.

## Screens
| Route | Purpose |
|-------|---------|
| `/` | Dashboard — counts, quick actions, recent receipts |
| `/families` | Searchable family list with approval status |
| `/families/new` | Add family master-detail form |
| `/families/:id` | Family profile — members, receipts, documents |
| `/families/:id/edit` | Edit + approval gate (document required) |
| `/receipts/new` | Mobile-friendly QR/code → multi-category receipt |

## Design notes
- Dark, warm charcoal + soft gold (Fraunces + Source Sans 3)
- System fields (membership #, receipt #, totals) use a distinct locked style
- Unknown historical values show a neutral “Unknown” tag — not an error
- Lookups (relationships, categories, document types) live in `src/data/mock.ts` as stand-ins for API fetches

See `AGENTS.md` for UI rules.

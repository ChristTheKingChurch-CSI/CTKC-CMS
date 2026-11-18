# CTKC CMS: Project Status, Go-Live Guide and Ongoing Workflow

Last updated: 2026-11-18 (review fixes made and tested; see Sections 1.7 and 1.8)
Written for: the developer (Nesan) setting up the church desktop, and whoever maintains the system later.
Code reference: branch `feature/receipts-page-and-part-a-hardening` (pushed to GitHub, not yet merged into `main`).

> **Status: the code is ready for the rehearsal on the church PC.** Both critical problems and the high-severity ones from the review are fixed and tested, including a full simulation of the church PC on the laptop with the internet blocked (Section 1.8). One decision is still yours: whether to purge members' personal data from the Git history (H7). Start real use once the rehearsal in step 4.8 passes on the church PC.

## How to use this document
1. **Section 1** tells you where the project stands and what is still open. **Section 1.7** is the production readiness review and what was done about each item; **Section 1.8** is how it was tested.
2. **Section 2** explains how the pieces fit together on the church machine.
3. **Section 3** lists small code changes to make on your laptop *before* go-live.
4. **Section 4** is the step-by-step go-live on the church desktop.
5. **Section 5** covers running it day to day.
6. **Section 6** is the workflow for developing the rest of the project and updating the church machine.
7. **Section 7** is a troubleshooting table, and **Appendix A** is a one-page checklist.

### Assumptions (correct me if any are wrong)
- The church machine is a **Windows 10/11 desktop** that is switched on during office hours and can be left on. (Your laptop is Windows 11; if the church machine runs something else, the ideas hold but the commands change.)
- Other computers on the church network may open the app in a browser; the desktop itself is the server.
- **Every browser using the app has internet access** (see "Known limitations", item 6).
- A church-office person can restart the machine and plug in an external backup drive.

### Actions waiting on you right now
- [x] Branch pushed to GitHub.
- [x] Critical and high-severity fixes made and tested (Sections 1.7 and 1.8).
- [ ] **Review and commit the latest changes**, push, open a pull request and merge into `main`. The church machine should run `main`.
- [ ] **Decide about H7**: whether to remove members' personal data from the Git history on GitHub (Section 1.7).
- [ ] **Copy `backend/data_load_batch1.sql` to the church PC by USB.** It holds members' personal data and is no longer in Git.
- [ ] **Answer** the questions at the end of Section 3 about the church PC.

---

## 1. Where the project stands

### 1.1 Part A against the PRD

| PRD requirement | Status |
|---|---|
| Family and member records: create, edit, soft-delete (archive), restore | Done |
| Approval requires a document; membership number (`CTKC###`) issued only at approval | Done, enforced by the database, the server and the screens |
| Master-detail form: up to 10 members, "Expired" disables a row, date pickers, 10-digit phones | Done |
| Unknown data stays unknown (no guessed dates or sacrament status) | Done |
| Lookups (relationships, document types, contribution categories) fetched from the server | Done (read-only; no screen to edit them yet) |
| Documents: approval, family documents, transfer letters, treasurer signatures, photos | Done (stored on the computer's disk) |
| Batch 1 migrated: 66 families, 259 members | Done, loaded and validated |
| Monthly QR/lookup, multi-category receipt, treasurer signature, printable | Done |
| Treasurer management (add, archive, restore, signature) | Done |
| Parts B (reports), C (certificates), D (website) | Not started, as planned |

### 1.2 What was added or fixed before the review (up to 2026-11-14)

**Receipts**
- Receipt date is set by the server (Indian time) and cannot be typed or sent.
- New fields: **Remarks**, **Payment mode** (it used to be shown but never saved) and a **Subscription period** of whole months, required whenever there is a Monthly Subscription amount.
- Each receipt is labelled **Advance, Current, Arrears**, or a mix such as "Arrears + Current + Advance".
- No auto-filled amounts or months: the treasurer enters both. `subscription_amount` on the family is never used for receipts.
- A month can be paid in any number of instalments. An identical receipt submitted within 10 seconds is refused (double-click protection).
- **Locked once issued:** there is no edit or delete. A wrong receipt is **cancelled with a reason**; its number and record stay, it is marked CANCELLED on reprints, and it is left out of totals.
- Each receipt stores its own copy of the head's name, address and treasurer details, so a reprint never changes later.
- Receipts for archived or unapproved families, or by archived treasurers, are refused. Creation is all-or-nothing.
- **New Receipts page** (`/receipts`): search by family, membership number, receipt number or any member's name; filters for dates, months covered, treasurer, payment mode, category and cancelled; count and total of what matches. Download to Excel/CSV is left for Part B.

**Families and members**
- Fixed a crash when removing a member from the middle of a family and saving.
- "Date of Worship" is now **Date of Wedding** (column and all 123 values unchanged). Mislabelled occupation fields now read "Occupation".
- **Transferred-out members** (status and clearance document both recorded) leave counts and lists and appear under "Former members" on the family page. A family cannot be left without a Head of the Family.
- **Batch 1 families stay editable** even with blank gender or blank address. Brand-new families remain strict.
- The server now refuses, with a message, approval without a document, names containing digits, and phone numbers that are not 10 digits.

**Quality:** 115 automated backend tests (there were none), the frontend type-checks and builds, and the migrations and flows were exercised end to end against the real database. Test records were removed afterwards.

### 1.3 What is in your laptop database right now
- 66 families, 259 members, 123 wedding dates, 1 admin login. All migrations are applied, including the two that create the lookup lists.
- **No receipts and no treasurers.** Add a treasurer (with signature) before issuing a receipt.
- One deliberate leftover from testing: **CTKC003** has Google Maps link `https://maps.google.com/?q=CTKC003-test-edit`. Clear it on the family's Edit page.
- Next membership number is **CTKC067**; next receipt number is **RCT-00001**.
- The laptop now has a development-only `backend/.env` that switches debug on. It is ignored by Git and must never be copied to the church PC.

### 1.4 Open data items (need the physical registers)
From the PRD: 12 families (Sl.No 74–85) with no family codes, 3 members with no relationship (Rajasekaran, Juana, Solomon PaulPandian), about 13 heads with no match in the Membership Starting Year sheet, and the anomalies for Jansi Thayalan, Lazer.B and Ebenezer Paul.
Found while testing: **all 259 members have no gender**; **six families have a blank address** (CTKC002, 004, 042, 052, 053, 063); **no family has a subscription amount** recorded. All 66 families point to a **placeholder approval document** that does not exist (`/documents/approvals/batch1_committee_approval.pdf`); fix this during go-live (step 4.8).

### 1.5 Known limitations
1. A transfer-out cannot be undone on screen once saved; it needs a database fix (M6).
2. The receipt form does not show what has already been paid for a month.
3. There is one admin login; no separate roles for treasurer, office staff or committee (M1).
4. Uploaded files (signatures, approval documents) can be opened by anyone who has the exact web address; the names are long random strings, but there is no login check on files (M4).
5. No camera QR scanning: the treasurer types the membership number or uses a USB scanner that types.
6. The dashboard and Receipts page fetch all matching rows at once. Tested at about 1,500 receipts (0.5 s); worth revisiting past roughly 10,000.
7. Files uploaded and then abandoned stay on disk, and the "Upload Document" button on the family page uploads a file and then discards it (M5).
8. The frontend has no automated tests in the repository. The browser test used for this release is described in 1.8.
9. Printing has been checked in the browser only, not on the church's printer.
10. Leftovers that can be removed: the two `.bak.mockup` files, `backend/check_django.py`, `backend/scratch_ddl.py` and `frontend/src/types.ts`.

### 1.6 Deviations from the PRD's tech stack
The PRD names MinIO/S3 storage, Docker Compose and a VPS. The system as built uses **local disk storage** for uploads, a **native PostgreSQL install**, and will be hosted on a **church desktop**. The backend README documents how to move to S3 later.

### 1.7 Production readiness review (2026-11-18)

The review found the system **not ready for real use**: two problems would have blocked or quietly corrupted proof-checking, and several settings were unsafe for a live system. All of them except part of H7 are now fixed and tested. A further high-severity problem (H8) was found during testing and fixed.

How the severities are used:
- **Critical:** blocks the intended real-world use, or silently corrupts data.
- **High:** likely to cause a security exposure, unrecoverable data loss, or a failure nobody can see.
- **Medium:** fix soon after go-live.

**Critical and high**

| # | Severity | Problem found | What was done | Status |
|---|---|---|---|---|
| C1 | Critical | The Edit family screen could not change phone, WhatsApp, email, preferred contact, Date of Wedding, Date of Death, Expired status, or transfer reason and reference. | Registering and editing now use **one form**, `frontend/src/pages/FamilyFormPage.tsx`; the old edit form is gone, and with it the switched-off type checking. | Fixed, tested |
| C2 | Critical | The Edit screen showed "unknown" baptism or confirmation as "No", and could never set it back to unknown. | The shared form has Unknown / Yes / No. | Fixed, tested |
| H1 | High | Unticking "Approved" un-approved a family and erased its approval-document link. | Approval is read-only on the form once given ("Approved · CTKC0xx"); the server refuses un-approval through a save. The document can be replaced but not removed. | Fixed, tested |
| H2 | High | A missing or mistyped `.env` turned on debug pages and used a secret key from the repository; the database login was hard-coded. | Debug is off unless switched on; the server **refuses to start** without `DJANGO_SECRET_KEY` when debug is off; the database login comes from `DB_*` settings. New optional settings: `CTKC_ENV_FILE`, `CTKC_MEDIA_ROOT`, `CTKC_LOG_DIR`. | Fixed, tested |
| H3 | High | `seed_admin` used the published password `ctkc-admin` when none was given. | With debug off it refuses to run without a password, and refuses `ctkc-admin`. | Fixed, tested |
| H4 | High | Re-running the Batch 1 loader deleted every family, member and receipt. | The loader refuses if the database holds any families, members or receipts, and needs `--i-understand-this-deletes-everything`. | Fixed, tested |
| H5 | High | With debug off, errors were recorded nowhere. | Errors go to `django-errors.log` (in `CTKC_LOG_DIR`, rotating, 5 files of 5 MB) and to the server's console. | Fixed, tested |
| H6 | High | A script from `cdn.tailwindcss.com` ran in the page while the login token sat in browser storage; fonts and icons needed internet. | The script is removed. The app used no Tailwind classes, only Tailwind's base reset, which is now a local file (`frontend/src/styles/tailwind-base.css`, from Tailwind 3.4.17) loaded in the same position. Fonts (Inter, Plus Jakarta Sans) and Material Symbols icons are bundled from npm. The app now works with no internet, and the screens are pixel-identical to before. | Fixed, tested |
| H7 | High | Personal data of all 259 members was committed to Git: `backend/data_load_batch1.sql`, `output.txt`, `load_results.txt`. | The files are no longer tracked and are in `.gitignore`; they stay on the laptop. **They are still in the history already on GitHub.** | Partly fixed: removing them from the history means rewriting it with `git filter-repo` and force-pushing, which affects everyone with a copy, so it waits for your decision. Keep the repository private meanwhile. |
| H8 | High (found in testing) | On React 19, Ant Design 5's pop-ups never appeared: confirm dialogs and the success and error messages in 21 places, including the message a treasurer sees when a receipt is refused. | Added Ant Design's official compatibility package, `@ant-design/v5-patch-for-react-19`. | Fixed, tested |

Also tightened on the server, to match the screens: every member needs a name and relationship, and a **new** member (on a new family, or added to an existing one) needs a gender. Members already on record may keep a blank gender, and a family whose address was never recorded may keep it blank. New families still need an address.

**Medium: still open, for after go-live**

| # | Problem | Recommended fix |
|---|---|---|
| M1 | Families and members do not record who created or changed them, and everyone shares one login. | Fill `created_by` and `updated_by` from the logged-in user; give each person their own login. |
| M2 | The lookup lists cannot be edited without database access. | Register them in Django admin, or add a small settings page. |
| M3 | There is no limit on login attempts. | Add DRF throttling to `/api/auth/login`. |
| M4 | Uploaded files open without logging in. | Serve files through an endpoint that checks the login. |
| M5 | The family page's "Upload Document" button uploads the file and then discards it. | Make it save the document, or remove it. |
| M6 | A transfer-out cannot be undone on screen. | Allow restoring a former member. |
| M7 | Tab does not add the next member row (PRD 6.1), and the frontend has no automated tests in the repository. | Add the shortcut; bring the browser test into the repository. |

### 1.8 How the fixes were tested (2026-11-18)
- **Automated backend tests: 143, all passing** (115 before). New ones cover the start-up settings (each run in a fresh process), the admin-password rule, the lookup lists, approval staying permanent, and new-versus-existing member rules.
- **Added afterwards (18 Nov 2026):** bigger member photos with a full-size view, a Members page (birthdays and wedding anniversaries by week), and the new 175 × 105 mm membership card with QR code and monthly signing grid. 17 more backend tests (160 in total) and 26 browser checks, all passing. Design: `docs/superpowers/specs/2026-11-18-photos-celebrations-card-design.md`.
- **Church PC simulation on the laptop**, following Section 4 step by step on a separate database (`cms_churchsim`, owned by its own user), with a settings file that has debug off, under **Waitress behind Caddy** serving the built website:
  - the server refused to start without a secret key;
  - `migrate` created the 14 relationship types, 6 document types and 7 categories by itself;
  - `seed_admin` refused no password and the default one;
  - the loader refused without the flag, loaded 66 families and 259 members with 0 errors with it, and refused to run again;
  - the approval-document fix updated 66 families;
  - from outside: the site and deep links loaded, data needed a login, an unknown host name got 400, no debug pages, files opened through Caddy.
- **Browser test with Microsoft Edge and the internet blocked: 50 of 50 checks passed.** It logged in through the login page, then:
  - checked that fonts and icons load offline;
  - corrected a phone number and a wedding date on CTKC002 (blank address, no genders) and set Baptised back to Unknown, with nothing else changing;
  - saved CTKC010 unchanged without any drift;
  - showed that a new member needs a gender and that removing one asks first;
  - showed that registration enforces the strict rules;
  - approved a new family, which got CTKC067;
  - added a treasurer with a signature;
  - issued a receipt with a double-click: one receipt was issued, dated today, labelled "Current + Advance", with no amounts auto-filled;
  - found it on the Receipts page and cancelled it, after which it was left out of the totals.
- **Look unchanged:** screenshots before and after were compared pixel by pixel. Login, dashboard, families, register, receipts, new receipt, treasurers and membership card differ by 0 to 7 pixels out of about 1.3 million. Edit family differs on purpose.
- **Not covered by these tests** (do them on the church PC): its hardware and Windows setup, access from other computers, start-up after a reboot, the printer, and backups and restore.

---

## 2. How it will run on the church machine

```
 Any browser on the church network
            |  http://<church-pc-address>/
            v
   Caddy web server  (port 80)
     |-- /api/*    ---> Waitress (Python server, 127.0.0.1:8000) ---> Django app ---> PostgreSQL (127.0.0.1:5432)
     |-- /media/*  ---> files in  C:\CTKC\app\backend\media
     |-- everything else ---> the built website in  C:\CTKC\app\frontend\dist
```

Folder layout:

```
C:\CTKC\
  app\             the project (a git clone)
    backend\       Django, venv\, media\ (uploaded files), .env (secrets, never committed)
    frontend\      React; dist\ is the built website
  caddy\           caddy.exe and Caddyfile
  scripts\         start_backend.bat, start_caddy.bat, backup.ps1, update.ps1
  logs\            backend.log, caddy.log
D:\CTKC-Backups\   database dumps and a copy of media (a different drive or an external drive)
```

Two key rules:
- **Code moves from the laptop to the church PC. Data never moves back.** Once real edits start on the church PC, its database is the only true copy.
- **Secrets live only in `backend\.env`** on each machine.

---

## 3. Before go-live: code preparation (done 2026-11-18)

These changes were needed because the project was built as a prototype. They are now in the code; this table is the record.

| # | Change | Where |
|---|---|---|
| 3.1 | Database login, debug, secret key, upload folder and log folder read from the settings file | `backend/cms_backend/settings.py`; keys listed in `backend/.env.example` |
| 3.2 | Lookup lists created by migrations | `backend/membership/migrations/0004_seed_lookups.py`, `backend/finance/migrations/0003_seed_categories.py` |
| 3.3 | Batch 1 loader refuses to run over existing data, and needs a confirmation flag | `backend/load_and_validate_batch1.py` |
| 3.4 | Pinned Python packages, including Waitress | `backend/requirements.txt` |
| 3.5 | Built website calls the API on its own address | `frontend/.env.production` (`VITE_API_BASE=/api`) |
| 3.6 | One family form for register and edit; approval permanent once given | `frontend/src/pages/FamilyFormPage.tsx`, `backend/membership/serializers.py` |
| 3.7 | Safe defaults; `seed_admin` refuses missing or default passwords | `settings.py`, `backend/accounts/management/commands/seed_admin.py` |
| 3.8 | Error log file | `settings.py` (`LOGGING`) |
| 3.9 | No internet needed: Tailwind script removed, fonts and icons bundled | `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/styles/tailwind-base.css` |
| 3.10 | `.env.example` and `frontend/.env.production` kept in Git; logs and personal-data files ignored | `.gitignore` |
| 3.11 | Ant Design pop-ups work on React 19 | `frontend/src/main.tsx` |

**Questions to settle before go-live**
1. Is the church PC Windows? Who should have a login to GitHub on that PC?
2. Will staff open the app from other computers, and should the PC keep a fixed address (a router reservation)?
3. Internet is no longer needed by the app itself. It is still needed on the church PC to install software and to pull updates from GitHub.

---

## 4. Go-live on the church desktop

Do these in order. Budget half a day for the first time, plus a separate rehearsal.

### 4.1 Prepare the machine
1. Install all Windows updates. In *Settings → System → Power*, set sleep to **Never** while plugged in.
2. Give the PC a **fixed address**: in the router's admin page, reserve an IP address for this PC (example used below: `192.168.1.50`). Note the PC's name too.
3. Create `C:\CTKC`, with the folders `scripts` and `logs`. Create the backup folder (`D:\CTKC-Backups` on a second drive if there is one).
4. Create a separate Windows user for administration if possible, and write down the passwords in a safe place.

### 4.2 Install the software
| Software | Version | Notes |
|---|---|---|
| PostgreSQL | **17** (EnterpriseDB installer) | Keep port 5432. Set a strong password for `postgres` and note it. Let it install as a service (starts with Windows). |
| Python | **3.13** (64-bit) | Tick "Add python.exe to PATH". |
| Node.js | **22 LTS** | Only needed to build the website. |
| Git for Windows | latest | |
| Caddy | latest Windows amd64 build | Download `caddy.exe` into `C:\CTKC\caddy\`. |

Add `C:\Program Files\PostgreSQL\17\bin` to the Windows `PATH` so `psql` and `pg_dump` work. (On your laptop they were not on the PATH either.) Open a **new** terminal afterwards and check: `psql --version`, `python --version`, `node -v`, `git --version`.

### 4.3 Create the database and its own user
Open a terminal and run `psql -U postgres -h localhost`, then:

```sql
CREATE USER ctkc WITH PASSWORD 'choose-a-long-password';
CREATE DATABASE cms OWNER ctkc;
\q
```

### 4.4 Get the code
```
cd C:\CTKC
git clone https://github.com/ChristTheKingChurch-CSI/CTKC-CMS.git app
cd app
git checkout main
```
The repository is private, so Git will ask you to sign in; use an account that has access (a read-only access token is enough on this PC). Confirm Section 3's changes are on `main` (look for `backend\requirements.txt`).

Then copy **`data_load_batch1.sql`** from the laptop (`D:\CTKC-CMS\backend\`) into `C:\CTKC\app\backend\` with a USB drive. It holds members' personal data and is deliberately not in Git (H7). Delete it from the USB drive afterwards.

### 4.5 Set up the backend
```
cd C:\CTKC\app\backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```
Copy `backend\.env.example` to `backend\.env` and fill it in (plain text, one `KEY=VALUE` per line):

```
DJANGO_SECRET_KEY=<a long random string, 50+ characters>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.50,<the-pc-name>
DB_NAME=cms
DB_USER=ctkc
DB_PASSWORD=<the password from 4.3>
DB_HOST=localhost
DB_PORT=5432
CTKC_LOG_DIR=C:\CTKC\logs
CTKC_ADMIN_USER=admin
CTKC_ADMIN_PASSWORD=<a strong password you choose>
```
- With `DJANGO_DEBUG=false` the server **refuses to start** if `DJANGO_SECRET_KEY` is missing, and says so. That is deliberate.
- Generate the secret key with: `python -c "import secrets; print(secrets.token_urlsafe(60))"`.
- `DJANGO_ALLOWED_HOSTS` must contain **every address people will type** in the browser. If one is missing, that address shows a "Bad Request (400)" page.
- Never commit this file (it is already in `.gitignore`).

Then, with the venv still active:
```
python manage.py migrate
python manage.py seed_admin
python manage.py test        (optional: runs on a throwaway database; needs the ctkc user to be allowed to create databases, so skip if it complains)
```
`seed_admin` creates the login `admin` with the password from `.env`. It refuses to run if no password is given, or if it is the published development password `ctkc-admin`. Errors from the app are written to `C:\CTKC\logs\django-errors.log`.

### 4.6 Build the website
```
cd C:\CTKC\app\frontend
npm ci
npm run build
```
This creates `frontend\dist`. If the build fails, do not continue; copy the error and fix it on the laptop first.

### 4.7 Start the services by hand to test
Create `C:\CTKC\caddy\Caddyfile`:

```
{
    auto_https off
    admin off
}

:80 {
    encode gzip

    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }

    handle /media/* {
        root * C:/CTKC/app/backend
        file_server
    }

    handle {
        root * C:/CTKC/app/frontend/dist
        try_files {path} /index.html
        file_server
    }
}
```

Open two terminals:
- Terminal 1: `cd C:\CTKC\app\backend` then `venv\Scripts\activate` then `waitress-serve --listen=127.0.0.1:8000 cms_backend.wsgi:application`
- Terminal 2: `C:\CTKC\caddy\caddy.exe run --config C:\CTKC\caddy\Caddyfile`

On the church PC open `http://localhost/` and log in as `admin`. Expected at this stage: the login page works, the dashboard shows zeros, and the Families list is empty. Then try `http://192.168.1.50/` from another computer. If another computer cannot connect, see 4.9.

### 4.8 Rehearsal first, real load second

**Do a dress rehearsal on an empty database before loading the real data.** Receipts and membership numbers are permanent, so test records on the live database cannot be cleanly removed afterwards (this is why I had to do a careful clean-up after testing).

1. With the empty `cms` database: add a treasurer with a signature (Treasurers page), register a test family with an approval document, issue and print a receipt, cancel it, and open the Receipts page. Then edit the family and change a phone number, a wedding date, a death date and a Baptised value back to Unknown, and confirm each one saved. This is your acceptance test. Look at the printed receipt on the church printer.
2. Throw the rehearsal away: stop the services, then in `psql -U postgres -h localhost`:
   ```sql
   DROP DATABASE cms;
   CREATE DATABASE cms OWNER ctkc;
   ```
   Delete everything inside `C:\CTKC\app\backend\media` (keep the folder itself), then run `python manage.py migrate` and `python manage.py seed_admin` again. The database must be empty for the next step: the loader refuses to run over existing families, members or receipts.
3. **Load Batch 1** (one time only, never again):
   ```
   cd C:\CTKC\app\backend
   venv\Scripts\activate
   python load_and_validate_batch1.py --i-understand-this-deletes-everything
   ```
   Without the flag it explains itself and stops. Read the end of the output. It must say **66 families, 259 members, 0 SQL load errors, 0 validation issues**.
4. **Fix the approval document.** Scan the signed blanket approval and save it as `C:\CTKC\app\backend\media\approvals\batch1_committee_approval.pdf`. Then in `psql -U ctkc -h localhost cms`:
   ```sql
   UPDATE families
   SET approval_document_url = '/media/approvals/batch1_committee_approval.pdf'
   WHERE approval_document_url = '/documents/approvals/batch1_committee_approval.pdf';
   ```
   It should say `UPDATE 66`. Open any family and click the approval document to confirm it opens.
5. Log in and add the **real treasurers** with their real signature images (a clear, transparent or white-background PNG/JPG).
6. Take the **baseline backup** (see 4.10) and name it clearly, for example `BASELINE_batch1_loaded_untouched.dump`. Keep it forever; it is your record of the original data before proof-checking.

### 4.9 Make it start automatically, and let other computers in
1. Create `C:\CTKC\scripts\start_backend.bat`:
   ```
   @echo off
   cd /d C:\CTKC\app\backend
   call venv\Scripts\activate
   waitress-serve --listen=127.0.0.1:8000 cms_backend.wsgi:application >> C:\CTKC\logs\backend.log 2>&1
   ```
2. Create `C:\CTKC\scripts\start_caddy.bat`:
   ```
   @echo off
   C:\CTKC\caddy\caddy.exe run --config C:\CTKC\caddy\Caddyfile >> C:\CTKC\logs\caddy.log 2>&1
   ```
3. In an **Administrator** PowerShell:
   ```powershell
   schtasks /Create /TN "CTKC Backend" /SC ONSTART /RU SYSTEM /RL HIGHEST /TR "C:\CTKC\scripts\start_backend.bat"
   schtasks /Create /TN "CTKC Caddy"   /SC ONSTART /RU SYSTEM /RL HIGHEST /TR "C:\CTKC\scripts\start_caddy.bat"
   New-NetFirewallRule -DisplayName "CTKC CMS web" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow
   ```
4. Restart the PC and check that `http://192.168.1.50/` opens **without anybody logging in to Windows**. (PostgreSQL starts by itself as a Windows service.)
5. If a service crashes and stays down, a tool such as NSSM can run the same commands as proper Windows services that restart on failure. Mention this if you see it happen.

### 4.10 Backups: set these up before anyone enters data
Create `C:\CTKC\scripts\backup.ps1`:

```powershell
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$dest  = 'D:\CTKC-Backups'
$env:PGPASSWORD = '<the ctkc database password>'
New-Item -ItemType Directory -Force $dest | Out-Null
& 'C:\Program Files\PostgreSQL\17\bin\pg_dump.exe' -h localhost -U ctkc -F c -f "$dest\cms_$stamp.dump" cms
robocopy 'C:\CTKC\app\backend\media' "$dest\media" /E /NFL /NDL /NJH /NJS
# keep the newest 30 dumps (the file named BASELINE_* is never touched)
Get-ChildItem "$dest\cms_*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -Skip 30 | Remove-Item
```
Schedule it nightly, and run it once by hand to prove it works:
```powershell
schtasks /Create /TN "CTKC Backup" /SC DAILY /ST 21:00 /RU SYSTEM /TR "powershell -ExecutionPolicy Bypass -File C:\CTKC\scripts\backup.ps1"
```
- The script file contains the password, so only administrators should be able to read it.
- Backing up to a second drive on the same PC does not protect against theft, fire or a dead PC. **Once a week, copy `D:\CTKC-Backups` to an external drive that is kept somewhere else** (or an online drive).
- **Uploaded files are not in the database dump.** They are in the `media` folder, which the script copies. A database backup without the media folder loses every signature and approval document.
- **Test a restore** once, and every few months: create an empty database named `cms_restore_test`, run `pg_restore -h localhost -U ctkc -d cms_restore_test D:\CTKC-Backups\cms_<date>.dump`, check the family count, then drop it.

### 4.11 Hand over and begin proof-checking
Do a last check of Appendix A. Then proof-checking can begin, using the normal Edit family screen.

Rules for the proof-checking period:
- Edit only on the church PC. **Never** copy a database from the laptop over the church one, and never run the Batch 1 loader again.
- Fill in genders, addresses and the open items from 1.4 as the registers are checked.
- Clear the CTKC003 Google Maps test value if it came along from the laptop (it does not, if you loaded fresh data as above).
- Take a backup before any big editing session.

---

## 5. Running it day to day

| Task | How |
|---|---|
| Open the system | Any browser on the network: `http://<church-pc-address>/` (bookmark it). |
| Is it running? | Open the address. If the page does not load, check on the PC: Task Manager → Details for `waitress-serve.exe`/`python.exe` and `caddy.exe`. Restart the PC if unsure. |
| Logs | `C:\CTKC\logs\django-errors.log` (application errors), `backend.log` and `caddy.log`. |
| Add or retire a treasurer | Treasurers page. Archiving keeps their old receipts. |
| Issue a receipt | Receipts → New Receipt. Receipts cannot be edited; use Cancel Receipt (with a reason) and issue a new one. |
| Reset the admin password | In the backend folder with the venv active: `python manage.py seed_admin --reset-password --password "<new>"`. |
| Add another login | The app currently has one login. Ask for roles to be built (Section 1.5, item 4). |
| Changing the PC | Install as in Section 4, then restore the latest dump and the `media` folder (see 6.5). |

---

## 6. Future workflow: building the rest of the project and updating the church PC

### 6.1 Two environments, one direction of flow

| | Laptop (development) | Church PC (live) |
|---|---|---|
| Purpose | Build and test new things | Real church records |
| Database | `cms` with test data (can be thrown away) | `cms` with real data (precious) |
| Code | Feature branches | `main` only, at a tagged release |
| Settings | `backend\.env` with debug on | `backend\.env` with debug off |

- **Code flows** laptop → GitHub → church PC.
- **Data never flows** laptop → church PC. It may flow church PC → laptop as a *copy for testing* (6.4).

### 6.2 Day-to-day development on the laptop
1. Start from an up-to-date `main`: `git checkout main`, `git pull`.
2. Make a branch: `git checkout -b feature/<short-name>` (for example `feature/part-b-reports`).
3. Design before you build: write what you want and why (as was done in `docs/superpowers/specs/` and `plans/`).
4. Write tests first for anything that handles money, approval or membership numbers, then the code. Run all tests: `python manage.py test` (backend) and `npx tsc -b` and `npm run build` (frontend). Both must pass.
5. Changing the database: change the model, then `python manage.py makemigrations`, read the generated file, and keep `backend/schema.sql` in sync (as `backend/AGENTS.md` requires).
6. Commit in small steps with clear messages, push the branch, open a **pull request**, review it (read the diff yourself), then merge into `main`.
7. Add a line to a `CHANGELOG` (or the release notes) saying what changed and whether there is a migration.

### 6.3 Rules for database changes (they are the main risk)
- **Never edit a migration that has already been applied anywhere.** Add a new one.
- **Make new columns optional or give them a default**, so existing real rows stay valid.
- Put any new lookup rows (for example a new payment category) in a **data migration**, so the church PC gets them when it updates.
- **Test every new migration on a copy of the real church data** before releasing (6.4). It is the only way to know it works on the real rows.
- Keep one logical change per migration, and keep deletion of columns for a later release after you are sure nothing uses them.

### 6.4 Testing against a copy of the real data
1. On the church PC take a dump: `pg_dump -h localhost -U ctkc -F c -f C:\temp\church_copy.dump cms`.
2. Move it to the laptop on an encrypted USB drive. **This file contains real names, phone numbers and addresses.** Do not email it, put it in GitHub, or leave it on shared drives; delete it when finished.
3. On the laptop create a separate database (for example `cms_church_copy`), restore it, and point the laptop at it for the test by setting `DB_NAME=cms_church_copy` in the laptop's `.env`.
4. Run `python manage.py migrate` and try the new feature against the real rows. Switch `DB_NAME` back to `cms` afterwards.

### 6.5 Releasing an update to the church PC
Choose a quiet time (not during collection hours). Tag the release on the laptop (`git tag v1.1` and `git push --tags`) so you can name exactly what is running.

On the church PC, in an Administrator PowerShell:
1. **Back up first**: `C:\CTKC\scripts\backup.ps1`. Confirm the new files appear in `D:\CTKC-Backups`.
2. Stop the services: `schtasks /End /TN "CTKC Backend"` and `schtasks /End /TN "CTKC Caddy"` (if that does not stop them, end `waitress-serve`/`python.exe` and `caddy.exe` in Task Manager).
3. Get the code:
   ```
   cd C:\CTKC\app
   git fetch --tags
   git checkout main
   git pull
   ```
4. Update the backend:
   ```
   cd backend
   venv\Scripts\activate
   pip install -r requirements.txt
   python manage.py migrate
   ```
5. Rebuild the website:
   ```
   cd ..\frontend
   npm ci
   npm run build
   ```
6. Start the services: `schtasks /Run /TN "CTKC Backend"` and `schtasks /Run /TN "CTKC Caddy"`.
7. **Smoke test** (about five minutes, using no permanent records): log in, open a family, open the Receipts page and check the totals look right, open an old receipt and print preview it. Do not issue test receipts on the live system.

**If it goes wrong:** stop the services, `git checkout <previous tag>`, restore the pre-update database dump into a fresh database (`DROP DATABASE cms; CREATE DATABASE cms OWNER ctkc;` then `pg_restore -h localhost -U ctkc -d cms <dump>`), restore the `media` folder from the backup, start the services. This is why the backup comes first.

### 6.5a Rehearsing a release on the laptop (recommended for big changes)
This is how the 2026-11-18 fixes were tested. It needs no second computer.
1. Create a separate database owned by its own user (as in 4.3, with other names such as `cms_rehearsal`).
2. Write a settings file outside the project with `DJANGO_DEBUG=false`, a secret key, the `DB_*` values for that database, and `CTKC_MEDIA_ROOT` / `CTKC_LOG_DIR` pointing at a scratch folder.
3. Point every command at it with the `CTKC_ENV_FILE` environment variable, then run `migrate`, `seed_admin`, the loader (or restore a copy of the church data, 6.4), and start Waitress on another port.
4. Run Caddy with a copy of the Caddyfile on another port (for example `:8088`, with `/api/*` sent to your Waitress port), and `npm run build` the website.
5. Use the app in a browser as the church would. Delete the database and the scratch folder afterwards.

### 6.6 Keeping the two machines honest
- Never edit code directly on the church PC. If something has to be fixed urgently, fix it on a `hotfix/<name>` branch on the laptop, test, merge, tag, and update as above.
- Only `.env` differs between machines, and it is never committed.
- Keep PostgreSQL on the same major version (17) on both machines. The `docker-compose.yml` in the repository says 16 and is not used; update or delete it.
- After each release, note the tag that is live on the church PC (a text file or the changelog).

### 6.7 The remaining parts of the project
- **Part B (Reports):** read-only queries over what exists, so usually no new tables. First candidates: the Excel/CSV download of the Receipts page, collection totals by category and mode, active-member lists, and a list of families with no subscription payment for a month. A "months paid" display on the receipt form belongs here too.
- **Part C (Certificates and letters):** a template-and-merge feature. The receipt print is the model to extend. It may need a templates table (so a migration; follow 6.3).
- **Part D (Website):** independent of the Part A database. Keep it as a separate project and folder; do not host it on the church PC unless you decide to.
- **Platform hardening to schedule at some point:** bundle fonts and styles so the app works offline, user roles, file access that needs login, orphan-file clean-up, and frontend tests.

---

## 7. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| The backend will not start: "DJANGO_SECRET_KEY must be set" | `backend\.env` is missing, misnamed, or has no secret key while debug is off. Fix the file (4.5). |
| `seed_admin` refuses | Give a password with `--password` or `CTKC_ADMIN_PASSWORD`, and not `ctkc-admin`. |
| The Batch 1 loader refuses | It only runs once, on an empty database, with `--i-understand-this-deletes-everything`. If the database already has real data, that is the loader protecting it. |
| Something fails on screen | Read `C:\CTKC\logs\django-errors.log`; the latest error is at the bottom. |
| "Bad Request (400)" page | The address typed in the browser is not in `DJANGO_ALLOWED_HOSTS`. Add it to `.env` and restart the backend. |
| Page loads but icons show as words, forms look unstyled | The website was built from old code. Pull the latest `main` and run `npm run build` again (fonts and icons are bundled since 2026-11-18). |
| Login works on the PC but not from another computer | Firewall rule missing (4.9), or the other computer used a different address from the one in `.env`. |
| Photos, signatures or approval documents do not show | Check Caddy is running and the file exists under `backend\media\...`. The `/media/` block in the Caddyfile must point at `C:/CTKC/app/backend`. |
| "Could not reach the API" on the dashboard | The backend is not running. Start `CTKC Backend` and read `backend.log`. |
| A page works when clicked, but refreshing it gives "not found" | The Caddyfile's last block (`try_files {path} /index.html`) is missing or `dist` was not built. |
| Receipt form says no treasurers | None exist, or all are archived. Add one on the Treasurers page. |
| "Already issued" message when issuing | An identical receipt went through in the last 10 seconds. Check the Receipts page before trying again. |
| `migrate` fails on the church PC | Stop. Do not edit the database by hand. Restore the pre-update backup (6.5), reproduce on a copy of the data on the laptop (6.4), and fix the migration there. |
| After a restart nothing runs | Check the two scheduled tasks exist and are set to run at startup, and look at the logs. |
| Port 80 already used | Another program (IIS, Skype) holds it. Close it, or change `:80` in the Caddyfile (and the firewall rule and the address people type). |

---

## Appendix A: go-live checklist

**On the laptop**
- [x] Branch pushed
- [ ] Pull request merged into `main`
- [x] Critical and high items in Section 1.7 fixed and tested (C1, C2, H1–H6, H8)
- [ ] H7 decided (Git history purge or not)
- [x] Section 3 changes made and tested
- [ ] Latest changes committed and merged into `main`
- [ ] 160 backend tests pass; `npx tsc -b` and `npm run build` pass (they did on 2026-11-18)
- [ ] `data_load_batch1.sql`, scanned blanket approval document and real treasurer signature images on a USB drive
- [ ] Decided about fixed address and network access

**On the church PC**
- [ ] Windows updated, sleep off, fixed address reserved
- [ ] PostgreSQL 17, Python 3.13, Node 22, Git, Caddy installed; `psql`/`pg_dump` on PATH
- [ ] Database `cms` and user `ctkc` created
- [ ] Code cloned and on `main`; `data_load_batch1.sql` copied in; venv created; requirements installed
- [ ] `backend\.env` written from `.env.example` (strong secret key, `DJANGO_DEBUG=false`, every address in `DJANGO_ALLOWED_HOSTS`, database login, `CTKC_LOG_DIR`)
- [ ] `migrate` and `seed_admin` run; website built
- [ ] Rehearsal on empty database passed (including a printout on the real printer)
- [ ] Rehearsal database dropped and recreated; media emptied
- [ ] Batch 1 loaded: 66 families, 259 members, 0 errors
- [ ] Approval document placed; `UPDATE 66` run; document opens
- [ ] Real treasurers added with signatures
- [ ] Services start on reboot with nobody logged in; reachable from another computer
- [ ] Nightly backup scheduled and run once by hand; weekly off-site copy arranged; a restore tested
- [ ] `BASELINE_batch1_loaded_untouched.dump` saved and copied off the PC
- [ ] Admin password is not the default; the login is written down safely
- [ ] This document is saved on the church PC and a printed or offline copy exists

## Appendix B: where things are

| What | Where |
|---|---|
| Requirements | `PRD.md` (not in git; keep a copy), `backend/AGENTS.md`, `frontend/AGENTS.md` |
| Database design | `backend/schema.sql` (kept in step with the Django models) |
| Business rules for developers | `backend/AGENTS.md` |
| Upload and storage notes | `backend/README.md` |
| Receipts page design and plan | `docs/superpowers/specs/` and `docs/superpowers/plans/` |
| Batch 1 loader | `backend/load_and_validate_batch1.py` and `backend/data_load_batch1.sql` |
| Backups | `D:\CTKC-Backups` on the church PC, plus the off-site copy |

# CMS Backend — Christ the King Church

Django 6.1 + Django REST Framework API on PostgreSQL 17 for Part A (family and member records, receipts). Server time zone is `Asia/Kolkata`.

> **Production:** do not deploy from this README. Follow [docs/PROJECT_STATUS_AND_GO_LIVE.md](../docs/PROJECT_STATUS_AND_GO_LIVE.md), Section 4. Section 1.7 there records the production-readiness review and its fixes.

## Setup & Run (development)

1. **Settings file:** copy `backend/.env.example` to `backend/.env`. On a development laptop set at least `DJANGO_DEBUG=true` and `DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1`. Real environment variables override the file, and `CTKC_ENV_FILE` can point at a settings file kept elsewhere.

   | Key | Meaning | Default |
   |---|---|---|
   | `DJANGO_DEBUG` | Debug pages and the development fallbacks | **off** |
   | `DJANGO_SECRET_KEY` | Signing key. **Required when debug is off**: the server refuses to start without it | development key when debug is on |
   | `DJANGO_ALLOWED_HOSTS` | Addresses people type in the browser, comma-separated | none |
   | `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | PostgreSQL login | `cms`, `postgres`, `postgres`, `localhost`, `5432` |
   | `CTKC_MEDIA_ROOT` | Folder for uploaded files | `backend/media` |
   | `CTKC_LOG_DIR` | Folder for `django-errors.log` | `backend/logs` |
   | `CTKC_ADMIN_USER`, `CTKC_ADMIN_PASSWORD`, `CTKC_ADMIN_EMAIL` | Login created by `seed_admin` | `admin`, none, none |
2. **Virtual Environment:**
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. **Install Dependencies** (pinned versions, including Waitress for production):
   ```bash
   pip install -r requirements.txt
   ```
4. **Database Setup (PostgreSQL 17):**
   Install PostgreSQL natively and keep it on port `5432`, then create the database: `CREATE DATABASE cms;`.
   *Note: `docker-compose.yml` names PostgreSQL 16 and is not used.*

   Create tables with **migrations only**. They also create the lookup lists (relationship types, document types, contribution categories). `schema.sql` is the reference description of the schema, kept in step with the models. Do not load it into a database that Django migrations will manage, because the two would conflict.
5. **Run Migrations and create the login:**
   ```bash
   python manage.py migrate
   python manage.py seed_admin --password "<choose one>"
   ```
   With debug off, `seed_admin` refuses to run without a password (from `--password` or `CTKC_ADMIN_PASSWORD`) and refuses the published development password `ctkc-admin`. With debug on it falls back to `ctkc-admin`, for laptops only.
6. **Start Development Server** (development only; production uses Waitress behind Caddy, see the go-live guide):
   ```bash
   python manage.py runserver
   ```

## Tests

```bash
python manage.py test
```
160 tests across `accounts`, `cms_backend` (start-up settings, each checked in a fresh process), `membership` and `finance`. They run on a throwaway test database, so the database user needs permission to create databases. One finance test deliberately makes a save fail, so an "Internal Server Error ... boom" line in the output is expected.

## Errors and logs

With debug off, application errors are written to `django-errors.log` in `CTKC_LOG_DIR` (rotating, 5 files of 5 MB) and to the console the server was started from.

## Uploads & File Storage

### Current local-storage flow

Uploaded files are **not stored inside PostgreSQL**. The file bytes live on the backend machine's filesystem; PostgreSQL stores a path that points to the file. The current settings use PostgreSQL for application data and Django's default local `FileSystemStorage` for uploads:

- `MEDIA_ROOT` is `backend/media/` and `MEDIA_URL` is `/media/`.
- The frontend `FileUpload` component sends the file and a folder name as multipart form data to the authenticated `POST /api/uploads` endpoint.
- The endpoint accepts the `approvals`, `documents`, `photos`, `transfers`, and `signatures` folders; allows PDF, JPG/JPEG, PNG, and WebP files; and enforces the configured 10 MB size limit.
- Django generates a UUID filename and saves the bytes through `default_storage` under `backend/media/<folder>/<uuid>.<ext>`.
- The endpoint responds with a path such as `/media/photos/7f...a2.jpg`. The frontend holds that path until the owning family/member/document/treasurer record is saved.
- The owning record stores the path as text in PostgreSQL: for example, `families.approval_document_url`, `members.photo_url` or transfer-document fields, `family_documents.file_url`, and `treasurers.signature_url`. No file bytes or PostgreSQL large objects are involved.
- When displaying a file, the frontend resolves the stored path against the API origin. In development, Django serves media paths when `DEBUG` is enabled. Production must serve `MEDIA_ROOT` through the web server or use an object-storage delivery strategy; Django's debug media helper is not a production media server.

Uploads happen before the family or member save request, so cancelling a form or replacing/removing a file only removes or changes the database reference; it does not currently delete the old file from disk. Plan for orphan-file cleanup and backups of `backend/media/` as well as PostgreSQL backups.

### Future migration to S3-compatible object storage

The existing upload endpoint already writes via Django's `default_storage`, which provides a useful storage abstraction. A migration can keep the browser upload flow and database columns, but the storage configuration, path contract, and file-delivery behavior must be changed deliberately.

1. **Configure a storage backend.** Add and pin `django-storages` with its S3 dependency, configure Django's `STORAGES` default backend for S3-compatible storage, and supply the bucket, region/endpoint, and credentials through environment variables or a workload identity/IAM role. The same approach can target MinIO or another S3-compatible service. Do not commit access keys. Keep the bucket private by default and configure encryption, retention/versioning, and least-privilege access.
2. **Keep database values provider-neutral.** Store an object key such as `photos/7f...a2.jpg`, not a permanent S3 URL or an expiring presigned URL. Existing rows currently contain `/media/<key>`; keep a compatibility resolver for those values during rollout, then normalize them to object keys with a controlled data migration if desired. The existing varchar columns can hold keys, so a model/schema change is normally unnecessary.
3. **Choose private-file delivery.** The current frontend `fileUrl` helper assumes a `/media/...` path on the API origin and cannot make a private S3 object accessible by itself. For a private bucket, add an authenticated API endpoint or serializer field that resolves a stored key to a short-lived presigned URL (or streams the file through the API). Generate the URL at read time; never persist it. Public object URLs are an alternative only if the documents and photos are intentionally public.
4. **Copy existing objects.** Copy `backend/media/<folder>/<filename>` to the matching bucket key, preserving the relative folder/name. Verify file counts, sizes/checksums, and that every database reference resolves before switching reads. Keep a backup of both PostgreSQL and the local media directory until the cutover is accepted; retain a rollback path.
5. **Cut over and verify.** Deploy storage configuration and the updated URL resolver together. Test authenticated uploads, family approval documents, family attachments, member photos, transfer records, and treasurer signatures. Confirm that expired presigned links can be regenerated and that removing a database reference does not unintentionally delete an object still needed elsewhere.

For a later scale-up, direct-to-bucket browser uploads can avoid routing large file bodies through Django, but require a separate authenticated presigned-upload workflow, strict key/size/type constraints, and a finalize step before the owning record stores the object key. The current server-mediated `POST /api/uploads` flow is simpler and should remain until that additional complexity is needed.

## Utilities
- `load_and_validate_batch1.py` & `data_load_batch1.sql`: one-time load and validation of the Batch 1 legacy data.
  - The loader empties the families and members tables with `TRUNCATE ... CASCADE`, which would also delete every receipt. So it **refuses to run** if the database holds any families, members or receipts, and needs an explicit flag: `python load_and_validate_batch1.py --i-understand-this-deletes-everything`.
  - `data_load_batch1.sql` contains members' personal data, so it is **not in Git** (see `.gitignore`). Keep it on the development laptop and copy it to the church PC by USB when loading. `output.txt` and `load_results.txt` (old loader logs with personal data) are also kept out of Git.
- `check_django.py` and `scratch_ddl.py` are old scratch scripts and can be removed.

## Structure
- `membership/`: families, members, relationship types, document types, family documents; approval and membership numbers; transfer-out (former members).
  - `GET /api/members`: active members across all families (`?search=`), or with `?celebration=birthday|anniversary&week_start=YYYY-MM-DD` those whose birth or wedding date falls in that Monday-to-Sunday week (29 February counts as 28 February in other years). The week maths is in `celebrations.py`.
- `finance/`: contribution categories, treasurers, receipts and line items. Receipts are locked once issued, can only be cancelled with a reason, and keep a copy of the payer and treasurer details. `filters.py` holds the search and filters shared by `GET /api/receipts` and `GET /api/receipts/summary`.
- `accounts/`: login, logout and current-user endpoints (DRF token authentication), plus the `seed_admin` command.
- `cms_backend/uploads.py`: `POST /api/uploads` for documents, photos and signatures.

See `AGENTS.md` for schema conventions and business rules before making model changes.

# CMS Backend — Christ the King Church

Django + DRF API and PostgreSQL/SQLite backend for Part A (membership records, receipts).

## Setup & Run

1. **Environment Variables:** Copy `.env.example` to `.env` and fill in necessary database credentials if you are using PostgreSQL.
2. **Virtual Environment:**
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. **Install Dependencies:**
   ```bash
   pip install -r requirements.txt
   # (If requirements.txt is missing, ensure standard Django and DRF packages are installed)
   ```
4. **Database Setup (PostgreSQL):**
   Ensure PostgreSQL is installed and running natively on your machine on port `5432`. (The current environment connects directly to this native local instance).
   *Note: `docker-compose.yml` is provided as an alternative documented dev layout, but is not currently used.*

   To load the initial schema (if required, instead of Django migrations):
   ```bash
   psql -h localhost -U postgres -d cms -f schema.sql
   ```
5. **Run Migrations:**
   ```bash
   python manage.py migrate
   ```
6. **Start Development Server:**
   ```bash
   python manage.py runserver
   ```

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
- `load_and_validate_batch1.py` & `data_load_batch1.sql`: Scripts used for initial data migration, validation, and database population from legacy data.

## Structure
- `membership/` — Core apps: families, members, relationship types, documents.
- `finance/` — Handling receipts and contribution categories.
- `accounts/` — User management and authentication.

See `AGENTS.md` for schema conventions and business rules before making model changes.

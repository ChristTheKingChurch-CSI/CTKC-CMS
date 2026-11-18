-- Christ the King Church — CMS Part A
-- Full database schema (PostgreSQL)
-- Run this against a fresh database to stand up Part A.

-- ============ Lookup tables ============

CREATE TABLE relationship_types (
    relationship_id   SERIAL PRIMARY KEY,
    name              VARCHAR(30) NOT NULL UNIQUE
);

INSERT INTO relationship_types (name) VALUES
('Head of the Family'), ('Husband'), ('Wife'), ('Son'), ('Daughter'),
('Son-in-law'), ('Daughter-in-law'), ('Grandson'), ('Granddaughter'),
('Father'), ('Mother'), ('Brother'), ('Sister'), ('Guardian');

CREATE TABLE document_types (
    document_type_id  SERIAL PRIMARY KEY,
    name               VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO document_types (name) VALUES
('Membership Certificate'), ('Baptism Certificate'), ('Confirmation Certificate'),
('Transfer Certificate'), ('General Letter'), ('Other');

CREATE TABLE contribution_categories (
    category_id  SERIAL PRIMARY KEY,
    name         VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO contribution_categories (name) VALUES
('Monthly Subscription'), ('Building Fund'), ('Thanks Offering'), ('Poor Fund'),
('Death Relief Fund'), ('H/F Auction Due'), ('Special Offerings');

CREATE TABLE treasurers (
    treasurer_id    SERIAL PRIMARY KEY,
    name            VARCHAR(50) NOT NULL,
    signature_url   VARCHAR(255),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============ Core tables ============

CREATE TABLE families (
    family_id           SERIAL PRIMARY KEY,
    membership_number    VARCHAR(10) UNIQUE,
    address              VARCHAR(500) NOT NULL,
    google_maps_link      VARCHAR(500),
    subscription_amount   DECIMAL(10,2),
    any_other_info         TEXT,
    is_approved             BOOLEAN NOT NULL DEFAULT FALSE,
    approval_document_url   VARCHAR(255),
    is_active                BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted                BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at                 TIMESTAMP,
    deleted_by                  VARCHAR(50),
    created_at                   TIMESTAMP NOT NULL DEFAULT now(),
    updated_at                    TIMESTAMP NOT NULL DEFAULT now(),
    created_by                     VARCHAR(50),
    updated_by                      VARCHAR(50),

    CHECK (NOT is_approved OR approval_document_url IS NOT NULL)
);

CREATE TABLE members (
    member_id              SERIAL PRIMARY KEY,
    family_id              INTEGER NOT NULL REFERENCES families(family_id),
    sl_no                   SMALLINT NOT NULL CHECK (sl_no BETWEEN 1 AND 10),
    name                    VARCHAR(50) NOT NULL CHECK (name ~ '^[A-Za-z. ]+$'),
    relationship_id         INTEGER NOT NULL REFERENCES relationship_types(relationship_id),
    gender                  VARCHAR(10) CHECK (gender IN ('Male','Female','Other')),
    dob                     DATE,
    dow                     DATE,
    occupation              VARCHAR(50),
    baptism_place           VARCHAR(50),
    baptism_date            DATE,
    is_baptised             BOOLEAN,
    confirmation_place      VARCHAR(50),
    confirmation_date       DATE,
    is_confirmed            BOOLEAN,
    membership_type         VARCHAR(10) NOT NULL DEFAULT 'Regular'
                               CHECK (membership_type IN ('Regular','Guest')),
    membership_start_date   DATE,
    membership_start_year   SMALLINT,
    membership_end_date     DATE,
    is_expired               BOOLEAN NOT NULL DEFAULT FALSE,
    dod                       DATE,
    photo_url                  VARCHAR(255),
    transfer_status              VARCHAR(20) NOT NULL DEFAULT 'None'
                                    CHECK (transfer_status IN ('None','Transferred In','Transferred Out')),
    transfer_church_name          VARCHAR(100),
    transfer_date                  DATE,
    transfer_reason                 VARCHAR(200),
    transfer_reference_no            VARCHAR(30),
    transfer_in_document_url          VARCHAR(255),
    transfer_out_document_url          VARCHAR(255),
    phone_number                        VARCHAR(10) CHECK (phone_number ~ '^[0-9]{10}$'),
    whatsapp_number                      VARCHAR(10) CHECK (whatsapp_number ~ '^[0-9]{10}$'),
    email                                  VARCHAR(100),
    primary_contact_type                    VARCHAR(10) CHECK (primary_contact_type IN ('Phone','WhatsApp')),
    is_deleted                                BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at                                  TIMESTAMP,
    deleted_by                                   VARCHAR(50),
    created_at                                    TIMESTAMP NOT NULL DEFAULT now(),
    updated_at                                     TIMESTAMP NOT NULL DEFAULT now(),
    created_by                                      VARCHAR(50),
    updated_by                                       VARCHAR(50),

    CHECK (transfer_status = 'None'
           OR (transfer_church_name IS NOT NULL AND transfer_date IS NOT NULL)),
    CHECK ((NOT is_expired AND transfer_status <> 'Transferred Out')
           OR membership_end_date IS NOT NULL),
    CHECK (primary_contact_type IS DISTINCT FROM 'WhatsApp' OR whatsapp_number IS NOT NULL),
    CHECK (membership_start_date IS NOT NULL OR membership_start_year IS NOT NULL)
);

CREATE TABLE family_documents (
    document_id       SERIAL PRIMARY KEY,
    family_id         INTEGER NOT NULL REFERENCES families(family_id),
    document_type_id  INTEGER NOT NULL REFERENCES document_types(document_type_id),
    file_url           VARCHAR(255) NOT NULL,
    issued_date          DATE,
    description            VARCHAR(200),
    uploaded_at             TIMESTAMP NOT NULL DEFAULT now(),
    uploaded_by              VARCHAR(50),
    is_deleted                BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at                 TIMESTAMP,
    deleted_by                  VARCHAR(50)
);

CREATE TABLE receipts (
    receipt_id       SERIAL PRIMARY KEY,
    receipt_number   VARCHAR(20) NOT NULL UNIQUE,
    family_id        INTEGER NOT NULL REFERENCES families(family_id),
    treasurer_id     INTEGER NOT NULL REFERENCES treasurers(treasurer_id),
    receipt_date      DATE NOT NULL,
    total_amount       DECIMAL(10,2) NOT NULL,
    payment_mode        VARCHAR(20),
    remarks              VARCHAR(200),
    period_from           DATE,
    period_to              DATE,
    -- Copied at issue so a reprint never changes when the family or treasurer does.
    head_of_family_name     VARCHAR(50),
    address                  VARCHAR(500),
    treasurer_name            VARCHAR(50),
    signature_url              VARCHAR(255),
    is_cancelled                BOOLEAN NOT NULL DEFAULT FALSE,
    cancelled_at                 TIMESTAMP,
    cancelled_by                  VARCHAR(50),
    cancellation_reason            VARCHAR(200),
    created_at            TIMESTAMP NOT NULL DEFAULT now(),
    created_by             VARCHAR(50),

    CONSTRAINT chk_receipt_period CHECK ((period_from IS NULL AND period_to IS NULL) OR period_from <= period_to),
    CONSTRAINT chk_receipt_cancel_reason CHECK (NOT is_cancelled OR cancellation_reason IS NOT NULL)
);

CREATE TABLE receipt_line_items (
    line_item_id  SERIAL PRIMARY KEY,
    receipt_id    INTEGER NOT NULL REFERENCES receipts(receipt_id) ON DELETE CASCADE,
    category_id   INTEGER NOT NULL REFERENCES contribution_categories(category_id),
    amount        DECIMAL(10,2) NOT NULL CHECK (amount >= 0)
);

-- ============ Indexes for common lookups ============
-- Removed and transferred-out members keep their row but give up the slot.
CREATE UNIQUE INDEX unique_family_sl_no ON members(family_id, sl_no)
    WHERE NOT is_deleted
      AND (transfer_status <> 'Transferred Out' OR transfer_out_document_url IS NULL);
CREATE INDEX idx_members_family_id ON members(family_id);
CREATE INDEX idx_family_documents_family_id ON family_documents(family_id);
CREATE INDEX idx_receipts_family_id ON receipts(family_id);
CREATE INDEX idx_receipt_line_items_receipt_id ON receipt_line_items(receipt_id);

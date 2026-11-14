// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { DocumentType, RelationshipType } from '../api';
import { FileUpload } from '../components/FileUpload';

type FamilyDocumentDraft = {
  draftKey: number;
  document_id?: number;
  document_type_id: number | null;
  file_url: string;
  issued_date: string;
  description: string;
};

export function FamilyFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const familyId = id ? Number(id) : null;

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    address: '',
    google_maps_link: '',
    subscription_amount: '',
  });
  const [members, setMembers] = useState<Record<number, any>>({});
  const [documents, setDocuments] = useState<FamilyDocumentDraft[]>([]);
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [relationshipTypes, setRelationshipTypes] = useState<RelationshipType[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const nextDocumentKey = useRef(1);
  const [approveActive, setApproveActive] = useState(false);
  const [approvalDoc, setApprovalDoc] = useState<string | null>(null);
  const [existingFamily, setExistingFamily] = useState<any | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!familyId) return;
    let active = true;
    setLoading(true);
    api.getFamily(familyId)
      .then((fam) => {
        if (!active) return;
        setExistingFamily(fam);
        setForm({
          address: fam.address || '',
          google_maps_link: fam.google_maps_link || '',
          subscription_amount: fam.subscription_amount != null ? String(fam.subscription_amount) : '',
        });
        setApproveActive(Boolean(fam.is_approved));
        setApprovalDoc(fam.approval_document_url || null);
        const familyDocuments = (fam.documents || []).map((document, index) => ({
          draftKey: index + 1,
          document_id: document.document_id,
          document_type_id: document.document_type_id,
          file_url: document.file_url,
          issued_date: document.issued_date || '',
          description: document.description || '',
        }));
        setDocuments(familyDocuments);
        nextDocumentKey.current = familyDocuments.length + 1;
        if (fam.members && fam.members.length > 0) {
          const rec: Record<number, any> = {};
          fam.members.forEach((m: any, idx: number) => {
            const sl = m.sl_no || idx + 1;
            rec[sl] = { ...m, sl_no: sl };
          });
          setMembers(rec);
        }
      })
      .catch((err) => {
        if (active) setSaveError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [familyId]);

  useEffect(() => {
    let active = true;
    Promise.all([api.relationshipTypes(), api.documentTypes()])
      .then(([relationships, types]) => {
        if (!active) return;
        setRelationshipTypes(relationships);
        setDocumentTypes(types);
      })
      .catch((err) => {
        if (active) setSaveError(err instanceof Error ? err.message : String(err));
      });
    return () => { active = false; };
  }, []);

  function ensureRow() {
    if (Object.keys(members).length >= 10) return false;
    let sl = 1;
    while (members[sl] && sl <= 10) sl += 1;
    if (sl > 10) return false;
    const headRelationship = relationshipTypes.find((item) => item.name.toLowerCase() === 'head of the family');
    setMembers((current) => ({
      ...current,
      [sl]: {
        sl_no: sl,
        name: '',
        relationship_id: headRelationship?.relationship_id ?? '',
        gender: '',
        dob: null,
        dow: null,
        membership_type: 'Regular',
        membership_start_date: null,
        membership_start_year: '',
      },
    }));
    return true;
  }
  function addRow() { return ensureRow(); }

  function removeRow(sl: number) {
    const copy = { ...members };
    delete copy[sl];
    setMembers(copy);
  }

  function updateMember(sl: number, field: string, value: any) {
    setMembers((prev) => ({ ...prev, [sl]: { ...prev[sl], [field]: value } }));
  }

  function updateMemberPhoto(sl: number, path: string | null) {
    updateMember(sl, 'photo_url', path);
  }

  function updateTransferIn(sl: number, path: string | null) {
    updateMember(sl, 'transfer_in_document_url', path);
  }

  function updateTransferOut(sl: number, path: string | null) {
    updateMember(sl, 'transfer_out_document_url', path);
  }

  function addDocument() {
    setDocuments((current) => [...current, {
      draftKey: nextDocumentKey.current++,
      document_type_id: null,
      file_url: '',
      issued_date: '',
      description: '',
    }]);
  }

  function updateDocument(draftKey: number, patch: Partial<FamilyDocumentDraft>) {
    setDocuments((current) => current.map((document) =>
      document.draftKey === draftKey ? { ...document, ...patch } : document,
    ));
  }

  function documentsPayload(includeIds: boolean) {
    return documents.map((document) => ({
      ...(includeIds && document.document_id ? { document_id: document.document_id } : {}),
      document_type_id: Number(document.document_type_id),
      file_url: document.file_url,
      issued_date: document.issued_date || null,
      description: document.description.trim() || null,
    }));
  }

  function validateDocuments() {
    if (documents.some((document) => !document.document_type_id || !document.file_url)) {
      setSaveError('Choose a document type and upload a file for each family document, or remove the incomplete row.');
      return false;
    }
    if (uploadingCount > 0) {
      setSaveError('Wait for document uploads to finish before saving.');
      return false;
    }
    return true;
  }

  function validateBeforeSave() {
    const memberRows = Object.values(members);
    // Migrated records may have gaps and stay editable while they are proof-checked:
    // only a missing address that was recorded before, or a brand-new member, is held back.
    if (!form.address.trim() && !(existingFamily && !existingFamily.address?.trim())) {
      setSaveError('Family address is required.');
      return false;
    }
    if (memberRows.length === 0 || memberRows.some((member) => !String(member.name || '').trim() || !member.relationship_id)) {
      setSaveError('Each family member needs a name and relationship.');
      return false;
    }
    if (memberRows.some((member) => !member.member_id && !member.gender)) {
      setSaveError('Each new family member needs a gender.');
      return false;
    }
    if (memberRows.some((member) => !member.membership_start_date && !member.membership_start_year)) {
      setSaveError('Each family member needs a membership start date or start year.');
      return false;
    }
    if (memberRows.some((member) => member.is_expired && !member.membership_end_date)) {
      setSaveError('Expired members need a membership end date.');
      return false;
    }
    if (memberRows.some((member) => member.transfer_status && member.transfer_status !== 'None' && (!member.transfer_church_name || !member.transfer_date))) {
      setSaveError('Transferred members need a church name and transfer date.');
      return false;
    }
    if (memberRows.some((member) => member.transfer_status === 'Transferred Out' && !member.membership_end_date)) {
      setSaveError('Transferred-out members need a membership end date.');
      return false;
    }
    if (approveActive && !approvalDoc) {
      setSaveError('Upload an approval document before enabling membership card approval.');
      return false;
    }
    if (!validateDocuments()) return false;
    if (uploadingCount > 0) {
      setSaveError('Wait for file uploads to finish before saving.');
      return false;
    }
    return true;
  }

  function toggleTransferStatus(sl: number) {
    const current = members[sl]?.transfer_status || 'None';
    const next = current === 'None' ? 'Transferred In' : current === 'Transferred In' ? 'Transferred Out' : 'None';
    updateMember(sl, 'transfer_status', next);
  }

  async function handleApprovalUpload(file: File) {
    const result = await api.uploadFile(file, 'approvals');
    setApprovalDoc(result.path);
    setApproveActive(true);
  }

  async function handlePhotoUpload(sl: number, file: File) {
    const result = await api.uploadFile(file, 'photos');
    updateMemberPhoto(sl, result.path);
  }

  async function handleTransferInUpload(sl: number, file: File) {
    const result = await api.uploadFile(file, 'transfers');
    updateTransferIn(sl, result.path);
  }

  async function handleTransferOutUpload(sl: number, file: File) {
    const result = await api.uploadFile(file, 'transfers');
    updateTransferOut(sl, result.path);
  }

  async function handleSave() {
    setSaveError(null);
    if (!validateBeforeSave()) return;
    setLoading(true);
    try {
      const payload: CreateFamilyPayload = {
        address: form.address.trim(),
        google_maps_link: form.google_maps_link.trim() || null,
        subscription_amount: form.subscription_amount ? Number(form.subscription_amount) : null,
        is_approved: approveActive,
        approval_document_url: approveActive ? approvalDoc : null,
        documents: documentsPayload(false),
        members: Object.values(members).map((m) => ({
          sl_no: m.sl_no,
          name: (m.name || '').trim(),
          relationship_id: Number(m.relationship_id),
          gender: m.gender,
          dob: m.dob || null,
          dow: m.dow || null,
          occupation: (m.occupation || '').trim() || null,
          baptism_place: (m.baptism_place || '').trim() || null,
          baptism_date: m.baptism_date || null,
          is_baptised: m.is_baptised ?? null,
          confirmation_place: (m.confirmation_place || '').trim() || null,
          confirmation_date: m.confirmation_date || null,
          is_confirmed: m.is_confirmed ?? null,
          membership_type: m.membership_type || 'Regular',
          membership_start_date: m.membership_start_date || null,
          membership_start_year: m.membership_start_year || null,
          membership_end_date: m.membership_end_date || null,
          is_expired: !!m.is_expired,
          dod: m.dod || null,
          phone_number: (m.phone_number || '').trim() || null,
          whatsapp_number: (m.whatsapp_number || '').trim() || null,
          email: (m.email || '').trim() || null,
          primary_contact_type: m.primary_contact_type || null,
          transfer_status: m.transfer_status || 'None',
          transfer_church_name: (m.transfer_church_name || '').trim() || null,
          transfer_date: m.transfer_date || null,
          transfer_reason: (m.transfer_reason || '').trim() || null,
          transfer_reference_no: (m.transfer_reference_no || '').trim() || null,
          photo_url: m.photo_url || null,
          transfer_in_document_url: m.transfer_in_document_url || null,
          transfer_out_document_url: m.transfer_out_document_url || null,
        })),
      };
      await api.createFamily(payload);
      navigate('/families');
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExistingSave() {
    if (!existingFamily) return;
    setSaveError(null);
    if (!validateBeforeSave()) return;
    setLoading(true);
    try {
      await api.updateFamily(existingFamily.family_id, {
        address: form.address.trim(),
        google_maps_link: form.google_maps_link.trim() || null,
        subscription_amount: form.subscription_amount ? Number(form.subscription_amount) : null,
        is_approved: approveActive,
        approval_document_url: approveActive ? approvalDoc : null,
        documents: documentsPayload(true),
        members: Object.values(members).map((m) => ({
          member_id: m.member_id,
          sl_no: m.sl_no,
          name: (m.name || '').trim(),
          relationship_id: Number(m.relationship_id),
          gender: m.gender,
          dob: m.dob || null,
          dow: m.dow || null,
          occupation: (m.occupation || '').trim() || null,
          baptism_place: (m.baptism_place || '').trim() || null,
          baptism_date: m.baptism_date || null,
          is_baptised: m.is_baptised ?? null,
          confirmation_place: (m.confirmation_place || '').trim() || null,
          confirmation_date: m.confirmation_date || null,
          is_confirmed: m.is_confirmed ?? null,
          membership_type: m.membership_type || 'Regular',
          membership_start_date: m.membership_start_date || null,
          membership_start_year: m.membership_start_year || null,
          membership_end_date: m.membership_end_date || null,
          is_expired: !!m.is_expired,
          dod: m.dod || null,
          phone_number: (m.phone_number || '').trim() || null,
          whatsapp_number: (m.whatsapp_number || '').trim() || null,
          email: (m.email || '').trim() || null,
          primary_contact_type: m.primary_contact_type || null,
          transfer_status: m.transfer_status || 'None',
          transfer_church_name: (m.transfer_church_name || '').trim() || null,
          transfer_date: m.transfer_date || null,
          transfer_reason: (m.transfer_reason || '').trim() || null,
          transfer_reference_no: (m.transfer_reference_no || '').trim() || null,
          photo_url: m.photo_url || null,
          transfer_in_document_url: m.transfer_in_document_url || null,
          transfer_out_document_url: m.transfer_out_document_url || null,
        })),
      });
      navigate(`/families/${existingFamily.family_id}`);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  if (saveError) {
    return (
      <div className="max-w-3xl mx-auto mt-10 p-6 bg-error-bg rounded-2xl border border-error-container text-error">
        <h2 className="text-title-md mb-2">Could not save</h2>
        <p className="text-body-md">{saveError}</p>
        <button className="btn-secondary mt-4" onClick={() => setSaveError(null)}>Dismiss</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto mt-8 p-6 bg-surface-card rounded-2xl border border-surface-container-high shadow-md">
      <h1 className="text-headline-lg mb-1">{existingFamily ? 'Edit Family' : 'Register New Family'}</h1>
      <p className="text-body-md text-on-surface-variant mb-6">
        Fill in the address, approval document, and up to ten members.
      </p>

      {saveError && (
        <div className="mb-6 p-4 bg-error-bg rounded-xl border border-error-container text-error text-body-md">
          {saveError}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Address</label>
          <input
            className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            placeholder="Full address of the family"
            maxLength={500}
          />
        </div>

        <div>
          <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
            Google Maps Link
            <span className="text-label-sm ml-2">(optional)</span>
          </label>
          <input
            className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
            value={form.google_maps_link || ''}
            onChange={(e) => setForm((f) => ({ ...f, google_maps_link: e.target.value }))}
            placeholder="https://maps.app.goo.gl/..."
          />
        </div>

        <div>
          <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Monthly Subscription (₹)</label>
          <input
            type="number"
            className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
            value={form.subscription_amount || ''}
            onChange={(e) => setForm((f) => ({ ...f, subscription_amount: e.target.value }))}
            placeholder="0"
            min="0"
            step="0.01"
          />
        </div>

        <div className="md:col-span-2">
          <div className="flex items-center justify-between py-3 border-b border-surface-container-high">
            <span className="text-title-sm text-title-sm text-primary font-bold">Approval</span>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={approveActive}
                onChange={(e) => setApproveActive(e.target.checked)}
                className="w-4 h-4 rounded border-border accent-primary"
              />
              <span className="text-label-sm text-label-sm text-on-surface-variant">Approved for membership card</span>
            </label>
          </div>

          {approveActive && (
            <div className="mt-3">
              <FileUpload
                value={approvalDoc}
                onChange={setApprovalDoc}
                onBusyChange={(busy) => setUploadingCount((count) => Math.max(0, count + (busy ? 1 : -1)))}
                folder="approvals"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                buttonText="Upload approval document"
              />
              <p className="text-label-sm text-label-sm text-on-surface-variant mt-2">
                An approval document is required before a membership number can be issued.
              </p>
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <div className="flex items-center justify-between gap-4 mb-3">
            <div>
              <h2 className="text-title-md text-primary">Church Documents &amp; Certificates</h2>
              <p className="text-label-sm text-on-surface-variant mt-1">Add, replace, or remove family-level documents.</p>
            </div>
            <button type="button" className="btn-ghost" onClick={addDocument}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
              Add Document
            </button>
          </div>
          {documents.map((document) => (
            <div key={document.draftKey} className="family-form-doc mb-3">
              <div>
                <label className="family-form-label" htmlFor={`edit-document-type-${document.draftKey}`}>Document Type</label>
                <select
                  id={`edit-document-type-${document.draftKey}`}
                  className="family-form-control"
                  value={document.document_type_id ?? ''}
                  onChange={(event) => updateDocument(document.draftKey, { document_type_id: event.target.value ? Number(event.target.value) : null })}
                  disabled={documentTypes.length === 0}
                >
                  <option value="">Choose type</option>
                  {documentTypes.map((type) => (
                    <option key={type.document_type_id} value={type.document_type_id}>{type.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <span className="family-form-label">File</span>
                <FileUpload
                  value={document.file_url || null}
                  onChange={(file_url) => updateDocument(document.draftKey, { file_url: file_url || '' })}
                  onBusyChange={(busy) => setUploadingCount((count) => Math.max(0, count + (busy ? 1 : -1)))}
                  folder="documents"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  buttonText="Upload document"
                />
              </div>
              <div>
                <label className="family-form-label" htmlFor={`edit-document-date-${document.draftKey}`}>Issued Date</label>
                <input
                  id={`edit-document-date-${document.draftKey}`}
                  className="family-form-control"
                  type="date"
                  value={document.issued_date}
                  onChange={(event) => updateDocument(document.draftKey, { issued_date: event.target.value })}
                />
              </div>
              <button
                type="button"
                className="btn-ghost family-form-remove"
                aria-label="Remove family document"
                title="Remove family document"
                onClick={() => setDocuments((current) => current.filter((item) => item.draftKey !== document.draftKey))}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 17 }}>delete</span>
              </button>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="family-form-label" htmlFor={`edit-document-description-${document.draftKey}`}>Description</label>
                <input
                  id={`edit-document-description-${document.draftKey}`}
                  className="family-form-control"
                  value={document.description}
                  onChange={(event) => updateDocument(document.draftKey, { description: event.target.value })}
                  maxLength={200}
                  placeholder="Optional note about this document"
                />
              </div>
            </div>
          ))}
          {documents.length === 0 && (
            <div className="p-4 rounded-lg border border-surface-container-high bg-surface text-label-sm text-on-surface-variant">
              No family documents attached.
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <h2 className="text-title-md text-title-md text-primary mb-3">Members</h2>
          {Object.values(members).map((m) => (
            <div key={m.sl_no} className="mb-4 p-4 border border-surface-container-high rounded-xl bg-surface">
              <div className="flex items-center justify-between mb-3">
                <span className="text-label-sm text-label-sm text-on-surface-variant">Member #{m.sl_no}</span>
                <button className="text-error text-label-sm" onClick={() => removeRow(m.sl_no)}>Remove</button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Name</label>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.name || ''}
                    onChange={(e) => updateMember(m.sl_no, 'name', e.target.value)}
                    placeholder="Full name"
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Relationship</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.relationship_id || ''}
                    onChange={(e) => updateMember(m.sl_no, 'relationship_id', e.target.value ? Number(e.target.value) : null)}
                  >
                    <option value="">Select relationship</option>
                    {relationshipTypes.map((relationship) => (
                      <option key={relationship.relationship_id} value={relationship.relationship_id}>{relationship.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Gender</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.gender || ''}
                    onChange={(e) => updateMember(m.sl_no, 'gender', e.target.value)}
                  >
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Date of Birth</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.dob || ''}
                    onChange={(e) => updateMember(m.sl_no, 'dob', e.target.value || null)}
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
                    Occupation
                    <span className="text-label-sm ml-2">(optional)</span>
                  </label>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.occupation || ''}
                    onChange={(e) => updateMember(m.sl_no, 'occupation', e.target.value)}
                    placeholder="Occupation"
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Baptism Place</label>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.baptism_place || ''}
                    onChange={(e) => updateMember(m.sl_no, 'baptism_place', e.target.value)}
                    placeholder="Place of baptism"
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Baptism Date</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.baptism_date || ''}
                    onChange={(e) => updateMember(m.sl_no, 'baptism_date', e.target.value || null)}
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
                    Confirmed Place
                    <span className="text-label-sm ml-2">(optional)</span>
                  </label>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.confirmation_place || ''}
                    onChange={(e) => updateMember(m.sl_no, 'confirmation_place', e.target.value)}
                    placeholder="Place of confirmation"
                  />
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">Confirmation Date</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.confirmation_date || ''}
                    onChange={(e) => updateMember(m.sl_no, 'confirmation_date', e.target.value || null)}
                  />
                </div>

                <div className="flex items-center gap-4">
                  <div>
                    <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
                      Baptised
                      <input
                        type="checkbox"
                        checked={m.is_baptised}
                        onChange={(e) => updateMember(m.sl_no, 'is_baptised', e.target.checked)}
                        className="ml-2 w-4 h-4 rounded border-border accent-primary"
                      />
                    </label>
                  </div>
                  <div>
                    <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
                      Confirmed
                      <input
                        type="checkbox"
                        checked={m.is_confirmed}
                        onChange={(e) => updateMember(m.sl_no, 'is_confirmed', e.target.checked)}
                        className="ml-2 w-4 h-4 rounded border-border accent-primary"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="text-label-sm text-label-sm text-on-surface-variant mb-1 block">
                    Membership Type
                    <span className="text-label-sm ml-2">(optional)</span>
                  </label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.membership_type || 'Regular'}
                    onChange={(e) => updateMember(m.sl_no, 'membership_type', e.target.value)}
                  >
                    <option value="Regular">Regular</option>
                    <option value="Guest">Guest</option>
                  </select>
                </div>

                <div>
                  <label className="text-label-sm text-on-surface-variant mb-1 block">Membership Start Date</label>
                  <input
                    type="date"
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md"
                    value={m.membership_start_date || ''}
                    onChange={(e) => updateMember(m.sl_no, 'membership_start_date', e.target.value || null)}
                  />
                </div>

                <div>
                  <label className="text-label-sm text-on-surface-variant mb-1 block">Membership Start Year</label>
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    step="1"
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md"
                    value={m.membership_start_year || ''}
                    onChange={(e) => updateMember(m.sl_no, 'membership_start_year', e.target.value || null)}
                  />
                </div>

                <div>
                  <label className="text-label-sm text-on-surface-variant mb-1 block">Transfer Status</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    value={m.transfer_status || 'None'}
                    onChange={(e) => updateMember(m.sl_no, 'transfer_status', e.target.value)}
                  >
                    <option value="None">No transfer</option>
                    <option value="Transferred In">Transferred in</option>
                    <option value="Transferred Out">Transferred out</option>
                  </select>
                </div>

                {m.transfer_status && m.transfer_status !== 'None' && (
                  <>
                    <div>
                      <label className="text-label-sm text-on-surface-variant mb-1 block">Transfer Church Name</label>
                      <input
                        className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                        value={m.transfer_church_name || ''}
                        onChange={(e) => updateMember(m.sl_no, 'transfer_church_name', e.target.value)}
                        maxLength={100}
                      />
                    </div>
                    <div>
                      <label className="text-label-sm text-on-surface-variant mb-1 block">Transfer Date</label>
                      <input
                        type="date"
                        className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md"
                        value={m.transfer_date || ''}
                        onChange={(e) => updateMember(m.sl_no, 'transfer_date', e.target.value || null)}
                      />
                    </div>
                  </>
                )}

                {m.transfer_status === 'Transferred Out' && (
                  <div>
                    <label className="text-label-sm text-on-surface-variant mb-1 block">Membership End Date</label>
                    <input
                      type="date"
                      className="w-full px-3 py-2 rounded-lg border border-surface-container-high bg-surface text-on-surface text-body-md"
                      value={m.membership_end_date || ''}
                      onChange={(e) => updateMember(m.sl_no, 'membership_end_date', e.target.value || null)}
                    />
                    <p className="text-label-sm text-on-surface-variant mt-1">
                      Once the Transfer Out Document is uploaded and saved, this member moves to Former Members.
                    </p>
                  </div>
                )}

                <div className="md:col-span-2 flex items-center gap-4">
                  <label className="flex-1">
                    <span className="text-label-sm text-label-sm text-on-surface-variant block mb-1">Photo</span>
                    <FileUpload
                      value={m.photo_url}
                      onChange={(p) => updateMemberPhoto(m.sl_no, p)}
                      onBusyChange={(busy) => setUploadingCount((count) => Math.max(0, count + (busy ? 1 : -1)))}
                      folder="photos"
                      accept="image/*"
                      buttonText="Upload photo"
                    />
                  </label>
                  <label className="flex-1">
                    <span className="text-label-sm text-label-sm text-on-surface-variant block mb-1">Transfer In Document</span>
                    <FileUpload
                      value={m.transfer_in_document_url}
                      onChange={(p) => updateTransferIn(m.sl_no, p)}
                      onBusyChange={(busy) => setUploadingCount((count) => Math.max(0, count + (busy ? 1 : -1)))}
                      folder="transfers"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      buttonText="Upload transfer-in document"
                    />
                  </label>
                  <label className="flex-1">
                    <span className="text-label-sm text-label-sm text-on-surface-variant block mb-1">Transfer Out Document</span>
                    <FileUpload
                      value={m.transfer_out_document_url}
                      onChange={(p) => updateTransferOut(m.sl_no, p)}
                      onBusyChange={(busy) => setUploadingCount((count) => Math.max(0, count + (busy ? 1 : -1)))}
                      folder="transfers"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      buttonText="Upload transfer-out document"
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}

          <button
            className="mt-2 px-4 py-2 bg-surface-container hover:bg-surface-container-high text-primary text-label-md rounded-xl border border-surface-outline transition-colors"
            onClick={addRow}
            disabled={Object.keys(members).length >= 10}
          >
            + Add Member
          </button>
        </div>
      </div>

      <div className="mt-6 pt-4 border-t border-surface-container-high flex justify-end gap-3">
        <button
          className="px-4 py-2 rounded-xl border border-surface-outline text-on-surface text-label-md hover:bg-surface-container transition-colors"
          onClick={() => setStep(2)}
        >
          Back
        </button>
        <button
          className="px-4 py-2 rounded-xl bg-primary text-on-primary text-label-md font-bold hover:bg-primary-hover transition-colors"
          onClick={existingFamily ? handleExistingSave : handleSave}
          disabled={loading || uploadingCount > 0 || (!approveActive && !existingFamily)}
        >
          {loading ? 'Saving…' : uploadingCount > 0 ? 'Uploads in progress…' : existingFamily ? 'Save Changes' : 'Save Family'}
        </button>
      </div>
    </div>
  );
}

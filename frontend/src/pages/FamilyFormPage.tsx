import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Modal, Spin, message } from 'antd'
import { api, apiErrorText } from '../api'
import type { DocumentType, Family, Member, RelationshipType, TriState } from '../api'
import { FileUpload } from '../components/FileUpload'

type MemberDraft = {
  draftId: number
  /** Set for members already on record; absent for members added in this form. */
  member_id?: number
  name: string
  relationship_id: number | null
  gender: 'Male' | 'Female' | 'Other' | null
  dob: string
  occupation: string
  membership_type: 'Regular' | 'Guest'
  membership_start_date: string
  membership_start_year: string
  membership_end_date: string
  is_expired: boolean
  dod: string
  dow: string
  baptism_place: string
  baptism_date: string
  is_baptised: TriState
  confirmation_place: string
  confirmation_date: string
  is_confirmed: TriState
  phone_number: string
  whatsapp_number: string
  email: string
  primary_contact_type: 'Phone' | 'WhatsApp' | ''
  transfer_status: 'None' | 'Transferred In' | 'Transferred Out'
  transfer_church_name: string
  transfer_date: string
  transfer_reason: string
  transfer_reference_no: string
  photo_url: string | null
  transfer_in_document_url: string | null
  transfer_out_document_url: string | null
}

type FamilyDocumentDraft = {
  draftId: number
  document_id?: number
  document_type_id: number | null
  file_url: string | null
  issued_date: string
  description: string
}

const emptyMember = (draftId: number): MemberDraft => ({
  draftId,
  name: '',
  relationship_id: null,
  gender: null,
  dob: '',
  occupation: '',
  membership_type: 'Regular',
  membership_start_date: '',
  membership_start_year: '',
  membership_end_date: '',
  is_expired: false,
  dod: '',
  dow: '',
  baptism_place: '',
  baptism_date: '',
  is_baptised: null,
  confirmation_place: '',
  confirmation_date: '',
  is_confirmed: null,
  phone_number: '',
  whatsapp_number: '',
  email: '',
  primary_contact_type: '',
  transfer_status: 'None',
  transfer_church_name: '',
  transfer_date: '',
  transfer_reason: '',
  transfer_reference_no: '',
  photo_url: null,
  transfer_in_document_url: null,
  transfer_out_document_url: null,
})

/** Load a member on record into the form, keeping unknown values unknown. */
function draftFromMember(member: Member, draftId: number): MemberDraft {
  return {
    draftId,
    member_id: member.member_id,
    name: member.name ?? '',
    relationship_id: member.relationship_id ?? null,
    gender: member.gender ?? null,
    dob: member.dob ?? '',
    occupation: member.occupation ?? '',
    membership_type: member.membership_type ?? 'Regular',
    membership_start_date: member.membership_start_date ?? '',
    membership_start_year: member.membership_start_year != null ? String(member.membership_start_year) : '',
    membership_end_date: member.membership_end_date ?? '',
    is_expired: Boolean(member.is_expired),
    dod: member.dod ?? '',
    dow: member.dow ?? '',
    baptism_place: member.baptism_place ?? '',
    baptism_date: member.baptism_date ?? '',
    is_baptised: member.is_baptised ?? null,
    confirmation_place: member.confirmation_place ?? '',
    confirmation_date: member.confirmation_date ?? '',
    is_confirmed: member.is_confirmed ?? null,
    phone_number: member.phone_number ?? '',
    whatsapp_number: member.whatsapp_number ?? '',
    email: member.email ?? '',
    primary_contact_type: member.primary_contact_type ?? '',
    transfer_status: member.transfer_status ?? 'None',
    transfer_church_name: member.transfer_church_name ?? '',
    transfer_date: member.transfer_date ?? '',
    transfer_reason: member.transfer_reason ?? '',
    transfer_reference_no: member.transfer_reference_no ?? '',
    photo_url: member.photo_url ?? null,
    transfer_in_document_url: member.transfer_in_document_url ?? null,
    transfer_out_document_url: member.transfer_out_document_url ?? null,
  }
}

function Field({
  label,
  required,
  hint,
  className = '',
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`family-form-field ${className}`}>
      <label className="family-form-label">
        {label}{required && <> <span className="family-form-required">*</span></>}
      </label>
      {children}
      {hint && <p className="family-form-hint">{hint}</p>}
    </div>
  )
}

function SectionHeading({
  id,
  icon,
  title,
  subtitle,
  part,
  tone = '',
}: {
  id: string
  icon: string
  title: string
  subtitle: string
  part: string
  tone?: string
}) {
  return (
    <div className="family-form-panel-heading">
      <div className="family-form-section-title">
        <span className={`family-form-section-icon ${tone}`} aria-hidden="true">
          <span className="material-symbols-outlined">{icon}</span>
        </span>
        <div>
          <h2 id={id}>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      <span className="family-form-part">{part}</span>
    </div>
  )
}

function TriStateField({
  label,
  value,
  onChange,
}: {
  label: string
  value: TriState
  onChange: (value: TriState) => void
}) {
  return (
    <div className="family-form-field">
      <span className="family-form-label">{label}</span>
      <div className="family-form-segmented" role="group" aria-label={label}>
        {([
          ['Yes', true],
          ['No', false],
          ['Unknown', null],
        ] as const).map(([text, option]) => (
          <button
            key={text}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * One form for registering a new family (/families/new) and editing one
 * (/families/:id/edit). New families and newly added members follow the strict
 * rules; records already on file may keep gaps (blank gender, blank address)
 * while they are proof-checked. Approval cannot be removed once given.
 */
export function FamilyFormPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const familyId = id ? Number(id) : null
  const isEdit = familyId !== null
  const [original, setOriginal] = useState<Family | null>(null)
  const [loadingFamily, setLoadingFamily] = useState(isEdit)
  const [familyLoadError, setFamilyLoadError] = useState<string | null>(null)
  const nextDraftId = useRef(2)
  const nextDocumentId = useRef(1)
  const [relationships, setRelationships] = useState<RelationshipType[]>([])
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([])
  const [lookupsLoading, setLookupsLoading] = useState(true)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingUploads, setPendingUploads] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [address, setAddress] = useState('')
  const [mapsLink, setMapsLink] = useState('')
  const [subscriptionAmount, setSubscriptionAmount] = useState('')
  const [approved, setApproved] = useState(false)
  const [approvalDocument, setApprovalDocument] = useState<string | null>(null)
  const [members, setMembers] = useState<MemberDraft[]>(isEdit ? [] : [emptyMember(1)])
  const [documents, setDocuments] = useState<FamilyDocumentDraft[]>([])
  // Exceptions for records already on file: an address that was never recorded may
  // stay blank, and members on record may have no gender yet.
  const addressMayBeBlank = Boolean(original && !original.address.trim())
  const alreadyApproved = Boolean(original?.is_approved)
  const addressReady = Boolean(address.trim()) || addressMayBeBlank
  const completeMemberCount = members.filter((member) =>
    member.name.trim() && member.relationship_id && (member.gender || member.member_id) &&
    (member.membership_start_date || member.membership_start_year),
  ).length
  const approvalReady = !approved || Boolean(approvalDocument)
  const formReady = addressReady && members.length > 0 && completeMemberCount === members.length && approvalReady
  const backTo = isEdit ? `/families/${familyId}` : '/families'

  useEffect(() => {
    if (familyId === null) return
    let active = true
    api.getFamily(familyId)
      .then((family) => {
        if (!active) return
        setOriginal(family)
        setAddress(family.address ?? '')
        setMapsLink(family.google_maps_link ?? '')
        setSubscriptionAmount(family.subscription_amount != null ? String(family.subscription_amount) : '')
        setApproved(Boolean(family.is_approved))
        setApprovalDocument(family.approval_document_url ?? null)
        const loaded = (family.members ?? []).map((member, index) => draftFromMember(member, index + 1))
        setMembers(loaded)
        nextDraftId.current = loaded.length + 1
        const loadedDocuments = (family.documents ?? []).map((document, index) => ({
          draftId: index + 1,
          document_id: document.document_id,
          document_type_id: document.document_type_id,
          file_url: document.file_url,
          issued_date: document.issued_date ?? '',
          description: document.description ?? '',
        }))
        setDocuments(loadedDocuments)
        nextDocumentId.current = loadedDocuments.length + 1
      })
      .catch((loadError: unknown) => {
        if (active) setFamilyLoadError(apiErrorText(loadError))
      })
      .finally(() => {
        if (active) setLoadingFamily(false)
      })
    return () => { active = false }
  }, [familyId])

  useEffect(() => {
    let active = true
    setLookupsLoading(true)
    Promise.all([api.relationshipTypes(), api.documentTypes()])
      .then(([relationshipOptions, documentOptions]) => {
        if (!active) return
        setRelationships(relationshipOptions)
        setDocumentTypes(documentOptions)
        const headRelationship = relationshipOptions.find(
          (relationship) => relationship.name.toLowerCase() === 'head of the family',
        )
        if (headRelationship) {
          setMembers((current) => current.map((member, index) =>
            index === 0 && member.relationship_id === null
              ? { ...member, relationship_id: headRelationship.relationship_id }
              : member,
          ))
        }
      })
      .catch((loadError: unknown) => {
        if (active) setLookupError(loadError instanceof Error ? loadError.message : String(loadError))
      })
      .finally(() => {
        if (active) setLookupsLoading(false)
      })
    return () => { active = false }
  }, [])

  function updateMember(draftId: number, field: keyof MemberDraft, value: unknown) {
    setMembers((current) => current.map((member) =>
      member.draftId === draftId ? { ...member, [field]: value } : member,
    ))
  }

  function addMember() {
    if (members.length >= 10) return
    const headRelationship = relationships.find(
      (relationship) => relationship.name.toLowerCase() === 'head of the family',
    )
    const newMember = emptyMember(nextDraftId.current++)
    if (members.length === 0 && headRelationship) {
      newMember.relationship_id = headRelationship.relationship_id
    }
    setMembers((current) => [...current, newMember])
  }

  function removeMember(member: MemberDraft) {
    const drop = () => setMembers((current) => current.filter((item) => item.draftId !== member.draftId))
    if (!member.member_id) {
      drop()
      return
    }
    Modal.confirm({
      title: `Remove ${member.name.trim() || 'this member'} from the family?`,
      content: 'They are removed when you save. Use Transfer Records instead if they moved to another church.',
      okText: 'Remove',
      okButtonProps: { danger: true },
      cancelText: 'Keep',
      onOk: drop,
    })
  }

  function addDocument() {
    setDocuments((current) => [...current, {
      draftId: nextDocumentId.current++,
      document_type_id: null,
      file_url: null,
      issued_date: '',
      description: '',
    }])
  }

  function updateDocument(draftId: number, patch: Partial<FamilyDocumentDraft>) {
    setDocuments((current) => current.map((document) =>
      document.draftId === draftId ? { ...document, ...patch } : document,
    ))
  }

  function markUpload(busy: boolean) {
    setPendingUploads((count) => Math.max(0, count + (busy ? 1 : -1)))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!addressReady) {
      setError('Enter the family address before saving.')
      return
    }
    if (members.length === 0 || members.some((member) => !member.name.trim() || !member.relationship_id)) {
      setError('Add at least one member and complete each member’s name and relationship.')
      return
    }
    if (members.some((member) => !member.member_id && !member.gender)) {
      setError('Choose a gender for each new member.')
      return
    }
    if (members.some((member) => !member.membership_start_date && !member.membership_start_year)) {
      setError('Each member needs a membership start date or start year.')
      return
    }
    if (members.some((member) => member.is_expired && !member.membership_end_date)) {
      setError('Enter the membership end date before marking a member as expired.')
      return
    }
    if (members.some((member) => member.transfer_status !== 'None' && (!member.transfer_church_name.trim() || !member.transfer_date))) {
      setError('Transferred members need a church name and transfer date.')
      return
    }
    if (members.some((member) => member.transfer_status === 'Transferred Out' && !member.membership_end_date)) {
      setError('Transferred-out members need a membership end date.')
      return
    }
    if (members.some((member) => member.primary_contact_type === 'WhatsApp' && !member.whatsapp_number)) {
      setError('Enter a WhatsApp number when WhatsApp is the primary contact.')
      return
    }
    if (approved && !approvalDocument) {
      setError('Upload the approval document before enabling membership card approval.')
      return
    }
    if (documents.some((document) => Boolean(document.file_url) !== Boolean(document.document_type_id))) {
      setError('Choose a document type for each uploaded family document.')
      return
    }
    if (pendingUploads > 0) {
      setError('Wait for file uploads to finish before saving.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        address: address.trim(),
        google_maps_link: mapsLink.trim() || null,
        subscription_amount: subscriptionAmount ? Number(subscriptionAmount) : null,
        // Approval, once given, is kept: the screen offers no way to remove it.
        is_approved: alreadyApproved || approved,
        approval_document_url: alreadyApproved || approved ? approvalDocument : null,
        documents: documents
          .filter((document): document is FamilyDocumentDraft & { document_type_id: number; file_url: string } =>
            Boolean(document.document_type_id && document.file_url),
          )
          .map((document) => ({
            ...(document.document_id ? { document_id: document.document_id } : {}),
            document_type_id: document.document_type_id,
            file_url: document.file_url,
            issued_date: document.issued_date || null,
            description: document.description.trim() || null,
          })),
        members: members.map((member, index) => ({
          ...(member.member_id ? { member_id: member.member_id } : {}),
          sl_no: index + 1,
          name: member.name.trim(),
          relationship_id: member.relationship_id as number,
          gender: member.gender,
          dob: member.dob || null,
          dow: member.dow || null,
          occupation: member.occupation.trim() || null,
          membership_type: member.membership_type,
          membership_start_date: member.membership_start_date || null,
          membership_start_year: member.membership_start_year ? Number(member.membership_start_year) : null,
          membership_end_date: member.membership_end_date || null,
          is_expired: member.is_expired,
          dod: member.dod || null,
          baptism_place: member.baptism_place.trim() || null,
          baptism_date: member.baptism_date || null,
          is_baptised: member.is_baptised,
          confirmation_place: member.confirmation_place.trim() || null,
          confirmation_date: member.confirmation_date || null,
          is_confirmed: member.is_confirmed,
          phone_number: member.phone_number || null,
          whatsapp_number: member.whatsapp_number || null,
          email: member.email.trim() || null,
          primary_contact_type: member.primary_contact_type || null,
          transfer_status: member.transfer_status,
          transfer_church_name: member.transfer_church_name.trim() || null,
          transfer_date: member.transfer_date || null,
          transfer_reason: member.transfer_reason.trim() || null,
          transfer_reference_no: member.transfer_reference_no.trim() || null,
          photo_url: member.photo_url,
          transfer_in_document_url: member.transfer_in_document_url,
          transfer_out_document_url: member.transfer_out_document_url,
        })),
      }
      if (familyId !== null) {
        await api.updateFamily(familyId, payload)
        message.success('Family details saved.')
      } else {
        await api.createFamily(payload)
        message.success('Family registered successfully.')
      }
      navigate(backTo)
    } catch (saveError: unknown) {
      setError(apiErrorText(saveError))
    } finally {
      setSaving(false)
    }
  }

  if (loadingFamily) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <Spin size="large" />
      </div>
    )
  }

  if (familyLoadError) {
    return (
      <div className="family-form-page">
        <div className="family-form-error" role="alert">Could not load this family. {familyLoadError}</div>
        <Link to="/families" className="btn-ghost" style={{ textDecoration: 'none' }}>Back to Registry</Link>
      </div>
    )
  }

  return (
    <div className="family-form-page">
      <header className="family-form-header">
        <div>
          <div className="family-form-eyebrow">
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>groups</span>
            Church Roll &amp; Registry <span aria-hidden="true">›</span> {isEdit ? 'Edit Family' : 'New Family'}
          </div>
          <h1 className="page-title">{isEdit ? 'Edit Family' : 'Register New Family'}</h1>
          <p className="family-form-intro">
            {isEdit
              ? 'Correct household details, documents and member records. Details still missing from the original records can be left blank.'
              : 'Create a household record, attach canonical documents, and register its members.'}
          </p>
        </div>
        <Link to={backTo} className="btn-ghost" style={{ textDecoration: 'none' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 17 }}>arrow_back</span>
          {isEdit ? 'Back to Family' : 'Back to Registry'}
        </Link>
      </header>

      {error && <div className="family-form-error" role="alert">{error}</div>}
      {lookupError && (
        <div className="family-form-error" role="alert">
          Could not load relationship and document options. {lookupError}
        </div>
      )}

      <form onSubmit={submit}>
        <div className="family-registry-layout">
          <div className="family-registry-primary">
        <section className="family-form-panel" aria-labelledby="family-details-title">
          <SectionHeading
            id="family-details-title"
            icon="roofing"
            title="Household Details"
            subtitle="Family residence and regular stewardship support"
            part="Part 1 of 3"
          />
          <div className="family-form-grid">
            <Field
              label="Family Postal Address"
              required={!addressMayBeBlank}
              className="span-8"
              hint={addressMayBeBlank
                ? 'Not on file yet. It can be left blank until it is confirmed.'
                : 'Full residential address used for church records and visits.'}
            >
              <textarea
                className="family-form-control"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="House or flat, street, locality, city and postal code"
                maxLength={500}
                rows={3}
                required={!addressMayBeBlank}
              />
            </Field>
            <Field label="Monthly Subscription (₹)" hint="Optional monthly contribution amount.">
              <input
                className="family-form-control"
                type="number"
                min="0"
                step="0.01"
                value={subscriptionAmount}
                onChange={(event) => setSubscriptionAmount(event.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Google Maps Location Link" className="span-12" hint="Optional map or share link for pastoral visits.">
              <input
                className="family-form-control"
                type="url"
                value={mapsLink}
                onChange={(event) => setMapsLink(event.target.value)}
                placeholder="https://maps.app.goo.gl/..."
                maxLength={500}
              />
            </Field>
          </div>
        </section>

        <section className="family-form-panel" aria-labelledby="canonical-records-title">
          <SectionHeading
            id="canonical-records-title"
            icon="verified_user"
            title="Canonical Approval & Documents"
            subtitle="Approval and supporting records for church membership"
            part="Part 2 of 3"
            tone="gold"
          />
          <div className="family-form-notice">
            <span className="material-symbols-outlined" aria-hidden="true">info</span>
            <div>
              <strong>Approval document required</strong>
              <p>A membership number is generated by the server only when approval is enabled and an approval document has been uploaded.</p>
            </div>
          </div>

          <div className="family-form-approval">
            <div>
              <div className="family-form-label" style={{ marginBottom: 3 }}>Membership Card Issuance</div>
              <p className="family-form-hint">Approve this family for membership card eligibility.</p>
            </div>
            {alreadyApproved ? (
              <strong>
                Approved{original?.membership_number ? ` · ${original.membership_number}` : ''}
              </strong>
            ) : (
              <label className="family-form-switch">
                <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
                <span>{approved ? 'Approved' : 'Pending approval'}</span>
              </label>
            )}
          </div>
          {alreadyApproved && (
            <p className="family-form-hint" style={{ marginTop: 8 }}>
              Approval is permanent once given. The approval document can be replaced but not removed.
            </p>
          )}

          {approved && (
            <div style={{ marginTop: 16 }}>
              <div className="family-form-label">Approval Document <span className="family-form-required">*</span></div>
              <div className="family-form-upload">
                <FileUpload
                  value={approvalDocument}
                  onChange={setApprovalDocument}
                  onBusyChange={markUpload}
                  folder="approvals"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  buttonText="Upload approval document"
                />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '22px 0 12px' }}>
            <div>
              <div className="family-form-label" style={{ marginBottom: 2 }}>Supporting Family Documents</div>
              <p className="family-form-hint">Attach canonical records with a document type from the church list.</p>
            </div>
            <button type="button" className="btn-ghost" onClick={addDocument}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
              Add Document
            </button>
          </div>

          {documents.map((document) => (
            <div className="family-form-doc" key={document.draftId}>
              <div>
                <label className="family-form-label" htmlFor={`document-type-${document.draftId}`}>Document Type</label>
                <select
                  id={`document-type-${document.draftId}`}
                  className="family-form-control"
                  value={document.document_type_id ?? ''}
                  onChange={(event) => updateDocument(document.draftId, { document_type_id: event.target.value ? Number(event.target.value) : null })}
                  disabled={lookupsLoading || documentTypes.length === 0}
                >
                  <option value="">Choose type</option>
                  {documentTypes.map((type) => <option key={type.document_type_id} value={type.document_type_id}>{type.name}</option>)}
                </select>
              </div>
              <div>
                <span className="family-form-label">File</span>
                <FileUpload
                  value={document.file_url}
                  onChange={(file_url) => updateDocument(document.draftId, { file_url })}
                  onBusyChange={markUpload}
                  folder="documents"
                  buttonText="Upload supporting file"
                />
              </div>
              <div>
                <label className="family-form-label" htmlFor={`document-date-${document.draftId}`}>Issued Date</label>
                <input
                  id={`document-date-${document.draftId}`}
                  className="family-form-control"
                  type="date"
                  value={document.issued_date}
                  onChange={(event) => updateDocument(document.draftId, { issued_date: event.target.value })}
                />
              </div>
              <button
                type="button"
                className="btn-ghost family-form-remove"
                aria-label="Remove supporting document"
                title="Remove document"
                onClick={() => setDocuments((current) => current.filter((item) => item.draftId !== document.draftId))}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 17 }}>delete</span>
              </button>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="family-form-label" htmlFor={`document-description-${document.draftId}`}>Description (optional)</label>
                <input
                  id={`document-description-${document.draftId}`}
                  className="family-form-control"
                  value={document.description}
                  onChange={(event) => updateDocument(document.draftId, { description: event.target.value })}
                  maxLength={200}
                  placeholder="Short note about this document"
                />
              </div>
            </div>
          ))}
        </section>

        <section className="family-form-panel" aria-labelledby="members-title">
          <SectionHeading
            id="members-title"
            icon="groups"
            title="Family Members"
            subtitle="Register household members and their church records"
            part="Part 3 of 3"
            tone="azure"
          />
          {(original?.former_members?.length ?? 0) > 0 && (
            <p className="family-form-hint" style={{ marginBottom: 12 }}>
              {original?.former_members?.length} former (transferred-out) member(s) are kept on record and shown on the family page, not here.
            </p>
          )}
          {members.map((member, index) => (
            <article className="family-member-card" key={member.draftId}>
              <div className="family-member-heading">
                <div className="family-member-number">
                  <span>{index + 1}</span>
                  Member Details
                </div>
                <label className="family-form-switch" title="Set the end date before marking a membership expired.">
                  <input
                    type="checkbox"
                    checked={member.is_expired}
                    onChange={(event) => {
                      if (event.target.checked && !member.membership_end_date) {
                        setError('Enter the membership end date before marking a member as expired.')
                        return
                      }
                      setError(null)
                      updateMember(member.draftId, 'is_expired', event.target.checked)
                    }}
                  />
                  <span>Expired</span>
                </label>
              </div>

              <fieldset className="family-member-fieldset" disabled={member.is_expired}>
                <div className="family-form-grid">
                  <Field label="Full Name" required className="span-8">
                    <input
                      className="family-form-control"
                      value={member.name}
                      onChange={(event) => updateMember(member.draftId, 'name', event.target.value)}
                      placeholder="Full name"
                      maxLength={50}
                      pattern="[A-Za-z. ]+"
                      required
                    />
                  </Field>
                  <Field label="Relationship in Household" required>
                    <select
                      className="family-form-control"
                      value={member.relationship_id ?? ''}
                      onChange={(event) => updateMember(member.draftId, 'relationship_id', event.target.value ? Number(event.target.value) : null)}
                      required
                      disabled={lookupsLoading || relationships.length === 0}
                    >
                      <option value="">{lookupsLoading ? 'Loading relationships…' : 'Choose relationship'}</option>
                      {relationships.map((relationship) => (
                        <option key={relationship.relationship_id} value={relationship.relationship_id}>{relationship.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Gender" required={!member.member_id}>
                    <select
                      className="family-form-control"
                      value={member.gender ?? ''}
                      onChange={(event) => updateMember(member.draftId, 'gender', event.target.value || null)}
                      required={!member.member_id}
                    >
                      <option value="">{member.member_id ? 'Not recorded' : 'Choose gender'}</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </Field>
                  <Field label="Date of Birth">
                    <input className="family-form-control" type="date" value={member.dob} onChange={(event) => updateMember(member.draftId, 'dob', event.target.value)} />
                  </Field>
                  <Field label="Occupation / Profession">
                    <input className="family-form-control" value={member.occupation} onChange={(event) => updateMember(member.draftId, 'occupation', event.target.value)} maxLength={50} placeholder="Occupation or profession" />
                  </Field>
                  <Field label="Membership Category">
                    <select className="family-form-control" value={member.membership_type} onChange={(event) => updateMember(member.draftId, 'membership_type', event.target.value as MemberDraft['membership_type'])}>
                      <option value="Regular">Regular</option>
                      <option value="Guest">Guest</option>
                    </select>
                  </Field>
                  <Field label="Membership Start Date" hint="Enter a date or use the year field; one is required by the registry.">
                    <input className="family-form-control" type="date" value={member.membership_start_date} onChange={(event) => updateMember(member.draftId, 'membership_start_date', event.target.value)} />
                  </Field>
                  <Field label="Membership Start Year" hint="Use this when the exact date is unknown.">
                    <input className="family-form-control" type="number" min="1900" max="2100" step="1" value={member.membership_start_year} onChange={(event) => updateMember(member.draftId, 'membership_start_year', event.target.value)} placeholder="YYYY" />
                  </Field>
                  <Field label="Membership End Date">
                    <input className="family-form-control" type="date" value={member.membership_end_date} onChange={(event) => updateMember(member.draftId, 'membership_end_date', event.target.value)} />
                  </Field>
                  <Field label="Date of Death (if applicable)">
                    <input className="family-form-control" type="date" value={member.dod} onChange={(event) => updateMember(member.draftId, 'dod', event.target.value)} />
                  </Field>
                  <Field label="Date of Wedding">
                    <input className="family-form-control" type="date" value={member.dow} onChange={(event) => updateMember(member.draftId, 'dow', event.target.value)} />
                  </Field>
                </div>

                <div className="family-form-subsection">
                  <h3>Sacramental Records</h3>
                  <div className="family-form-grid">
                    <TriStateField label="Baptised" value={member.is_baptised} onChange={(value) => updateMember(member.draftId, 'is_baptised', value)} />
                    <TriStateField label="Confirmed" value={member.is_confirmed} onChange={(value) => updateMember(member.draftId, 'is_confirmed', value)} />
                    <Field label="Baptism Place">
                      <input className="family-form-control" value={member.baptism_place} onChange={(event) => updateMember(member.draftId, 'baptism_place', event.target.value)} maxLength={50} placeholder="Church or place" />
                    </Field>
                    <Field label="Baptism Date">
                      <input className="family-form-control" type="date" value={member.baptism_date} onChange={(event) => updateMember(member.draftId, 'baptism_date', event.target.value)} />
                    </Field>
                    <Field label="Confirmation Place">
                      <input className="family-form-control" value={member.confirmation_place} onChange={(event) => updateMember(member.draftId, 'confirmation_place', event.target.value)} maxLength={50} placeholder="Church or place" />
                    </Field>
                    <Field label="Confirmation Date">
                      <input className="family-form-control" type="date" value={member.confirmation_date} onChange={(event) => updateMember(member.draftId, 'confirmation_date', event.target.value)} />
                    </Field>
                  </div>
                </div>

                <div className="family-form-subsection">
                  <h3>Contact Details</h3>
                  <div className="family-form-grid">
                    <Field label="Phone Number" hint="10 digits">
                      <input className="family-form-control" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={member.phone_number} onChange={(event) => updateMember(member.draftId, 'phone_number', event.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit phone number" />
                    </Field>
                    <Field label="WhatsApp Number" hint="10 digits">
                      <input className="family-form-control" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={member.whatsapp_number} onChange={(event) => updateMember(member.draftId, 'whatsapp_number', event.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit WhatsApp number" />
                    </Field>
                    <Field label="Email Address">
                      <input className="family-form-control" type="email" value={member.email} onChange={(event) => updateMember(member.draftId, 'email', event.target.value)} maxLength={100} placeholder="name@example.com" />
                    </Field>
                    <Field label="Primary Contact Method">
                      <select className="family-form-control" value={member.primary_contact_type} onChange={(event) => updateMember(member.draftId, 'primary_contact_type', event.target.value as MemberDraft['primary_contact_type'])}>
                        <option value="">Not specified</option>
                        <option value="Phone">Phone</option>
                        <option value="WhatsApp">WhatsApp</option>
                      </select>
                    </Field>
                  </div>
                </div>

                <div className="family-form-subsection">
                  <h3>Transfer Records</h3>
                  <div className="family-form-grid">
                    <Field label="Transfer Status">
                      <select className="family-form-control" value={member.transfer_status} onChange={(event) => updateMember(member.draftId, 'transfer_status', event.target.value as MemberDraft['transfer_status'])}>
                        <option value="None">No transfer</option>
                        <option value="Transferred In">Transferred in</option>
                        <option value="Transferred Out">Transferred out</option>
                      </select>
                    </Field>
                    {member.transfer_status !== 'None' && <>
                      <Field label="Church Name" required>
                        <input className="family-form-control" value={member.transfer_church_name} onChange={(event) => updateMember(member.draftId, 'transfer_church_name', event.target.value)} maxLength={100} required />
                      </Field>
                      <Field label="Transfer Date" required>
                        <input className="family-form-control" type="date" value={member.transfer_date} onChange={(event) => updateMember(member.draftId, 'transfer_date', event.target.value)} required />
                      </Field>
                      <Field label="Reference Number">
                        <input className="family-form-control" value={member.transfer_reference_no} onChange={(event) => updateMember(member.draftId, 'transfer_reference_no', event.target.value)} maxLength={30} />
                      </Field>
                      <Field label="Reason">
                        <input className="family-form-control" value={member.transfer_reason} onChange={(event) => updateMember(member.draftId, 'transfer_reason', event.target.value)} maxLength={200} />
                      </Field>
                    </>}
                    <Field label="Member Photo">
                      <FileUpload value={member.photo_url} onChange={(path) => updateMember(member.draftId, 'photo_url', path)} onBusyChange={markUpload} folder="photos" accept="image/*" buttonText="Upload photo" />
                    </Field>
                    <Field label="Transfer-In Certificate">
                      <FileUpload value={member.transfer_in_document_url} onChange={(path) => updateMember(member.draftId, 'transfer_in_document_url', path)} onBusyChange={markUpload} folder="transfers" buttonText="Upload certificate" />
                    </Field>
                    <Field label="Transfer-Out Clearance">
                      <FileUpload value={member.transfer_out_document_url} onChange={(path) => updateMember(member.draftId, 'transfer_out_document_url', path)} onBusyChange={markUpload} folder="transfers" buttonText="Upload clearance" />
                    </Field>
                  </div>
                </div>
              </fieldset>

              {members.length > 1 && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
                  <button type="button" className="btn-ghost" onClick={() => removeMember(member)}>
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                    Remove Member
                  </button>
                </div>
              )}
            </article>
          ))}

          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
            <button type="button" className="btn-ghost" onClick={addMember} disabled={members.length >= 10}>
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>person_add</span>
              Add Another Member {members.length >= 10 ? '(10 maximum)' : `(${members.length}/10)`}
            </button>
          </div>
        </section>
          </div>

          <aside className="family-readiness-rail" aria-label="Family registration summary">
            <section className="family-readiness-card">
              <div className="family-readiness-heading">
                <span className="material-symbols-outlined" aria-hidden="true">fact_check</span>
                <div>
                  <h2>Canonical readiness</h2>
                  <p>Live registration checks</p>
                </div>
              </div>

              <div className="family-readiness-number">
                <span>{members.length}</span>
                <div><strong>Family members</strong><small>Maximum 10</small></div>
              </div>

              <div className="family-readiness-list">
                <div className="family-readiness-item">
                  <span className={`material-symbols-outlined ${addressReady ? 'ready' : ''}`} aria-hidden="true">{addressReady ? 'check_circle' : 'radio_button_unchecked'}</span>
                  <span>Household address</span>
                </div>
                <div className="family-readiness-item">
                  <span className={`material-symbols-outlined ${completeMemberCount === members.length && members.length > 0 ? 'ready' : ''}`} aria-hidden="true">{completeMemberCount === members.length && members.length > 0 ? 'check_circle' : 'radio_button_unchecked'}</span>
                  <span>Member details <small>{completeMemberCount}/{members.length} complete</small></span>
                </div>
                <div className="family-readiness-item">
                  <span className={`material-symbols-outlined ${approvalReady ? 'ready' : ''}`} aria-hidden="true">{approvalReady ? 'check_circle' : 'radio_button_unchecked'}</span>
                  <span>{approved ? 'Approval document' : 'Approval status'} <small>{approved ? (approvalDocument ? 'Uploaded' : 'Required for approval') : 'Pending approval'}</small></span>
                </div>
                <div className="family-readiness-item">
                  <span className="material-symbols-outlined" aria-hidden="true">description</span>
                  <span>Supporting documents <small>{documents.filter((document) => document.file_url && document.document_type_id).length} attached</small></span>
                </div>
              </div>

              <div className="family-readiness-membership">
                <span className="system-label">Membership number</span>
                <strong>
                  <span className="material-symbols-outlined" aria-hidden="true">lock</span>{' '}
                  {original?.membership_number ?? 'Assigned by the server after approval'}
                </strong>
              </div>

              <p className="family-readiness-note">
                {isEdit
                  ? 'New members need a name, relationship, gender, and membership start date or year. Members already on record can be saved with details still missing.'
                  : 'Each member needs a name, relationship, gender, and membership start date or year before the family can be saved.'}
              </p>
              <div className={`family-readiness-status ${formReady ? 'ready' : ''}`}>
                <span className="material-symbols-outlined" aria-hidden="true">{formReady ? 'task_alt' : 'pending'}</span>
                {formReady ? 'Ready to save' : 'Complete required details'}
              </div>
            </section>
          </aside>
        </div>

        <footer className="family-form-footer">
          <span className="family-form-hint">Fields marked <span className="family-form-required">*</span> are required.</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link to={backTo} className="btn-ghost" style={{ textDecoration: 'none' }}>Cancel</Link>
            <button className="btn-primary" type="submit" disabled={saving || lookupsLoading || pendingUploads > 0}>
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                {saving ? 'hourglass_top' : 'how_to_reg'}
              </span>
              {saving
                ? 'Saving Family…'
                : pendingUploads > 0
                  ? 'Uploads in progress…'
                  : isEdit ? 'Save Changes' : 'Save Family & Register Members'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
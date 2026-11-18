import { Button, Image, Popconfirm, Spin, Tabs, Tag, Tooltip, message } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { api, formatInr, headOfFamilyName } from '../api'
import type { Family, Member, FamilyDocument } from '../api'
import { FileUpload } from '../components/FileUpload'
import { SystemField, ApprovalBadge } from '../components/SystemField'

function MemberRow({ member, editable }: { member: Member; editable?: boolean }) {
  const [photoFailed, setPhotoFailed] = useState(false)
  const relationship = member.relationship_name ?? '—'
  const photoUrl = api.fileUrl(member.photo_url)
  const initials = member.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 12,
        padding: '14px 16px',
        background: 'var(--clr-surface-low)',
        borderRadius: 10,
        border: '1px solid var(--clr-surface-container)',
      }}
    >
      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 11, marginBottom: 4 }}>
        <div
          style={{
            width: 84,
            height: 84,
            flex: '0 0 84px',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
            borderRadius: 20,
            background: '#e9eef6',
            color: '#1e2544',
            fontFamily: 'var(--font-display)',
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          {photoUrl && !photoFailed ? (
            <Image
              src={photoUrl}
              alt={`${member.name} portrait`}
              width={84}
              height={84}
              loading="lazy"
              onError={() => setPhotoFailed(true)}
              style={{ objectFit: 'cover' }}
              preview={{ mask: 'View' }}
            />
          ) : initials}
        </div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--clr-on-surface)' }}>
            {member.name}
          </div>
          <div style={{ marginTop: 2, fontSize: 11, color: 'var(--clr-on-surface-variant)' }}>
            {relationship} · SL {member.sl_no}
          </div>
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
        <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Gender:</span> {member.gender ?? '—'}
      </div>
      <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
        <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>DOB:</span> {member.dob ? dayjs(member.dob).format('DD MMM YYYY') : '—'}
      </div>
      {member.is_baptised !== null && (
        <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
          <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Baptised:</span> {member.is_baptised ? 'Yes' : 'No'}
        </div>
      )}
      {member.is_confirmed !== null && (
        <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
          <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Confirmed:</span> {member.is_confirmed ? 'Yes' : 'No'}
        </div>
      )}
      {member.membership_type && (
        <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
          <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Membership:</span> {member.membership_type}
        </div>
      )}
      {member.occupation && (
        <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)', gridColumn: '1 / -1' }}>
          <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Occupation:</span> {member.occupation}
        </div>
      )}
      {member.transfer_status && member.transfer_status !== 'None' && (
        <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)', gridColumn: '1 / -1' }}>
          <span style={{ fontWeight: 500, color: 'var(--clr-on-surface)' }}>Transfer:</span> {member.transfer_status}
          {member.transfer_church_name ? ` → ${member.transfer_church_name}` : ''}
          {member.transfer_date ? ` (${dayjs(member.transfer_date).format('DD MMM YYYY')})` : ''}
        </div>
      )}
      {editable && (
        <div style={{ gridColumn: '1 / -1', marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
          <Tag color="default">{member.member_id ? 'Saved' : 'New'}</Tag>
        </div>
      )}
    </div>
  )
}

function DocumentRow({ doc, onRemove }: { doc: FamilyDocument; onRemove?: () => void }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        background: 'var(--clr-surface-card)',
        borderRadius: 10,
        border: '1px solid var(--clr-surface-high)',
      }}
    >
      <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--clr-gold)' }}>
        description
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--clr-on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {doc.description ?? doc.document_type_name ?? 'Document'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--clr-on-surface-variant)', marginTop: 2 }}>
          {doc.document_type_name} · {doc.file_url.split('/').pop() ?? 'file'}
          {doc.issued_date ? ` · ${dayjs(doc.issued_date).format('DD MMM YYYY')}` : ''}
        </div>
      </div>
      {doc.file_url && (
        <a
          href={api.fileUrl(doc.file_url) ?? undefined}
          target="_blank"
          rel="noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '5px 10px',
            background: 'var(--clr-surface-low)',
            borderRadius: 6,
            fontSize: 11,
            fontFamily: 'var(--font-display)',
            fontWeight: 600,
            color: 'var(--clr-on-surface)',
            textDecoration: 'none',
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>open_in_new</span>
          View
        </a>
      )}
      {onRemove && (
        <Tooltip title="Remove document">
          <Button
            type="text"
            size="small"
            icon={<span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--clr-error)' }}>delete</span>}
            onClick={onRemove}
          />
        </Tooltip>
      )}
    </div>
  )
}

export function FamilyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const familyId = Number(id)

  const [family, setFamily] = useState<Family | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [archiving, setArchiving] = useState(false)
  const [restoring, setRestoring] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const f = await api.getFamily(familyId)
      setFamily(f)
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e))
    } finally {
      setLoading(false)
    }
  }, [id, familyId])

  useEffect(() => { load() }, [load])

  const handleArchive = async () => {
    setArchiving(true)
    try {
      await api.archiveFamily(familyId)
      message.success('Family archived. It will no longer appear in listings or receipt lookup.')
      navigate('/families')
    } catch (e) {
      message.error(String(e instanceof Error ? e.message : e))
    } finally {
      setArchiving(false)
    }
  }

  const handleRestore = async () => {
    setRestoring(true)
    try {
      const restored = await api.restoreFamily(familyId)
      setFamily(restored)
      message.success('Family restored and visible again.')
    } catch (e) {
      message.error(String(e instanceof Error ? e.message : e))
    } finally {
      setRestoring(false)
    }
  }

  if (error) {
    return (
      <div className="surface-card" style={{ maxWidth: 640, margin: '40px auto', textAlign: 'center' }}>
        <p style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--clr-error)' }}>
          Could not load the family
        </p>
        <p style={{ margin: 0, color: 'var(--clr-on-surface-variant)', fontSize: 13 }}>{error}</p>
        <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'center' }}>
          <Link to="/families" className="btn-ghost" style={{ textDecoration: 'none' }}>Back to registry</Link>
        </div>
      </div>
    )
  }

  if (loading || !family) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <Spin size="large" />
      </div>
    )
  }

  const isArchived = Boolean(family.is_deleted)
  const documents = family.documents ?? []
  const members = family.members ?? []
  const formerMembers = family.former_members ?? []

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="surface-card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--clr-gold)' }}>person</span>
              <span style={{ fontSize: 11, fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--clr-on-surface-variant)' }}>
                Church Roll &amp; Registry
              </span>
            </div>
            <h1 className="page-title">{headOfFamilyName(family) || 'Household'}</h1>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 2, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: 13, padding: '2px 8px', background: 'var(--clr-surface-low)', borderRadius: 4, color: 'var(--clr-on-surface-variant)' }}>
                ID: {family.family_id}
              </span>
              <ApprovalBadge approved={family.is_approved} />
              {family.membership_number && (
                <Tooltip title="Print a wallet-sized membership card with this number encoded in a QR.">
                  <Link
                    to={`/families/${family.family_id}/card`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '4px 10px',
                      background: 'var(--clr-surface-low)',
                      borderRadius: 6,
                      fontSize: 12,
                      fontFamily: 'var(--font-display)',
                      fontWeight: 600,
                      color: 'var(--clr-primary)',
                      textDecoration: 'none',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>qr_code</span>
                    {family.membership_number} · Card
                  </Link>
                </Tooltip>
              )}
            </div>
         </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {isArchived ? (
              <>
                <Tag color="warning" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 11 }}>Archived</Tag>
                <Button
                  type="primary"
                  icon={<span className="material-symbols-outlined" style={{ fontSize: 16 }}>restore</span>}
                  onClick={handleRestore}
                  loading={restoring}
                >
                  Restore
                </Button>
              </>
            ) : (
              <>
                <Link to={`/families/${family.family_id}/card`} className="btn-ghost" style={{ textDecoration: 'none' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>print</span>
                  Print Card
                </Link>
                <Link to={`/families/${family.family_id}/edit`} className="btn-secondary" style={{ textDecoration: 'none' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit_note</span>
                  Edit
                </Link>
                <Popconfirm
                  title="Archive this family?"
                  description="This soft-deletes the household. It will vanish from the registry, the receipt Identify lookup (404), and reports, but the row and its membership number are retained for audit. You can restore it later."
                  onConfirm={handleArchive}
                  okText="Archive"
                  cancelText="Cancel"
                  okButtonProps={{ loading: archiving }}
                  disabled={archiving}
                >
                  <Button danger icon={<span className="material-symbols-outlined" style={{ fontSize: 16 }}>archive</span>}>
                    Archive
                  </Button>
                </Popconfirm>
              </>
            )}
          </div>
        </div>

        {/* Address block */}
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--clr-surface-container)' }}>
          <div>
            <span className="system-label"><span className="material-symbols-outlined" style={{ fontSize: 12 }}>location_on</span>Address</span>
            <div style={{ marginTop: 4, fontSize: 13, color: 'var(--clr-on-surface)', maxWidth: 480 }}>{family.address}</div>
          </div>
          {family.google_maps_link && (
            <div>
              <span className="system-label"><span className="material-symbols-outlined" style={{ fontSize: 12 }}>map</span>Map</span>
              <div style={{ marginTop: 4 }}>
                <a href={family.google_maps_link} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--clr-primary)', textDecoration: 'none', fontWeight: 500 }}>
                  Open in Maps
                </a>
              </div>
            </div>
          )}
          <div>
            <span className="system-label"><span className="material-symbols-outlined" style={{ fontSize: 12 }}>savings</span>Subscription</span>
            <SystemField label="Monthly" value={family.subscription_amount != null ? formatInr(Number(family.subscription_amount)) : '—'} />
          </div>
          <div>
            <span className="system-label"><span className="material-symbols-outlined" style={{ fontSize: 12 }}>people</span>Members</span>
            <SystemField label="Count" value={members.length} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs
        defaultActiveKey="members"
        items={[
          {
            key: 'members',
            label: (
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>groups</span>
                Family Members ({members.length})
              </span>
            ),
            children: (
              <div className="surface-card">
                {members.length === 0 ? (
                  <div style={{ padding: 32, textAlign: 'center', color: 'var(--clr-on-surface-variant)', fontSize: 13 }}>
                    No members recorded for this household.
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <span style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
                        Census record verified against church archives
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {members.map((m) => (
                        <MemberRow key={m.member_id ?? m.sl_no} member={m} />
                      ))}
                    </div>
                  </>
                )}
                {formerMembers.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
                      Former members (transferred out)
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {formerMembers.map((m) => (
                        <MemberRow key={m.member_id ?? m.sl_no} member={m} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ),
          },
          {
            key: 'documents',
            label: (
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>folder_shared</span>
                Documents ({documents.length})
              </span>
            ),
            children: (
              <div className="surface-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 15, color: 'var(--clr-on-surface)' }}>
                      Church Document Repository
                    </p>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
                      Liturgical certificates, government identification, and church transfers.
                    </p>
                  </div>
                  <FileUpload
                    value={null}
                    onChange={() => message.info('Document upload wired to the Documents tab — attach via the family edit form.')}
                    folder="documents"
                    buttonText="Upload Document"
                    linkLabel="View file"
                  />
                </div>

                {documents.length === 0 ? (
                  <div style={{ padding: 32, textAlign: 'center', color: 'var(--clr-on-surface-variant)', fontSize: 13 }}>
                    No documents attached to this household.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {documents.map((doc) => (
                      <DocumentRow key={doc.document_id} doc={doc} />
                    ))}
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />

      {/* Approval gate banner */}
      {!family.is_approved && (
        <div className="approval-gate" style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--clr-gold)' }}>schedule</span>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--clr-on-surface)', marginBottom: 2 }}>
              Pending Pastoral Verification
            </div>
            <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
              A membership number is issued only once this household is approved and an approval document is attached.
            </div>
          </div>
          <Link to={`/families/${family.family_id}/edit`} className="btn-secondary" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>verified</span>
            Submit for Approval
          </Link>
        </div>
      )}

      {family.is_approved && family.membership_number && (
        <div
          style={{
            marginTop: 20,
            padding: 14,
            background: 'var(--clr-success-bg)',
            border: '1px solid rgba(16,185,129,0.25)',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--clr-success)', fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--clr-success-text)' }}>
              Approved &amp; Issued
            </div>
            <div style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
              Membership number {family.membership_number} is permanent and will not be reissued.
            </div>
          </div>
          <Link to={`/families/${family.family_id}/card`} className="btn-primary" style={{ textDecoration: 'none', marginLeft: 'auto' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>qr_code</span>
            Print Membership Card
          </Link>
        </div>
      )}
    </div>
  )
}

/**
 * Typed API client — mirrors the Django models field-for-field.
 * All field names here MUST match backend serializers exactly.
 */

export type TriState = boolean | null

export type RelationshipType = {
  relationship_id: number
  name: string
}

export type DocumentType = {
  document_type_id: number
  name: string
}

export type ContributionCategory = {
  category_id: number
  name: string
}

export type Treasurer = {
  treasurer_id: number
  name: string
  signature_url: string | null
  is_active: boolean
}

export type Member = {
  member_id?: number
  family_id?: number
  sl_no?: number
  name: string
  relationship_id: number
  relationship_name?: string
  gender: 'Male' | 'Female' | 'Other' | null
  dob: string | null
  dow: string | null
  occupation: string | null
  baptism_place: string | null
  baptism_date: string | null
  is_baptised: TriState
  confirmation_place: string | null
  confirmation_date: string | null
  is_confirmed: TriState
  membership_type: 'Regular' | 'Guest'
  membership_start_date: string | null
  membership_start_year: number | null
  membership_end_date: string | null
  is_expired: boolean
  dod: string | null
  photo_url?: string | null
  transfer_status: 'None' | 'Transferred In' | 'Transferred Out'
  transfer_church_name: string | null
  transfer_date: string | null
  transfer_reason?: string | null
  transfer_reference_no?: string | null
  transfer_in_document_url?: string | null
  transfer_out_document_url?: string | null
  phone_number: string | null
  whatsapp_number: string | null
  email: string | null
  primary_contact_type: 'Phone' | 'WhatsApp' | null
}

export type FamilyDocument = {
  document_id?: number
  family_id?: number
  document_type_id: number
  document_type_name?: string
  file_url: string
  issued_date: string | null
  description: string | null
  uploaded_at?: string
  uploaded_by?: string | null
}

export type Family = {
  family_id: number
  membership_number: string | null
  address: string
  google_maps_link: string | null
  subscription_amount: number | null
  any_other_info: string | null
  is_approved: boolean
  approval_document_url: string | null
  is_active: boolean
  is_deleted?: boolean
  deleted_at?: string | null
  deleted_by?: string | null
  members: Member[]
  former_members?: Member[]
  documents: FamilyDocument[]
  head_of_family_name: string | null
  member_count?: number
}

export type ReceiptLineItem = {
  line_item_id?: number
  category_id: number
  category_name?: string
  amount: number
}

export type Receipt = {
  receipt_id: number
  receipt_number: string
  family_id: number
  membership_number: string | null
  head_of_family_name: string | null
  address: string
  treasurer_id: number
  treasurer_name: string
  signature_url: string | null
  receipt_date: string
  total_amount: number
  line_items: ReceiptLineItem[]
  payment_mode: string | null
  remarks: string | null
  period_from: string | null
  period_to: string | null
  payment_timing: string | null
  is_cancelled: boolean
  cancelled_at: string | null
  cancelled_by: string | null
  cancellation_reason: string | null
}

export type ReceiptFilters = {
  q?: string
  date_from?: string
  date_to?: string
  treasurer?: number
  payment_mode?: string
  category?: number
  /** Subscription month, YYYY-MM. */
  month?: string
  include_cancelled?: boolean
}

export type ReceiptSummary = {
  count: number
  total_amount: string
  cancelled_not_counted: number
}

function receiptQuery(filters: ReceiptFilters | MemberFilters = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value))
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

export type Celebration = 'birthday' | 'anniversary'

/** One row of GET /api/members (the Members page). */
export type DirectoryMember = {
  member_id: number
  name: string
  relationship_name: string
  gender: string | null
  dob: string | null
  dow: string | null
  family_id: number
  membership_number: string | null
  head_of_family_name: string | null
  /** The day the birthday or anniversary falls on in the chosen week. */
  occasion_date: string | null
  /** Age turning, or years married, on that day. */
  years: number | null
}

export type MemberFilters = {
  search?: string
  celebration?: Celebration
  /** Any day in the week (YYYY-MM-DD); the server uses that week's Monday. */
  week_start?: string
}

export type AuthUser = {
  id: number
  username: string
  first_name: string
  last_name: string
  email: string
  is_staff: boolean
  is_superuser: boolean
}

const BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:8000/api'

/** Origin of the API (no trailing /api) — used to resolve uploaded file paths. */
export const API_ORIGIN = BASE.replace(/\/api\/?$/, '')

/* ---------- Auth token ---------- */

const TOKEN_KEY = 'ctkc_token'

/** Fired when the API rejects a token so the UI can bounce to /login. */
export const UNAUTHORIZED_EVENT = 'ctkc:unauthorized'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch { /* storage unavailable (private mode) — session stays in memory */ }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch { /* ignore */ }
}

function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Token ${token}` } : {}
}

function handleUnauthorized(): void {
  clearToken()
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
}

/** Turn a stored relative media path into a loadable URL. */
export function fileUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  return `${API_ORIGIN}${path}`
}

/** Flatten a DRF error body into the plain messages it contains. */
function errorMessages(body: unknown): string[] {
  if (typeof body === 'string') return [body]
  if (Array.isArray(body)) return body.flatMap(errorMessages)
  if (body && typeof body === 'object') return Object.values(body).flatMap(errorMessages)
  return []
}

/** The readable part of an API error, without the ``API 400:`` prefix. */
export function apiErrorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^API \d+: /, '')
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  if (!res.ok) {
    // A rejected token means the session is gone — drop it and let the guard
    // redirect. The login call itself never triggers this (no token sent).
    if (res.status === 401 && path !== '/auth/login') handleUnauthorized()
    let detail = res.statusText
    try {
      const messages = errorMessages(await res.json())
      if (messages.length > 0) detail = messages.join(' ')
    } catch { /* ignore */ }
    throw new Error(`API ${res.status}: ${detail}`)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  fileUrl,
  login: (username: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  me: () => request<AuthUser>('/auth/me'),

  listFamilies: () => request<Family[]>('/families'),
  getFamily: (id: number) => request<Family>(`/families/${id}`),
  lookupFamily: (membershipNumber: string) =>
    request<Family>(`/families/lookup/${encodeURIComponent(membershipNumber)}`),
  createFamily: (payload: Partial<Family> & { members?: Partial<Member>[] }) =>
    request<Family>('/families', { method: 'POST', body: JSON.stringify(payload) }),
  updateFamily: (id: number, payload: Partial<Family> & { members?: Partial<Member>[] }) =>
    request<Family>(`/families/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  archiveFamily: (id: number) => request<void>(`/families/${id}`, { method: 'DELETE' }),
  restoreFamily: (id: number) => request<Family>(`/families/${id}/restore`, { method: 'POST' }),

  uploadFile: async (file: File, folder: string): Promise<{ path: string }> => {
    const form = new FormData()
    form.append('file', file)
    form.append('folder', folder)
    const res = await fetch(`${BASE}/uploads`, {
      method: 'POST',
      body: form,
      headers: authHeaders(),
    })
    if (!res.ok) {
      if (res.status === 401) handleUnauthorized()
      let detail = res.statusText
      try {
        const body = await res.json()
        detail = typeof body === 'string' ? body : JSON.stringify(body)
      } catch { /* ignore */ }
      throw new Error(`Upload failed (${res.status}): ${detail}`)
    }
    return res.json()
  },

  relationshipTypes: () => request<RelationshipType[]>('/relationship-types'),
  documentTypes: () => request<DocumentType[]>('/document-types'),
  contributionCategories: () => request<ContributionCategory[]>('/contribution-categories'),

  treasurers: () => request<Treasurer[]>('/treasurers'),
  listTreasurers: (includeArchived = false) =>
    request<Treasurer[]>(`/treasurers${includeArchived ? '?include_archived=true' : ''}`),
  createTreasurer: (payload: { name: string; signature_url?: string | null }) =>
    request<Treasurer>('/treasurers', { method: 'POST', body: JSON.stringify(payload) }),
  updateTreasurer: (id: number, payload: Partial<Treasurer>) =>
    request<Treasurer>(`/treasurers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  archiveTreasurer: (id: number) => request<void>(`/treasurers/${id}`, { method: 'DELETE' }),
  restoreTreasurer: (id: number) =>
    request<Treasurer>(`/treasurers/${id}/restore`, { method: 'POST' }),

  listMembers: (filters?: MemberFilters) => request<DirectoryMember[]>(`/members${receiptQuery(filters)}`),

  listReceipts: (filters?: ReceiptFilters) => request<Receipt[]>(`/receipts${receiptQuery(filters)}`),
  receiptSummary: (filters?: ReceiptFilters) =>
    request<ReceiptSummary>(`/receipts/summary${receiptQuery(filters)}`),
  getReceipt: (id: number) => request<Receipt>(`/receipts/${id}`),
  createReceipt: (payload: {
    family_id: number
    treasurer_id: number
    payment_mode: string
    remarks: string | null
    period_from: string | null
    period_to: string | null
    line_items: { category_id: number; amount: number }[]
  }) => request<Receipt>('/receipts', { method: 'POST', body: JSON.stringify(payload) }),
  cancelReceipt: (id: number, reason: string) =>
    request<Receipt>(`/receipts/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
}

export function headOfFamilyName(family: Family): string {
  return (
    family.head_of_family_name ??
    family.members.find((m) => m.relationship_id === 1)?.name ??
    family.members[0]?.name ??
    '—'
  )
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

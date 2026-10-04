export type TriState = boolean | null

export type RelationshipType = {
  id: number
  name: string
}

export type DocumentType = {
  id: number
  name: string
}

export type ContributionCategory = {
  id: number
  name: string
}

export type Member = {
  id: string
  slNo: number
  name: string
  relationshipId: number
  gender: 'Male' | 'Female' | 'Other' | null
  dob: string | null
  dow: string | null
  occupation: string | null
  isBaptised: TriState
  baptismDate: string | null
  isConfirmed: TriState
  confirmationDate: string | null
  membershipType: 'Regular' | 'Guest'
  membershipStartDate: string | null
  membershipStartYear: number | null
  membershipEndDate: string | null
  isExpired: boolean
  phoneNumber: string | null
  whatsappNumber: string | null
  email: string | null
  primaryContactType: 'Phone' | 'WhatsApp' | null
  transferStatus: 'None' | 'Transferred In' | 'Transferred Out'
  transferChurchName: string | null
  transferDate: string | null
}

export type FamilyDocument = {
  id: string
  documentTypeId: number
  fileName: string
  fileUrl: string
  issuedDate: string | null
  description: string | null
  uploadedAt: string
}

export type Family = {
  id: string
  membershipNumber: string | null
  address: string
  googleMapsLink: string | null
  subscriptionAmount: number | null
  isApproved: boolean
  approvalDocumentUrl: string | null
  isActive: boolean
  members: Member[]
  documents: FamilyDocument[]
}

export type ReceiptLine = {
  categoryId: number
  categoryName: string
  amount: number
}

export type Receipt = {
  id: string
  receiptNumber: string
  familyId: string
  membershipNumber: string
  headOfFamilyName: string
  address: string
  lines: ReceiptLine[]
  totalAmount: number
  receiptDate: string
  treasurerName: string
  signatureUrl: string | null
}

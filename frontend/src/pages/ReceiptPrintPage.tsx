import { Button, Spin } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Receipt } from '../api'
import { PrintableReceipt, printReceiptVoucher } from '../components/PrintableReceipt'

export function ReceiptPrintPage() {
  const { id } = useParams<{ id: string }>()
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const receiptId = Number(id)
    if (!Number.isSafeInteger(receiptId) || receiptId < 1) {
      setError('Invalid receipt ID.')
      setLoading(false)
      return () => { active = false }
    }

    api.getReceipt(receiptId)
      .then((savedReceipt) => {
        if (active) setReceipt(savedReceipt)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (receipt) void printReceiptVoucher()
  }, [receipt])

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 64 }}><Spin size="large" /></div>
  }

  if (error || !receipt) {
    return (
      <div className="surface-card" style={{ maxWidth: 640, margin: '32px auto' }}>
        <h1 className="page-title">Could not load receipt</h1>
        <p className="page-subtitle" style={{ marginBottom: 16 }}>{error || 'Receipt not found.'}</p>
        <Link to="/" className="btn-ghost" style={{ textDecoration: 'none' }}>Back to Dashboard</Link>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div>
          <h1 className="page-title">Receipt {receipt.receipt_number}</h1>
          <p className="page-subtitle" style={{ margin: '4px 0 0' }}>Print another copy of this saved receipt.</p>
        </div>
        <Button type="primary" onClick={() => void printReceiptVoucher()}>
          <span className="material-symbols-outlined" style={{ fontSize: 17 }}>print</span>
          Print Receipt
        </Button>
      </div>
      <PrintableReceipt receipt={receipt} />
    </div>
  )
}
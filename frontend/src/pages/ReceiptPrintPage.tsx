import { Button, Input, Modal, Spin, message } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, apiErrorText } from '../api'
import type { Receipt } from '../api'
import { PrintableReceipt, printReceiptVoucher } from '../components/PrintableReceipt'

export function ReceiptPrintPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const autoPrint = searchParams.get('print') !== '0'
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const handleCancel = async () => {
    if (!receipt) return
    setCancelling(true)
    try {
      setReceipt(await api.cancelReceipt(receipt.receipt_id, cancelReason))
      setCancelOpen(false)
      message.success(`Receipt ${receipt.receipt_number} cancelled.`)
    } catch (e) {
      message.error(apiErrorText(e))
    } finally {
      setCancelling(false)
    }
  }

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
    // Print once per receipt opened, not again when it is cancelled. Opening a
    // receipt from the Receipts list to look at it (?print=0) does not print.
    if (receipt && autoPrint) void printReceiptVoucher()
  }, [receipt?.receipt_id])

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
        <div style={{ display: 'flex', gap: 8 }}>
          {!receipt.is_cancelled && (
            <Button danger onClick={() => setCancelOpen(true)}>Cancel Receipt</Button>
          )}
          <Button type="primary" onClick={() => void printReceiptVoucher()}>
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>print</span>
            Print Receipt
          </Button>
        </div>
      </div>
      <PrintableReceipt receipt={receipt} />
      <Modal
        title={`Cancel receipt ${receipt.receipt_number}?`}
        open={cancelOpen}
        okText="Cancel Receipt"
        okButtonProps={{ danger: true, disabled: !cancelReason.trim(), loading: cancelling }}
        cancelText="Keep Receipt"
        onOk={() => void handleCancel()}
        onCancel={() => setCancelOpen(false)}
      >
        <p>The receipt stays on record, marked as cancelled, and is left out of totals. Any months it covered count as unpaid again. This cannot be undone.</p>
        <Input.TextArea
          aria-label="Reason for cancelling"
          placeholder="Reason for cancelling (required)"
          maxLength={200}
          rows={3}
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
        />
      </Modal>
    </div>
  )
}
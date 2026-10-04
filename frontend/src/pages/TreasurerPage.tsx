import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Table,
  Tag,
  message,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { api, fileUrl, type Treasurer } from '../api'
import { FileUpload } from '../components/FileUpload'

type FormValues = { name: string; signature_url: string | null }

export function TreasurerPage() {
  const [rows, setRows] = useState<Treasurer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Treasurer | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm<FormValues>()

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await api.listTreasurers(true))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ name: '', signature_url: null })
    setModalOpen(true)
  }

  const openEdit = (row: Treasurer) => {
    setEditing(row)
    form.setFieldsValue({ name: row.name, signature_url: row.signature_url })
    setModalOpen(true)
  }

  const submit = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      if (editing) {
        await api.updateTreasurer(editing.treasurer_id, {
          name: values.name.trim(),
          signature_url: values.signature_url,
        })
        message.success('Treasurer updated.')
      } else {
        await api.createTreasurer({
          name: values.name.trim(),
          signature_url: values.signature_url,
        })
        message.success('Treasurer added.')
      }
      setModalOpen(false)
      await load()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const archive = async (row: Treasurer) => {
    try {
      await api.archiveTreasurer(row.treasurer_id)
      message.success(`${row.name} archived.`)
      await load()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    }
  }

  const restore = async (row: Treasurer) => {
    try {
      await api.restoreTreasurer(row.treasurer_id)
      message.success(`${row.name} restored.`)
      await load()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    }
  }

  const columns: ColumnsType<Treasurer> = [
    {
      title: 'Treasurer',
      dataIndex: 'name',
      render: (name: string, row) => (
        <span style={{ fontWeight: 600, opacity: row.is_active ? 1 : 0.55 }}>
          {name}
        </span>
      ),
    },
    {
      title: 'Signature',
      dataIndex: 'signature_url',
      render: (path: string | null) => {
        const href = fileUrl(path)
        if (!href) {
          return <Tag color="warning">Not uploaded</Tag>
        }
        return (
          <a href={href} target="_blank" rel="noreferrer">
            <img
              src={href}
              alt="Signature"
              style={{ height: 34, objectFit: 'contain', display: 'block' }}
            />
          </a>
        )
      },
    },
    {
      title: 'Status',
      dataIndex: 'is_active',
      width: 120,
      render: (active: boolean) =>
        active ? <Tag color="success">Active</Tag> : <Tag>Archived</Tag>,
    },
    {
      title: '',
      key: 'actions',
      width: 170,
      render: (_, row) => (
        <span style={{ display: 'flex', gap: 8 }}>
          <Button size="small" onClick={() => openEdit(row)}>
            Edit
          </Button>
          {row.is_active ? (
            <Popconfirm
              title={`Archive ${row.name}?`}
              description="Archived treasurers are hidden from the receipt flow. Existing receipts are unaffected."
              okText="Archive"
              cancelText="Cancel"
              onConfirm={() => archive(row)}
            >
              <Button size="small" danger>
                Archive
              </Button>
            </Popconfirm>
          ) : (
            <Button size="small" type="primary" onClick={() => restore(row)}>
              Restore
            </Button>
          )}
        </span>
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <p style={{ margin: 0, fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--clr-on-surface-variant)', fontFamily: 'var(--font-display)', fontWeight: 600 }}>
          Finance
        </p>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, margin: '4px 0 2px' }}>
          Treasurers
        </h1>
        <p style={{ margin: 0, color: 'var(--clr-on-surface-variant)' }}>
          Maintain the treasurers who sign receipts, and upload their signatures.
        </p>
      </div>

      {error && (
        <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />
      )}

      <Card
        styles={{ body: { padding: 0 } }}
        title="Treasurer register"
        extra={
          <Button type="primary" onClick={openCreate}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              person_add
            </span>
            Add Treasurer
          </Button>
        }
      >
        <Table
          rowKey="treasurer_id"
          columns={columns}
          dataSource={rows}
          loading={loading}
          pagination={false}
        />
        {!loading && rows.length === 0 && (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--clr-on-surface-variant)' }}>
            No treasurers yet. Add one to start signing receipts.
          </div>
        )}
      </Card>

      <Modal
        title={editing ? `Edit ${editing.name}` : 'Add Treasurer'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={submit}
        okText={editing ? 'Save Changes' : 'Add Treasurer'}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            label="Name"
            name="name"
            rules={[
              { required: true, message: 'Enter the treasurer name' },
              { max: 50, message: '50 characters maximum' },
            ]}
          >
            <Input placeholder="e.g. Parish Treasurer" />
          </Form.Item>

          <Form.Item label="Signature" name="signature_url">
            <SignatureField />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

/** Bridges AntD Form state to the reusable FileUpload control. */
function SignatureField({
  value,
  onChange,
}: {
  value?: string | null
  onChange?: (path: string | null) => void
}) {
  return (
    <div>
      <FileUpload
        value={value ?? null}
        onChange={(path) => onChange?.(path)}
        folder="signatures"
        accept=".png,.jpg,.jpeg,.webp"
        buttonText="Upload signature"
        linkLabel="Open full size"
      />
      <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--clr-on-surface-variant)' }}>
        PNG or JPG with a transparent or white background prints best.
      </p>
    </div>
  )
}
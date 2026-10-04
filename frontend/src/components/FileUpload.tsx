import { message, Upload } from 'antd'
import type { UploadProps } from 'antd'
import { useState } from 'react'
import { api, fileUrl } from '../api'

type Props = {
  /** Stored relative media path (e.g. /media/approvals/abc.pdf) or null. */
  value: string | null
  onChange: (path: string | null) => void
  /** Server-side subdirectory: approvals | documents | photos | transfers | signatures */
  folder: string
  /** Rendered as a link label for the current file. */
  linkLabel?: string
  accept?: string
  buttonText?: string
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}

/**
 * Upload control backed by POST /api/uploads. Files are stored on the server's
 * local disk; the component only holds and reports the returned relative path,
 * which callers persist into the matching VARCHAR column.
 */
export function FileUpload({
  value,
  onChange,
  folder,
  linkLabel = 'View file',
  accept = '.pdf,.jpg,.jpeg,.png,.webp',
  buttonText = 'Upload',
  disabled,
  onBusyChange,
}: Props) {
  const [busy, setBusy] = useState(false)

  const uploadProps: UploadProps = {
    name: 'file',
    showUploadList: false,
    accept,
    disabled: disabled || busy,
    customRequest: async ({ file, onSuccess, onError }) => {
      setBusy(true)
      onBusyChange?.(true)
      try {
        const { path } = await api.uploadFile(file as File, folder)
        onChange(path)
        onSuccess?.(path)
      } catch (e) {
        message.error(String(e instanceof Error ? e.message : e))
        onError?.(e as Error)
      } finally {
        setBusy(false)
        onBusyChange?.(false)
      }
    },
  }

  const href = fileUrl(value)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Upload {...uploadProps}>
        <button type="button" className="btn-secondary" disabled={disabled || busy}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
            {busy ? 'hourglass_top' : 'upload_file'}
          </span>
          {busy ? 'Uploading…' : value ? 'Replace' : buttonText}
        </button>
      </Upload>
      {href ? (
        <>
          <a href={href} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
            {linkLabel}
          </a>
          <button
            type="button"
            onClick={() => onChange(null)}
            title="Remove file"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--clr-error)' }}>
              close
            </span>
          </button>
        </>
      ) : (
        <span style={{ fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>No file</span>
      )}
    </div>
  )
}

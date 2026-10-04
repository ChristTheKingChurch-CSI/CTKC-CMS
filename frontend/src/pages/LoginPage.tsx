import { useState } from 'react'
import { Alert, Button, Form, Input } from 'antd'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'

type FormValues = { username: string; password: string }

export function LoginPage() {
  const { user, login } = useAuth()
  const location = useLocation()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (user) return <Navigate to={from} replace />

  const onFinish = async (values: FormValues) => {
    setSubmitting(true)
    setError(null)
    try {
      await login(values.username.trim(), values.password)
    } catch (err) {
      setError(err instanceof Error && /401/.test(err.message)
        ? 'Invalid username or password.'
        : 'Could not sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--clr-surface)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          background: 'var(--clr-surface-card)',
          border: '1px solid var(--clr-outline-variant)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)',
          padding: '36px 32px 28px',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 40, color: 'var(--clr-gold)' }}
          >
            church
          </span>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 20,
              fontWeight: 700,
              margin: '10px 0 4px',
              color: 'var(--clr-on-surface)',
            }}
          >
            Christ the King Church
          </h1>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--clr-on-surface-variant)' }}>
            Parish Console — Sign in to continue
          </p>
        </div>

        {error && (
          <Alert
            type="error"
            message={error}
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Form<FormValues> layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item
            label="Username"
            name="username"
            rules={[{ required: true, message: 'Enter your username' }]}
          >
            <Input
              size="large"
              autoFocus
              autoComplete="username"
              prefix={
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  person
                </span>
              }
            />
          </Form.Item>

          <Form.Item
            label="Password"
            name="password"
            rules={[{ required: true, message: 'Enter your password' }]}
          >
            <Input.Password
              size="large"
              autoComplete="current-password"
              prefix={
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  lock
                </span>
              }
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
            >
              Sign In
            </Button>
          </Form.Item>
        </Form>

        <p
          style={{
            margin: '12px 0 0',
            textAlign: 'center',
            fontSize: 11,
            color: 'var(--clr-outline)',
          }}
        >
          Parish Administration · Access is restricted
        </p>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Alert, Button, Form, Input } from 'antd'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { ChurchLogo } from '../components/ChurchLogo'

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
    <div className="login-screen">
      <header className="login-topbar">
        <div className="login-brand">
          <span className="login-brand-mark"><ChurchLogo /></span>
          <span>
            <strong>Christ the King Church</strong>
            <small>Church Administration</small>
          </span>
        </div>
        <span className="login-access-note"><span className="material-symbols-outlined" aria-hidden="true">verified_user</span>Authorized access</span>
      </header>

      <main className="login-main">
        <section className="login-intro" aria-label="Church administration">
          <div className="login-kicker"><span /> Church Office</div>
          <h1>Stewardship, records, and service.</h1>
          <p>Christ the King Church administration console</p>
          <div className="login-intro-rule" />
          <div className="login-intro-caption">
            <span className="material-symbols-outlined" aria-hidden="true">church</span>
            <span>Church records<br />kept with care</span>
          </div>
        </section>

        <section className="login-card" aria-labelledby="login-title">
          <div className="login-card-heading">
            <div className="login-card-symbol material-symbols-outlined" aria-hidden="true">lock</div>
            <div className="login-card-overline">Church office</div>
            <h2 id="login-title">Welcome back</h2>
            <p>Sign in to continue to the church console.</p>
          </div>

          {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 18 }} />}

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
                prefix={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>person</span>}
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
                prefix={<span className="material-symbols-outlined" style={{ fontSize: 18 }}>lock</span>}
              />
            </Form.Item>

            <Form.Item style={{ margin: '24px 0 0' }}>
              <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
                Sign in
                <span className="material-symbols-outlined" style={{ fontSize: 18, marginLeft: 6 }}>arrow_forward</span>
              </Button>
            </Form.Item>
          </Form>

          <div className="login-card-footer">Church Administration · Access restricted</div>
        </section>
      </main>
      <footer className="login-footer">Christ the King Church <span>·</span> Church Administration</footer>
    </div>
  )
}

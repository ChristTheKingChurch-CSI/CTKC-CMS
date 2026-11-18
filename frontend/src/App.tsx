import { ConfigProvider, App as AntApp } from 'antd'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import { RequireAuth } from './RequireAuth'
import { AppLayout } from './layouts/AppLayout'
import { DashboardPage } from './pages/DashboardPage'
import { FamilyListPage } from './pages/FamilyListPage'
import { FamilyFormPage } from './pages/FamilyFormPage'
import { FamilyDetailPage } from './pages/FamilyDetailPage'
import { MembershipCardPage } from './pages/MembershipCardPage'
import { MembersPage } from './pages/MembersPage'
import { ReceiptFlowPage } from './pages/ReceiptFlowPage'
import { ReceiptListPage } from './pages/ReceiptListPage'
import { ReceiptPrintPage } from './pages/ReceiptPrintPage'
import { TreasurerPage } from './pages/TreasurerPage'
import { LoginPage } from './pages/LoginPage'
import { ctkcTheme } from './theme'

export default function App() {
  return (
    <ConfigProvider theme={ctkcTheme}>
      <AntApp>
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="families" element={<FamilyListPage />} />
                  <Route path="families/new" element={<FamilyFormPage />} />
                  <Route path="families/:id" element={<FamilyDetailPage />} />
                  <Route path="families/:id/edit" element={<FamilyFormPage />} />
                  <Route path="members" element={<MembersPage />} />
                  <Route path="families/:id/card" element={<MembershipCardPage />} />
                  <Route path="receipts" element={<ReceiptListPage />} />
                  <Route path="receipts/new" element={<ReceiptFlowPage />} />
                  <Route path="receipts/:id/print" element={<ReceiptPrintPage />} />
                  <Route path="treasurers" element={<TreasurerPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  )
}

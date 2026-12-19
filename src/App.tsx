import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import BrowsePage from './pages/BrowsePage'
import BusinessDetailPage from './pages/BusinessDetailPage'
import BookingPage from './pages/BookingPage'
import { LoginPage, SignUpPage } from './pages/Auth'
import MyAppointmentsPage from './pages/MyAppointmentsPage'
import BusinessDashboard from './dashboard/BusinessDashboard'
import { Spinner } from './components/ui'
import type { ReactNode } from 'react'

function Protected({ children }: { children: ReactNode }) {
  const { sessionReady, userId } = useAuth()
  if (!sessionReady) return <Spinner />
  if (!userId) return <Navigate to="/login" replace />
  return <>{children}</>
}

function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<BrowsePage />} />
        <Route path="/business/:id" element={<BusinessDetailPage />} />
        <Route path="/book/:businessId" element={<BookingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route
          path="/my-appointments"
          element={
            <Protected>
              <MyAppointmentsPage />
            </Protected>
          }
        />
        <Route
          path="/business"
          element={
            <Protected>
              <BusinessDashboard />
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

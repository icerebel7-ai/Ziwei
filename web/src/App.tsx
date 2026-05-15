import { Routes, Route, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useAuth } from './contexts/AuthContext'
import { setRefCookie } from './lib/referral'
import Header from './components/Header'
import HomePage from './components/HomePage'
import AuthPage from './components/AuthPage'
import DivinationPage from './components/DivinationPage'
import ProfilePage from './components/ProfilePage'
import RechargePage from './components/RechargePage'
import DivinationHistory from './components/DivinationHistory'
import AdminPage from './components/admin/AdminPage'
import DailyFortune from './components/DailyFortune'

function AuthCallbackPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (loading) return
    navigate(user ? '/' : '/auth', { replace: true })
  }, [user, loading, navigate])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
    </div>
  )
}

function App() {
  const { loading } = useAuth()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const ref = params.get('ref')
    if (ref && /^[a-z0-9]{8}$/i.test(ref)) {
      setRefCookie(ref)
      params.delete('ref')
      const path = window.location.pathname.replace(/\/+/g, '/') || '/'
      const newUrl = params.toString() ? `${path}?${params}` : path
      window.history.replaceState({}, '', newUrl)
    }
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/divination" element={<DivinationPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/recharge" element={<RechargePage />} />
          <Route path="/recharge/success" element={<RechargePage />} />
          <Route path="/history" element={<DivinationHistory />} />
          <Route path="/daily-fortune" element={<DailyFortune />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default App

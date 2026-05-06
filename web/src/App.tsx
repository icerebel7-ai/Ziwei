import { Routes, Route } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import Header from './components/Header'
import Footer from './components/Footer'
import HomePage from './components/HomePage'
import AuthPage from './components/AuthPage'
import DivinationPage from './components/DivinationPage'
import DailyFortune from './components/DailyFortune'
import ProfilePage from './components/ProfilePage'
import RechargePage from './components/RechargePage'
import DivinationHistory from './components/DivinationHistory'
import AdminPage from './components/AdminPage'

function App() {
  const { loading } = useAuth()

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
          <Route path="/divination" element={<DivinationPage />} />
          <Route path="/daily-fortune" element={<DailyFortune />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/recharge" element={<RechargePage />} />
          <Route path="/recharge/success" element={<RechargePage />} />
          <Route path="/history" element={<DivinationHistory />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}

export default App

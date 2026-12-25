import React, { Component, Suspense, lazy, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { useAuth } from './contexts/AuthContext'
import { LoadingScreen } from './components/ui/LoadingScreen'

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('App render error:', error, info)
    const msg = String(error?.message || error || '')
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Unable to preload CSS') ||
      msg.includes('ChunkLoadError')

    if (isChunkError && typeof window !== 'undefined') {
      const guardKey = 'chunk_reload_attempted'
      if (!sessionStorage.getItem(guardKey)) {
        sessionStorage.setItem(guardKey, '1')
        window.location.reload()
      }
    }
  }

  handleClearCacheAndReload = async () => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('att_snapshot_') || k.startsWith('user_profile_cache_')) {
          localStorage.removeItem(k)
        }
      })
      sessionStorage.removeItem('chunk_reload_attempted')
      if ('caches' in window) {
        const names = await caches.keys()
        await Promise.all(names.map(n => caches.delete(n)))
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map(r => r.update().catch(() => {})))
      }
    } catch {
      // Ignore storage errors
    }
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-dark-50 dark:bg-dark-950 text-dark-900 dark:text-dark-100">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-dark-900 border border-dark-200 dark:border-dark-800 shadow-xl space-y-4 text-center">
            <h2 className="text-lg font-bold">Something went wrong loading the page</h2>
            <p className="text-xs text-dark-600 dark:text-dark-400 break-words">
              {this.state.error?.message || 'Unexpected application error'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-primary-700 text-white text-sm font-medium hover:bg-primary-800"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                className="px-4 py-2 rounded-xl border border-dark-300 dark:border-dark-700 text-sm font-medium hover:bg-dark-100 dark:hover:bg-dark-800"
              >
                Clear Cache &amp; Reload
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

const AttendanceProvider = lazy(() =>
  import('./contexts/AttendanceContext').then(m => ({ default: m.AttendanceProvider }))
)
const Header = lazy(() =>
  import('./components/layout/Header').then(m => ({ default: m.Header }))
)

const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })))
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const SubjectsPage = lazy(() => import('./pages/SubjectsPage').then(m => ({ default: m.SubjectsPage })))
const TimetablePage = lazy(() => import('./pages/TimetablePage').then(m => ({ default: m.TimetablePage })))
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage').then(m => ({ default: m.LeaderboardPage })))
const GroupPage = lazy(() => import('./pages/GroupPage').then(m => ({ default: m.GroupPage })))
const HistoryPage = lazy(() => import('./pages/HistoryPage').then(m => ({ default: m.HistoryPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage').then(m => ({ default: m.OnboardingPage })))

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <LoadingScreen message="Checking authentication..." />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return (
    <Suspense fallback={<LoadingScreen message="Loading attendance data..." />}>
      <AttendanceProvider>
        {children}
      </AttendanceProvider>
    </Suspense>
  )
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <LoadingScreen message="Checking authentication..." />
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  return children
}

function AppRoutes() {
  const { loading } = useAuth()

  useEffect(() => {
    if (!loading && typeof window !== 'undefined') {
      sessionStorage.removeItem('chunk_reload_attempted')
    }
  }, [loading])

  if (loading) {
    return <LoadingScreen message="Loading..." />
  }

  return (
    <Suspense fallback={<LoadingScreen message="Loading page..." />}>
      <Routes>
        {/* Public Routes (no Firestore / AttendanceContext downloaded) */}
        <Route path="/login" element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        } />
        <Route path="/register" element={
          <PublicRoute>
            <RegisterPage />
          </PublicRoute>
        } />
        <Route path="/forgot-password" element={
          <PublicRoute>
            <ForgotPasswordPage />
          </PublicRoute>
        } />

        {/* Protected Routes */}
        <Route path="/onboarding" element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        } />

        <Route path="/*" element={
          <ProtectedRoute>
            <div className="page-container">
              <Suspense fallback={<div className="h-16 border-b border-dark-100 dark:border-dark-800" />}>
                <Header />
              </Suspense>
              <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 pb-10 scroll-mt-16">
                <Suspense fallback={<LoadingScreen message="Loading view..." />}>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/subjects" element={<SubjectsPage />} />
                    <Route path="/timetable" element={<TimetablePage />} />
                    <Route path="/leaderboard" element={<LeaderboardPage />} />
                    <Route path="/group" element={<GroupPage />} />
                    <Route path="/history" element={<HistoryPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </main>
            </div>
          </ProtectedRoute>
        } />

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppRoutes />
      <Analytics />
      <SpeedInsights />
    </AppErrorBoundary>
  )
}

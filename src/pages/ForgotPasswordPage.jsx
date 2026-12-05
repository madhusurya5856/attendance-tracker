import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Card } from '../components/ui/Card'
import { LoadingSpinner } from '../components/ui/LoadingScreen'
import { Mail, AlertCircle, CheckCircle } from 'lucide-react'

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { resetPassword } = useAuth()
  const { success: toastSuccess } = useToast()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState('request') // 'request' or 'sent'
  const [error, setError] = useState('')

  const validateEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!email) {
      setError('Email is required')
      return
    }

    if (!validateEmail(email)) {
      setError('Invalid email format')
      return
    }

    setLoading(true)
    const result = await resetPassword(email)
    setLoading(false)

    if (result.success) {
      setStep('sent')
      toastSuccess('Password reset email sent! Check your inbox.')
    } else {
      setError(result.error)
    }
  }

  return (
    <div className="min-h-screen page-container flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-500 to-info-500 flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <span className="font-bold text-2xl text-dark-900 dark:text-dark-100">Attendance Tracker</span>
          </Link>

          {step === 'request' ? (
            <>
              <h1 className="text-3xl font-bold text-dark-900 dark:text-dark-100 mb-2">Forgot Password?</h1>
              <p className="text-dark-600 dark:text-dark-400">Enter your email and we'll send you a reset link</p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-primary-600 dark:text-primary-400" />
              </div>
              <h1 className="text-3xl font-bold text-dark-900 dark:text-dark-100 mb-2">Check Your Email</h1>
              <p className="text-dark-600 dark:text-dark-400">We've sent a password reset link to <strong>{email}</strong></p>
            </>
          )}
        </div>

        {/* Form Card */}
        <Card className="p-6">
          {step === 'request' ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-3 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 flex items-center gap-2 text-danger-700 dark:text-danger-400 text-sm" role="alert">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                autoComplete="email"
                disabled={loading}
                autoFocus
                leftIcon={<Mail className="w-5 h-5 text-dark-400" />}
              />

              <Button type="submit" fullWidth loading={loading} size="lg">
                {loading ? <LoadingSpinner size="sm" /> : 'Send Reset Link'}
              </Button>
            </form>
          ) : (
            <div className="text-center space-y-4">
              <p className="text-dark-600 dark:text-dark-400">
                Didn't receive the email? Check your spam folder or try again.
              </p>
              <Button variant="outline" fullWidth onClick={() => setStep('request')}>
                Send Again
              </Button>
              <Button variant="ghost" fullWidth onClick={() => navigate('/login')}>
                Back to Sign In
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { LanguageProvider } from '@/contexts/LanguageContext'
import AuthPage from '@/components/AuthPage'

// Mock supabase
const mockSignUp = vi.fn()
const mockSignInWithPassword = vi.fn()
const mockSignOut = vi.fn()
const mockVerifyOtp = vi.fn()
const mockResend = vi.fn()
const mockGetSession = vi.fn()
const mockOnAuthStateChange = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: () => mockSignOut(),
      verifyOtp: (...args: unknown[]) => mockVerifyOtp(...args),
      resend: (...args: unknown[]) => mockResend(...args),
      getSession: () => mockGetSession(),
      onAuthStateChange: (cb: unknown) => {
        mockOnAuthStateChange(cb)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      },
    },
    from: () => ({
      select: () => ({ eq: () => ({ single: () => ({ data: null, error: null }) }) }),
      insert: () => ({ select: () => ({ single: () => ({ data: null, error: null }) }) }),
      update: () => ({ eq: () => ({ data: null, error: null }) }),
    }),
  },
}))

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const renderAuthPage = (mode = 'login') => {
  window.history.pushState({}, '', `/auth?mode=${mode}`)
  return render(
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}

describe('Auth Module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({ data: { session: null } })
  })

  describe('Login', () => {
    it('renders login form with email and password fields', async () => {
      renderAuthPage('login')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })
    })

    it('calls signIn with correct credentials on form submit', async () => {
      mockSignInWithPassword.mockResolvedValue({ data: { user: { id: '1' }, session: {} }, error: null })
      const user = userEvent.setup()

      renderAuthPage('login')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText('email@example.com'), 'test@example.com')
      const passwordInput = document.getElementById('login-password') as HTMLInputElement
      await user.type(passwordInput, 'password123')

      const formSubmitBtn = screen.getAllByRole('button').find(btn => btn.getAttribute('type') === 'submit')!
      await user.click(formSubmitBtn)

      await waitFor(() => {
        expect(mockSignInWithPassword).toHaveBeenCalledWith({
          email: 'test@example.com',
          password: 'password123',
        })
      })
    })

    it('shows error toast on login failure', async () => {
      const { toast } = await import('sonner')
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Invalid credentials' },
      })
      const user = userEvent.setup()

      renderAuthPage('login')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText('email@example.com'), 'test@example.com')
      const passwordInput = document.getElementById('login-password') as HTMLInputElement
      await user.type(passwordInput, 'wrongpass')

      const formSubmitBtn = screen.getAllByRole('button').find(btn => btn.getAttribute('type') === 'submit')!
      await user.click(formSubmitBtn)

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Invalid credentials')
      })
    })
  })

  describe('Registration', () => {
    it('renders registration form with all required fields', async () => {
      renderAuthPage('register')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
        expect(document.getElementById('register-password')).toBeInTheDocument()
        expect(document.getElementById('register-confirm')).toBeInTheDocument()
      })
    })

    it('shows verification code step after successful registration', async () => {
      mockSignUp.mockResolvedValue({
        data: { user: { id: '1' }, session: null },
        error: null,
      })
      const user = userEvent.setup()

      renderAuthPage('register')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText(/your name|您的姓名/i), 'Test User')
      await user.type(screen.getByPlaceholderText('email@example.com'), 'new@example.com')
      const passwordInput = document.getElementById('register-password') as HTMLInputElement
      const confirmInput = document.getElementById('register-confirm') as HTMLInputElement
      await user.type(passwordInput, 'pass123456')
      await user.type(confirmInput, 'pass123456')

      const formSubmitBtn = screen.getAllByRole('button').find(btn => btn.getAttribute('type') === 'submit')!
      await user.click(formSubmitBtn)

      await waitFor(() => {
        expect(screen.getByText(/验证邮箱|Verify Email/)).toBeInTheDocument()
        expect(screen.getByText('new@example.com')).toBeInTheDocument()
      })
    })

    it('shows error on registration failure', async () => {
      const { toast } = await import('sonner')
      mockSignUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Email already registered' },
      })
      const user = userEvent.setup()

      renderAuthPage('register')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText('email@example.com'), 'existing@example.com')
      const passwordInput = document.getElementById('register-password') as HTMLInputElement
      const confirmInput = document.getElementById('register-confirm') as HTMLInputElement
      await user.type(passwordInput, 'pass123456')
      await user.type(confirmInput, 'pass123456')

      const formSubmitBtn = screen.getAllByRole('button').find(btn => btn.getAttribute('type') === 'submit')!
      await user.click(formSubmitBtn)

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Email already registered')
      })
    })
  })

  describe('OTP Verification', () => {
    const goToVerificationStep = async (user: ReturnType<typeof userEvent.setup>) => {
      mockSignUp.mockResolvedValue({
        data: { user: { id: '1' }, session: null },
        error: null,
      })

      renderAuthPage('register')

      await waitFor(() => {
        expect(screen.getByPlaceholderText('email@example.com')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText(/your name|您的姓名/i), 'Test User')
      await user.type(screen.getByPlaceholderText('email@example.com'), 'new@example.com')
      const passwordInput = document.getElementById('register-password') as HTMLInputElement
      const confirmInput = document.getElementById('register-confirm') as HTMLInputElement
      await user.type(passwordInput, 'pass123456')
      await user.type(confirmInput, 'pass123456')

      const formSubmitBtn = screen.getAllByRole('button').find(btn => btn.getAttribute('type') === 'submit')!
      await user.click(formSubmitBtn)

      await waitFor(() => {
        expect(screen.getByText(/验证邮箱|Verify Email/)).toBeInTheDocument()
      })
    }

    it('verifies OTP code and completes registration', async () => {
      mockVerifyOtp.mockResolvedValue({
        data: { user: { id: '1', email: 'new@example.com' }, session: { access_token: 'token' } },
        error: null,
      })
      const user = userEvent.setup()
      await goToVerificationStep(user)

      const otpInput = screen.getByPlaceholderText(/6位验证码|6-digit/i)
      await user.type(otpInput, '123456')

      const verifyBtn = screen.getAllByRole('button').find(btn =>
        btn.textContent?.match(/^验证$|^Verify$/)
      )!
      await user.click(verifyBtn)

      await waitFor(() => {
        expect(mockVerifyOtp).toHaveBeenCalledWith({
          email: 'new@example.com',
          token: '123456',
          type: 'signup',
        })
      })
    })

    it('disables verify button when code is less than 6 digits', async () => {
      const user = userEvent.setup()
      await goToVerificationStep(user)

      const otpInput = screen.getByPlaceholderText(/6位验证码|6-digit/i)
      await user.type(otpInput, '123')

      const verifyBtn = screen.getAllByRole('button').find(btn =>
        btn.textContent?.match(/^验证$|^Verify$/)
      )!
      expect(verifyBtn).toBeDisabled()
    })

    it('resend button has 60s cooldown after registration', async () => {
      const user = userEvent.setup()
      await goToVerificationStep(user)

      // Resend button should show countdown text containing "60"
      expect(screen.getByText(/60/)).toBeInTheDocument()
    })

    it('back to register button clears verification state', async () => {
      const user = userEvent.setup()
      await goToVerificationStep(user)

      await user.click(screen.getByText(/返回注册|Back to Register/i))

      await waitFor(() => {
        expect(screen.getByPlaceholderText(/your name|您的姓名/i)).toBeInTheDocument()
      })
    })
  })

  describe('Sign Out', () => {
    it('clears user state immediately on signOut', async () => {
      mockSignOut.mockResolvedValue({ error: null })

      let authContext: ReturnType<typeof useAuth> | null = null
      function TestConsumer() {
        authContext = useAuth()
        return null
      }

      render(
        <BrowserRouter>
          <LanguageProvider>
            <AuthProvider>
              <TestConsumer />
            </AuthProvider>
          </LanguageProvider>
        </BrowserRouter>
      )

      await waitFor(() => {
        expect(authContext).not.toBeNull()
      })

      await authContext!.signOut()

      expect(authContext!.user).toBeNull()
      expect(authContext!.session).toBeNull()
      expect(authContext!.profile).toBeNull()
    })

    it('signOut does not throw even if supabase call fails', async () => {
      mockSignOut.mockRejectedValue(new Error('Network error'))

      let authContext: ReturnType<typeof useAuth> | null = null
      function TestConsumer() {
        authContext = useAuth()
        return null
      }

      render(
        <BrowserRouter>
          <LanguageProvider>
            <AuthProvider>
              <TestConsumer />
            </AuthProvider>
          </LanguageProvider>
        </BrowserRouter>
      )

      await waitFor(() => {
        expect(authContext).not.toBeNull()
      })

      await expect(authContext!.signOut()).resolves.not.toThrow()
    })
  })
})

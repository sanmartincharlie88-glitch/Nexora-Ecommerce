import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { CircleCheck, CircleX, Eye, EyeOff, MailCheck } from 'lucide-react'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorCode, errorMessage } from '@/api/client'
import { account, auth } from '@/api/endpoints'
import { PasswordStrength } from '@/components/account/PasswordStrength'
import { Logo } from '@/components/layout/Logo'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Alert, Spinner } from '@/components/ui/Feedback'
import { Checkbox, Field, Input } from '@/components/ui/Field'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { imageAt } from '@/lib/format'
import { emailSchema, passwordSchema } from '@/lib/validation'

const SIDE_IMAGE = 'https://images.unsplash.com/photo-1441986300917-64674bd600d8'

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-fg-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-fg-muted">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-neutral-950 lg:block">
        <img src={imageAt(SIDE_IMAGE, 1400)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
        <blockquote className="absolute right-12 bottom-12 left-12 text-white">
          <p className="text-3xl font-semibold tracking-tight text-balance">Commerce, reimagined.</p>
          <p className="mt-3 max-w-md text-white/80">Thoughtfully designed products, fair prices and a checkout that respects your time.</p>
        </blockquote>
      </div>
    </div>
  )
}

function PasswordInput(props: ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-11" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-fg-subtle hover:text-fg"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

/** Only same-origin relative paths are accepted as post-login destinations (prevents open redirects). */
function safeFrom(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null
}

// ------------------------------------------------------------------ login

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') })

export function LoginPage() {
  useDocumentTitle('Sign in')
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = safeFrom((location.state as { from?: string } | null)?.from)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  const submit = handleSubmit(async ({ email, password }) => {
    setFormError(null)
    try {
      const user = await login(email, password)
      toast.success(`Welcome back, ${user.firstName}`)
      navigate(from ?? (user.roles.includes('ADMIN') ? '/admin' : '/account'), { replace: true })
    } catch (error) {
      setFormError(errorMessage(error))
    }
  })

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your Nexora account."
      footer={
        <>
          New to Nexora?{' '}
          <Link to="/register" state={location.state} className="font-medium text-fg hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Field label="E-mail" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" autoFocus />}
        </Field>
        <div className="relative">
          <Field label="Password" error={errors.password?.message}>
            {(p) => <PasswordInput {...p} {...register('password')} autoComplete="current-password" />}
          </Field>
          {/* Kept outside the <label> so the input's accessible name stays "Password". */}
          <Link to="/forgot-password" className="absolute top-0 right-0 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}

// ------------------------------------------------------------------ register

const registerSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name').max(80),
  lastName: z.string().trim().min(1, 'Enter your last name').max(80),
  email: emailSchema,
  password: passwordSchema,
  terms: z.boolean().refine((accepted) => accepted, 'Please accept the terms to continue'),
})

export function RegisterPage() {
  useDocumentTitle('Create account')
  const { register: createAccount } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = safeFrom((location.state as { from?: string } | null)?.from)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', terms: false },
  })
  const password = useWatch({ control, name: 'password' })

  const submit = handleSubmit(async ({ firstName, lastName, email, password }) => {
    setFormError(null)
    try {
      await createAccount({ firstName, lastName, email, password })
      toast.success('Account created. Check your inbox to verify your e-mail.')
      navigate(from ?? '/account', { replace: true })
    } catch (error) {
      const code = errorCode(error)
      if (code === 'EMAIL_IN_USE') setError('email', { message: errorMessage(error) })
      else if (code === 'WEAK_PASSWORD') setError('password', { message: errorMessage(error) })
      else setFormError(errorMessage(error))
    }
  })

  return (
    <AuthShell
      title="Create your account"
      subtitle="Track orders, save favourites and check out faster."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-medium text-fg hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name" error={errors.firstName?.message}>
            {(p) => <Input {...p} {...register('firstName')} autoComplete="given-name" autoFocus />}
          </Field>
          <Field label="Last name" error={errors.lastName?.message}>
            {(p) => <Input {...p} {...register('lastName')} autoComplete="family-name" />}
          </Field>
        </div>
        <Field label="E-mail" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" />}
        </Field>
        <Field label="Password" hint="10+ characters with a letter and a number." error={errors.password?.message}>
          {(p) => (
            <>
              <PasswordInput {...p} {...register('password')} autoComplete="new-password" />
              <PasswordStrength password={password} />
            </>
          )}
        </Field>
        <div>
          <Checkbox
            {...register('terms')}
            label={
              <>
                I agree to the{' '}
                <Link to="/terms" className="underline">
                  terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="underline">
                  privacy policy
                </Link>
              </>
            }
          />
          {errors.terms && <p className="mt-1 text-xs font-medium text-rose-600">{errors.terms.message}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}

// ------------------------------------------------------------------ forgot password

export function ForgotPasswordPage() {
  useDocumentTitle('Reset your password')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(z.object({ email: emailSchema })), defaultValues: { email: '' } })

  const submit = handleSubmit(async ({ email }) => {
    try {
      await auth.forgotPassword(email)
      setSentTo(email)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  })

  if (sentTo) {
    return (
      <AuthShell title="Check your inbox">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-brand-600" />
          <p className="mt-4 text-fg-muted">
            If an account exists for <span className="font-medium text-fg">{sentTo}</span>, you'll receive a link to reset your
            password. The link expires in 30 minutes.
          </p>
        </div>
        <ButtonLink to="/login" variant="outline" className="mt-6 w-full">
          Back to sign in
        </ButtonLink>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your e-mail and we'll send you a reset link."
      footer={
        <Link to="/login" className="font-medium text-fg hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field label="E-mail" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" autoFocus />}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
    </AuthShell>
  )
}

// ------------------------------------------------------------------ reset password

const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })

export function ResetPasswordPage() {
  useDocumentTitle('Choose a new password')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } })
  const newPassword = useWatch({ control, name: 'password' })

  // Keep the one-time token out of browser history and Referer headers once it has been read.
  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, '', '/reset-password')
  }, [token])

  const submit = handleSubmit(async ({ password }) => {
    setFormError(null)
    try {
      await auth.resetPassword(token, password)
      toast.success('Password updated. Sign in with your new password.')
      navigate('/login', { replace: true })
    } catch (error) {
      setFormError(errorMessage(error))
    }
  })

  if (!token) {
    return (
      <AuthShell title="Link invalid" subtitle="This reset link is missing its token.">
        <ButtonLink to="/forgot-password" className="w-full">
          Request a new link
        </ButtonLink>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Choose a new password" subtitle="You'll be signed out of all other devices.">
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && (
          <Alert tone="danger">
            {formError}{' '}
            <Link to="/forgot-password" className="font-medium underline">
              Request a new link
            </Link>
          </Alert>
        )}
        <Field label="New password" error={errors.password?.message}>
          {(p) => (
            <>
              <PasswordInput {...p} {...register('password')} autoComplete="new-password" autoFocus />
              <PasswordStrength password={newPassword} />
            </>
          )}
        </Field>
        <Field label="Confirm password" error={errors.confirm?.message}>
          {(p) => <PasswordInput {...p} {...register('confirm')} autoComplete="new-password" />}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthShell>
  )
}

// ------------------------------------------------------------------ verify e-mail

export function VerifyEmailPage() {
  useDocumentTitle('Verify e-mail')
  const [params] = useSearchParams()
  const [token] = useState(() => params.get('token') ?? '')
  const { status, updateUser } = useAuth()
  // A query (not an effect) so React StrictMode's double render cannot consume the one-time token twice.
  const result = useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      await auth.verifyEmail(token)
      return true
    },
    enabled: token !== '',
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  })

  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, '', '/verify-email')
  }, [token])

  useEffect(() => {
    if (result.isSuccess && status === 'authenticated') {
      account
        .me()
        .then(updateUser)
        .catch(() => undefined)
    }
  }, [result.isSuccess, status, updateUser])

  const alreadyVerified = errorCode(result.error) === 'ALREADY_VERIFIED'

  return (
    <AuthShell title="E-mail verification">
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        {!token ? (
          <>
            <CircleX className="mx-auto h-10 w-10 text-rose-500" />
            <p className="mt-4 text-fg-muted">This verification link is missing its token.</p>
          </>
        ) : result.isPending ? (
          <>
            <Spinner className="mx-auto h-8 w-8" />
            <p className="mt-4 text-fg-muted">Verifying your e-mail…</p>
          </>
        ) : result.isSuccess || alreadyVerified ? (
          <>
            <CircleCheck className="mx-auto h-10 w-10 text-emerald-500" />
            <p className="mt-4 font-medium">Your e-mail address is verified.</p>
            <p className="mt-1 text-sm text-fg-muted">You're all set to check out.</p>
          </>
        ) : (
          <>
            <CircleX className="mx-auto h-10 w-10 text-rose-500" />
            <p className="mt-4 text-fg-muted">{errorMessage(result.error)}</p>
          </>
        )}
      </div>
      <ButtonLink to={status === 'authenticated' ? '/account' : '/login'} className="mt-6 w-full">
        {status === 'authenticated' ? 'Go to my account' : 'Sign in'}
      </ButtonLink>
    </AuthShell>
  )
}

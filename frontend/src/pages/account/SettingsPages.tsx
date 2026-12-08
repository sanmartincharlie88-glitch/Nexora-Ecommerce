import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorCode, errorMessage } from '@/api/client'
import { account } from '@/api/endpoints'
import type { User } from '@/api/types'
import { PasswordStrength } from '@/components/account/PasswordStrength'
import { VerifyEmailBanner } from '@/components/account/VerifyEmailBanner'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Feedback'
import { Field, Input, Switch } from '@/components/ui/Field'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate } from '@/lib/format'
import { passwordSchema } from '@/lib/validation'
import { AccountHeader } from './AccountLayout'

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name').max(80),
  lastName: z.string().trim().min(1, 'Enter your last name').max(80),
  phone: z
    .string()
    .trim()
    .max(32)
    .regex(/^[0-9+()\-\s]*$/, 'Enter a valid phone number'),
})

export function ProfilePage() {
  useDocumentTitle('Profile')
  const { user, updateUser } = useAuth()
  if (!user) return null
  return (
    <div className="space-y-6">
      <AccountHeader title="Profile" description="Your personal details and communication preferences." />
      <ProfileForm key={user.id} user={user} onSaved={updateUser} />
      <Preferences user={user} onSaved={updateUser} />
    </div>
  )
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' },
  })
  const submit = handleSubmit(async (values) => {
    try {
      const updated = await account.updateProfile({ ...values, phone: values.phone || null })
      onSaved(updated)
      reset({ firstName: updated.firstName, lastName: updated.lastName, phone: updated.phone ?? '' })
      toast.success('Profile updated')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  })
  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" error={errors.firstName?.message}>
          {(p) => <Input {...p} {...register('firstName')} autoComplete="given-name" />}
        </Field>
        <Field label="Last name" error={errors.lastName?.message}>
          {(p) => <Input {...p} {...register('lastName')} autoComplete="family-name" />}
        </Field>
        <Field label="E-mail" hint="Contact support to change your e-mail address." className="sm:col-span-2">
          {(p) => <Input {...p} value={user.email} disabled readOnly />}
        </Field>
        <Field label="Phone" error={errors.phone?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...register('phone')} type="tel" autoComplete="tel" />}
        </Field>
        <div className="flex items-center justify-between gap-4 sm:col-span-2">
          <p className="text-xs text-fg-muted">Member since {formatDate(user.createdAt)}</p>
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Preferences({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const update = useMutation({
    mutationFn: account.updatePreferences,
    onSuccess: (updated) => {
      onSaved(updated)
      toast.success('Preferences saved')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const prefs = user.notificationPreferences
  return (
    <Card className="space-y-6">
      <h2 className="font-semibold">E-mail preferences</h2>
      <Switch
        label="Order updates"
        description="Confirmations, shipping and delivery updates."
        checked={prefs.orderUpdates}
        disabled={update.isPending}
        onChange={(orderUpdates) => update.mutate({ orderUpdates })}
      />
      <Switch
        label="Offers and new arrivals"
        description="Occasional e-mails about launches and promotions."
        checked={prefs.promotions}
        disabled={update.isPending}
        onChange={(promotions) => update.mutate({ promotions })}
      />
      <Switch
        label="Security alerts"
        description="Sign-ins, password changes and account changes. Strongly recommended."
        checked={prefs.securityAlerts}
        disabled={update.isPending}
        onChange={(securityAlerts) => update.mutate({ securityAlerts })}
      />
    </Card>
  )
}

const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Choose a different password' })

export function SecurityPage() {
  useDocumentTitle('Security')
  const { adoptSession } = useAuth()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  })
  const newPassword = useWatch({ control, name: 'newPassword' })

  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      // The server revokes every other session and returns a fresh one for this device.
      const session = await account.changePassword(currentPassword, newPassword)
      adoptSession(session)
      reset()
      toast.success('Password changed. Other devices have been signed out.')
    } catch (error) {
      const code = errorCode(error)
      if (code === 'INVALID_PASSWORD') setError('currentPassword', { message: errorMessage(error) })
      else if (code === 'WEAK_PASSWORD' || code === 'PASSWORD_REUSED') setError('newPassword', { message: errorMessage(error) })
      else toast.error(errorMessage(error))
    }
  })

  return (
    <div className="space-y-6">
      <AccountHeader title="Security" description="Keep your account safe." />
      <VerifyEmailBanner context="account" />
      <Card>
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-semibold">Change password</h2>
            <p className="text-sm text-fg-muted">You'll stay signed in here; other devices will be signed out.</p>
          </div>
        </div>
        <form onSubmit={submit} noValidate className="max-w-md space-y-4">
          <Field label="Current password" error={errors.currentPassword?.message}>
            {(p) => <Input {...p} {...register('currentPassword')} type="password" autoComplete="current-password" />}
          </Field>
          <Field label="New password" hint="10+ characters with a letter and a number." error={errors.newPassword?.message}>
            {(p) => (
              <>
                <Input {...p} {...register('newPassword')} type="password" autoComplete="new-password" />
                <PasswordStrength password={newPassword} />
              </>
            )}
          </Field>
          <Field label="Confirm new password" error={errors.confirm?.message}>
            {(p) => <Input {...p} {...register('confirm')} type="password" autoComplete="new-password" />}
          </Field>
          <Button type="submit" loading={isSubmitting}>
            Update password
          </Button>
        </form>
      </Card>
      <Card>
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600" />
          <div className="text-sm text-fg-muted">
            <p className="font-medium text-fg">How we protect your account</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Passwords are hashed with BCrypt and never stored in plain text.</li>
              <li>Sessions use short-lived tokens and an HttpOnly cookie that scripts can't read.</li>
              <li>Repeated failed sign-ins temporarily lock the account.</li>
              <li>We never see or store your card details — payments are handled by Stripe.</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  )
}

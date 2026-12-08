import { MailWarning } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { auth } from '@/api/endpoints'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '../ui/Button'

export function VerifyEmailBanner({ context = 'checkout' }: { context?: 'checkout' | 'account' }) {
  const { user } = useAuth()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  if (!user || user.emailVerified) return null

  const resend = async () => {
    setSending(true)
    try {
      await auth.resendVerification()
      setSent(true)
      toast.success(`Verification e-mail sent to ${user.email}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <MailWarning className="h-5 w-5 shrink-0" />
      <p className="flex-1">
        <span className="font-semibold">Please verify your e-mail address.</span>{' '}
        {context === 'checkout'
          ? 'You need a verified e-mail before you can place an order.'
          : 'Verifying helps keep your account secure and is required to check out.'}{' '}
        We sent a link to <span className="font-medium">{user.email}</span>.
      </p>
      <Button size="sm" variant="outline" onClick={() => void resend()} loading={sending} disabled={sent}>
        {sent ? 'E-mail sent' : 'Resend link'}
      </Button>
    </div>
  )
}

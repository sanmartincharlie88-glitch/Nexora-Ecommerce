import { cn } from '@/lib/cn'
import { passwordScore } from '@/lib/validation'

const LABELS = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
const COLORS = ['bg-line', 'bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500']

export function PasswordStrength({ password }: { password: string }) {
  const score = passwordScore(password)
  if (!password) return null
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1 flex-1 rounded-full transition', i <= score ? COLORS[score] : 'bg-line')} />
        ))}
      </div>
      <p className="mt-1 text-xs text-fg-muted">Password strength: {LABELS[score]}</p>
    </div>
  )
}

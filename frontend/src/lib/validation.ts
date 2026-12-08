import { z } from 'zod'

/** Mirrors the backend PasswordPolicy (the server re-validates and also rejects common passwords). */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number')

export const emailSchema = z.string().trim().min(1, 'Enter your e-mail address').email('Enter a valid e-mail address').max(254)

/** 0–4 score used for the strength meter only; it is guidance, not a security control. */
export function passwordScore(password: string): number {
  if (!password) return 0
  let score = 0
  if (password.length >= 10) score++
  if (password.length >= 14) score++
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++
  return Math.min(4, score)
}

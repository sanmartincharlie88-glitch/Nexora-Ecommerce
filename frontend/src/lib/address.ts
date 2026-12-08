import { z } from 'zod'
import type { Address } from '@/api/types'

export const COUNTRIES: [string, string][] = [
  ['US', 'United States'],
  ['CA', 'Canada'],
  ['GB', 'United Kingdom'],
  ['IE', 'Ireland'],
  ['DE', 'Germany'],
  ['FR', 'France'],
  ['ES', 'Spain'],
  ['PT', 'Portugal'],
  ['IT', 'Italy'],
  ['NL', 'Netherlands'],
  ['SE', 'Sweden'],
  ['AU', 'Australia'],
  ['NZ', 'New Zealand'],
  ['JP', 'Japan'],
  ['BR', 'Brazil'],
]

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))

export const addressSchema = z.object({
  label: optional(40),
  fullName: z.string().trim().min(1, 'Enter the recipient’s name').max(160),
  line1: z.string().trim().min(1, 'Enter a street address').max(200),
  line2: optional(200),
  city: z.string().trim().min(1, 'Enter a city').max(100),
  state: optional(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9\-\s]{2,20}$/, 'Enter a valid postal code'),
  country: z.string().regex(/^[A-Z]{2}$/, 'Choose a country'),
  phone: optional(32).refine((v) => v === null || /^[0-9+()\-\s]*$/.test(v), 'Enter a valid phone number'),
  makeDefault: z.boolean(),
})

export type AddressFormInput = z.input<typeof addressSchema>
export type AddressFormValues = z.output<typeof addressSchema>

export function toAddressFormInput(address?: Partial<Address> | null, fallbackName = ''): AddressFormInput {
  return {
    label: address?.label ?? '',
    fullName: address?.fullName ?? fallbackName,
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    postalCode: address?.postalCode ?? '',
    country: address?.country ?? 'US',
    phone: address?.phone ?? '',
    makeDefault: address?.isDefault ?? false,
  }
}

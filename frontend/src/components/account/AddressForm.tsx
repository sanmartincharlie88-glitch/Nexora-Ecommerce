import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { Address, AddressInput } from '@/api/types'
import { addressSchema, COUNTRIES, type AddressFormInput, type AddressFormValues } from '@/lib/address'
import { Checkbox, Field, Input, Select } from '../ui/Field'

/** Shared address form; renders fields only so callers own the submit buttons (form attribute). */
export function AddressForm({
  id,
  defaultValues,
  onSubmit,
  showLabel = true,
  defaultCheckboxLabel = 'Make this my default address',
}: {
  id: string
  defaultValues: AddressFormInput
  onSubmit: (values: AddressInput) => Promise<void> | void
  showLabel?: boolean
  defaultCheckboxLabel?: string
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddressFormInput, unknown, AddressFormValues>({ resolver: zodResolver(addressSchema), defaultValues })

  return (
    <form id={id} noValidate onSubmit={handleSubmit((values) => onSubmit(values))} className="grid gap-4 sm:grid-cols-2">
      {showLabel && (
        <Field label="Label" hint="Optional, e.g. Home or Work" error={errors.label?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...register('label')} maxLength={40} />}
        </Field>
      )}
      <Field label="Full name" error={errors.fullName?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...register('fullName')} autoComplete="name" />}
      </Field>
      <Field label="Street address" error={errors.line1?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...register('line1')} autoComplete="address-line1" />}
      </Field>
      <Field label="Apartment, suite, etc." error={errors.line2?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...register('line2')} autoComplete="address-line2" />}
      </Field>
      <Field label="City" error={errors.city?.message}>
        {(p) => <Input {...p} {...register('city')} autoComplete="address-level2" />}
      </Field>
      <Field label="State / region" error={errors.state?.message}>
        {(p) => <Input {...p} {...register('state')} autoComplete="address-level1" />}
      </Field>
      <Field label="Postal code" error={errors.postalCode?.message}>
        {(p) => <Input {...p} {...register('postalCode')} autoComplete="postal-code" />}
      </Field>
      <Field label="Country" error={errors.country?.message}>
        {(p) => (
          <Select {...p} {...register('country')} autoComplete="country">
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Phone" hint="For delivery questions only" error={errors.phone?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...register('phone')} type="tel" autoComplete="tel" />}
      </Field>
      <Checkbox label={defaultCheckboxLabel} {...register('makeDefault')} className="sm:col-span-2" />
    </form>
  )
}

export function AddressLines({ address }: { address: Omit<Address, 'id' | 'isDefault' | 'label'> }) {
  return (
    <address className="text-sm leading-relaxed text-fg-muted not-italic">
      <span className="font-medium text-fg">{address.fullName}</span>
      <br />
      {address.line1}
      {address.line2 && (
        <>
          <br />
          {address.line2}
        </>
      )}
      <br />
      {address.city}
      {address.state && `, ${address.state}`} {address.postalCode}
      <br />
      {COUNTRIES.find(([code]) => code === address.country)?.[1] ?? address.country}
      {address.phone && (
        <>
          <br />
          {address.phone}
        </>
      )}
    </address>
  )
}

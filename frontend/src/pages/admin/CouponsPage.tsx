import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Tag, Trash } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorCode, errorMessage } from '@/api/client'
import { admin } from '@/api/endpoints'
import type { Coupon, CouponInput } from '@/api/types'
import { AdminPageHeader, DataTable, TableSkeleton, Td, Th } from '@/components/admin/AdminUI'
import { Button } from '@/components/ui/Button'
import { Badge, Card, EmptyState, ErrorState } from '@/components/ui/Feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Overlay'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatMoney } from '@/lib/format'

const amount = z.string().trim().regex(/^$|^\d{1,7}(\.\d{1,2})?$/, 'Enter an amount like 25.00')
const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,40}$/, '3–40 letters, digits, - or _'),
    description: z.string().trim().max(255),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discountValue: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, 'Enter a value'),
    minOrderAmount: amount,
    maxDiscountAmount: amount,
    startsAt: z.string(),
    expiresAt: z.string(),
    usageLimit: z.string().trim().regex(/^$|^\d{1,7}$/, 'Enter a whole number'),
    active: z.boolean(),
  })
  .refine((v) => v.discountType !== 'PERCENTAGE' || (Number(v.discountValue) > 0 && Number(v.discountValue) <= 100), {
    path: ['discountValue'],
    message: 'Percentage must be between 0 and 100',
  })
  .refine((v) => Number(v.discountValue) > 0, { path: ['discountValue'], message: 'Must be greater than zero' })
  .refine((v) => !v.startsAt || !v.expiresAt || v.startsAt < v.expiresAt, { path: ['expiresAt'], message: 'Must be after the start date' })

type CouponForm = z.input<typeof couponSchema>

/** datetime-local inputs are edited in UTC (yyyy-MM-ddTHH:mm) so stored instants round-trip exactly. */
const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : '')

function toForm(c?: Coupon): CouponForm {
  return {
    code: c?.code ?? '',
    description: c?.description ?? '',
    discountType: c?.discountType ?? 'PERCENTAGE',
    discountValue: c ? String(c.discountValue) : '',
    minOrderAmount: c?.minOrderAmount != null ? String(c.minOrderAmount) : '',
    maxDiscountAmount: c?.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '',
    startsAt: toLocalInput(c?.startsAt ?? null),
    expiresAt: toLocalInput(c?.expiresAt ?? null),
    usageLimit: c?.usageLimit != null ? String(c.usageLimit) : '',
    active: c?.active ?? true,
  }
}

function couponState(c: Coupon): { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' } {
  const now = Date.now()
  if (!c.active) return { label: 'Inactive', tone: 'neutral' }
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now) return { label: 'Expired', tone: 'danger' }
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'warning' }
  if (c.usageLimit != null && c.timesUsed >= c.usageLimit) return { label: 'Used up', tone: 'neutral' }
  return { label: 'Active', tone: 'success' }
}

export function CouponsPage() {
  useDocumentTitle('Coupons')
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Coupon | null>(null)
  const coupons = useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => admin.coupons(0) })
  const remove = useMutation({
    mutationFn: (id: number) => admin.deleteCoupon(id),
    onSuccess: () => {
      toast.success('Coupon deleted')
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <div>
      <AdminPageHeader
        title="Coupons"
        description="Discount codes are validated and applied on the server."
        actions={
          <Button onClick={() => setEditing('new')} icon={<Plus className="h-4 w-4" />}>
            New coupon
          </Button>
        }
      />
      <Card padded={false}>
        {coupons.isPending ? (
          <TableSkeleton cols={6} />
        ) : coupons.isError ? (
          <ErrorState onRetry={() => void coupons.refetch()} />
        ) : coupons.data.content.length === 0 ? (
          <EmptyState icon={<Tag className="h-6 w-6" />} title="No coupons yet" />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Discount</Th>
                <Th>Conditions</Th>
                <Th>Validity</Th>
                <Th className="text-right">Used</Th>
                <Th>State</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {coupons.data.content.map((c) => {
                const state = couponState(c)
                return (
                  <tr key={c.id}>
                    <Td>
                      <span className="font-mono font-semibold">{c.code}</span>
                      {c.description && <span className="block text-xs text-fg-muted">{c.description}</span>}
                    </Td>
                    <Td>{c.discountType === 'PERCENTAGE' ? `${c.discountValue}%` : formatMoney(c.discountValue)}</Td>
                    <Td className="text-xs text-fg-muted">
                      {c.minOrderAmount ? `Min ${formatMoney(c.minOrderAmount)}` : 'No minimum'}
                      {c.maxDiscountAmount ? ` · max ${formatMoney(c.maxDiscountAmount)}` : ''}
                    </Td>
                    <Td className="text-xs text-fg-muted">
                      {c.startsAt ? formatDate(c.startsAt) : 'Now'} → {c.expiresAt ? formatDate(c.expiresAt) : 'No expiry'}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {c.timesUsed}
                      {c.usageLimit != null && <span className="text-fg-muted"> / {c.usageLimit}</span>}
                    </Td>
                    <Td>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setEditing(c)} className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-fg" aria-label={`Edit ${c.code}`}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(c)} className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-rose-600" aria-label={`Delete ${c.code}`}>
                          <Trash className="h-4 w-4" />
                        </button>
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </DataTable>
        )}
      </Card>
      {editing && <CouponDialog key={editing === 'new' ? 'new' : editing.id} coupon={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title={`Delete coupon ${deleting?.code ?? ''}?`}
        description="Orders that already used it keep their discount. To stop new use without deleting, mark it inactive instead."
        confirmLabel="Delete"
      />
    </div>
  )
}

function CouponDialog({ coupon, onClose }: { coupon?: Coupon; onClose: () => void }) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CouponForm, unknown, z.output<typeof couponSchema>>({ resolver: zodResolver(couponSchema), defaultValues: toForm(coupon) })
  const type = useWatch({ control, name: 'discountType' })

  const submit = handleSubmit(async (v) => {
    const body: CouponInput = {
      code: v.code,
      description: v.description || null,
      discountType: v.discountType,
      discountValue: Number(v.discountValue),
      minOrderAmount: v.minOrderAmount ? Number(v.minOrderAmount) : null,
      maxDiscountAmount: v.maxDiscountAmount ? Number(v.maxDiscountAmount) : null,
      startsAt: v.startsAt ? new Date(`${v.startsAt}:00Z`).toISOString() : null,
      expiresAt: v.expiresAt ? new Date(`${v.expiresAt}:00Z`).toISOString() : null,
      usageLimit: v.usageLimit ? Number(v.usageLimit) : null,
      active: v.active,
    }
    try {
      if (coupon) await admin.updateCoupon(coupon.id, body)
      else await admin.createCoupon(body)
      toast.success(coupon ? 'Coupon saved' : 'Coupon created')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] })
      onClose()
    } catch (error) {
      if (errorCode(error) === 'COUPON_EXISTS') setError('code', { message: errorMessage(error) })
      else toast.error(errorMessage(error))
    }
  })

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={coupon ? `Edit ${coupon.code}` : 'New coupon'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="coupon-form" loading={isSubmitting}>
            Save coupon
          </Button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" error={errors.code?.message}>
          {(p) => <Input {...p} {...register('code')} className="font-mono uppercase" autoFocus={!coupon} />}
        </Field>
        <Field label="Description" error={errors.description?.message}>
          {(p) => <Input {...p} {...register('description')} placeholder="Shown to shoppers" />}
        </Field>
        <Field label="Type">
          {(p) => (
            <Select {...p} {...register('discountType')}>
              <option value="PERCENTAGE">Percentage off</option>
              <option value="FIXED_AMOUNT">Fixed amount off</option>
            </Select>
          )}
        </Field>
        <Field label={type === 'PERCENTAGE' ? 'Percent' : 'Amount (USD)'} error={errors.discountValue?.message}>
          {(p) => <Input {...p} {...register('discountValue')} inputMode="decimal" />}
        </Field>
        <Field label="Minimum order (USD)" hint="Optional" error={errors.minOrderAmount?.message}>
          {(p) => <Input {...p} {...register('minOrderAmount')} inputMode="decimal" />}
        </Field>
        <Field label="Maximum discount (USD)" hint="Optional cap for percentage codes" error={errors.maxDiscountAmount?.message}>
          {(p) => <Input {...p} {...register('maxDiscountAmount')} inputMode="decimal" />}
        </Field>
        <Field label="Starts" hint="Optional (UTC)" error={errors.startsAt?.message}>
          {(p) => <Input {...p} {...register('startsAt')} type="datetime-local" />}
        </Field>
        <Field label="Expires" hint="Optional (UTC)" error={errors.expiresAt?.message}>
          {(p) => <Input {...p} {...register('expiresAt')} type="datetime-local" />}
        </Field>
        <Field label="Usage limit" hint="Optional total redemptions" error={errors.usageLimit?.message}>
          {(p) => <Input {...p} {...register('usageLimit')} inputMode="numeric" />}
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox {...register('active')} label="Active" description="Inactive codes are rejected at checkout." />
        </div>
      </form>
    </Modal>
  )
}

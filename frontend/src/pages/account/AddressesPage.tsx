import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Pencil, Plus, Star, Trash } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { account } from '@/api/endpoints'
import type { Address, AddressInput } from '@/api/types'
import { AddressForm, AddressLines } from '@/components/account/AddressForm'
import { Button } from '@/components/ui/Button'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog, Modal } from '@/components/ui/Overlay'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { toAddressFormInput } from '@/lib/address'
import { AccountHeader } from './AccountLayout'

export function AddressesPage() {
  useDocumentTitle('Addresses')
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Address | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Address | null>(null)
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: account.addresses })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['addresses'] })

  const save = useMutation({
    mutationFn: ({ id, input }: { id?: number; input: AddressInput }) =>
      id ? account.updateAddress(id, input) : account.createAddress(input),
    onSuccess: (_, { id }) => {
      toast.success(id ? 'Address updated' : 'Address added')
      setEditing(null)
      void refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const makeDefault = useMutation({
    mutationFn: (id: number) => account.makeDefaultAddress(id),
    onSuccess: () => {
      toast.success('Default address updated')
      void refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => account.deleteAddress(id),
    onSuccess: () => {
      toast.success('Address deleted')
      setDeleting(null)
      void refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <div>
      <AccountHeader
        title="Addresses"
        description="Saved shipping addresses for faster checkout."
        action={
          <Button onClick={() => setEditing('new')} icon={<Plus className="h-4 w-4" />}>
            Add address
          </Button>
        }
      />
      {addresses.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : addresses.isError ? (
        <ErrorState onRetry={() => void addresses.refetch()} />
      ) : addresses.data.length === 0 ? (
        <EmptyState icon={<MapPin className="h-6 w-6" />} title="No saved addresses" description="Add one now or save it during checkout." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.data.map((address) => (
            <li key={address.id}>
              <Card className="flex h-full flex-col">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{address.label ?? 'Address'}</p>
                  {address.isDefault && <Badge tone="brand">Default</Badge>}
                </div>
                <AddressLines address={address} />
                <div className="mt-auto flex flex-wrap gap-1 pt-4">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(address)} icon={<Pencil className="h-3.5 w-3.5" />}>
                    Edit
                  </Button>
                  {!address.isDefault && (
                    <Button size="sm" variant="ghost" onClick={() => makeDefault.mutate(address.id)} icon={<Star className="h-3.5 w-3.5" />}>
                      Make default
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setDeleting(address)} icon={<Trash className="h-3.5 w-3.5" />}>
                    Delete
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add address' : 'Edit address'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" form="address-form" loading={save.isPending}>
              Save address
            </Button>
          </>
        }
      >
        {editing !== null && (
          <AddressForm
            key={editing === 'new' ? 'new' : editing.id}
            id="address-form"
            defaultValues={toAddressFormInput(editing === 'new' ? null : editing, user ? `${user.firstName} ${user.lastName}` : '')}
            onSubmit={(input) => save.mutate({ id: editing === 'new' ? undefined : editing.id, input })}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this address?"
        description="Past orders keep their own copy of the shipping address."
        confirmLabel="Delete"
      />
    </div>
  )
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Lock, LockOpen, ShieldCheck, UserCheck, UserX, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { errorMessage, problemOf } from '@/api/client'
import { admin } from '@/api/endpoints'
import type { AdminUserSummary, Role } from '@/api/types'
import { AdminPageHeader, DataTable, SearchField, StatTile, TableSkeleton, Td, Th, Toolbar } from '@/components/admin/AdminUI'
import { AddressLines } from '@/components/account/AddressForm'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { Badge, Card, EmptyState, ErrorState, PageSpinner } from '@/components/ui/Feedback'
import { Field, Select, Switch, Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { OrderStatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatMoney, formatNumber, initials } from '@/lib/format'
import { useListParams } from '@/lib/listParams'

function UserFlags({ user }: { user: AdminUserSummary }) {
  return (
    <div className="flex flex-wrap gap-1">
      {user.roles.includes('ADMIN') && <Badge tone="brand">Admin</Badge>}
      {!user.enabled && <Badge tone="danger">Disabled</Badge>}
      {user.locked && <Badge tone="warning">Locked</Badge>}
      {!user.emailVerified && <Badge>Unverified</Badge>}
    </div>
  )
}

export function AdminCustomersPage() {
  useDocumentTitle('Customers')
  const { get, page, set, setPage } = useListParams()
  const enabled = get('enabled')
  const query = {
    q: get('q'),
    role: (get('role') || undefined) as Role | undefined,
    enabled: enabled === '' ? undefined : enabled === 'true',
    sort: get('sort'),
    page,
    size: 25,
  }
  const users = useQuery({ queryKey: ['admin', 'users', query], queryFn: () => admin.users(query), placeholderData: keepPreviousData })

  return (
    <div>
      <AdminPageHeader title="Customers" description="Accounts, roles and access." />
      <Card padded={false}>
        <Toolbar>
          <SearchField key={query.q} value={query.q} onChange={(q) => set({ q })} placeholder="Search name or e-mail" />
          <Select value={get('role')} onChange={(e) => set({ role: e.target.value })} className="w-auto py-2" aria-label="Role">
            <option value="">All roles</option>
            <option value="CUSTOMER">Customers</option>
            <option value="ADMIN">Admins</option>
          </Select>
          <Select value={enabled} onChange={(e) => set({ enabled: e.target.value })} className="w-auto py-2" aria-label="Account status">
            <option value="">Any status</option>
            <option value="true">Active</option>
            <option value="false">Disabled</option>
          </Select>
          <Select value={query.sort} onChange={(e) => set({ sort: e.target.value })} className="w-auto py-2" aria-label="Sort">
            <option value="">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name">Name</option>
            <option value="email">E-mail</option>
            <option value="last_login">Last sign-in</option>
          </Select>
          <span className="ml-auto text-sm text-fg-muted">{users.data && `${formatNumber(users.data.totalElements)} accounts`}</span>
        </Toolbar>
        {users.isPending ? (
          <TableSkeleton cols={6} />
        ) : users.isError ? (
          <ErrorState onRetry={() => void users.refetch()} />
        ) : users.data.content.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No accounts found" />
        ) : (
          <DataTable className={cn(users.isPlaceholderData && 'opacity-60')}>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Flags</Th>
                <Th>Joined</Th>
                <Th>Last sign-in</Th>
                <Th className="text-right">Orders</Th>
                <Th className="text-right">Spent</Th>
              </tr>
            </thead>
            <tbody>
              {users.data.content.map((u) => (
                <tr key={u.id} className="hover:bg-subtle/60">
                  <Td>
                    <Link to={`/admin/customers/${u.id}`} className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold">{initials(u.firstName, u.lastName)}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium hover:underline">
                          {u.firstName} {u.lastName}
                        </span>
                        <span className="block truncate text-xs text-fg-muted">{u.email}</span>
                      </span>
                    </Link>
                  </Td>
                  <Td>
                    <UserFlags user={u} />
                  </Td>
                  <Td className="text-fg-muted">{formatDate(u.createdAt)}</Td>
                  <Td className="text-fg-muted">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</Td>
                  <Td className="text-right tabular-nums">{u.orderCount}</Td>
                  <Td className="text-right tabular-nums">{formatMoney(u.totalSpent)}</Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>
      {users.data && <Pagination className="mt-6" page={users.data.page} totalPages={users.data.totalPages} onChange={setPage} />}
    </div>
  )
}

export function AdminCustomerDetailPage() {
  const { id = '' } = useParams()
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const key = ['admin', 'user', id]
  const detail = useQuery({ queryKey: key, queryFn: () => admin.user(Number(id)) })
  const orders = useQuery({
    queryKey: ['admin', 'orders', { userId: id }],
    queryFn: () => admin.orders({ userId: Number(id), size: 10 }),
  })
  useDocumentTitle(detail.data ? `${detail.data.summary.firstName} ${detail.data.summary.lastName}` : 'Customer')
  const [statusOpen, setStatusOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [roleChange, setRoleChange] = useState<Role[] | null>(null)

  const apply = (summary: AdminUserSummary, message: string) => {
    queryClient.setQueryData(key, (old: typeof detail.data) => (old ? { ...old, summary } : old))
    void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    toast.success(message)
  }
  const setStatus = useMutation({
    mutationFn: (enabled: boolean) => admin.setUserStatus(Number(id), enabled, reason.trim() || undefined),
    onSuccess: (summary) => {
      setStatusOpen(false)
      setReason('')
      apply(summary, summary.enabled ? 'Account enabled' : 'Account disabled and signed out everywhere')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const unlock = useMutation({
    mutationFn: () => admin.unlockUser(Number(id)),
    onSuccess: (summary) => apply(summary, 'Account unlocked'),
    onError: (error) => toast.error(errorMessage(error)),
  })
  const setRoles = useMutation({
    mutationFn: (roles: Role[]) => admin.setUserRoles(Number(id), roles),
    onSuccess: (summary) => {
      setRoleChange(null)
      apply(summary, 'Roles updated')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (detail.isPending) return <PageSpinner />
  if (detail.isError) {
    return problemOf(detail.error)?.status === 404 ? (
      <EmptyState title="Account not found" action={<Link to="/admin/customers" className="underline">Back to customers</Link>} />
    ) : (
      <ErrorState onRetry={() => void detail.refetch()} />
    )
  }
  const { summary: u, phone, addresses } = detail.data
  const isSelf = me?.id === u.id
  const isAdmin = u.roles.includes('ADMIN')

  return (
    <div className="space-y-6">
      <Link to="/admin/customers" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Customers
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-lg font-semibold text-white">{initials(u.firstName, u.lastName)}</span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {u.firstName} {u.lastName}
            </h1>
            <p className="text-sm text-fg-muted">
              {u.email}
              {phone && ` · ${phone}`}
            </p>
            <div className="mt-2">
              <UserFlags user={u} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {u.locked && (
            <Button variant="outline" onClick={() => unlock.mutate()} loading={unlock.isPending} icon={<LockOpen className="h-4 w-4" />}>
              Unlock
            </Button>
          )}
          {!isSelf &&
            (u.enabled ? (
              <Button variant="outline" onClick={() => setStatusOpen(true)} icon={<UserX className="h-4 w-4" />}>
                Disable account
              </Button>
            ) : (
              <Button onClick={() => setStatus.mutate(true)} loading={setStatus.isPending} icon={<UserCheck className="h-4 w-4" />}>
                Enable account
              </Button>
            ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile label="Orders" value={u.orderCount} />
        <StatTile label="Total spent" value={formatMoney(u.totalSpent)} />
        <StatTile label="Member since" value={formatDate(u.createdAt)} />
        <StatTile label="Last sign-in" value={u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card padded={false}>
          <div className="flex items-center justify-between px-6 pt-6 pb-2">
            <h2 className="font-semibold">Recent orders</h2>
            <Link to={`/admin/orders?q=${encodeURIComponent(u.email)}`} className="text-sm text-fg-muted hover:text-fg">
              All orders
            </Link>
          </div>
          {orders.isPending ? (
            <TableSkeleton rows={3} cols={4} />
          ) : (orders.data?.content.length ?? 0) === 0 ? (
            <p className="px-6 pb-6 text-sm text-fg-muted">No orders yet.</p>
          ) : (
            <DataTable className="px-2">
              <tbody>
                {orders.data!.content.map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <Link to={`/admin/orders/${o.id}`} className="font-mono text-xs font-semibold hover:underline">
                        {o.orderNumber}
                      </Link>
                    </Td>
                    <Td className="text-fg-muted">{formatDate(o.createdAt)}</Td>
                    <Td>
                      <OrderStatusBadge status={o.status} />
                    </Td>
                    <Td className="text-right tabular-nums">{formatMoney(o.grandTotal, o.currency)}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </Card>
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4" /> Roles
            </h2>
            <Switch
              label="Administrator"
              description={isSelf ? "You can't remove your own admin role." : 'Full access to the admin dashboard.'}
              checked={isAdmin}
              disabled={isSelf || setRoles.isPending}
              onChange={(checked) => setRoleChange(checked ? ['CUSTOMER', 'ADMIN'] : ['CUSTOMER'])}
            />
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <Lock className="h-3.5 w-3.5" /> Role and status changes are written to the audit log.
            </p>
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Addresses</h2>
            {addresses.length === 0 ? (
              <p className="text-sm text-fg-muted">No saved addresses.</p>
            ) : (
              <ul className="space-y-4">
                {addresses.map((a) => (
                  <li key={a.id}>
                    {a.isDefault && <Badge tone="brand" className="mb-1">Default</Badge>}
                    <AddressLines address={a} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        onConfirm={() => setStatus.mutate(false)}
        loading={setStatus.isPending}
        title={`Disable ${u.firstName}'s account?`}
        description="They will be signed out on every device immediately and won't be able to sign in until re-enabled."
        confirmLabel="Disable account"
      >
        <Field label="Reason" hint="Recorded in the audit log." className="mt-4">
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} />}
        </Field>
      </ConfirmDialog>
      <ConfirmDialog
        open={roleChange !== null}
        onClose={() => setRoleChange(null)}
        onConfirm={() => roleChange && setRoles.mutate(roleChange)}
        loading={setRoles.isPending}
        tone={roleChange?.includes('ADMIN') ? 'danger' : 'primary'}
        title={roleChange?.includes('ADMIN') ? `Grant admin access to ${u.firstName}?` : `Remove admin access from ${u.firstName}?`}
        description={
          roleChange?.includes('ADMIN')
            ? 'Admins can manage products, orders, refunds and other accounts.'
            : 'They will keep their customer account and order history.'
        }
        confirmLabel={roleChange?.includes('ADMIN') ? 'Grant admin' : 'Remove admin'}
      />
    </div>
  )
}

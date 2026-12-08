import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, SlidersHorizontal, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { admin } from '@/api/endpoints'
import type { InventoryRow, InventoryTransactionType } from '@/api/types'
import { AdminPageHeader, DataTable, SearchField, StatTile, TableSkeleton, Td, Th, Toolbar } from '@/components/admin/AdminUI'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal, Sheet } from '@/components/ui/Overlay'
import { StockBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatDateTime, formatNumber, titleCase } from '@/lib/format'
import { useListParams } from '@/lib/listParams'

const ADJUSTMENTS: { type: InventoryTransactionType; label: string; help: string }[] = [
  { type: 'RESTOCK', label: 'Restock', help: 'Received new stock (adds units).' },
  { type: 'RETURN', label: 'Customer return', help: 'Returned items back in sellable condition (adds units).' },
  { type: 'DAMAGE', label: 'Damage / loss', help: 'Damaged, lost or stolen units (removes units).' },
  { type: 'ADJUSTMENT', label: 'Correction', help: 'Stock-count correction; use a negative number to remove.' },
]

export function InventoryPage() {
  useDocumentTitle('Inventory')
  const { get, page, set, setPage } = useListParams()
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null)
  const [history, setHistory] = useState<InventoryRow | null>(null)
  const query = { q: get('q'), status: get('status'), sort: get('sort'), page, size: 25 }
  const rows = useQuery({ queryKey: ['admin', 'inventory', query], queryFn: () => admin.inventory(query), placeholderData: keepPreviousData })
  const summary = useQuery({ queryKey: ['admin', 'inventory', 'summary'], queryFn: admin.inventorySummary })

  return (
    <div>
      <AdminPageHeader title="Inventory" description="Every stock movement is recorded in an append-only ledger." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Out of stock" value={summary.data?.outOfStock ?? '—'} loading={summary.isPending} />
        <StatTile label="Low stock" value={summary.data?.lowStock ?? '—'} loading={summary.isPending} />
        <StatTile label="Products tracked" value={rows.data ? formatNumber(rows.data.totalElements) : '—'} hint={query.status ? 'Matching current filter' : undefined} loading={rows.isPending} />
      </div>
      <Card padded={false}>
        <Toolbar>
          <SearchField key={query.q} value={query.q} onChange={(q) => set({ q })} placeholder="Search product or SKU" />
          <div className="flex rounded-full border border-line p-0.5 text-sm" role="group" aria-label="Stock filter">
            {[
              ['', 'All'],
              ['ATTENTION', 'Needs attention'],
              ['LOW', 'Low'],
              ['OUT', 'Out'],
            ].map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={query.status === value}
                onClick={() => set({ status: value })}
                className={cn('rounded-full px-3 py-1.5 transition', query.status === value ? 'bg-fg text-canvas' : 'text-fg-muted hover:text-fg')}
              >
                {label}
              </button>
            ))}
          </div>
          <Select value={query.sort} onChange={(e) => set({ sort: e.target.value })} className="w-auto py-2" aria-label="Sort">
            <option value="">Lowest stock first</option>
            <option value="quantity_desc">Highest stock first</option>
            <option value="sold">Best selling</option>
            <option value="name">Name</option>
          </Select>
        </Toolbar>
        {rows.isPending ? (
          <TableSkeleton cols={6} />
        ) : rows.isError ? (
          <ErrorState onRetry={() => void rows.refetch()} />
        ) : rows.data.content.length === 0 ? (
          <EmptyState icon={<Warehouse className="h-6 w-6" />} title="Nothing here" description="No products match this filter." />
        ) : (
          <DataTable className={cn(rows.isPlaceholderData && 'opacity-60')}>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Status</Th>
                <Th className="text-right">On hand</Th>
                <Th className="text-right">Threshold</Th>
                <Th className="text-right">Sold</Th>
                <Th>Updated</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.data.content.map((row) => (
                <tr key={row.productId}>
                  <Td>
                    <Link to={`/admin/products/${row.productId}`} className="font-medium hover:underline">
                      {row.productName}
                    </Link>
                    <span className="block font-mono text-xs text-fg-muted">
                      {row.sku}
                      {row.productStatus !== 'PUBLISHED' && <Badge className="ml-2">{row.productStatus.toLowerCase()}</Badge>}
                    </span>
                  </Td>
                  <Td>
                    <StockBadge status={row.stockStatus} />
                  </Td>
                  <Td className="text-right font-semibold tabular-nums">{formatNumber(row.quantity)}</Td>
                  <Td className="text-right tabular-nums">
                    <ThresholdEditor row={row} />
                  </Td>
                  <Td className="text-right tabular-nums">{formatNumber(row.soldCount)}</Td>
                  <Td className="text-fg-muted">{formatDateTime(row.updatedAt)}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setAdjusting(row)} icon={<SlidersHorizontal className="h-3.5 w-3.5" />}>
                        Adjust
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setHistory(row)} aria-label={`Stock history for ${row.productName}`}>
                        <History className="h-4 w-4" />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>
      {rows.data && <Pagination className="mt-6" page={rows.data.page} totalPages={rows.data.totalPages} onChange={setPage} />}
      {adjusting && <AdjustDialog row={adjusting} onClose={() => setAdjusting(null)} />}
      <Sheet open={history !== null} onClose={() => setHistory(null)} title={history ? `History · ${history.productName}` : 'History'}>
        {history && <HistoryList productId={history.productId} />}
      </Sheet>
    </div>
  )
}

function ThresholdEditor({ row }: { row: InventoryRow }) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(String(row.lowStockThreshold))
  const save = useMutation({
    mutationFn: (threshold: number) => admin.setThreshold(row.productId, threshold),
    onSuccess: () => {
      toast.success('Threshold updated')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] })
    },
    onError: (error) => {
      setValue(String(row.lowStockThreshold))
      toast.error(errorMessage(error))
    },
  })
  const commit = () => {
    const next = Number(value)
    if (!Number.isInteger(next) || next < 0) return setValue(String(row.lowStockThreshold))
    if (next !== row.lowStockThreshold) save.mutate(next)
  }
  return (
    <Input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      inputMode="numeric"
      aria-label={`Low-stock threshold for ${row.productName}`}
      className="ml-auto w-20 py-1.5 text-right"
    />
  )
}

function AdjustDialog({ row, onClose }: { row: InventoryRow; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [type, setType] = useState<InventoryTransactionType>('RESTOCK')
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const parsed = Number(quantity)
  const valid = quantity.trim() !== '' && Number.isInteger(parsed) && parsed !== 0 && (type === 'ADJUSTMENT' || parsed > 0)
  const delta = !valid ? 0 : type === 'DAMAGE' ? -Math.abs(parsed) : type === 'ADJUSTMENT' ? parsed : Math.abs(parsed)
  const after = row.quantity + delta

  const save = useMutation({
    mutationFn: () => admin.adjustStock(row.productId, type, parsed, note.trim() || undefined),
    onSuccess: (result) => {
      toast.success(`Stock for ${row.productName} is now ${result.quantity}`)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description={`${row.productName} · ${row.quantity} on hand`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!valid || after < 0}>
            Record adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium">Reason</legend>
          {ADJUSTMENTS.map((option) => (
            <label key={option.type} className={cn('cursor-pointer rounded-xl border p-3 text-sm transition', type === option.type ? 'border-brand-600 ring-4 ring-brand-500/15' : 'border-line hover:border-fg-subtle')}>
              <input type="radio" name="adjustment-type" value={option.type} checked={type === option.type} onChange={() => setType(option.type)} className="sr-only" />
              <span className="font-medium">{option.label}</span>
              <span className="mt-0.5 block text-xs text-fg-muted">{option.help}</span>
            </label>
          ))}
        </fieldset>
        <Field label="Quantity" error={quantity && !valid ? (type === 'ADJUSTMENT' ? 'Enter a non-zero whole number' : 'Enter a positive whole number') : after < 0 ? 'Stock cannot go below zero' : undefined}>
          {(p) => <Input {...p} value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" autoFocus />}
        </Field>
        <Field label="Note" hint="Optional, e.g. a purchase-order or incident reference.">
          {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={255} />}
        </Field>
        {valid && (
          <p className="rounded-xl bg-subtle px-3 py-2 text-sm">
            {row.quantity} → <span className="font-semibold">{after}</span> ({delta > 0 ? '+' : ''}
            {delta})
          </p>
        )}
      </div>
    </Modal>
  )
}

function HistoryList({ productId }: { productId: number }) {
  const [page, setPage] = useState(0)
  const history = useQuery({
    queryKey: ['admin', 'inventory', 'history', productId, page],
    queryFn: () => admin.inventoryHistory(productId, page),
    placeholderData: keepPreviousData,
  })
  if (history.isPending) return <Skeleton className="h-64" />
  if (history.isError) return <ErrorState onRetry={() => void history.refetch()} />
  return (
    <>
      <ul className="divide-y divide-line">
        {history.data.content.map((tx) => (
          <li key={tx.id} className="flex items-start justify-between gap-4 py-3 text-sm">
            <div>
              <p className="font-medium">{titleCase(tx.type)}</p>
              <p className="text-xs text-fg-muted">
                {formatDateTime(tx.createdAt)}
                {tx.referenceId && ` · ${tx.referenceType ?? 'ref'} ${tx.referenceId}`}
              </p>
              {tx.note && <p className="mt-1 text-xs text-fg-muted italic">{tx.note}</p>}
            </div>
            <div className="text-right tabular-nums">
              <p className={cn('font-semibold', tx.quantityChange > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400')}>
                {tx.quantityChange > 0 ? '+' : ''}
                {tx.quantityChange}
              </p>
              <p className="text-xs text-fg-muted">→ {tx.quantityAfter}</p>
            </div>
          </li>
        ))}
      </ul>
      <Pagination className="mt-4" page={history.data.page} totalPages={history.data.totalPages} onChange={setPage} />
    </>
  )
}

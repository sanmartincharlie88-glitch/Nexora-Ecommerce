import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Eye, Package, Pencil, Plus, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { admin, catalog } from '@/api/endpoints'
import type { AdminProduct, ProductStatus } from '@/api/types'
import { AdminPageHeader, DataTable, SearchField, TableSkeleton, Td, Th, Toolbar } from '@/components/admin/AdminUI'
import { ButtonLink } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Commerce'
import { Badge, Card, EmptyState, ErrorState } from '@/components/ui/Feedback'
import { Select } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { StockBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/lib/cn'
import { formatMoney, formatNumber, imageAt } from '@/lib/format'
import { useListParams } from '@/lib/listParams'

const STATUS_TONE = { PUBLISHED: 'success', DRAFT: 'warning', ARCHIVED: 'neutral' } as const

export function AdminProductsPage() {
  useDocumentTitle('Products')
  const queryClient = useQueryClient()
  const { get, page, set, setPage } = useListParams()
  const [archiving, setArchiving] = useState<AdminProduct | null>(null)
  const query = { q: get('q'), status: get('status'), category: get('category'), sort: get('sort'), page, size: 20 }
  const products = useQuery({ queryKey: ['admin', 'products', query], queryFn: () => admin.products(query), placeholderData: keepPreviousData })
  const categories = useQuery({ queryKey: ['categories'], queryFn: catalog.categories, staleTime: 300_000 })

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ProductStatus }) => admin.setProductStatus(id, status),
    onSuccess: (product) => {
      toast.success(`${product.name} is now ${product.status.toLowerCase()}`)
      setArchiving(null)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <div>
      <AdminPageHeader
        title="Products"
        description="Create, edit, publish and archive catalogue items."
        actions={
          <ButtonLink to="/admin/products/new" icon={<Plus className="h-4 w-4" />}>
            New product
          </ButtonLink>
        }
      />
      <Card padded={false}>
        <Toolbar>
          <SearchField key={query.q} value={query.q} onChange={(q) => set({ q })} placeholder="Search name, SKU or brand" />
          <Select value={query.status} onChange={(e) => set({ status: e.target.value })} className="w-auto py-2" aria-label="Status">
            <option value="">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
          <Select value={query.category} onChange={(e) => set({ category: e.target.value })} className="w-auto py-2" aria-label="Category">
            <option value="">All categories</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.slug}>
                {c.parentId ? `— ${c.name}` : c.name}
              </option>
            ))}
          </Select>
          <Select value={query.sort} onChange={(e) => set({ sort: e.target.value })} className="w-auto py-2" aria-label="Sort">
            <option value="">Newest</option>
            <option value="name">Name</option>
            <option value="popular">Best selling</option>
            <option value="price_desc">Price: high to low</option>
            <option value="price_asc">Price: low to high</option>
          </Select>
          <span className="ml-auto text-sm text-fg-muted">{products.data && `${formatNumber(products.data.totalElements)} products`}</span>
        </Toolbar>
        {products.isPending ? (
          <TableSkeleton cols={6} />
        ) : products.isError ? (
          <ErrorState onRetry={() => void products.refetch()} />
        ) : products.data.content.length === 0 ? (
          <EmptyState icon={<Package className="h-6 w-6" />} title="No products found" description="Try another search or filter." />
        ) : (
          <DataTable className={cn(products.isPlaceholderData && 'opacity-60')}>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th>Status</Th>
                <Th>Stock</Th>
                <Th className="text-right">Price</Th>
                <Th className="text-right">Sold</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {products.data.content.map((p) => (
                <tr key={p.id} className="hover:bg-subtle/60">
                  <Td>
                    <div className="flex items-center gap-3">
                      <img src={imageAt(p.images[0]?.url, 96)} alt="" className="h-10 w-10 rounded-lg bg-subtle object-cover" />
                      <div className="min-w-0">
                        <Link to={`/admin/products/${p.id}`} className="block truncate font-medium hover:underline">
                          {p.name}
                        </Link>
                        <span className="font-mono text-xs text-fg-muted">{p.sku}</span>
                      </div>
                      {p.featured && <Badge tone="brand">Featured</Badge>}
                    </div>
                  </Td>
                  <Td className="text-fg-muted">{p.category.name}</Td>
                  <Td>
                    <Badge tone={STATUS_TONE[p.status]}>{p.status.toLowerCase()}</Badge>
                  </Td>
                  <Td>
                    <StockBadge status={p.stockStatus} quantity={p.stockQuantity} />
                  </Td>
                  <Td className="text-right tabular-nums">
                    {formatMoney(p.finalPrice)}
                    {p.finalPrice < p.price && <span className="block text-xs text-fg-subtle line-through">{formatMoney(p.price)}</span>}
                  </Td>
                  <Td className="text-right tabular-nums">{formatNumber(p.soldCount)}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      {p.status === 'PUBLISHED' && (
                        <a href={`/products/${p.slug}`} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-fg" aria-label={`View ${p.name} in store`}>
                          <Eye className="h-4 w-4" />
                        </a>
                      )}
                      <Link to={`/admin/products/${p.id}`} className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-fg" aria-label={`Edit ${p.name}`}>
                        <Pencil className="h-4 w-4" />
                      </Link>
                      {p.status === 'PUBLISHED' ? (
                        <button type="button" onClick={() => setArchiving(p)} className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-fg" aria-label={`Archive ${p.name}`}>
                          <Archive className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setStatus.mutate({ id: p.id, status: 'PUBLISHED' })}
                          className="rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-fg"
                          aria-label={`Publish ${p.name}`}
                        >
                          <Upload className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>
      {products.data && <Pagination className="mt-6" page={products.data.page} totalPages={products.data.totalPages} onChange={setPage} />}
      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        onConfirm={() => archiving && setStatus.mutate({ id: archiving.id, status: 'ARCHIVED' })}
        loading={setStatus.isPending}
        title={`Archive ${archiving?.name ?? 'product'}?`}
        description="Archived products disappear from the store but stay in past orders and reports. You can publish it again later."
        confirmLabel="Archive"
        tone="primary"
      />
    </div>
  )
}

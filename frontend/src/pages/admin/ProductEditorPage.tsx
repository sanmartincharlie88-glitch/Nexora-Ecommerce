import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowUp, ImagePlus, Link2, Plus, Trash, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorCode, errorMessage, problemOf } from '@/api/client'
import { admin, catalog } from '@/api/endpoints'
import type { AdminProduct, Category, ProductInput } from '@/api/types'
import { AdminPageHeader } from '@/components/admin/AdminUI'
import { Button } from '@/components/ui/Button'
import { Card, EmptyState, ErrorState, PageSpinner } from '@/components/ui/Feedback'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Overlay'
import { StockBadge } from '@/components/ui/StatusBadge'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDateTime, formatNumber, imageAt } from '@/lib/format'

const money = z.string().trim().regex(/^\d{1,6}(\.\d{1,2})?$/, 'Enter an amount like 49.99')
const optionalMoney = z.string().trim().regex(/^$|^\d{1,6}(\.\d{1,2})?$/, 'Enter an amount like 39.99')
const wholeNumber = z.string().trim().regex(/^$|^\d{1,7}$/, 'Enter a whole number')

const productSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(160),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{2,63}$/, '3–64 upper-case letters, digits or dashes'),
    slug: z.string().trim().regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lower-case words separated by dashes'),
    brand: z.string().trim().max(80),
    shortDescription: z.string().trim().max(300),
    description: z.string().trim().min(1, 'Enter a description').max(10_000),
    price: money,
    discountPrice: optionalMoney,
    categoryId: z.string().min(1, 'Choose a category'),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
    featured: z.boolean(),
    specifications: z
      .array(z.object({ name: z.string().trim().min(1, 'Name required').max(80), value: z.string().trim().min(1, 'Value required').max(255) }))
      .max(30),
    imageUrls: z.string(),
    initialStock: wholeNumber,
    lowStockThreshold: wholeNumber,
  })
  .refine((v) => v.discountPrice === '' || Number(v.discountPrice) < Number(v.price), {
    path: ['discountPrice'],
    message: 'Sale price must be lower than the regular price',
  })
  .refine(
    (v) =>
      v.imageUrls
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean)
        .every((u) => u.startsWith('https://')),
    { path: ['imageUrls'], message: 'Image URLs must start with https://' },
  )

type ProductForm = z.input<typeof productSchema>

function toForm(product?: AdminProduct): ProductForm {
  return {
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    slug: product?.slug ?? '',
    brand: product?.brand ?? '',
    shortDescription: product?.shortDescription ?? '',
    description: product?.description ?? '',
    price: product ? product.price.toFixed(2) : '',
    discountPrice: product?.discountPrice != null ? product.discountPrice.toFixed(2) : '',
    categoryId: product ? String(product.category.id) : '',
    status: product?.status ?? 'DRAFT',
    featured: product?.featured ?? false,
    specifications: product?.specifications ?? [],
    imageUrls: '',
    initialStock: '',
    lowStockThreshold: product ? String(product.lowStockThreshold) : '5',
  }
}

export function ProductEditorPage() {
  const { id } = useParams()
  const isNew = id === undefined || id === 'new'
  const product = useQuery({ queryKey: ['admin', 'product', id], queryFn: () => admin.product(Number(id)), enabled: !isNew })
  const categories = useQuery({ queryKey: ['categories'], queryFn: catalog.categories, staleTime: 300_000 })
  useDocumentTitle(isNew ? 'New product' : (product.data?.name ?? 'Edit product'))

  if (!isNew && product.isPending) return <PageSpinner />
  if (!isNew && product.isError) {
    return problemOf(product.error)?.status === 404 ? (
      <EmptyState title="Product not found" action={<Link to="/admin/products" className="underline">Back to products</Link>} />
    ) : (
      <ErrorState onRetry={() => void product.refetch()} />
    )
  }
  return <Editor key={product.data?.id ?? 'new'} product={product.data} categories={categories.data ?? []} />
}

function Editor({ product, categories }: { product?: AdminProduct; categories: Category[] }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductForm, unknown, z.output<typeof productSchema>>({ resolver: zodResolver(productSchema), defaultValues: toForm(product) })
  const specs = useFieldArray({ control, name: 'specifications' })

  const submit = handleSubmit(async (values) => {
    const body: ProductInput = {
      name: values.name,
      sku: values.sku,
      slug: values.slug || null,
      brand: values.brand || null,
      shortDescription: values.shortDescription || null,
      description: values.description,
      price: Number(values.price),
      discountPrice: values.discountPrice ? Number(values.discountPrice) : null,
      categoryId: Number(values.categoryId),
      status: values.status,
      featured: values.featured,
      specifications: values.specifications,
      lowStockThreshold: values.lowStockThreshold ? Number(values.lowStockThreshold) : null,
      ...(product
        ? {}
        : {
            imageUrls: values.imageUrls
              .split('\n')
              .map((u) => u.trim())
              .filter(Boolean),
            initialStock: values.initialStock ? Number(values.initialStock) : 0,
          }),
    }
    try {
      const saved = product ? await admin.updateProduct(product.id, body) : await admin.createProduct(body)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.setQueryData(['admin', 'product', String(saved.id)], saved)
      toast.success(product ? 'Product saved' : 'Product created')
      if (product) reset(toForm(saved))
      else navigate(`/admin/products/${saved.id}`, { replace: true })
    } catch (error) {
      const problem = problemOf(error)
      problem?.errors?.forEach((e) => {
        if (e.field in toForm()) setError(e.field as keyof ProductForm, { message: e.message })
      })
      if (errorCode(error) === 'SKU_IN_USE') setError('sku', { message: errorMessage(error) })
      if (errorCode(error) === 'SLUG_IN_USE') setError('slug', { message: errorMessage(error) })
      toast.error(errorMessage(error))
    }
  })

  const remove = useMutation({
    mutationFn: () => admin.deleteProduct(product!.id, true),
    onSuccess: () => {
      toast.success('Product deleted')
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      navigate('/admin/products', { replace: true })
    },
    onError: (error) => {
      setConfirmDelete(false)
      toast.error(errorMessage(error))
    },
  })

  return (
    <div>
      <Link to="/admin/products" className="mb-4 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Products
      </Link>
      <AdminPageHeader
        title={product ? product.name : 'New product'}
        description={product ? `SKU ${product.sku} · updated ${formatDateTime(product.updatedAt)}` : 'Add a product to the catalogue.'}
        actions={
          <>
            {product && (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} icon={<Trash className="h-4 w-4" />}>
                Delete
              </Button>
            )}
            <Button type="submit" form="product-form" loading={isSubmitting} disabled={!!product && !isDirty}>
              {product ? 'Save changes' : 'Create product'}
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
        <form id="product-form" onSubmit={submit} noValidate className="space-y-6">
          <Card className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={errors.name?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...register('name')} />}
            </Field>
            <Field label="SKU" error={errors.sku?.message}>
              {(p) => <Input {...p} {...register('sku')} className="font-mono uppercase" />}
            </Field>
            <Field label="Brand" error={errors.brand?.message}>
              {(p) => <Input {...p} {...register('brand')} />}
            </Field>
            <Field label="URL slug" hint="Leave blank to generate from the name." error={errors.slug?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...register('slug')} className="font-mono" />}
            </Field>
            <Field label="Short description" hint="Shown on product cards and at the top of the product page." error={errors.shortDescription?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...register('shortDescription')} maxLength={300} />}
            </Field>
            <Field label="Description" hint="Plain text; line breaks are kept." error={errors.description?.message} className="sm:col-span-2">
              {(p) => <Textarea {...p} {...register('description')} rows={7} />}
            </Field>
          </Card>

          <Card className="grid gap-4 sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">Pricing</h2>
            <Field label="Price (USD)" error={errors.price?.message}>
              {(p) => <Input {...p} {...register('price')} inputMode="decimal" placeholder="0.00" />}
            </Field>
            <Field label="Sale price (USD)" hint="Optional. Must be lower than the price." error={errors.discountPrice?.message}>
              {(p) => <Input {...p} {...register('discountPrice')} inputMode="decimal" placeholder="—" />}
            </Field>
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Specifications</h2>
              <Button size="sm" variant="outline" onClick={() => specs.append({ name: '', value: '' })} disabled={specs.fields.length >= 30} icon={<Plus className="h-3.5 w-3.5" />}>
                Add row
              </Button>
            </div>
            {specs.fields.length === 0 ? (
              <p className="text-sm text-fg-muted">No specifications yet.</p>
            ) : (
              <ul className="space-y-3">
                {specs.fields.map((field, index) => (
                  <li key={field.id} className="grid grid-cols-[1fr_2fr_auto] items-start gap-2">
                    <Field error={errors.specifications?.[index]?.name?.message}>
                      {(p) => <Input {...p} {...register(`specifications.${index}.name`)} placeholder="Name" aria-label={`Specification ${index + 1} name`} />}
                    </Field>
                    <Field error={errors.specifications?.[index]?.value?.message}>
                      {(p) => <Input {...p} {...register(`specifications.${index}.value`)} placeholder="Value" aria-label={`Specification ${index + 1} value`} />}
                    </Field>
                    <button type="button" onClick={() => specs.remove(index)} className="mt-1.5 rounded-lg p-2 text-fg-muted hover:bg-subtle hover:text-rose-600" aria-label={`Remove specification ${index + 1}`}>
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {!product && (
            <Card className="grid gap-4 sm:grid-cols-2">
              <h2 className="font-semibold sm:col-span-2">Images & stock</h2>
              <Field label="Image URLs" hint="One https URL per line (up to 10). You can upload files after creating the product." error={errors.imageUrls?.message} className="sm:col-span-2">
                {(p) => <Textarea {...p} {...register('imageUrls')} rows={3} className="font-mono text-xs" placeholder="https://images.unsplash.com/photo-…" />}
              </Field>
              <Field label="Initial stock" error={errors.initialStock?.message}>
                {(p) => <Input {...p} {...register('initialStock')} inputMode="numeric" placeholder="0" />}
              </Field>
              <Field label="Low-stock threshold" error={errors.lowStockThreshold?.message}>
                {(p) => <Input {...p} {...register('lowStockThreshold')} inputMode="numeric" />}
              </Field>
            </Card>
          )}
        </form>

        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-semibold">Visibility</h2>
            <Field label="Status" error={errors.status?.message}>
              {(p) => (
                <Select {...p} {...register('status')} form="product-form">
                  <option value="DRAFT">Draft (hidden)</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
              )}
            </Field>
            <Field label="Category" error={errors.categoryId?.message}>
              {(p) => (
                <Select {...p} {...register('categoryId')} form="product-form">
                  <option value="">Choose…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parentId ? `— ${c.name}` : c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Checkbox {...register('featured')} form="product-form" label="Featured" description="Shown on the home page." />
          </Card>
          {product && <ImageManager product={product} />}
          {product && (
            <Card className="space-y-2 text-sm">
              <h2 className="mb-2 font-semibold">Inventory</h2>
              <div className="flex items-center justify-between">
                <span className="text-fg-muted">On hand</span>
                <StockBadge status={product.stockStatus} quantity={product.stockQuantity} />
              </div>
              <div className="flex justify-between">
                <span className="text-fg-muted">Units sold</span>
                <span className="tabular-nums">{formatNumber(product.soldCount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-muted">Rating</span>
                <span>
                  {product.averageRating.toFixed(1)} ({product.reviewCount})
                </span>
              </div>
              <Link to={`/admin/inventory?q=${encodeURIComponent(product.sku)}`} className="inline-block pt-2 font-medium text-brand-700 hover:underline dark:text-brand-300">
                Adjust stock →
              </Link>
            </Card>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Delete this product permanently?"
        description="Products that appear in past orders can't be deleted — archive them instead. This cannot be undone."
        confirmLabel="Delete permanently"
      />
    </div>
  )
}

const MAX_UPLOAD = 5 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

function ImageManager({ product }: { product: AdminProduct }) {
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const images = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)

  const apply = (updated: AdminProduct) => {
    queryClient.setQueryData(['admin', 'product', String(product.id)], updated)
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
  }
  const mutation = useMutation({
    mutationFn: (action: () => Promise<AdminProduct>) => action(),
    onSuccess: apply,
    onError: (error) => toast.error(errorMessage(error)),
  })

  const upload = (file: File) => {
    if (!ACCEPTED.includes(file.type)) return toast.error('Only JPEG, PNG and WebP images are allowed')
    if (file.size > MAX_UPLOAD) return toast.error('Images must be 5 MB or smaller')
    mutation.mutate(() => admin.uploadImage(product.id, file, product.name), { onSuccess: () => toast.success('Image uploaded') })
  }
  const move = (index: number, delta: number) => {
    const ids = images.map((i) => i.id)
    const [moved] = ids.splice(index, 1)
    ids.splice(index + delta, 0, moved)
    mutation.mutate(() => admin.reorderImages(product.id, ids))
  }

  return (
    <Card>
      <h2 className="mb-4 font-semibold">Images</h2>
      {images.length === 0 ? (
        <p className="mb-4 text-sm text-fg-muted">No images yet. The first image is used on product cards.</p>
      ) : (
        <ul className="mb-4 space-y-2">
          {images.map((image, index) => (
            <li key={image.id} className="flex items-center gap-3">
              <img src={imageAt(image.url, 120)} alt={image.altText ?? ''} className="h-14 w-14 rounded-lg bg-subtle object-cover" />
              <span className="flex-1 text-xs text-fg-muted">{index === 0 ? 'Primary' : `Image ${index + 1}`}</span>
              <button type="button" disabled={index === 0 || mutation.isPending} onClick={() => move(index, -1)} className="rounded-lg p-1.5 hover:bg-subtle disabled:opacity-30" aria-label="Move image up">
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" disabled={index === images.length - 1 || mutation.isPending} onClick={() => move(index, 1)} className="rounded-lg p-1.5 hover:bg-subtle disabled:opacity-30" aria-label="Move image down">
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(() => admin.deleteImage(product.id, image.id))}
                className="rounded-lg p-1.5 text-fg-muted hover:bg-subtle hover:text-rose-600"
                aria-label="Delete image"
              >
                <Trash className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPTED.join(',')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) upload(file)
          e.target.value = ''
        }}
      />
      <Button variant="outline" className="w-full" onClick={() => fileInput.current?.click()} loading={mutation.isPending} disabled={images.length >= 10} icon={<ImagePlus className="h-4 w-4" />}>
        Upload image
      </Button>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!url.trim().startsWith('https://')) return toast.error('Enter an https:// image URL')
          mutation.mutate(() => admin.addImageUrl(product.id, url.trim(), product.name), { onSuccess: () => setUrl('') })
        }}
      >
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label="Image URL" className="py-2 text-xs" />
        <Button type="submit" variant="outline" size="icon" aria-label="Add image from URL" disabled={images.length >= 10}>
          <Link2 className="h-4 w-4" />
        </Button>
      </form>
      <p className="mt-2 text-xs text-fg-subtle">JPEG, PNG or WebP up to 5 MB. Files are checked by content, not just extension.</p>
    </Card>
  )
}

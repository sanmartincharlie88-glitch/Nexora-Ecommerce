import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, MessageSquare, Pencil, Star, Trash } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorMessage } from '@/api/client'
import { catalog } from '@/api/endpoints'
import type { Review } from '@/api/types'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { Button, buttonClass } from '../ui/Button'
import { Pagination, Rating } from '../ui/Commerce'
import { Badge, EmptyState, Skeleton } from '../ui/Feedback'
import { Field, Input, Select, Textarea } from '../ui/Field'
import { ConfirmDialog, Modal } from '../ui/Overlay'

const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Choose a rating').max(5),
  title: z.string().trim().min(3, 'Add a short title (3+ characters)').max(120),
  body: z.string().trim().min(10, 'Tell us a little more (10+ characters)').max(2000),
})
type ReviewForm = z.infer<typeof reviewSchema>

export function ProductReviews({ productId, productName }: { productId: number; productName: string }) {
  const { status } = useAuth()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Review | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Review | null>(null)

  const summary = useQuery({ queryKey: ['reviews', productId, 'summary'], queryFn: () => catalog.reviewSummary(productId) })
  const reviews = useQuery({
    queryKey: ['reviews', productId, sort, page, status],
    queryFn: () => catalog.reviews(productId, sort === 'newest' ? undefined : sort, page),
    placeholderData: keepPreviousData,
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['reviews', productId] })
    void queryClient.invalidateQueries({ queryKey: ['product'] })
  }

  const remove = useMutation({
    mutationFn: (id: number) => catalog.deleteReview(id),
    onSuccess: () => {
      toast.success('Your review was deleted')
      setDeleting(null)
      refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const total = summary.data?.reviewCount ?? 0
  const mine = reviews.data?.content.find((r) => r.mine)

  return (
    <section aria-labelledby="reviews-heading" className="grid gap-10 lg:grid-cols-[18rem_1fr]">
      <div>
        <h2 id="reviews-heading" className="text-heading font-semibold text-fg">
          Customer reviews
        </h2>
        {summary.isPending ? (
          <Skeleton className="mt-6 h-40" />
        ) : summary.data ? (
          <div className="mt-6">
            <div className="flex items-center gap-3">
              <span className="text-4xl font-semibold tracking-tight">{summary.data.averageRating.toFixed(1)}</span>
              <div>
                <Rating value={summary.data.averageRating} size="md" />
                <p className="mt-1 text-sm text-fg-muted">
                  Based on {total} {total === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>
            <dl className="mt-6 space-y-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.data.distribution[String(star)] ?? 0
                const pct = total ? Math.round((count / total) * 100) : 0
                return (
                  <div key={star} className="flex items-center gap-3 text-sm">
                    <dt className="flex w-8 items-center gap-0.5 text-fg-muted">
                      {star}
                      <Star className="h-3 w-3" fill="currentColor" strokeWidth={0} aria-hidden />
                    </dt>
                    <dd className="flex flex-1 items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-9 text-right text-xs text-fg-muted tabular-nums">{pct}%</span>
                    </dd>
                  </div>
                )
              })}
            </dl>
          </div>
        ) : null}
        <div className="mt-8 rounded-panel bg-subtle p-5">
          <p className="font-medium">Share your thoughts</p>
          <p className="mt-1 text-sm text-fg-muted">Reviews from customers who bought the product are marked as verified.</p>
          {status === 'authenticated' ? (
            mine ? (
              <Button variant="outline" className="mt-4 w-full" onClick={() => setEditing(mine)} icon={<Pencil className="h-4 w-4" />}>
                Edit your review
              </Button>
            ) : (
              <Button variant="outline" className="mt-4 w-full" onClick={() => setEditing('new')}>
                Write a review
              </Button>
            )
          ) : (
            <Link
              to="/login"
              state={{ from: location.pathname }}
              className={buttonClass('outline', 'md', 'mt-4 w-full')}
            >
              Sign in to write a review
            </Link>
          )}
        </div>
      </div>

      <div>
        {total > 0 && (
          <div className="flex justify-end">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-fg-muted">Sort</span>
              <Select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value)
                  setPage(0)
                }}
                className="w-auto py-2"
              >
                <option value="newest">Most recent</option>
                <option value="highest">Highest rated</option>
                <option value="lowest">Lowest rated</option>
              </Select>
            </label>
          </div>
        )}
        {reviews.isPending ? (
          <div className="mt-6 space-y-6">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : !reviews.data || reviews.data.content.length === 0 ? (
          <EmptyState
            className="py-10"
            icon={<MessageSquare className="h-6 w-6" />}
            title="No reviews yet"
            description={`Be the first to review ${productName}.`}
          />
        ) : (
          <>
            <ul className={cn('divide-y divide-line', reviews.isPlaceholderData && 'opacity-60')}>
              {reviews.data.content.map((review) => (
                <li key={review.id} className="py-6">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Rating value={review.rating} />
                    <h3 className="font-semibold">{review.title}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-fg-muted">{review.body}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-fg-subtle">
                    <span className="font-medium text-fg">{review.authorName}</span>
                    <span>{formatDate(review.createdAt)}</span>
                    {review.verifiedPurchase && (
                      <Badge tone="success">
                        <BadgeCheck className="h-3 w-3" /> Verified purchase
                      </Badge>
                    )}
                    {review.mine && (
                      <span className="ml-auto flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(review)} icon={<Pencil className="h-3.5 w-3.5" />}>
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleting(review)} icon={<Trash className="h-3.5 w-3.5" />}>
                          Delete
                        </Button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={reviews.data.page} totalPages={reviews.data.totalPages} onChange={setPage} className="mt-6" />
          </>
        )}
      </div>

      {editing && (
        <ReviewDialog
          productId={productId}
          review={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete your review?"
        description="This cannot be undone."
        confirmLabel="Delete review"
      />
    </section>
  )
}

function ReviewDialog({
  productId,
  review,
  onClose,
  onSaved,
}: {
  productId: number
  review: Review | null
  onClose: () => void
  onSaved: () => void
}) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ReviewForm>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: review?.rating ?? 0, title: review?.title ?? '', body: review?.body ?? '' },
  })
  const rating = useWatch({ control, name: 'rating' })
  const [hover, setHover] = useState(0)

  const submit = handleSubmit(async (values) => {
    try {
      if (review) await catalog.updateReview(review.id, values)
      else await catalog.createReview(productId, values)
      toast.success(review ? 'Review updated' : 'Thanks for your review!')
      onSaved()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  })

  return (
    <Modal
      open
      onClose={onClose}
      title={review ? 'Edit your review' : 'Write a review'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="review-form" loading={isSubmitting}>
            {review ? 'Save changes' : 'Submit review'}
          </Button>
        </>
      }
    >
      <form id="review-form" onSubmit={submit} className="space-y-5" noValidate>
        <fieldset>
          <legend className="text-sm font-medium">Your rating</legend>
          <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star > 1 ? 's' : ''}`}
                onMouseEnter={() => setHover(star)}
                onClick={() => setValue('rating', star, { shouldValidate: true })}
                className="rounded p-0.5"
              >
                <Star
                  className={cn('h-7 w-7 transition', (hover || rating) >= star ? 'text-amber-400' : 'text-line')}
                  fill="currentColor"
                  strokeWidth={0}
                />
              </button>
            ))}
          </div>
          {errors.rating && <p className="mt-1 text-xs font-medium text-rose-600">{errors.rating.message}</p>}
        </fieldset>
        <Field label="Title" error={errors.title?.message}>
          {(props) => <Input {...props} {...register('title')} maxLength={120} placeholder="Sum it up in a few words" />}
        </Field>
        <Field label="Review" error={errors.body?.message}>
          {(props) => <Textarea {...props} {...register('body')} rows={5} maxLength={2000} placeholder="What did you like or dislike?" />}
        </Field>
      </form>
    </Modal>
  )
}

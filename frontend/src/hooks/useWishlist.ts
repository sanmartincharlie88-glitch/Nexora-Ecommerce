import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '@/api/client'
import { account } from '@/api/endpoints'
import { useAuth } from './useAuth'

export function useWishlist() {
  const { status } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const ids = useQuery({
    queryKey: ['wishlist', 'ids'],
    queryFn: account.wishlistIds,
    enabled: status === 'authenticated',
    staleTime: 60_000,
  })
  const saved = new Set(ids.data ?? [])

  const toggle = useMutation({
    mutationFn: async (productId: number) => {
      if (saved.has(productId)) await account.removeFromWishlist(productId)
      else await account.addToWishlist(productId)
    },
    onMutate: async (productId) => {
      await queryClient.cancelQueries({ queryKey: ['wishlist', 'ids'] })
      const previous = queryClient.getQueryData<number[]>(['wishlist', 'ids']) ?? []
      queryClient.setQueryData<number[]>(
        ['wishlist', 'ids'],
        previous.includes(productId) ? previous.filter((id) => id !== productId) : [...previous, productId],
      )
      return { previous, wasSaved: previous.includes(productId) }
    },
    onSuccess: (_, __, context) => toast.success(context?.wasSaved ? 'Removed from wishlist' : 'Saved to wishlist'),
    onError: (error, _, context) => {
      queryClient.setQueryData(['wishlist', 'ids'], context?.previous)
      toast.error(errorMessage(error))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  })

  return {
    isSaved: (productId: number) => saved.has(productId),
    /**
     * Saves or removes the product and returns true when that went ahead (the heart flips at once and flips back
     * if the request fails). Returns false when the shopper is sent to sign in instead, or when a change to the
     * same product is still in flight, so rapid repeated clicks cannot race each other.
     */
    toggle: (productId: number): boolean => {
      if (status !== 'authenticated') {
        toast('Sign in to save items to your wishlist')
        navigate('/login', { state: { from: location.pathname + location.search } })
        return false
      }
      if (toggle.isPending && toggle.variables === productId) return false
      toggle.mutate(productId)
      return true
    },
  }
}

import { useSearchParams } from 'react-router'

/** URL-backed list state for admin tables: filters survive reloads and are shareable. */
export function useListParams() {
  const [params, setParams] = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0)
  const set = (changes: Record<string, string | number | undefined | null>, keepPage = false) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === null || value === '') next.delete(key)
          else next.set(key, String(value))
        }
        if (!keepPage) next.delete('page')
        return next
      },
      { replace: true },
    )
  return { get, page, set, setPage: (p: number) => set({ page: p || undefined }, true) }
}

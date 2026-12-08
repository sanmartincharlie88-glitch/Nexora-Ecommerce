import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { Toaster } from 'sonner'
import { useTheme } from '@/hooks/useTheme'
import { createQueryClient } from '@/lib/queryClient'
import { router } from './router'

function ThemedToaster() {
  const { theme } = useTheme()
  // --nx-toast-lift is set while the mobile purchase bar is on screen, so toasts never sit on top of it.
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      richColors
      closeButton
      offset={{ bottom: 'calc(24px + var(--nx-toast-lift, 0px))' }}
      mobileOffset={{ bottom: 'calc(16px + var(--nx-toast-lift, 0px))' }}
    />
  )
}

export function App() {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
        <ThemedToaster />
      </MotionConfig>
    </QueryClientProvider>
  )
}

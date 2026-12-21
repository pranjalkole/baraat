import { createRootRoute, Outlet } from '@tanstack/react-router'
import { PwaPrompt } from '../components/PwaPrompt'

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen bg-ivory text-ink">
      <Outlet />
      <PwaPrompt />
    </div>
  ),
})

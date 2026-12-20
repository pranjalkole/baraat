import { createRootRoute, Outlet } from '@tanstack/react-router'

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen bg-ivory text-ink">
      <Outlet />
    </div>
  ),
})

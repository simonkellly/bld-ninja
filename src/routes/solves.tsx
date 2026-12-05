import { createFileRoute, Navigate } from '@tanstack/react-router'
import { layoutSwitch } from '@/lib/layout-switch'
import SolvesScreen from '@/mobile/screens/solves-screen'

// The desktop shows solves in the timer sidebar, so this tab only exists on phones.
export const Route = createFileRoute('/solves')({
  component: layoutSwitch(SolvesScreen, () => <Navigate to="/timer" />),
})

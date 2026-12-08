import { createFileRoute, Navigate } from '@tanstack/react-router'
import { layoutSwitch } from '@/lib/layout-switch'
import SolvesScreen from '@/mobile/screens/solves-screen'

export const Route = createFileRoute('/solves')({
  component: layoutSwitch(SolvesScreen, () => <Navigate to="/timer" />),
})

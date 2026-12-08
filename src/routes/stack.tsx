import { createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { layoutSwitch } from '@/lib/layout-switch';

const StackScreen = lazy(() => import('@/stack/ui/stack-screen'));

function MobileStack() {
  return (
    <Suspense fallback={<div className="absolute inset-0 bg-black" />}>
      <StackScreen />
    </Suspense>
  );
}

function DesktopStack() {
  return (
    <div className="flex min-h-0 flex-1 justify-center p-4">
      <div className="relative h-full w-full max-w-[430px] overflow-hidden rounded-[32px] border-small border-default-200">
        <MobileStack />
      </div>
    </div>
  );
}

export const Route = createFileRoute('/stack')({
  component: layoutSwitch(MobileStack, DesktopStack),
});

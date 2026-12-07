import { createFileRoute } from '@tanstack/react-router';
import { layoutSwitch } from '@/lib/layout-switch';
import StackScreen from '@/stack/ui/stack-screen';

function DesktopStack() {
  return (
    <div className="flex min-h-0 flex-1 justify-center p-4">
      <div className="relative h-full w-full max-w-[430px] overflow-hidden rounded-[32px] border-small border-default-200">
        <StackScreen />
      </div>
    </div>
  );
}

export const Route = createFileRoute('/stack')({
  component: layoutSwitch(StackScreen, DesktopStack),
});

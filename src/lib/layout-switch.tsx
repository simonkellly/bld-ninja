import type { ComponentType } from 'react';
import { useIsMobile } from '@/lib/platform';

export function layoutSwitch(Mobile: ComponentType, Desktop: ComponentType) {
  return function LayoutSwitch() {
    return useIsMobile() ? <Mobile /> : <Desktop />;
  };
}

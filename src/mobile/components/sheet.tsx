import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader } from '@heroui/react';
import type { ReactNode } from 'react';

type SheetProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  full?: boolean;
  doneLabel?: string;
};

export default function Sheet({ isOpen, onOpenChange, title, subtitle, children, footer, full, doneLabel = 'Done' }: SheetProps) {
  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      placement="bottom"
      hideCloseButton
      scrollBehavior="inside"
      classNames={{
        base: `m-0 rounded-t-[28px] rounded-b-none ${full ? 'sheet-full' : 'sheet-auto'}`,
        backdrop: 'bg-black/60',
      }}
    >
      <DrawerContent>
        {onClose => (
          <>
            <div className="flex justify-center pt-2.5" aria-hidden="true">
              <div className="h-[5px] w-10 rounded-full bg-default-300" />
            </div>
            <DrawerHeader className="flex items-start justify-between gap-3 px-4 pb-2 pt-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="text-[22px] font-bold leading-tight">{title}</h2>
                {subtitle && <p className="text-[13px] font-normal text-default-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="-mr-1 shrink-0 px-1 py-2 text-base font-semibold text-primary"
              >
                {doneLabel}
              </button>
            </DrawerHeader>
            <DrawerBody className="px-4 pb-4">{children}</DrawerBody>
            {footer && (
              <DrawerFooter className="border-t border-divider px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
                {footer}
              </DrawerFooter>
            )}
            {!footer && <div className="h-[env(safe-area-inset-bottom)]" />}
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

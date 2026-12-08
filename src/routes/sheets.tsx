import { createFileRoute } from '@tanstack/react-router';
import { layoutSwitch } from '@/lib/layout-switch';
import DesktopSheetsScreen from '@/sheets/ui/desktop-sheets-screen';
import MobileSheetsScreen from '@/sheets/ui/mobile-sheets-screen';

export const Route = createFileRoute('/sheets')({
  component: layoutSwitch(MobileSheetsScreen, DesktopSheetsScreen),
});

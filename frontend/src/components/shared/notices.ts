import { ArrowUpRight, CalendarClock, CircleX, type LucideIcon, Megaphone, Receipt, Repeat, Trophy, UserPlus, UserRoundX } from 'lucide-react';

export const NOTICE_ICONS: Record<string, LucideIcon> = {
  customer_new: UserPlus,
  payment_succeeded: Receipt,
  payment_failed: CircleX,
  subscription_new: Repeat,
  subscription_canceled: UserRoundX,
  renewal_upcoming: CalendarClock,
  team: ArrowUpRight,
  milestone: Trophy,
  admin: Megaphone,
};

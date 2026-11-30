'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { StaffSession } from '@/lib/staffAuth';
import { getPageTitle } from '@/lib/staffNav';
import { staffBtnPrimary } from '@/lib/staffTheme';
import StaffPunchClock from './StaffPunchClock';

export default function StaffTopBar({ session }: { session: StaffSession }) {
  const pathname = usePathname();
  const { title, subtitle } = getPageTitle(pathname);

  return (
    <header className="bg-white border-b border-gray-200 px-5 py-3 sticky top-0 z-30">
      <div className="flex items-center justify-between w-full">
        <div className="min-w-0 flex-1 pr-3">
          <p className="text-xs sm:text-sm text-gray-500 truncate">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StaffPunchClock session={session} />
          <Link
            href="/staff/tasks"
            className={`lg:hidden px-3 py-1.5 rounded-xl text-xs font-semibold ${staffBtnPrimary}`}
          >
            + Task
          </Link>
          <Link
            href="/staff/profile"
            className="w-9 h-9 rounded-full bg-gray-900 text-white flex items-center justify-center text-xs font-bold hover:opacity-90 active:scale-95 transition-all shadow-sm"
            title={`${session.user.name} — Profile`}
            aria-label="Go to profile"
          >
            {session.user.avatarInitials}
          </Link>
        </div>
      </div>
    </header>
  );
}

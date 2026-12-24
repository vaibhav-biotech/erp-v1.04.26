'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  getStaffSession,
  STAFF_SYNC_EVENT,
  syncStaffFolderFromServer,
  type StaffSession,
} from '@/lib/staffAuth';
import StaffSidebar from './StaffSidebar';
import StaffBottomNav from './StaffBottomNav';
import StaffTopBar from './StaffTopBar';

export default function StaffDashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const s = getStaffSession();
    if (!s) {
      router.replace('/staff/login');
      return;
    }

    const sync = () => {
      void syncStaffFolderFromServer();
    };
    const handleSynced = () => {
      const latest = getStaffSession();
      if (latest) setSession(latest);
    };
    const handleFocus = () => {
      sync();
    };

    sync();
    const poll = window.setInterval(sync, 8000);
    window.addEventListener(STAFF_SYNC_EVENT, handleSynced);
    window.addEventListener('focus', handleFocus);

    const id = window.setTimeout(() => {
      setSession(s);
      setReady(true);
    }, 0);

    return () => {
      window.clearTimeout(id);
      window.clearInterval(poll);
      window.removeEventListener(STAFF_SYNC_EVENT, handleSynced);
      window.removeEventListener('focus', handleFocus);
    };
  }, [router, pathname]);

  if (!ready || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-600 text-sm">Loading…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col lg:flex-row">
      <StaffSidebar role={session.user.role} />
      <div className="flex-1 flex flex-col min-h-screen lg:ml-64 w-full">
        <StaffTopBar session={session} />
        <main className="flex-1 w-full p-4 lg:p-6 space-y-5 pb-24 lg:pb-8">
          {children}
        </main>
        <StaffBottomNav />
      </div>
    </div>
  );
}

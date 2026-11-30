'use client';

import { useMemo, useState, useEffect } from 'react';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import StaffPerformanceBoard from '@/components/staff/StaffPerformanceBoard';
import { getStaffSession, getTasks, getStaffMembersOnly, fetchFreshTasksFromServer } from '@/lib/staffAuth';
import { getCallLogs } from '@/lib/staffContacts';
import type { StaffTask } from '@/lib/staffMockData';

function ReportRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold text-gray-900">{value}</span>
    </div>
  );
}

export default function StaffReportsPage() {
  const session = getStaffSession();
  const userId = session?.user.id;
  const [tasks, setTasks] = useState<StaffTask[]>(() => getTasks());
  const calls = getCallLogs();
  const staffMembers = getStaffMembersOnly();

  useEffect(() => {
    fetchFreshTasksFromServer().then((fresh) => setTasks(fresh));
  }, []);

  const myTasks = useMemo(() => {
    return tasks.filter((t) => t.assigneeId === userId);
  }, [tasks, userId]);

  const completedTasks = myTasks.filter((t) => t.status === 'done').length;
  const pendingTasks = myTasks.filter((t) => t.status !== 'done').length;

  const myCalls = calls.filter((c) => c.staffId === userId);
  const totalCalls = myCalls.length;
  const convertedCalls = myCalls.filter((c) => c.outcome === 'converted').length;

  return (
    <div className="space-y-6">
      {/* Individual Summary Card */}
      <StaffPanel>
        <div className="flex items-center justify-between mb-3">
          <StaffSectionTitle>My Personal Activity Report</StaffSectionTitle>
          <span className="text-xs bg-gray-100 text-gray-700 px-3 py-1 rounded-full font-medium">
            Logged in as {session?.user.name}
          </span>
        </div>
        <div className="space-y-1 text-sm mt-3">
          <ReportRow label="My Tasks Completed" value={`${completedTasks} / ${myTasks.length}`} />
          <ReportRow label="My Pending Tasks" value={pendingTasks} />
          <ReportRow label="My Calls Logged" value={totalCalls} />
          <ReportRow label="My Lead Conversions" value={`${convertedCalls} (Orders / Leads)`} />
        </div>
      </StaffPanel>

      {/* Team-wide Performance Board for Admin */}
      {session?.user.role === 'staff_admin' && (
        <StaffPerformanceBoard
          members={staffMembers}
          tasks={tasks}
        />
      )}
    </div>
  );
}

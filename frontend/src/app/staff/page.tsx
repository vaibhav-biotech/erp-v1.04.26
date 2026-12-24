'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import StaffAssignedAssetsCard from '@/components/staff/StaffAssignedAssetsCard';
import StaffStatCard from '@/components/staff/StaffStatCard';
import StaffTaskDetailModal from '@/components/staff/StaffTaskDetailModal';
import StaffTasksTable from '@/components/staff/StaffTasksTable';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import {
  fetchFreshTasksFromServer,
  getStaffMemberById,
  getStaffSession,
  getTasks,
  reassignTask,
  STAFF_SYNC_EVENT,
  updateTaskStatus,
  type StaffSession,
} from '@/lib/staffAuth';
import {
  formatCallDateTime,
  getCallLogs,
  getContacts,
  getStaffName,
} from '@/lib/staffContacts';
import {
  CALL_OUTCOME_LABELS,
  JOB_ROLE_LABELS,
  TASK_STATUS_LABELS,
  type StaffCallLog,
  type StaffContact,
  type StaffTask,
  type TaskStatus,
} from '@/lib/staffMockData';

export default function StaffDashboardPage() {
  const [session, setSession] = useState<StaffSession | null>(() => getStaffSession());
  const [tasks, setTasks] = useState<StaffTask[]>(() => getTasks());
  const [contacts, setContacts] = useState<StaffContact[]>(() => getContacts());
  const [callLogs, setCallLogs] = useState<StaffCallLog[]>(() => getCallLogs());
  const [selectedTask, setSelectedTask] = useState<StaffTask | null>(null);

  const user = session?.user;
  const userId = user?.id;
  const isAdmin = user?.role === 'staff_admin';

  useEffect(() => {
    fetchFreshTasksFromServer().then((fresh) => setTasks(fresh));
    const onSynced = () => {
      setSession(getStaffSession());
      setTasks(getTasks());
      setContacts(getContacts());
      setCallLogs(getCallLogs());
    };
    window.addEventListener(STAFF_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(STAFF_SYNC_EVENT, onSynced);
  }, []);

  const myTasks = useMemo(() => {
    if (isAdmin) return tasks;
    return tasks.filter((t) => t.assigneeId === userId);
  }, [tasks, userId, isAdmin]);

  const today = new Date().toISOString().slice(0, 10);
  const todayTasks = myTasks.filter((t) => t.scheduledDate === today);
  const doneToday = todayTasks.filter((t) => t.status === 'done').length;
  const pendingToday = todayTasks.filter((t) => t.status !== 'done').length;

  const contactMap = useMemo(() => {
    const map = new Map<string, StaffContact>();
    contacts.forEach((c) => map.set(c.id, c));
    return map;
  }, [contacts]);

  const recentCallLogs = useMemo(
    () => [...callLogs].sort((a, b) => b.calledAt.localeCompare(a.calledAt)).slice(0, 6),
    [callLogs]
  );

  const recentTaskUpdates = useMemo(() => {
    const withActivity = tasks
      .map((t) => {
        const latestComment = t.comments?.length
          ? [...t.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
          : null;
        const activityTime = latestComment?.createdAt || t.completedAt || '';
        return { task: t, latestComment, activityTime };
      })
      .filter((item) => item.latestComment || item.task.status !== 'pending')
      .sort((a, b) => {
        if (a.activityTime && b.activityTime) {
          return b.activityTime.localeCompare(a.activityTime);
        }
        return b.task.scheduledDate.localeCompare(a.task.scheduledDate);
      });
    return withActivity.slice(0, 6);
  }, [tasks]);

  const handleStatusChange = (id: string, status: TaskStatus) => {
    if (updateTaskStatus(id, status)) setTasks(getTasks());
  };

  const handleReassign = (id: string, assigneeId: string) => {
    if (reassignTask(id, assigneeId)) setTasks(getTasks());
  };

  return (
    <>
      {/* Top Welcome Banner for Team Member */}
      {!isAdmin && user && (
        <div className="bg-gradient-to-r from-gray-900 to-gray-800 rounded-3xl p-5 text-white shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                Team Member Portal
              </span>
              <h2 className="text-xl font-bold mt-0.5">Welcome back, {user.name} 👋</h2>
              <p className="text-xs text-gray-300 mt-1">
                Roles: {user.jobRoles.map((r) => JOB_ROLE_LABELS[r] || r).join(', ')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/staff/calendar"
                className="text-xs bg-white/10 hover:bg-white/20 text-white font-medium px-3.5 py-2 rounded-xl transition border border-white/10"
              >
                📅 My Schedule
              </Link>
              <Link
                href="/staff/contacts"
                className="text-xs bg-emerald-500 hover:bg-emerald-600 text-white font-medium px-3.5 py-2 rounded-xl transition shadow-sm"
              >
                📞 My Call List
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Assigned Pages, Channels & Stores Card for Staff */}
      {!isAdmin && user && <StaffAssignedAssetsCard user={user} />}

      {/* Admin Operations Banner */}
      {isAdmin && (
        <div className="bg-gray-900 rounded-3xl p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
              Manager Command Center
            </span>
            <h2 className="text-xl font-bold mt-0.5">Team Operations &amp; Live Updates</h2>
            <p className="text-xs text-gray-300 mt-1">
              Track staff call logs, task progress updates, contact assignments, and performance live.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/staff/team"
              className="text-xs bg-white text-gray-900 font-semibold px-4 py-2 rounded-xl hover:bg-gray-100 transition shadow-sm"
            >
              🏆 Performance &amp; Roster
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StaffStatCard label="Completed" value={doneToday} />
        <StaffStatCard label="Pending" value={pendingToday} />
        <StaffStatCard label="Today" value={todayTasks.length} />
        <StaffStatCard label={isAdmin ? 'Team Total' : 'My Total'} value={myTasks.length} />
      </div>

      {/* Live Staff Call Log Details & Task Updates for Admin */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Latest Staff Call Logs */}
          <StaffPanel>
            <div className="flex items-center justify-between mb-3">
              <StaffSectionTitle>Latest Staff Call Logs</StaffSectionTitle>
              <Link
                href="/staff/contacts"
                className="text-xs font-medium text-gray-700 hover:underline"
              >
                All calls →
              </Link>
            </div>
            {recentCallLogs.length === 0 ? (
              <p className="text-xs text-gray-400 py-6 text-center">No staff calls logged yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {recentCallLogs.map((log) => {
                  const contact = contactMap.get(log.contactId);
                  return (
                    <li
                      key={log.id}
                      className="rounded-2xl border border-gray-100 bg-gray-50/70 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900">
                          {getStaffName(log.staffId)} → {contact?.name || 'Contact'}
                        </span>
                        <span className="text-[11px] text-gray-400 shrink-0">
                          {formatCallDateTime(log.calledAt)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 font-medium text-gray-800">
                          {CALL_OUTCOME_LABELS[log.outcome]}
                        </span>
                        {contact?.phone && <span className="text-gray-500">{contact.phone}</span>}
                        {log.durationMinutes != null && (
                          <span className="text-gray-500">· {log.durationMinutes} min</span>
                        )}
                      </div>
                      {log.notes && (
                        <p className="text-gray-600 pt-0.5 line-clamp-2">{log.notes}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </StaffPanel>

          {/* Latest Task Updates & Completions */}
          <StaffPanel>
            <div className="flex items-center justify-between mb-3">
              <StaffSectionTitle>Recent Task Updates</StaffSectionTitle>
              <Link
                href="/staff/tasks"
                className="text-xs font-medium text-gray-700 hover:underline"
              >
                All tasks →
              </Link>
            </div>
            {recentTaskUpdates.length === 0 ? (
              <p className="text-xs text-gray-400 py-6 text-center">
                No task progress updates yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {recentTaskUpdates.map(({ task, latestComment, activityTime }) => {
                  const assignee = getStaffMemberById(task.assigneeId);
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedTask(task)}
                        className="w-full text-left rounded-2xl border border-gray-100 bg-gray-50/70 hover:bg-gray-100/70 transition p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-gray-900 truncate">
                            {task.title}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-700 shrink-0">
                            {TASK_STATUS_LABELS[task.status]}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-gray-500">
                          <span>Assigned: {assignee?.name ?? '—'}</span>
                          {activityTime && <span>{formatCallDateTime(activityTime)}</span>}
                        </div>
                        {latestComment && (
                          <p className="text-gray-700 pt-0.5 line-clamp-2">
                            <span className="font-medium">{latestComment.authorName}:</span>{' '}
                            {latestComment.text}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </StaffPanel>
        </div>
      )}

      <StaffPanel>
        <div className="flex items-center justify-between mb-4">
          <StaffSectionTitle>{isAdmin ? 'All tasks today' : "Today's tasks"}</StaffSectionTitle>
          <Link href="/staff/tasks" className="text-sm font-medium text-gray-900 hover:underline">
            View all
          </Link>
        </div>
        <StaffTasksTable
          tasks={todayTasks}
          onStatusChange={handleStatusChange}
          onReassign={isAdmin ? handleReassign : undefined}
          onSelectTask={setSelectedTask}
          allowReassign={isAdmin}
          showAssignee={isAdmin}
          showCreatedBy={isAdmin}
        />
      </StaffPanel>

      <Link href="/staff/contacts" className="block">
        <StaffPanel className="hover:border-gray-300 transition-colors">
          <p className="font-semibold text-gray-900">
            {isAdmin ? 'All Contacts & CRM' : 'My Call List'}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            {isAdmin ? 'View and assign company contacts' : 'Your assigned leads and call history'}
          </p>
        </StaffPanel>
      </Link>

      {isAdmin && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Link href="/staff/team" className="block">
            <StaffPanel className="hover:border-gray-300 transition-colors">
              <p className="font-semibold text-gray-900">Manage Team</p>
              <p className="text-sm text-gray-500 mt-1">
                Create staff, assign WhatsApp lines &amp; social handles
              </p>
            </StaffPanel>
          </Link>
          <Link href="/staff/attendance" className="block">
            <StaffPanel className="hover:border-gray-300 transition-colors">
              <p className="font-semibold text-gray-900">Attendance report</p>
              <p className="text-sm text-gray-500 mt-1">Monthly team overview &amp; clock records</p>
            </StaffPanel>
          </Link>
        </div>
      )}

      {selectedTask && (
        <StaffTaskDetailModal
          task={selectedTask}
          isAdmin={Boolean(isAdmin)}
          onClose={() => setSelectedTask(null)}
          onUpdated={() => setTasks(getTasks())}
        />
      )}
    </>
  );
}

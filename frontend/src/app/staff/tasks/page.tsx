'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import StaffTaskDetailModal from '@/components/staff/StaffTaskDetailModal';
import StaffTaskForm from '@/components/staff/StaffTaskForm';
import StaffTasksTable from '@/components/staff/StaffTasksTable';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import {
  fetchFreshTasksFromServer,
  getStaffSession,
  getTasks,
  reassignTask,
  STAFF_SYNC_EVENT,
  updateTaskStatus,
} from '@/lib/staffAuth';
import type { StaffTask, TaskStatus } from '@/lib/staffMockData';

type Tab = 'all' | 'today' | 'upcoming' | 'done';

export default function StaffTasksPage() {
  const [tasks, setTasks] = useState<StaffTask[]>(() => getTasks());
  const [tab, setTab] = useState<Tab>('all');
  const [selectedTask, setSelectedTask] = useState<StaffTask | null>(null);
  const session = getStaffSession();
  const userId = session?.user.id ?? '';
  const isAdmin = session?.user.role === 'staff_admin';

  const reload = useCallback(() => {
    fetchFreshTasksFromServer().then((fresh) => setTasks(fresh));
  }, []);

  useEffect(() => {
    reload();
    const onSynced = () => setTasks(getTasks());
    window.addEventListener(STAFF_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(STAFF_SYNC_EVENT, onSynced);
  }, [reload]);

  const today = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    let list = isAdmin ? tasks : tasks.filter((t) => t.assigneeId === userId);
    if (tab === 'today') list = list.filter((t) => t.scheduledDate === today);
    if (tab === 'upcoming') list = list.filter((t) => t.scheduledDate > today);
    if (tab === 'done') list = list.filter((t) => t.status === 'done');
    return list.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
  }, [tasks, tab, today, userId, isAdmin]);

  const handleStatusChange = (id: string, status: TaskStatus) => {
    if (updateTaskStatus(id, status)) setTasks(getTasks());
  };

  const handleReassign = (id: string, assigneeId: string) => {
    if (reassignTask(id, assigneeId)) setTasks(getTasks());
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'done', label: 'Done' },
  ];

  return (
    <>
      <StaffPanel>
        <StaffTaskForm
          createdById={userId}
          defaultAssigneeId={isAdmin ? undefined : userId}
          isAdmin={isAdmin}
          onCreated={reload}
        />
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${
                tab === t.id
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-50 text-gray-600 border border-gray-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <StaffSectionTitle>{isAdmin ? 'All team tasks' : 'My tasks'}</StaffSectionTitle>
        <p className="text-xs text-gray-500 mt-1 mb-3">
          {isAdmin
            ? 'Delegate, prioritize, and review live task progress & staff updates.'
            : 'Your daily tasks — tap Updates to send progress notes to Admin.'}
        </p>
        <StaffTasksTable
          tasks={filtered}
          onStatusChange={handleStatusChange}
          onReassign={isAdmin ? handleReassign : undefined}
          onSelectTask={setSelectedTask}
          allowReassign={isAdmin}
          showAssignee={isAdmin}
          showCreatedBy
        />
      </StaffPanel>

      {selectedTask && (
        <StaffTaskDetailModal
          task={selectedTask}
          isAdmin={isAdmin}
          onClose={() => setSelectedTask(null)}
          onUpdated={() => setTasks(getTasks())}
        />
      )}
    </>
  );
}

'use client';

import {
  TASK_STATUS_LABELS,
  WORK_TYPE_LABELS,
  type StaffTask,
  type TaskStatus,
  type TaskPriority,
} from '@/lib/staffMockData';
import { getActiveStaffMembers, getStaffMemberById } from '@/lib/staffAuth';
import { FiClock } from 'react-icons/fi';

interface StaffTasksTableProps {
  tasks: StaffTask[];
  onStatusChange?: (id: string, status: TaskStatus) => void;
  onReassign?: (id: string, assigneeId: string) => void;
  onSelectTask?: (task: StaffTask) => void;
  showAssignee?: boolean;
  showCreatedBy?: boolean;
  allowReassign?: boolean;
}

const statusBadge: Record<TaskStatus, string> = {
  pending: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-yellow-100 text-yellow-800',
  done: 'bg-green-100 text-green-800',
};

const priorityBadge: Record<TaskPriority, string> = {
  urgent: 'bg-red-100 text-red-700 border border-red-200',
  high: 'bg-orange-100 text-orange-700 border border-orange-200',
  medium: 'bg-blue-50 text-blue-700 border border-blue-200',
  low: 'bg-gray-100 text-gray-600 border border-gray-200',
};

export default function StaffTasksTable({
  tasks,
  onStatusChange,
  onReassign,
  onSelectTask,
  showAssignee,
  showCreatedBy,
  allowReassign,
}: StaffTasksTableProps) {
  const activeStaff = getActiveStaffMembers();
  const today = new Date().toISOString().slice(0, 10);

  if (tasks.length === 0) {
    return <p className="text-center text-gray-500 py-8 text-sm">No tasks found.</p>;
  }

  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-sm text-left min-w-[700px]">
        <thead>
          <tr className="border-b border-gray-100 text-gray-500 text-xs uppercase tracking-wide">
            <th className="py-3 px-2 font-medium">Task</th>
            <th className="py-3 px-2 font-medium">Priority</th>
            {showAssignee && <th className="py-3 px-2 font-medium">Assigned to</th>}
            <th className="py-3 px-2 font-medium">Scheduled Date</th>
            <th className="py-3 px-2 font-medium">Type</th>
            <th className="py-3 px-2 font-medium">Status</th>
            {showCreatedBy && <th className="py-3 px-2 font-medium">Created by</th>}
            {onStatusChange && <th className="py-3 px-2 font-medium">Update Status</th>}
            {allowReassign && onReassign && <th className="py-3 px-2 font-medium">Reassign</th>}
            {onSelectTask && <th className="py-3 px-2 font-medium">Details</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {tasks.map((task) => {
            const assignee = getStaffMemberById(task.assigneeId);
            const creator = getStaffMemberById(task.createdById);
            const isOverdue = task.status !== 'done' && task.scheduledDate < today;
            const commentCount = task.comments?.length ?? 0;

            return (
              <tr key={task.id} className="hover:bg-gray-50/80 transition-colors">
                <td className="py-3 px-2 font-medium text-gray-900 max-w-[240px]">
                  <div className="flex flex-col">
                    {onSelectTask ? (
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="text-left truncate font-semibold hover:underline"
                      >
                        {task.title}
                      </button>
                    ) : (
                      <span className="truncate font-semibold">{task.title}</span>
                    )}
                    {task.description && (
                      <span className="text-xs text-gray-500 truncate">{task.description}</span>
                    )}
                  </div>
                </td>

                {/* Priority */}
                <td className="py-3 px-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${priorityBadge[task.priority || 'medium']}`}>
                    {(task.priority || 'medium').toUpperCase()}
                  </span>
                </td>

                {showAssignee && (
                  <td className="py-3 px-2 text-gray-600">
                    <span className="font-medium text-gray-800">{assignee?.name ?? '—'}</span>
                    {assignee && !assignee.active ? (
                      <span className="text-[10px] text-red-500 block">Inactive</span>
                    ) : null}
                  </td>
                )}

                {/* Date & Due Time */}
                <td className="py-3 px-2 text-gray-600 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span>{task.scheduledDate === today ? 'Today' : task.scheduledDate}</span>
                    {task.dueTime && (
                      <span className="text-xs text-gray-400 flex items-center gap-0.5">
                        <FiClock size={11} /> {task.dueTime}
                      </span>
                    )}
                    {isOverdue && (
                      <span className="text-[9px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded">
                        OVERDUE
                      </span>
                    )}
                  </div>
                </td>

                <td className="py-3 px-2 text-gray-600 text-xs">
                  <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-medium">
                    {WORK_TYPE_LABELS[task.workType] || task.workType}
                  </span>
                </td>

                <td className="py-3 px-2">
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-semibold ${statusBadge[task.status]}`}
                  >
                    {TASK_STATUS_LABELS[task.status]}
                  </span>
                </td>

                {showCreatedBy && (
                  <td className="py-3 px-2 text-gray-500 text-xs">
                    {creator?.name ?? '—'}
                    {creator?.role === 'staff_admin' ? ' (Admin)' : ''}
                  </td>
                )}

                {onStatusChange && (
                  <td className="py-3 px-2">
                    <select
                      value={task.status}
                      onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
                      className="text-xs border border-gray-200 rounded-xl px-2.5 py-1.5 bg-white outline-none focus:ring-2 focus:ring-gray-300 font-medium"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                    </select>
                  </td>
                )}

                {allowReassign && onReassign && (
                  <td className="py-3 px-2">
                    <select
                      value={task.assigneeId}
                      onChange={(e) => onReassign(task.id, e.target.value)}
                      className="text-xs border border-gray-200 rounded-xl px-2.5 py-1.5 bg-white outline-none focus:ring-2 focus:ring-gray-300"
                    >
                      {activeStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </td>
                )}

                {onSelectTask && (
                  <td className="py-3 px-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="text-xs font-medium px-2.5 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-800"
                    >
                      Updates{commentCount > 0 ? ` (${commentCount})` : ''}
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { createTask, getActiveStaffMembers } from '@/lib/staffAuth';
import { WORK_TYPE_LABELS, type WorkType, type TaskPriority } from '@/lib/staffMockData';
import { FiClock, FiAlertCircle } from 'react-icons/fi';

interface StaffTaskFormProps {
  createdById: string;
  defaultAssigneeId?: string;
  isAdmin: boolean;
  initialDate?: string;
  onCreated?: () => void;
}

export default function StaffTaskForm({
  createdById,
  defaultAssigneeId,
  isAdmin,
  initialDate,
  onCreated,
}: StaffTaskFormProps) {
  const staffList = getActiveStaffMembers();
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState(defaultAssigneeId || staffList[0]?.id || '');
  const [workType, setWorkType] = useState<WorkType>('whatsapp');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [scheduledDate, setScheduledDate] = useState(initialDate || today);
  const [dueTime, setDueTime] = useState('');
  const [description, setDescription] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required');
      return;
    }
    const assignee = isAdmin ? assigneeId : createdById;
    if (!assignee) {
      setError('No staff member to assign');
      return;
    }

    setIsSubmitting(true);
    try {
      await createTask({
        title: title.trim(),
        description: description.trim(),
        assigneeId: assignee,
        workType,
        priority,
        scheduledDate,
        dueTime,
        createdById,
      });

      setTitle('');
      setDescription('');
      setDueTime('');
      setScheduledDate(initialDate || today);
      setShowDetails(false);
      setError('');
      onCreated?.();
    } catch (err: any) {
      setError(err.message || 'Failed to create task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldClass =
    'h-11 border border-gray-200 rounded-2xl px-3 text-sm outline-none bg-white focus:ring-2 focus:ring-gray-400 shrink-0';

  return (
    <form onSubmit={handleSubmit} className="mb-5 pb-5 border-b border-gray-100 space-y-3">
      {error && (
        <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>
      )}

      {/* Primary Row */}
      <div className="flex flex-nowrap gap-2 items-center overflow-x-auto pb-1">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={isAdmin ? 'Assign a new task with title…' : 'Add your task…'}
          className={`${fieldClass} flex-1 min-w-[12rem] max-w-none`}
        />

        {isAdmin && (
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className={`${fieldClass} w-36`}
          >
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        <select
          value={workType}
          onChange={(e) => setWorkType(e.target.value as WorkType)}
          className={`${fieldClass} w-32`}
        >
          {(Object.keys(WORK_TYPE_LABELS) as WorkType[]).map((k) => (
            <option key={k} value={k}>
              {WORK_TYPE_LABELS[k]}
            </option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          className={`${fieldClass} w-28 font-medium`}
        >
          <option value="urgent">🔴 Urgent</option>
          <option value="high">🟠 High</option>
          <option value="medium">🔵 Medium</option>
          <option value="low">⚪ Low</option>
        </select>

        <input
          type="date"
          value={scheduledDate}
          onChange={(e) => setScheduledDate(e.target.value)}
          className={`${fieldClass} w-[9.5rem]`}
        />

        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          className="h-11 px-3 border border-gray-200 rounded-2xl text-xs font-semibold text-gray-600 hover:bg-gray-50 shrink-0"
        >
          {showDetails ? 'Hide Details' : '+ Due / Notes'}
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 shrink-0 whitespace-nowrap bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white px-5 rounded-2xl text-sm font-medium transition"
        >
          {isAdmin ? 'Assign task' : 'Add task'}
        </button>
      </div>

      {/* Expanded Details Row */}
      {showDetails && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-gray-50/70 rounded-2xl border border-gray-100">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Due Time</label>
            <input
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="w-full text-xs h-9 bg-white border border-gray-200 rounded-xl px-3 outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-600 mb-1">Description / Instructions</label>
            <input
              type="text"
              placeholder="Provide extra context, links, or client phone..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-xs h-9 bg-white border border-gray-200 rounded-xl px-3 outline-none"
            />
          </div>
        </div>
      )}
    </form>
  );
}

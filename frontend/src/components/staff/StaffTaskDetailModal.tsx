'use client';

import { useState } from 'react';
import {
  addTaskComment,
  getStaffMemberById,
  updateTaskDetails,
  updateTaskStatus,
} from '@/lib/staffAuth';
import { formatCallDateTime } from '@/lib/staffContacts';
import {
  TASK_STATUS_LABELS,
  WORK_TYPE_LABELS,
  type StaffTask,
  type TaskStatus,
} from '@/lib/staffMockData';

interface StaffTaskDetailModalProps {
  task: StaffTask;
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: (updatedTask?: StaffTask) => void;
}

export default function StaffTaskDetailModal({
  task,
  isAdmin,
  onClose,
  onUpdated,
}: StaffTaskDetailModalProps) {
  const [currentTask, setCurrentTask] = useState<StaffTask>(task);
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignee = getStaffMemberById(currentTask.assigneeId);
  const creator = getStaffMemberById(currentTask.createdById);
  const comments = currentTask.comments || [];
  const checklist = currentTask.checklist || [];

  const handleStatusChange = (status: TaskStatus) => {
    if (updateTaskStatus(currentTask.id, status)) {
      const next: StaffTask = {
        ...currentTask,
        status,
        completedAt: status === 'done' ? currentTask.completedAt || new Date().toISOString() : currentTask.completedAt,
      };
      setCurrentTask(next);
      onUpdated(next);
    }
  };

  const handleToggleChecklist = (itemId: string) => {
    const nextChecklist = checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    if (updateTaskDetails(currentTask.id, { checklist: nextChecklist })) {
      const next: StaffTask = { ...currentTask, checklist: nextChecklist };
      setCurrentTask(next);
      onUpdated(next);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPosting(true);
    setError(null);
    const res = await addTaskComment(currentTask.id, commentText);
    setPosting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCurrentTask(res.task);
    setCommentText('');
    onUpdated(res.task);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl border border-gray-100 shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-gray-100 shrink-0 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900 text-lg leading-snug">
                {currentTask.title}
              </h3>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-gray-500">
                <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-medium">
                  {WORK_TYPE_LABELS[currentTask.workType] || currentTask.workType}
                </span>
                <span className="uppercase font-semibold text-gray-700">
                  Priority: {currentTask.priority || 'medium'}
                </span>
                <span>· Date: {currentTask.scheduledDate}</span>
                {currentTask.dueTime && <span>· Due: {currentTask.dueTime}</span>}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-xs px-3 py-1.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-gray-600 pt-1">
            <span>
              Assigned to: <strong className="text-gray-900">{assignee?.name ?? '—'}</strong>
            </span>
            <span>
              Created by: <strong className="text-gray-900">{creator?.name ?? '—'}</strong>
            </span>
            {currentTask.assignedChannel && (
              <span>
                Channel: <strong className="text-gray-900">{currentTask.assignedChannel}</strong>
              </span>
            )}
          </div>

          {currentTask.description && (
            <p className="text-xs text-gray-700 bg-gray-50 rounded-xl p-3 mt-2 whitespace-pre-wrap">
              {currentTask.description}
            </p>
          )}

          {/* Quick Status Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-gray-600">Status:</label>
              <select
                value={currentTask.status}
                onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                className="text-xs border border-gray-200 rounded-xl px-3 py-1.5 bg-white font-semibold outline-none focus:ring-2 focus:ring-gray-300"
              >
                <option value="pending">{TASK_STATUS_LABELS.pending}</option>
                <option value="in_progress">{TASK_STATUS_LABELS.in_progress}</option>
                <option value="done">{TASK_STATUS_LABELS.done}</option>
              </select>
            </div>
            {currentTask.completedAt && (
              <span className="text-[11px] text-emerald-700 font-medium">
                Completed: {formatCallDateTime(currentTask.completedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Body: Checklist + Progress Updates */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {checklist.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                Checklist ({checklist.filter((c) => c.done).length}/{checklist.length})
              </p>
              <ul className="space-y-1.5">
                {checklist.map((item) => (
                  <li key={item.id}>
                    <label className="flex items-center gap-2.5 text-sm text-gray-800 cursor-pointer bg-gray-50 rounded-xl px-3 py-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => handleToggleChecklist(item.id)}
                        className="rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                      />
                      <span className={item.done ? 'line-through text-gray-400' : ''}>
                        {item.text}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
              Progress Updates &amp; Notes ({comments.length})
            </p>
            {comments.length === 0 ? (
              <p className="text-xs text-gray-400 bg-gray-50 rounded-xl p-4 text-center">
                No updates posted yet.{' '}
                {isAdmin
                  ? 'Staff progress notes will appear here live.'
                  : 'Post an update below so Admin can see your progress.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {[...comments]
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .map((c) => (
                    <li
                      key={c.id}
                      className="rounded-2xl border border-gray-100 bg-gray-50/80 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900">{c.authorName}</span>
                        <span className="text-[11px] text-gray-400">
                          {formatCallDateTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="text-gray-700 whitespace-pre-wrap">{c.text}</p>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>

        {/* Footer: Add Update Form */}
        <form
          onSubmit={handlePostComment}
          className="p-4 border-t border-gray-100 bg-gray-50/60 shrink-0 space-y-2"
        >
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                isAdmin ? 'Add manager note or feedback…' : 'Write a progress update for Admin…'
              }
              className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
            />
            <button
              type="submit"
              disabled={posting || !commentText.trim()}
              className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
            >
              {posting ? 'Saving…' : 'Send Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

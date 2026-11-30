'use client';

import { useEffect, useMemo, useState } from 'react';
import StaffTasksTable from '@/components/staff/StaffTasksTable';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import { dateFromDay, getCalendarCells, todayInMonth } from '@/lib/staffCalendar';
import { formatYearMonth, monthLabel, shiftYearMonth } from '@/lib/staffAttendance';
import {
  getAttendance,
  getStaffMemberById,
  getStaffSession,
  getTasks,
  getActiveStaffMembers,
  reassignTask,
  updateTaskStatus,
  createTask,
  fetchFreshTasksFromServer,
} from '@/lib/staffAuth';
import {
  WORK_TYPE_LABELS,
  type AttendanceStatus,
  type StaffTask,
  type TaskStatus,
  type WorkType,
  type TaskPriority,
} from '@/lib/staffMockData';
import { 
  FiPlus, 
  FiClock, 
  FiCheckCircle, 
  FiAlertCircle, 
  FiCalendar, 
  FiFilter, 
  FiUser, 
  FiX 
} from 'react-icons/fi';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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

type CalendarTab = 'all' | 'my' | 'social_media' | 'whatsapp' | 'sales' | 'operations' | 'overdue';

function taskDayClass(dayTasks: StaffTask[]) {
  if (dayTasks.length === 0) return 'bg-gray-50 text-gray-500 border-gray-100';
  if (dayTasks.every((t) => t.status === 'done')) {
    return 'bg-emerald-500 text-white border-emerald-500 font-semibold';
  }
  if (dayTasks.some((t) => t.status === 'in_progress')) {
    return 'bg-amber-400 text-amber-950 border-amber-400 font-semibold';
  }
  return 'bg-red-500 text-white border-red-500 font-semibold';
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={`w-2.5 h-2.5 rounded-full ${color}`} />
      <span className="text-gray-500 text-xs font-medium">{label}</span>
    </div>
  );
}

export default function StaffCalendarPage() {
  const session = getStaffSession();
  const userId = session?.user.id ?? '';
  const isAdmin = session?.user.role === 'staff_admin';
  const staffList = getActiveStaffMembers();

  const [yearMonth, setYearMonth] = useState(() => formatYearMonth(new Date()));
  const [tasks, setTasks] = useState<StaffTask[]>(() => getTasks());
  const [attendance, setAttendance] = useState(() => getAttendance());
  const [selectedDay, setSelectedDay] = useState<number | null>(() =>
    todayInMonth(formatYearMonth(new Date()))
  );

  // Tab filtering & Staff filtering
  const [activeTab, setActiveTab] = useState<CalendarTab>('all');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');

  // Quick Add Task Modal
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickWorkType, setQuickWorkType] = useState<WorkType>('whatsapp');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');
  const [quickAssigneeId, setQuickAssigneeId] = useState(userId || staffList[0]?.id || '');
  const [quickDueTime, setQuickDueTime] = useState('');
  const [quickDescription, setQuickDescription] = useState('');
  const [isSavingTask, setIsSavingTask] = useState(false);

  // Real-time server sync on mount & polling
  useEffect(() => {
    let mounted = true;
    const syncFreshData = async () => {
      const fresh = await fetchFreshTasksFromServer();
      if (mounted && fresh) {
        setTasks(fresh);
      }
      setAttendance(getAttendance());
    };
    syncFreshData();

    const intervalId = window.setInterval(syncFreshData, 4000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Base tasks: regular staff members only see tasks assigned to them; admin sees all team tasks
  const baseTasks = useMemo(() => {
    if (isAdmin) return tasks;
    return tasks.filter((t) => t.assigneeId === userId);
  }, [tasks, isAdmin, userId]);

  // Filter tasks based on Active Tab and Staff filter
  const filteredTasks = useMemo(() => {
    let result = baseTasks;

    // Staff filter (Admin only)
    if (isAdmin && selectedStaffFilter !== 'all') {
      result = result.filter((t) => t.assigneeId === selectedStaffFilter);
    }

    // Tab filter
    if (activeTab === 'my') {
      result = result.filter((t) => t.assigneeId === userId);
    } else if (activeTab === 'social_media') {
      result = result.filter((t) => t.workType === 'social_media');
    } else if (activeTab === 'whatsapp') {
      result = result.filter((t) => t.workType === 'whatsapp');
    } else if (activeTab === 'sales') {
      result = result.filter((t) => t.workType === 'sales' || t.workType === 'calling');
    } else if (activeTab === 'operations') {
      result = result.filter((t) => t.workType === 'operations' || t.workType === 'packaging');
    } else if (activeTab === 'overdue') {
      result = result.filter((t) => t.status !== 'done' && t.scheduledDate < todayStr);
    }

    return result;
  }, [baseTasks, isAdmin, selectedStaffFilter, activeTab, userId, todayStr]);

  const tasksByDay = useMemo(() => {
    const map: Record<number, StaffTask[]> = {};
    filteredTasks
      .filter((t) => t.scheduledDate.startsWith(yearMonth))
      .forEach((t) => {
        const day = parseInt(t.scheduledDate.slice(8), 10);
        if (!Number.isNaN(day)) {
          if (!map[day]) map[day] = [];
          map[day].push(t);
        }
      });
    return map;
  }, [filteredTasks, yearMonth]);

  const cells = useMemo(() => getCalendarCells(yearMonth), [yearMonth]);

  useEffect(() => {
    const today = todayInMonth(yearMonth);
    setSelectedDay(today ?? 1);
  }, [yearMonth]);

  const selectedDate = selectedDay != null ? dateFromDay(yearMonth, selectedDay) : null;

  const selectedTasks = useMemo(() => {
    if (!selectedDate) return [];
    return filteredTasks
      .filter((t) => t.scheduledDate === selectedDate)
      .sort((a, b) => (a.scheduledTime || a.dueTime || '').localeCompare(b.scheduledTime || b.dueTime || ''));
  }, [filteredTasks, selectedDate]);

  const monthTotal = useMemo(
    () => filteredTasks.filter((t) => t.scheduledDate.startsWith(yearMonth)).length,
    [filteredTasks, yearMonth]
  );

  const handleStatusChange = (id: string, status: TaskStatus) => {
    if (updateTaskStatus(id, status)) {
      setTasks(getTasks());
    }
  };

  const handleReassign = (id: string, assigneeId: string) => {
    if (reassignTask(id, assigneeId)) {
      setTasks(getTasks());
    }
  };

  const handleCreateQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !selectedDate) return;

    setIsSavingTask(true);
    try {
      await createTask({
        title: quickTitle.trim(),
        description: quickDescription.trim(),
        assigneeId: isAdmin ? (quickAssigneeId || userId) : userId,
        workType: quickWorkType,
        priority: quickPriority,
        scheduledDate: selectedDate,
        dueTime: quickDueTime,
        createdById: userId,
      });

      setQuickTitle('');
      setQuickDescription('');
      setQuickDueTime('');
      setIsQuickAddOpen(false);

      // Refresh tasks
      const fresh = await fetchFreshTasksFromServer();
      setTasks(fresh);
    } catch (err) {
      console.error('Failed to create task:', err);
    } finally {
      setIsSavingTask(false);
    }
  };

  const formatSelectedLabel = () => {
    if (!selectedDate) return 'Select a day';
    const d = new Date(selectedDate + 'T12:00:00');
    return d.toLocaleDateString('default', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };

  return (
    <StaffPanel className="p-4 sm:p-6 space-y-6">
      {/* Header with Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <StaffSectionTitle>{isAdmin ? 'Team Calendar' : 'My Schedule & Calendar'}</StaffSectionTitle>
            <span className="text-xs bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-full border border-indigo-100">
              {monthTotal} tasks
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            {isAdmin
              ? 'Track daily assignments across Social Media, WhatsApp, Clients, and Operations in one place.'
              : 'Your assigned daily tasks across Social Media, WhatsApp, Clients, and Operations.'}
          </p>
        </div>

        {/* Month Switcher */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setYearMonth((m) => shiftYearMonth(m, -1))}
            className="w-9 h-9 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 flex items-center justify-center font-bold text-base transition"
            aria-label="Previous month"
          >
            ‹
          </button>
          <span className="text-sm font-semibold text-gray-900 min-w-[130px] text-center">
            {monthLabel(yearMonth)}
          </span>
          <button
            type="button"
            onClick={() => setYearMonth((m) => shiftYearMonth(m, 1))}
            className="w-9 h-9 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 flex items-center justify-center font-bold text-base transition"
            aria-label="Next month"
          >
            ›
          </button>
        </div>
      </div>

      {/* Tabs Bar & Staff Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-gray-50/70 p-2 rounded-2xl border border-gray-100">
        {/* Horizontal Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(isAdmin
            ? [
                { id: 'all', label: 'All Tasks' },
                { id: 'my', label: 'My Tasks' },
                { id: 'social_media', label: '📱 Social Media' },
                { id: 'whatsapp', label: '💬 WhatsApp' },
                { id: 'sales', label: '📞 Sales & Calls' },
                { id: 'operations', label: '📦 Operations' },
                { id: 'overdue', label: '⚠️ Overdue' },
              ]
            : [
                { id: 'all', label: 'My Schedule' },
                { id: 'social_media', label: '📱 Social Media' },
                { id: 'whatsapp', label: '💬 WhatsApp' },
                { id: 'sales', label: '📞 Sales & Calls' },
                { id: 'operations', label: '📦 Operations' },
                { id: 'overdue', label: '⚠️ Overdue' },
              ]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as CalendarTab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-white text-gray-600 hover:bg-gray-100/70 border border-gray-200/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Staff Filter Dropdown */}
        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <FiUser className="text-gray-400 text-sm" />
            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              className="text-xs bg-white border border-gray-200 rounded-xl px-3 py-1.5 outline-none font-medium text-gray-700 focus:ring-2 focus:ring-gray-300"
            >
              <option value="all">All Team Members</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Grid: Calendar on Left, Tasks on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Calendar Grid (7 Cols on LG) */}
        <div className="lg:col-span-7 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
          <div className="grid grid-cols-7 gap-1.5 text-center mb-2">
            {WEEKDAYS.map((day, i) => (
              <div key={`wd-${i}`} className="text-gray-400 font-bold text-xs py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((day, i) => {
              if (day == null) {
                return <div key={`empty-${i}`} className="aspect-square" />;
              }

              const dayTasks = tasksByDay[day] ?? [];
              const count = dayTasks.length;
              const isSelected = selectedDay === day;
              const isToday = todayInMonth(yearMonth) === day;
              const cellColor = count > 0 ? taskDayClass(dayTasks) : 'bg-gray-50 text-gray-600 border-gray-100 hover:bg-gray-100/60';

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`aspect-square rounded-2xl p-1.5 flex flex-col items-center justify-between transition-all border ${
                    isSelected
                      ? 'ring-2 ring-gray-900 ring-offset-2 scale-105 z-10'
                      : ''
                  } ${cellColor}`}
                >
                  <span className={`text-xs ${isToday ? 'underline font-black' : 'font-medium'}`}>
                    {day}
                  </span>
                  {count > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black/20 text-white">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Color Legend */}
          <div className="flex items-center justify-center gap-4 mt-6 pt-4 border-t border-gray-100">
            <Legend color="bg-emerald-500" label="Done" />
            <Legend color="bg-amber-400" label="In Progress" />
            <Legend color="bg-red-500" label="Pending" />
          </div>
        </div>

        {/* Selected Day Task Panel (5 Cols on LG) */}
        <div className="lg:col-span-5 flex flex-col bg-gray-50/50 rounded-2xl border border-gray-200/80 p-4 sm:p-5">
          <div className="flex items-center justify-between pb-3 border-b border-gray-200/60 mb-4">
            <div>
              <h3 className="font-bold text-gray-900 text-sm">{formatSelectedLabel()}</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {selectedTasks.length} task{selectedTasks.length !== 1 ? 's' : ''} scheduled
              </p>
            </div>
            <button
              onClick={() => {
                setQuickAssigneeId(userId || staffList[0]?.id || '');
                setIsQuickAddOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <FiPlus size={14} /> Add Task
            </button>
          </div>

          {/* Task List for Selected Day */}
          <div className="flex-1 overflow-y-auto space-y-3 max-h-[460px] pr-1">
            {selectedTasks.length === 0 ? (
              <div className="text-center py-12 text-gray-400 flex flex-col items-center gap-2">
                <FiCalendar size={28} className="text-gray-300" />
                <p className="text-sm font-medium">No tasks for this day</p>
                <p className="text-xs text-gray-400">Click &quot;Add Task&quot; above to schedule work.</p>
              </div>
            ) : (
              selectedTasks.map((task) => {
                const assignee = getStaffMemberById(task.assigneeId);
                const isOverdue = task.status !== 'done' && task.scheduledDate < todayStr;

                return (
                  <div
                    key={task.id}
                    className="p-3.5 bg-white rounded-xl border border-gray-200/70 shadow-xs space-y-2.5 hover:border-gray-300 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${priorityBadge[task.priority || 'medium']}`}>
                            {(task.priority || 'medium').toUpperCase()}
                          </span>
                          <span className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">
                            {WORK_TYPE_LABELS[task.workType]}
                          </span>
                          {isOverdue && (
                            <span className="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-md animate-pulse">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-gray-900 leading-snug">{task.title}</h4>
                      </div>
                    </div>

                    {task.description && (
                      <p className="text-xs text-gray-600 line-clamp-2">{task.description}</p>
                    )}

                    <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-gray-700">{assignee?.name || 'Unassigned'}</span>
                        {task.dueTime && (
                          <span className="text-gray-400 flex items-center gap-0.5">
                            · <FiClock size={11} /> {task.dueTime}
                          </span>
                        )}
                      </div>

                      <select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-lg border outline-none cursor-pointer ${statusBadge[task.status]}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                      </select>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Quick Add Task Modal */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Add Task for {formatSelectedLabel()}</h3>
                <p className="text-xs text-gray-500">Quickly assign work for this specific day.</p>
              </div>
              <button
                onClick={() => setIsQuickAddOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateQuickTask} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Call client regarding bulk order quotation"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Work Type</label>
                  <select
                    value={quickWorkType}
                    onChange={(e) => setQuickWorkType(e.target.value as WorkType)}
                    className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400 bg-white"
                  >
                    {(Object.keys(WORK_TYPE_LABELS) as WorkType[]).map((k) => (
                      <option key={k} value={k}>
                        {WORK_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Priority</label>
                  <select
                    value={quickPriority}
                    onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
                    className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400 bg-white"
                  >
                    <option value="urgent">🔴 Urgent</option>
                    <option value="high">🟠 High</option>
                    <option value="medium">🔵 Medium</option>
                    <option value="low">⚪ Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {isAdmin ? (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Assignee</label>
                    <select
                      value={quickAssigneeId}
                      onChange={(e) => setQuickAssigneeId(e.target.value)}
                      className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400 bg-white"
                    >
                      {staffList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Assigned To</label>
                    <div className="text-sm font-medium text-gray-800 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 truncate">
                      👤 Myself ({session?.user.name})
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Due Time (Optional)</label>
                  <input
                    type="time"
                    value={quickDueTime}
                    onChange={(e) => setQuickDueTime(e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description / Instructions</label>
                <textarea
                  rows={2}
                  placeholder="Optional details, customer numbers, or instructions..."
                  value={quickDescription}
                  onChange={(e) => setQuickDescription(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-gray-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 border border-gray-300 rounded-xl hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTask}
                  className="px-5 py-2 text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800 rounded-xl disabled:opacity-50"
                >
                  {isSavingTask ? 'Saving...' : 'Save Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </StaffPanel>
  );
}

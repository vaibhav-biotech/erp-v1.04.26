'use client';

import { useMemo, useState } from 'react';
import { StaffPanel, StaffSectionTitle } from './StaffShell';
import { JOB_ROLE_LABELS, type StaffUser, type StaffTask, type StaffJobRole } from '@/lib/staffMockData';
import { getCallLogs } from '@/lib/staffContacts';

interface StaffPerformanceBoardProps {
  members: StaffUser[];
  tasks: StaffTask[];
  onViewMemberTasks?: (memberId: string) => void;
  className?: string;
}

export default function StaffPerformanceBoard({
  members,
  tasks,
  onViewMemberTasks,
  className = '',
}: StaffPerformanceBoardProps) {
  const [timeFilter, setTimeFilter] = useState<'all' | 'month' | 'today'>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);

  const calls = useMemo(() => {
    void tasks;
    void members;
    try {
      return getCallLogs();
    } catch {
      return [];
    }
  }, [tasks, members]);

  // Filter tasks by selected timeframe
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (timeFilter === 'today') return t.scheduledDate === todayStr;
      if (timeFilter === 'month') return t.scheduledDate?.startsWith(currentMonthStr);
      return true;
    });
  }, [tasks, timeFilter, todayStr, currentMonthStr]);

  // Compute leaderboard statistics per member
  const performanceData = useMemo(() => {
    return members
      .filter((m) => m.role === 'staff')
      .map((staff) => {
        const staffTasks = filteredTasks.filter((t) => t.assigneeId === staff.id);
        const doneTasks = staffTasks.filter((t) => t.status === 'done').length;
        const inProgressTasks = staffTasks.filter((t) => t.status === 'in_progress').length;
        const pendingTasks = staffTasks.filter((t) => t.status === 'pending').length;

        // Overdue tasks: scheduled date < today and status is not done
        const overdueTasks = staffTasks.filter(
          (t) => t.status !== 'done' && t.scheduledDate && t.scheduledDate < todayStr
        ).length;

        const staffCalls = calls.filter((c) => c.staffId === staff.id);
        const convCalls = staffCalls.filter((c) => c.outcome === 'converted').length;

        const totalTasks = staffTasks.length;
        const completionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
        const onTimeRate =
          totalTasks > 0 ? Math.round(((totalTasks - overdueTasks) / totalTasks) * 100) : 100;

        return {
          staff,
          totalTasks,
          doneTasks,
          inProgressTasks,
          pendingTasks,
          overdueTasks,
          completionRate,
          onTimeRate,
          totalCalls: staffCalls.length,
          convertedCalls: convCalls,
          conversionRate:
            staffCalls.length > 0 ? Math.round((convCalls / staffCalls.length) * 100) : 0,
        };
      })
      .filter((item) => {
        if (roleFilter !== 'all' && !item.staff.jobRoles.includes(roleFilter as StaffJobRole)) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            item.staff.name.toLowerCase().includes(q) ||
            item.staff.username.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        // Sort primarily by completed tasks, then completion rate
        if (b.doneTasks !== a.doneTasks) return b.doneTasks - a.doneTasks;
        return b.completionRate - a.completionRate;
      });
  }, [members, filteredTasks, calls, todayStr, roleFilter, searchQuery]);

  // Global aggregate metrics
  const totalAssigned = performanceData.reduce((acc, cur) => acc + cur.totalTasks, 0);
  const totalCompleted = performanceData.reduce((acc, cur) => acc + cur.doneTasks, 0);
  const totalOverdue = performanceData.reduce((acc, cur) => acc + cur.overdueTasks, 0);
  const avgCompletionRate =
    totalAssigned > 0 ? Math.round((totalCompleted / totalAssigned) * 100) : 0;

  return (
    <div className={`space-y-5 ${className}`}>
      {/* Top Level Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Team Completion
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">{avgCompletionRate}%</span>
            <span className="text-xs text-gray-500">
              ({totalCompleted}/{totalAssigned} tasks)
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2 mt-3 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                avgCompletionRate >= 80
                  ? 'bg-emerald-500'
                  : avgCompletionRate >= 50
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${avgCompletionRate}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Overdue Tasks
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                totalOverdue > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {totalOverdue}
            </span>
            <span className="text-xs text-gray-500">
              {totalOverdue > 0 ? 'Needs escalation' : 'All on track'}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-3">
            {totalOverdue === 0 ? 'Zero delayed tasks' : `${totalOverdue} tasks past scheduled date`}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Top Performer
          </span>
          <div className="mt-2">
            <span className="text-lg font-bold text-gray-900 truncate block">
              {performanceData[0]?.staff.name || 'No Data'}
            </span>
            <span className="text-xs text-emerald-600 font-medium">
              {performanceData[0] ? `${performanceData[0].doneTasks} tasks finished` : '—'}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-2">Ranked #1 this period</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Active Members
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              {members.filter((m) => m.role === 'staff' && m.active).length}
            </span>
            <span className="text-xs text-gray-500">on roster</span>
          </div>
          <p className="text-xs text-gray-400 mt-3">Tracking real-time output</p>
        </div>
      </div>

      {/* Main Leaderboard Panel */}
      <StaffPanel>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <StaffSectionTitle>Team Performance & Leaderboard</StaffSectionTitle>
            <p className="text-xs text-gray-500 mt-1">
              Live efficiency, on-time task delivery, and customer call outcomes per team member.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe pill tabs */}
            <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTimeFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  timeFilter === 'all'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => setTimeFilter('month')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  timeFilter === 'month'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setTimeFilter('today')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  timeFilter === 'today'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Today
              </button>
            </div>

            {/* Filter by Role */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="text-xs rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-gray-700 outline-none focus:border-gray-900"
            >
              <option value="all">All Departments</option>
              <option value="sales">Sales & Calling</option>
              <option value="whatsapp_manager">WhatsApp Support</option>
              <option value="social_media_manager">Social Media</option>
              <option value="operations">Operations</option>
              <option value="packaging">Packaging</option>
            </select>

            {/* Search Input */}
            <input
              type="text"
              placeholder="Search member..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-gray-700 outline-none focus:border-gray-900 w-36"
            />
          </div>
        </div>

        {/* Leaderboard Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[760px]">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 text-xs uppercase font-medium">
                <th className="py-3 px-3 text-center w-12">Rank</th>
                <th className="py-3 px-3">Team Member</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3 text-center">Tasks Status</th>
                <th className="py-3 px-3 text-center">Completion</th>
                <th className="py-3 px-3 text-center">Overdue</th>
                <th className="py-3 px-3 text-center">Calls / Leads</th>
                <th className="py-3 px-3 text-right">Workload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {performanceData.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    No team members match the selected filter.
                  </td>
                </tr>
              ) : (
                performanceData.map((row, index) => {
                  const isTop3 = index < 3;
                  const rankIcons = ['🥇', '🥈', '🥉'];
                  const scoreColor =
                    row.completionRate >= 80
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : row.completionRate >= 50
                      ? 'text-amber-700 bg-amber-50 border-amber-200'
                      : 'text-rose-700 bg-rose-50 border-rose-200';

                  const pendingLoad = row.pendingTasks + row.inProgressTasks;

                  return (
                    <tr key={row.staff.id} className="hover:bg-gray-50/50 transition-colors">
                      {/* Rank */}
                      <td className="py-3.5 px-3 text-center font-bold text-gray-700 text-sm">
                        {isTop3 ? (
                          <span title={`Rank ${index + 1}`}>{rankIcons[index]}</span>
                        ) : (
                          <span className="text-gray-400 text-xs font-semibold">#{index + 1}</span>
                        )}
                      </td>

                      {/* Member Info */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gray-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {row.staff.avatarInitials}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900 flex items-center gap-1.5">
                              {row.staff.name}
                              {!row.staff.active && (
                                <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-gray-500">@{row.staff.username}</div>
                          </div>
                        </div>
                      </td>

                      {/* Department / Roles */}
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {row.staff.jobRoles.slice(0, 2).map((r) => (
                            <span
                              key={r}
                              className="text-[11px] font-medium bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md"
                            >
                              {JOB_ROLE_LABELS[r] || r}
                            </span>
                          ))}
                          {row.staff.jobRoles.length > 2 && (
                            <span className="text-[10px] text-gray-400 self-center">
                              +{row.staff.jobRoles.length - 2}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Tasks ratio */}
                      <td className="py-3.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1 text-xs">
                          <span className="font-semibold text-emerald-600">{row.doneTasks}</span>
                          <span className="text-gray-400">/</span>
                          <span className="text-gray-600">{row.totalTasks}</span>
                        </div>
                        <div className="text-[10px] text-gray-400">done / assigned</div>
                      </td>

                      {/* Completion Progress Bar */}
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-center max-w-[120px] mx-auto">
                          <div className="flex items-center justify-between w-full mb-1">
                            <span
                              className={`text-[11px] font-bold px-1.5 py-0.2 rounded border ${scoreColor}`}
                            >
                              {row.completionRate}%
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full ${
                                row.completionRate >= 80
                                  ? 'bg-emerald-500'
                                  : row.completionRate >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${row.completionRate}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Overdue */}
                      <td className="py-3.5 px-3 text-center">
                        {row.overdueTasks > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            ⚠️ {row.overdueTasks}
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-600 font-medium">✓ None</span>
                        )}
                      </td>

                      {/* Calls / Leads */}
                      <td className="py-3.5 px-3 text-center">
                        {row.totalCalls > 0 ? (
                          <div>
                            <span className="font-semibold text-gray-900 text-xs">
                              {row.convertedCalls}
                            </span>
                            <span className="text-gray-400 text-xs"> / {row.totalCalls}</span>
                            <div className="text-[10px] text-emerald-600 font-medium">
                              {row.conversionRate}% conv.
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>

                      {/* Workload Status */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                              pendingLoad > 6
                                ? 'bg-amber-100 text-amber-800'
                                : pendingLoad > 0
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {pendingLoad} pending
                          </span>
                          {onViewMemberTasks && (
                            <button
                              type="button"
                              onClick={() => onViewMemberTasks(row.staff.id)}
                              className="text-[11px] text-blue-600 hover:text-blue-800 font-medium mt-1"
                            >
                              View tasks →
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </StaffPanel>
    </div>
  );
}

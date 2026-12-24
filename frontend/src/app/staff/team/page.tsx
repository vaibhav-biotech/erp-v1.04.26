'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import StaffCreateMemberModal from '@/components/staff/StaffCreateMemberModal';
import StaffManageMemberModal from '@/components/staff/StaffManageMemberModal';
import StaffAssignStoresModal from '@/components/staff/StaffAssignStoresModal';
import StaffMarkAttendanceModal from '@/components/staff/StaffMarkAttendanceModal';
import StaffPerformanceBoard from '@/components/staff/StaffPerformanceBoard';
import StaffChannelsModal from '@/components/staff/StaffChannelsModal';
import StaffContactStatusAnalytics from '@/components/staff/StaffContactStatusAnalytics';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import {
  getStaffSession,
  getStaffUsers,
  getTasks,
  fetchFreshTasksFromServer,
  STAFF_SYNC_EVENT,
} from '@/lib/staffAuth';
import { getCallLogs, getContacts } from '@/lib/staffContacts';
import { JOB_ROLE_LABELS, type StaffUser, type StaffTask } from '@/lib/staffMockData';

export default function StaffTeamPage() {
  const router = useRouter();
  const session = getStaffSession();
  const isAdmin = session?.user.role === 'staff_admin';
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'roster'>('leaderboard');
  const [members, setMembers] = useState<StaffUser[]>(() =>
    getStaffUsers().filter((u) => u.role === 'staff')
  );
  const [tasks, setTasks] = useState<StaffTask[]>(() => getTasks());
  const [contacts, setContacts] = useState(() => getContacts());
  const [callLogs, setCallLogs] = useState(() => getCallLogs());
  const [showCreate, setShowCreate] = useState(false);
  const [showChannelsModal, setShowChannelsModal] = useState(false);
  const [markFor, setMarkFor] = useState<StaffUser | null>(null);
  const [manageFor, setManageFor] = useState<StaffUser | null>(null);
  const [storesFor, setStoresFor] = useState<StaffUser | null>(null);

  const reload = useCallback(() => {
    setMembers(getStaffUsers().filter((u) => u.role === 'staff'));
    setContacts(getContacts());
    setCallLogs(getCallLogs());
    fetchFreshTasksFromServer().then((fresh) => setTasks(fresh));
  }, []);

  useEffect(() => {
    fetchFreshTasksFromServer().then((fresh) => setTasks(fresh));
    const onSynced = () => {
      setMembers(getStaffUsers().filter((u) => u.role === 'staff'));
      setTasks(getTasks());
      setContacts(getContacts());
      setCallLogs(getCallLogs());
    };
    window.addEventListener(STAFF_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(STAFF_SYNC_EVENT, onSynced);
  }, []);

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex items-center justify-between border-b border-gray-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('leaderboard')}
            className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
              activeTab === 'leaderboard'
                ? 'bg-gray-900 text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200'
            }`}
          >
            🏆 Performance & Leaderboard
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
                activeTab === 'roster'
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200'
              }`}
            >
              👥 Team Roster & Roles ({members.length})
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowChannelsModal(true)}
              className="text-sm font-medium text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 px-3.5 py-2 rounded-2xl shadow-sm transition"
            >
              ⚙️ Channels & WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="text-sm font-medium text-white bg-gray-900 hover:bg-gray-800 px-4 py-2 rounded-2xl shadow-sm transition"
            >
              + Create staff
            </button>
          </div>
        )}
      </div>

      {/* Tab 1: Staff Performance Board + Per-Staff Contact Analytics */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-6">
          <StaffPerformanceBoard
            members={members}
            tasks={tasks}
            onViewMemberTasks={(memberId) => {
              router.push(`/staff/calendar?assignee=${memberId}`);
            }}
          />
          <StaffContactStatusAnalytics
            period="monthly"
            contacts={contacts}
            callLogs={callLogs}
          />
        </div>
      )}

      {/* Tab 2: Team Roster Table */}
      {activeTab === 'roster' && (
        <StaffPanel>
          <div className="flex items-center justify-between mb-4">
            <StaffSectionTitle>Team Roster</StaffSectionTitle>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[720px]">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500 text-xs uppercase font-medium">
                  <th className="py-3 px-3">Name</th>
                  <th className="py-3 px-3">Username</th>
                  <th className="py-3 px-3">Office Mobile</th>
                  <th className="py-3 px-3">Assigned Roles</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      No staff yet. Tap Create staff to add one.
                    </td>
                  </tr>
                ) : (
                  members.map((m) => (
                    <tr key={m.id} className={!m.active ? 'opacity-60' : 'hover:bg-gray-50/50'}>
                      <td className="py-3.5 px-3 font-semibold text-gray-900">{m.name}</td>
                      <td className="py-3.5 px-3 text-gray-600">@{m.username}</td>
                      <td className="py-3.5 px-3 text-gray-600 text-xs">
                        {m.phone || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-gray-600">
                        <div className="flex flex-wrap gap-1">
                          {m.jobRoles.map((r) => (
                            <span key={r} className="bg-gray-100 px-2 py-0.5 rounded text-gray-700">
                              {JOB_ROLE_LABELS[r]}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                            m.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {m.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setManageFor(m)}
                            className="text-xs font-medium text-gray-800 bg-white border border-gray-200 hover:bg-gray-50 px-2.5 py-1.5 rounded-lg"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setStoresFor(m)}
                            className="text-xs font-medium text-gray-800 bg-white border border-gray-200 hover:bg-gray-50 px-2.5 py-1.5 rounded-lg whitespace-nowrap"
                          >
                            Stores
                          </button>
                          {m.active && (
                            <button
                              type="button"
                              onClick={() => setMarkFor(m)}
                              className="text-xs font-medium text-gray-800 bg-gray-100 hover:bg-gray-200 border border-gray-200 px-2.5 py-1.5 rounded-lg whitespace-nowrap"
                            >
                              Attendance
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </StaffPanel>
      )}

      {showCreate && (
        <StaffCreateMemberModal
          onClose={() => setShowCreate(false)}
          onCreated={reload}
        />
      )}

      {showChannelsModal && (
        <StaffChannelsModal
          onClose={() => setShowChannelsModal(false)}
          onChannelsUpdated={reload}
        />
      )}

      {manageFor && (
        <StaffManageMemberModal
          member={manageFor}
          onClose={() => setManageFor(null)}
          onUpdated={reload}
        />
      )}

      {markFor && (
        <StaffMarkAttendanceModal member={markFor} onClose={() => setMarkFor(null)} />
      )}

      {storesFor && (
        <StaffAssignStoresModal member={storesFor} onClose={() => setStoresFor(null)} />
      )}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import StaffAddContactModal from '@/components/staff/StaffAddContactModal';
import StaffBulkUploadModal from '@/components/staff/StaffBulkUploadModal';
import StaffCallLogsFeed from '@/components/staff/StaffCallLogsFeed';
import StaffContactDetailModal from '@/components/staff/StaffContactDetailModal';
import StaffContactStatusAnalytics from '@/components/staff/StaffContactStatusAnalytics';
import StaffEditContactModal from '@/components/staff/StaffEditContactModal';
import StaffBulkAssignModal from '@/components/staff/StaffBulkAssignModal';
import StaffContactsAnalytics from '@/components/staff/StaffContactsAnalytics';
import StaffContactsTable from '@/components/staff/StaffContactsTable';
import StaffLeadPipelineBoard from '@/components/staff/StaffLeadPipelineBoard';
import StaffLogCallModal from '@/components/staff/StaffLogCallModal';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import {
  getActiveStaffMembers,
  getStaffSession,
  getStaffToken,
  STAFF_SYNC_EVENT,
} from '@/lib/staffAuth';
import {
  CONTACT_STATUS_FILTER_OPTIONS,
  getPeriodStart,
  PAGE_SIZE_OPTIONS,
  sortContacts,
  toggleSort,
  type AnalyticsPeriod,
  type ContactRow,
  type ContactSortKey,
} from '@/lib/staffContactList';
import {
  getCallLogs,
  getContactStatsMap,
  getContacts,
  syncStaffContactsDataFromServer,
  updateContact,
} from '@/lib/staffContacts';
import type { ContactStatus, StaffCallLog, StaffContact } from '@/lib/staffMockData';

function scopeContacts(
  contacts: StaffContact[],
  isAdmin: boolean,
  userId: string,
  assigneeFilter: string
) {
  let list = isAdmin ? contacts : contacts.filter((c) => c.assignedToId === userId);
  if (isAdmin && assigneeFilter !== 'all') {
    list = list.filter((c) => c.assignedToId === assigneeFilter);
  }
  return list;
}

export default function StaffContactsPage() {
  const session = getStaffSession();
  const userId = session?.user.id ?? '';
  const isAdmin = session?.user.role === 'staff_admin';

  const [contacts, setContacts] = useState<StaffContact[]>(() => getContacts());
  const [callLogs, setCallLogs] = useState<StaffCallLog[]>(() => getCallLogs());
  const [viewMode, setViewMode] = useState<'table' | 'pipeline' | 'logs'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContactStatus | 'all'>('all');
  const [sort, setSort] = useState<ContactSortKey>('last_call_desc');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('weekly');
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(50);
  const [page, setPage] = useState(1);
  const [viewContact, setViewContact] = useState<StaffContact | null>(null);
  const [editContact, setEditContact] = useState<StaffContact | null>(null);
  const [logContact, setLogContact] = useState<StaffContact | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const refreshFromCache = useCallback((clearSelection = false) => {
    setContacts(getContacts());
    setCallLogs(getCallLogs());
    if (clearSelection) {
      setSelectedIds(new Set());
    }
  }, []);

  const reload = useCallback(() => {
    refreshFromCache(true);
  }, [refreshFromCache]);

  useEffect(() => {
    const token = getStaffToken();
    if (token) {
      syncStaffContactsDataFromServer(token).then((ok) => {
        if (ok) refreshFromCache(false);
      });
    }

    const onSynced = () => refreshFromCache(false);
    window.addEventListener(STAFF_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(STAFF_SYNC_EVENT, onSynced);
  }, [refreshFromCache]);

  const handleChangeStatus = async (contact: StaffContact, newStatus: ContactStatus) => {
    updateContact(contact.id, { status: newStatus });
    refreshFromCache(false);
  };

  const statsMap = useMemo(() => {
    void callLogs;
    return getContactStatsMap();
  }, [callLogs]);

  const staffOptions = useMemo(() => {
    void contacts;
    return getActiveStaffMembers();
  }, [contacts]);

  const scoped = useMemo(
    () => scopeContacts(contacts, isAdmin, userId, assigneeFilter),
    [contacts, isAdmin, userId, assigneeFilter]
  );

  // Per-status counts within the current staff scope (for filter dropdown counts)
  const statusCounts = useMemo(() => {
    const counts: Record<ContactStatus | 'all', number> = {
      all: scoped.length,
      new: 0,
      contacted: 0,
      callback: 0,
      interested: 0,
      not_interested: 0,
    };
    for (const c of scoped) {
      counts[c.status] = (counts[c.status] || 0) + 1;
    }
    return counts;
  }, [scoped]);

  const analytics = useMemo(() => {
    const periodStart = getPeriodStart(analyticsPeriod).toISOString();
    const contactIds = new Set(scoped.map((c) => c.id));
    const calledInPeriod = new Set<string>();

    for (const log of callLogs) {
      if (contactIds.has(log.contactId) && log.calledAt >= periodStart) {
        calledInPeriod.add(log.contactId);
      }
    }

    let pendingCallback = 0;
    for (const c of scoped) {
      if (c.status === 'callback') pendingCallback++;
    }

    return {
      totalContacts: scoped.length,
      calledInPeriod: calledInPeriod.size,
      pendingCallback,
    };
  }, [scoped, analyticsPeriod, callLogs]);

  const filtered = useMemo(() => {
    let list = scoped;

    if (statusFilter !== 'all') {
      list = list.filter((c) => c.status === statusFilter);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          c.city?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q)
      );
    }

    const rows: ContactRow[] = list.map((c) => {
      const stats = statsMap.get(c.id) ?? { totalCalls: 0, lastCalledAt: null };
      return { ...c, ...stats };
    });

    return sortContacts(rows, sort);
  }, [scoped, statusFilter, search, sort, statsMap]);

  // Keep selectedIds scoped strictly to currently filtered contacts
  const activeSelectedIds = useMemo(() => {
    if (selectedIds.size === 0) return selectedIds;
    const allowed = new Set(filtered.map((c) => c.id));
    const next = new Set<string>();
    selectedIds.forEach((id) => {
      if (allowed.has(id)) next.add(id);
    });
    return next;
  }, [selectedIds, filtered]);

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const scopedLogsCount = useMemo(
    () => (isAdmin ? callLogs.length : callLogs.filter((l) => l.staffId === userId).length),
    [callLogs, isAdmin, userId]
  );

  const hasActiveFilters =
    statusFilter !== 'all' || search.trim().length > 0 || (isAdmin && assigneeFilter !== 'all');

  const resetPage = () => setPage(1);

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setAssigneeFilter('all');
    setSelectedIds(new Set());
    resetPage();
  };

  const handleToggleSelect = (id: string | 'all') => {
    setSelectedIds(() => {
      const next = new Set(activeSelectedIds);
      if (id === 'all') {
        const allOnPage = pageRows.map((r) => r.id);
        const allSelected = allOnPage.length > 0 && allOnPage.every((rid) => next.has(rid));
        if (allSelected) {
          allOnPage.forEach((rid) => next.delete(rid));
        } else {
          allOnPage.forEach((rid) => next.add(rid));
        }
      } else {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filtered.map((c) => c.id)));
  };

  const handleSort = (column: 'name' | 'last_call' | 'calls' | 'status' | 'created') => {
    setSort((s) => toggleSort(s, column));
    resetPage();
  };

  return (
    <div className="space-y-4">
      <StaffContactsAnalytics
        period={analyticsPeriod}
        onPeriodChange={setAnalyticsPeriod}
        totalContacts={analytics.totalContacts}
        calledInPeriod={analytics.calledInPeriod}
        pendingCallback={analytics.pendingCallback}
      />

      {/* Read-only per-staff contact assignment & status analytics for Admin */}
      {isAdmin && (
        <StaffContactStatusAnalytics
          period={analyticsPeriod}
          contacts={contacts}
          callLogs={callLogs}
        />
      )}

      <StaffPanel className="p-3 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <StaffSectionTitle>{isAdmin ? 'All contacts' : 'My call list'}</StaffSectionTitle>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              {isAdmin
                ? 'All staff contacts — sort columns · last call, status & call logs'
                : 'Your assigned contacts — each phone number is unique across the team'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'table'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                📋 Table ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'pipeline'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                📊 Pipeline
              </button>
              <button
                type="button"
                onClick={() => setViewMode('logs')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'logs'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                📞 Call Logs ({scopedLogsCount})
              </button>
            </div>
            {isAdmin && activeSelectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setShowBulkAssign(true)}
                className="text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-2xl"
              >
                Bulk Assign ({activeSelectedIds.size})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="text-sm font-medium text-gray-900 bg-white border border-gray-200 hover:bg-gray-50 px-4 py-2 rounded-2xl"
            >
              + Add contact
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowBulk(true)}
                className="text-sm font-medium text-white bg-gray-900 hover:bg-gray-800 px-4 py-2 rounded-2xl"
              >
                Bulk upload
              </button>
            )}
          </div>
        </div>

        {viewMode !== 'logs' && (
          <div className="space-y-3 mb-4">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              placeholder="Search name, phone, city, email…"
              className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as ContactStatus | 'all');
                  resetPage();
                }}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
              >
                {CONTACT_STATUS_FILTER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label} ({statusCounts[o.value] ?? 0})
                  </option>
                ))}
              </select>

              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value) as (typeof PAGE_SIZE_OPTIONS)[number]);
                  resetPage();
                }}
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>

              {isAdmin && (
                <select
                  value={assigneeFilter}
                  onChange={(e) => {
                    setAssigneeFilter(e.target.value);
                    resetPage();
                  }}
                  className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400 col-span-2 sm:col-span-1"
                >
                  <option value="all">All staff ({contacts.length})</option>
                  {staffOptions.map((m) => {
                    const count = contacts.filter((c) => c.assignedToId === m.id).length;
                    return (
                      <option key={m.id} value={m.id}>
                        {m.name} ({count})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>

            {/* Live Filter & Selection Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gray-50 border border-gray-100 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-gray-700">
                <span>
                  Filtered contacts:{' '}
                  <strong className="text-gray-900">{totalCount.toLocaleString()}</strong>
                  {' '}of{' '}
                  <strong className="text-gray-900">{scoped.length.toLocaleString()}</strong>
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-blue-700 hover:underline font-medium"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full font-semibold ${
                    activeSelectedIds.size > 0
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-gray-200/70 text-gray-600'
                  }`}
                >
                  Selected: {activeSelectedIds.size.toLocaleString()}
                </span>
                {viewMode === 'table' &&
                  totalCount > 0 &&
                  activeSelectedIds.size < totalCount && (
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      className="text-gray-800 bg-white border border-gray-200 hover:bg-gray-100 px-2.5 py-1 rounded-lg font-medium"
                    >
                      Select all {totalCount.toLocaleString()} matching filter
                    </button>
                  )}
                {activeSelectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-gray-600 hover:text-gray-900 underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {viewMode === 'table' ? (
          <StaffContactsTable
            rows={pageRows}
            isAdmin={isAdmin}
            sort={sort}
            onSort={handleSort}
            page={safePage}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
            onView={setViewContact}
            onLogCall={setLogContact}
            selectedIds={activeSelectedIds}
            onToggleSelect={handleToggleSelect}
            onEdit={setEditContact}
          />
        ) : viewMode === 'pipeline' ? (
          <StaffLeadPipelineBoard
            contacts={filtered}
            isAdmin={isAdmin}
            onView={setViewContact}
            onLogCall={setLogContact}
            onEdit={setEditContact}
            onChangeStatus={handleChangeStatus}
          />
        ) : (
          <StaffCallLogsFeed
            logs={callLogs}
            contacts={contacts}
            isAdmin={isAdmin}
            userId={userId}
            onViewContact={setViewContact}
          />
        )}
      </StaffPanel>

      {viewContact && (
        <StaffContactDetailModal
          contact={viewContact}
          isAdmin={isAdmin}
          onClose={() => setViewContact(null)}
          onLogCall={() => {
            setLogContact(viewContact);
            setViewContact(null);
          }}
        />
      )}

      {logContact && (
        <StaffLogCallModal
          contact={logContact}
          staffId={userId}
          onClose={() => setLogContact(null)}
          onSaved={reload}
        />
      )}

      {showAdd && (
        <StaffAddContactModal
          userId={userId}
          isAdmin={isAdmin}
          onClose={() => setShowAdd(false)}
          onCreated={reload}
        />
      )}

      {showBulk && (
        <StaffBulkUploadModal
          defaultAssignedToId={userId}
          isAdmin={isAdmin}
          onClose={() => setShowBulk(false)}
          onImported={reload}
        />
      )}

      {editContact && (
        <StaffEditContactModal
          contact={editContact}
          isAdmin={isAdmin}
          onClose={() => setEditContact(null)}
          onUpdated={reload}
        />
      )}

      {showBulkAssign && (
        <StaffBulkAssignModal
          contactIds={Array.from(activeSelectedIds)}
          onClose={() => setShowBulkAssign(false)}
          onAssigned={reload}
        />
      )}
    </div>
  );
}

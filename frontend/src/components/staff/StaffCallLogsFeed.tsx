'use client';

import { useMemo, useState } from 'react';
import { getActiveStaffMembers } from '@/lib/staffAuth';
import { formatCallDateTime, getStaffName } from '@/lib/staffContacts';
import {
  CALL_OUTCOME_LABELS,
  type CallOutcome,
  type StaffCallLog,
  type StaffContact,
} from '@/lib/staffMockData';
import { getStoreById } from '@/lib/staffStores';

interface StaffCallLogsFeedProps {
  logs: StaffCallLog[];
  contacts: StaffContact[];
  isAdmin: boolean;
  userId: string;
  onViewContact?: (contact: StaffContact) => void;
}

const outcomeBadgeClass: Record<CallOutcome, string> = {
  answered: 'bg-blue-100 text-blue-800',
  no_answer: 'bg-gray-100 text-gray-700',
  busy: 'bg-orange-100 text-orange-800',
  wrong_number: 'bg-rose-100 text-rose-800',
  callback: 'bg-amber-100 text-amber-800',
  converted: 'bg-emerald-100 text-emerald-800',
  create_order: 'bg-green-100 text-green-900',
};

export default function StaffCallLogsFeed({
  logs,
  contacts,
  isAdmin,
  userId,
  onViewContact,
}: StaffCallLogsFeedProps) {
  const [staffFilter, setStaffFilter] = useState('all');
  const [outcomeFilter, setOutcomeFilter] = useState<CallOutcome | 'all'>('all');
  const [search, setSearch] = useState('');

  const staffOptions = useMemo(() => getActiveStaffMembers(), []);
  const contactMap = useMemo(() => {
    const map = new Map<string, StaffContact>();
    contacts.forEach((c) => map.set(c.id, c));
    return map;
  }, [contacts]);

  const filteredLogs = useMemo(() => {
    let list = isAdmin ? logs : logs.filter((l) => l.staffId === userId);
    if (isAdmin && staffFilter !== 'all') {
      list = list.filter((l) => l.staffId === staffFilter);
    }
    if (outcomeFilter !== 'all') {
      list = list.filter((l) => l.outcome === outcomeFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((l) => {
        const contact = contactMap.get(l.contactId);
        return (
          (contact?.name || '').toLowerCase().includes(q) ||
          (contact?.phone || '').toLowerCase().includes(q) ||
          (l.notes || '').toLowerCase().includes(q) ||
          getStaffName(l.staffId).toLowerCase().includes(q)
        );
      });
    }
    return [...list].sort((a, b) => b.calledAt.localeCompare(a.calledAt));
  }, [logs, isAdmin, userId, staffFilter, outcomeFilter, search, contactMap]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search contact, phone, staff, or notes…"
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-400"
        />

        <select
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value as CallOutcome | 'all')}
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
        >
          <option value="all">All outcomes</option>
          {(Object.keys(CALL_OUTCOME_LABELS) as CallOutcome[]).map((k) => (
            <option key={k} value={k}>
              {CALL_OUTCOME_LABELS[k]}
            </option>
          ))}
        </select>

        {isAdmin && (
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-gray-400"
          >
            <option value="all">All staff</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Showing <span className="font-semibold text-gray-900">{filteredLogs.length}</span> call log
        {filteredLogs.length !== 1 ? 's' : ''}
      </p>

      {filteredLogs.length === 0 ? (
        <p className="text-center text-gray-500 py-10 text-sm">
          No call logs match your filters yet.
        </p>
      ) : (
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-sm text-left min-w-[760px]">
            <thead>
              <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500">
                <th className="py-3 px-2 font-medium">Date &amp; Time</th>
                {isAdmin && <th className="py-3 px-2 font-medium">Staff</th>}
                <th className="py-3 px-2 font-medium">Contact</th>
                <th className="py-3 px-2 font-medium">Outcome</th>
                <th className="py-3 px-2 font-medium text-center">Duration</th>
                <th className="py-3 px-2 font-medium">Call Notes &amp; Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredLogs.slice(0, 100).map((log) => {
                const contact = contactMap.get(log.contactId);
                return (
                  <tr key={log.id} className="hover:bg-gray-50/80">
                    <td className="py-3 px-2 text-xs text-gray-600 whitespace-nowrap">
                      {formatCallDateTime(log.calledAt)}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-2 text-xs font-semibold text-gray-900 whitespace-nowrap">
                        {getStaffName(log.staffId)}
                      </td>
                    )}
                    <td className="py-3 px-2">
                      {contact ? (
                        <button
                          type="button"
                          onClick={() => onViewContact?.(contact)}
                          className="text-left hover:underline"
                        >
                          <div className="font-medium text-gray-900">{contact.name}</div>
                          <div className="text-xs text-gray-500">{contact.phone}</div>
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">Contact #{log.contactId}</span>
                      )}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-medium ${outcomeBadgeClass[log.outcome]}`}
                      >
                        {CALL_OUTCOME_LABELS[log.outcome]}
                      </span>
                      {log.outcome === 'create_order' && log.orderStoreId && (
                        <div className="text-[11px] text-emerald-700 mt-1">
                          Store: {getStoreById(log.orderStoreId)?.name ?? log.orderStoreId}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-center text-xs text-gray-600 whitespace-nowrap">
                      {log.durationMinutes != null ? `${log.durationMinutes} min` : '—'}
                    </td>
                    <td className="py-3 px-2 text-xs text-gray-700 max-w-xs">
                      {log.notes ? (
                        <p className="whitespace-pre-wrap break-words">{log.notes}</p>
                      ) : (
                        <span className="text-gray-400">No notes</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

'use client';

import { useMemo } from 'react';
import type { ContactRow } from '@/lib/staffContactList';
import type { ContactStatus, StaffContact } from '@/lib/staffMockData';
import { getStaffName, formatCallDateTime } from '@/lib/staffContacts';

interface StaffLeadPipelineBoardProps {
  contacts: ContactRow[];
  isAdmin: boolean;
  onView: (contact: StaffContact) => void;
  onLogCall: (contact: StaffContact) => void;
  onEdit: (contact: StaffContact) => void;
  onChangeStatus?: (contact: StaffContact, newStatus: ContactStatus) => void;
}

const STAGES: { id: ContactStatus; title: string; color: string; badgeClass: string }[] = [
  { id: 'new', title: 'New Leads', color: 'border-blue-400', badgeClass: 'bg-blue-100 text-blue-800' },
  { id: 'contacted', title: 'Contacted', color: 'border-gray-400', badgeClass: 'bg-gray-100 text-gray-800' },
  { id: 'callback', title: 'Callback Needed', color: 'border-amber-400', badgeClass: 'bg-amber-100 text-amber-800' },
  { id: 'interested', title: 'Interested / Hot', color: 'border-emerald-400', badgeClass: 'bg-emerald-100 text-emerald-800' },
  { id: 'not_interested', title: 'Closed / Lost', color: 'border-rose-400', badgeClass: 'bg-rose-100 text-rose-800' },
];

export default function StaffLeadPipelineBoard({
  contacts,
  isAdmin,
  onView,
  onLogCall,
  onEdit,
  onChangeStatus,
}: StaffLeadPipelineBoardProps) {
  const grouped = useMemo(() => {
    const map: Record<ContactStatus, ContactRow[]> = {
      new: [],
      contacted: [],
      callback: [],
      interested: [],
      not_interested: [],
    };
    for (const c of contacts) {
      if (map[c.status]) {
        map[c.status].push(c);
      } else {
        map.new.push(c);
      }
    }
    return map;
  }, [contacts]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5 overflow-x-auto pb-4">
      {STAGES.map((stage) => {
        const items = grouped[stage.id] || [];
        return (
          <div
            key={stage.id}
            className="bg-gray-50/80 rounded-2xl p-3 border border-gray-200/80 flex flex-col min-w-[240px]"
          >
            {/* Stage Header */}
            <div className={`flex items-center justify-between pb-2 mb-3 border-b-2 ${stage.color}`}>
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                {stage.title}
              </h4>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${stage.badgeClass}`}>
                {items.length}
              </span>
            </div>

            {/* Stage Cards */}
            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[680px]">
              {items.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-400 italic">
                  No leads in this stage
                </div>
              ) : (
                items.map((contact) => (
                  <div
                    key={contact.id}
                    className="bg-white rounded-xl p-3 border border-gray-200/70 shadow-sm hover:shadow transition space-y-2"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <div
                          onClick={() => onView(contact)}
                          className="font-semibold text-gray-900 text-sm hover:text-blue-600 cursor-pointer line-clamp-1"
                        >
                          {contact.name}
                        </div>
                        <div className="text-xs text-gray-500 font-mono mt-0.5">
                          {contact.phone}
                        </div>
                      </div>
                      {contact.city && (
                        <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded shrink-0">
                          {contact.city}
                        </span>
                      )}
                    </div>

                    {contact.notes && (
                      <p className="text-xs text-gray-500 line-clamp-2 bg-gray-50 p-1.5 rounded-lg border border-gray-100">
                        {contact.notes}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1 border-t border-gray-100">
                      <span>Calls: {contact.totalCalls}</span>
                      {contact.lastCalledAt && (
                        <span className="text-[10px] text-gray-400">
                          {formatCallDateTime(contact.lastCalledAt).split(',')[0]}
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="text-[10px] text-gray-400">
                        Assigned: <span className="text-gray-700 font-medium">{getStaffName(contact.assignedToId)}</span>
                      </div>
                    )}

                    {/* Quick action buttons */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onLogCall(contact)}
                        className="flex-1 text-xs py-1 px-2 rounded-lg bg-gray-900 hover:bg-gray-800 text-white font-medium text-center"
                      >
                        📞 Call
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(contact)}
                        className="text-xs py-1 px-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 font-medium"
                      >
                        Edit
                      </button>
                      {onChangeStatus && (
                        <select
                          value={contact.status}
                          onChange={(e) => onChangeStatus(contact, e.target.value as ContactStatus)}
                          className="text-[10px] border border-gray-200 rounded-lg px-1 py-1 text-gray-700 bg-white outline-none"
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="callback">Callback</option>
                          <option value="interested">Interested</option>
                          <option value="not_interested">Lost</option>
                        </select>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

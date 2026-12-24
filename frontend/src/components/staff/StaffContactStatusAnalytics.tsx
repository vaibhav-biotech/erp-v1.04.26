'use client';

import { useMemo } from 'react';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import { getStaffContactSummaries } from '@/lib/staffContacts';
import {
  ANALYTICS_PERIOD_LABELS,
  type AnalyticsPeriod,
} from '@/lib/staffContactList';
import type { StaffContact, StaffCallLog } from '@/lib/staffMockData';

interface StaffContactStatusAnalyticsProps {
  period: AnalyticsPeriod;
  /** Passed to trigger recomputation when live data syncs */
  contacts?: StaffContact[];
  callLogs?: StaffCallLog[];
  title?: string;
}

export default function StaffContactStatusAnalytics({
  period,
  contacts,
  callLogs,
  title = 'Staff Contact Assignment & Status Analytics',
}: StaffContactStatusAnalyticsProps) {
  const summaries = useMemo(() => {
    void contacts;
    void callLogs;
    return getStaffContactSummaries(period).sort((a, b) => b.total - a.total);
  }, [period, contacts, callLogs]);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        total: acc.total + s.total,
        new: acc.new + s.byStatus.new,
        contacted: acc.contacted + s.byStatus.contacted,
        callback: acc.callback + s.byStatus.callback,
        interested: acc.interested + s.byStatus.interested,
        not_interested: acc.not_interested + s.byStatus.not_interested,
        calledInPeriod: acc.calledInPeriod + s.calledInPeriod,
        neverCalled: acc.neverCalled + s.neverCalled,
      }),
      {
        total: 0,
        new: 0,
        contacted: 0,
        callback: 0,
        interested: 0,
        not_interested: 0,
        calledInPeriod: 0,
        neverCalled: 0,
      }
    );
  }, [summaries]);

  if (summaries.length === 0) {
    return null;
  }

  return (
    <StaffPanel className="p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <StaffSectionTitle>{title}</StaffSectionTitle>
          <p className="text-xs text-gray-500 mt-0.5">
            Read-only overview of assigned contacts and lead statuses per staff member (
            {ANALYTICS_PERIOD_LABELS[period].toLowerCase()} calls).
          </p>
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 self-start sm:self-auto">
          Analytics only
        </span>
      </div>

      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-sm text-left min-w-[760px]">
          <thead>
            <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500">
              <th className="py-2.5 px-2 font-medium">Staff Member</th>
              <th className="py-2.5 px-2 font-medium text-center">Assigned</th>
              <th className="py-2.5 px-2 font-medium text-center">New</th>
              <th className="py-2.5 px-2 font-medium text-center">Contacted</th>
              <th className="py-2.5 px-2 font-medium text-center">Callback</th>
              <th className="py-2.5 px-2 font-medium text-center">Interested</th>
              <th className="py-2.5 px-2 font-medium text-center">Not Int.</th>
              <th className="py-2.5 px-2 font-medium text-center">Never Called</th>
              <th className="py-2.5 px-2 font-medium text-right">Reach Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {summaries.map((s) => {
              const reached = Math.max(0, s.total - s.neverCalled);
              const reachPct = s.total > 0 ? Math.round((reached / s.total) * 100) : 0;

              return (
                <tr key={s.staffId} className="hover:bg-gray-50/70">
                  <td className="py-3 px-2">
                    <div className="font-semibold text-gray-900">{s.staffName}</div>
                    <div className="text-[11px] text-gray-400">@{s.username}</div>
                  </td>
                  <td className="py-3 px-2 text-center font-bold text-gray-900">
                    {s.total.toLocaleString()}
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-block min-w-[28px] px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                      {s.byStatus.new}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-block min-w-[28px] px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                      {s.byStatus.contacted}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-block min-w-[28px] px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800">
                      {s.byStatus.callback}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-block min-w-[28px] px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                      {s.byStatus.interested}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center">
                    <span className="inline-block min-w-[28px] px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700">
                      {s.byStatus.not_interested}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-center text-xs font-semibold text-gray-600">
                    {s.neverCalled}
                  </td>
                  <td className="py-3 px-2 text-right">
                    <div className="inline-flex flex-col items-end w-28">
                      <span className="text-xs font-semibold text-gray-800">
                        {reachPct}%{' '}
                        <span className="text-[10px] font-normal text-gray-400">
                          ({reached}/{s.total})
                        </span>
                      </span>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full mt-1 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${reachPct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50/70 text-xs font-semibold text-gray-700">
              <td className="py-2.5 px-2">Team Total ({summaries.length} staff)</td>
              <td className="py-2.5 px-2 text-center text-gray-900">{totals.total}</td>
              <td className="py-2.5 px-2 text-center text-blue-700">{totals.new}</td>
              <td className="py-2.5 px-2 text-center text-gray-700">{totals.contacted}</td>
              <td className="py-2.5 px-2 text-center text-amber-800">{totals.callback}</td>
              <td className="py-2.5 px-2 text-center text-emerald-700">{totals.interested}</td>
              <td className="py-2.5 px-2 text-center text-rose-700">{totals.not_interested}</td>
              <td className="py-2.5 px-2 text-center text-gray-700">{totals.neverCalled}</td>
              <td className="py-2.5 px-2 text-right text-gray-600">
                {totals.calledInPeriod} called ({ANALYTICS_PERIOD_LABELS[period].toLowerCase()})
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </StaffPanel>
  );
}

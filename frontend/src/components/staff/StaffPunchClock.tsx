'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiFetchStaffAttendance, apiPunchAttendance } from '@/lib/staffApi';
import { getStaffToken, type StaffSession } from '@/lib/staffAuth';
import type { StaffAttendance } from '@/lib/staffMockData';

export default function StaffPunchClock({ session }: { session: StaffSession }) {
  const [record, setRecord] = useState<StaffAttendance | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState('');

  const todayStr = new Date().toISOString().split('T')[0];

  // Live digital clock display
  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch today's attendance record
  const loadTodayAttendance = useCallback(async () => {
    const token = getStaffToken();
    if (!token) return;
    try {
      const res = await apiFetchStaffAttendance(token);
      if (res.ok && res.records) {
        const myRecord = res.records.find(
          (r) => r.staffId === session.user.id && r.date === todayStr
        );
        if (myRecord) {
          setRecord(myRecord);
        }
      }
    } catch {
      // Fallback
    }
  }, [session.user.id, todayStr]);

  useEffect(() => {
    loadTodayAttendance();
  }, [loadTodayAttendance]);

  const handlePunch = async (action: 'in' | 'out') => {
    const token = getStaffToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiPunchAttendance(token, action);
      if (res.ok && res.record) {
        setRecord(res.record);
      }
    } catch (e) {
      console.error('Punch failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const isPunchedIn = Boolean(record?.punchIn);
  const isPunchedOut = Boolean(record?.punchOut);

  return (
    <div className="flex items-center gap-2">
      {/* Time & Shift Status display */}
      <div className="hidden sm:flex flex-col items-end mr-1 text-right">
        <span className="text-xs font-mono font-medium text-gray-700">{currentTime}</span>
        <span className="text-[10px] text-gray-400">
          {isPunchedOut
            ? `Shift Ended (${record?.punchOut})`
            : isPunchedIn
            ? `Active since ${record?.punchIn}`
            : 'Not Clocked In'}
        </span>
      </div>

      {/* Button Controls */}
      {!isPunchedIn ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => handlePunch('in')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition active:scale-95 disabled:opacity-50"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          {loading ? 'Clocking in…' : 'Clock In'}
        </button>
      ) : !isPunchedOut ? (
        <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <span className="text-xs font-semibold text-emerald-800">On Duty</span>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePunch('out')}
            className="ml-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200 transition"
          >
            {loading ? '…' : 'Clock Out'}
          </button>
        </div>
      ) : (
        <div className="inline-flex items-center gap-1.5 bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700">
          <span>✓ Shift Complete</span>
        </div>
      )}
    </div>
  );
}

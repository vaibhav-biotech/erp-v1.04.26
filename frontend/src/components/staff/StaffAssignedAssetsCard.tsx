'use client';

import { useEffect, useMemo, useState } from 'react';
import { StaffPanel, StaffSectionTitle } from '@/components/staff/StaffShell';
import { apiFetchStaffChannels } from '@/lib/staffApi';
import { getStaffToken } from '@/lib/staffAuth';
import { getStoresForStaff } from '@/lib/staffStores';
import type { StaffCompanyChannel, StaffUser } from '@/lib/staffMockData';

interface StaffAssignedAssetsCardProps {
  user: Omit<StaffUser, 'password'>;
  title?: string;
}

const PLATFORM_STYLES: Record<string, { label: string; icon: string; badge: string }> = {
  facebook: { label: 'Facebook Page', icon: '📘', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  instagram: { label: 'Instagram', icon: '📸', badge: 'bg-pink-50 text-pink-700 border-pink-200' },
  youtube: { label: 'YouTube', icon: '▶️', badge: 'bg-red-50 text-red-700 border-red-200' },
  pinterest: { label: 'Pinterest', icon: '📌', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  whatsapp: { label: 'WhatsApp', icon: '💬', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  other: { label: 'Channel', icon: '🌐', badge: 'bg-gray-50 text-gray-700 border-gray-200' },
};

function guessPlatform(raw: string, channels: StaffCompanyChannel[]): {
  platform: string;
  label?: string;
} {
  const normalized = raw.trim().toLowerCase();
  const match = channels.find(
    (ch) =>
      ch.name.trim().toLowerCase() === normalized ||
      `${ch.name} (${ch.label})`.trim().toLowerCase() === normalized ||
      `${ch.platform}: ${ch.name}`.trim().toLowerCase() === normalized
  );
  if (match) {
    return { platform: match.platform || 'other', label: match.label };
  }
  if (normalized.includes('facebook') || normalized.includes('fb')) return { platform: 'facebook' };
  if (normalized.includes('instagram') || normalized.startsWith('@')) return { platform: 'instagram' };
  if (normalized.includes('youtube') || normalized.includes('yt')) return { platform: 'youtube' };
  if (normalized.includes('pinterest')) return { platform: 'pinterest' };
  return { platform: 'other' };
}

export default function StaffAssignedAssetsCard({
  user,
  title = 'My Assigned Pages, Channels & Stores',
}: StaffAssignedAssetsCardProps) {
  const [channels, setChannels] = useState<StaffCompanyChannel[]>([]);

  useEffect(() => {
    const token = getStaffToken();
    if (!token) return;
    apiFetchStaffChannels(token)
      .then((res) => {
        if (res.ok) setChannels(res.channels);
      })
      .catch(() => {});
  }, []);

  const socialAccounts = useMemo(
    () => (Array.isArray(user.assignedSocialAccounts) ? user.assignedSocialAccounts.filter(Boolean) : []),
    [user.assignedSocialAccounts]
  );

  const whatsappLines = useMemo(
    () => (Array.isArray(user.assignedWhatsAppLines) ? user.assignedWhatsAppLines.filter(Boolean) : []),
    [user.assignedWhatsAppLines]
  );

  const stores = useMemo(() => getStoresForStaff(user.id), [user.id]);

  const totalAssigned = socialAccounts.length + whatsappLines.length + stores.length;

  return (
    <StaffPanel className="p-4 sm:p-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <StaffSectionTitle>{title}</StaffSectionTitle>
          <p className="text-xs text-gray-500 mt-0.5">
            Brand pages, WhatsApp lines, and stores assigned to your account by Admin.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
          {totalAssigned} assigned
        </span>
      </div>

      {totalAssigned === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/70 p-5 text-center">
          <p className="text-sm font-medium text-gray-700">No pages, channels, or stores assigned yet</p>
          <p className="text-xs text-gray-500 mt-1">
            Ask Admin to assign your Facebook/Instagram pages, WhatsApp lines, or stores in Team Roster.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Social Media Pages */}
          <div className="rounded-2xl border border-pink-100 bg-pink-50/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                📸 Social Pages
              </h4>
              <span className="text-[11px] font-semibold text-pink-700">
                {socialAccounts.length}
              </span>
            </div>
            {socialAccounts.length === 0 ? (
              <p className="text-xs text-gray-400 italic">None assigned</p>
            ) : (
              <ul className="space-y-1.5">
                {socialAccounts.map((acc) => {
                  const info = guessPlatform(acc, channels);
                  const style = PLATFORM_STYLES[info.platform] || PLATFORM_STYLES.other;
                  return (
                    <li
                      key={acc}
                      className={`rounded-xl border px-2.5 py-2 text-xs ${style.badge}`}
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        <span>{style.icon}</span>
                        <span className="break-all">{acc}</span>
                      </div>
                      <div className="text-[10px] opacity-80 mt-0.5">
                        {info.label ? `${style.label} · ${info.label}` : style.label}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* WhatsApp Lines */}
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                💬 WhatsApp Lines
              </h4>
              <span className="text-[11px] font-semibold text-emerald-700">
                {whatsappLines.length}
              </span>
            </div>
            {whatsappLines.length === 0 ? (
              <p className="text-xs text-gray-400 italic">None assigned</p>
            ) : (
              <ul className="space-y-1.5">
                {whatsappLines.map((line) => {
                  const matched = channels.find(
                    (ch) =>
                      ch.type === 'whatsapp' &&
                      (ch.name.trim().toLowerCase() === line.trim().toLowerCase() ||
                        `${ch.name} (${ch.label})`.trim().toLowerCase() === line.trim().toLowerCase())
                  );
                  return (
                    <li
                      key={line}
                      className="rounded-xl border border-emerald-200 bg-white px-2.5 py-2 text-xs text-emerald-900"
                    >
                      <div className="font-semibold break-all">{line}</div>
                      {matched?.label && !line.includes(matched.label) && (
                        <div className="text-[10px] text-emerald-700 mt-0.5">{matched.label}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Assigned Stores */}
          <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                🏪 Assigned Stores
              </h4>
              <span className="text-[11px] font-semibold text-blue-700">{stores.length}</span>
            </div>
            {stores.length === 0 ? (
              <p className="text-xs text-gray-400 italic">None assigned</p>
            ) : (
              <ul className="space-y-1.5">
                {stores.map((store) => (
                  <li
                    key={store.id}
                    className="rounded-xl border border-blue-200 bg-white px-2.5 py-2 text-xs text-blue-950"
                  >
                    <div className="font-semibold">{store.name}</div>
                    {store.city && <div className="text-[10px] text-blue-700 mt-0.5">{store.city}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </StaffPanel>
  );
}

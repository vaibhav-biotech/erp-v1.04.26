'use client';

import { useEffect, useMemo, useState } from 'react';
import { createStaffMember, getStaffToken } from '@/lib/staffAuth';
import { apiFetchStaffChannels } from '@/lib/staffApi';
import {
  STAFF_JOB_ROLE_OPTIONS,
  PRESET_SOCIAL_ACCOUNTS,
  PRESET_WHATSAPP_LINES,
  type StaffJobRole,
  type StaffCompanyChannel,
} from '@/lib/staffMockData';

export default function StaffCreateMemberForm({
  onCreated,
  onSuccess,
}: {
  onCreated?: () => void;
  onSuccess?: () => void;
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roles, setRoles] = useState<StaffJobRole[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<string[]>([]);
  const [whatsappLines, setWhatsappLines] = useState<string[]>([]);
  const [availableChannels, setAvailableChannels] = useState<StaffCompanyChannel[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = getStaffToken();
    if (token) {
      apiFetchStaffChannels(token).then((res) => {
        if (res.ok && res.channels && res.channels.length > 0) {
          setAvailableChannels(res.channels);
        }
      });
    }
  }, []);

  const socialList = useMemo(() => {
    if (availableChannels.length > 0) {
      return availableChannels
        .filter((c) => c.type === 'social_media')
        .map((c) => `${c.name}${c.label ? ` (${c.label})` : ''}`);
    }
    return PRESET_SOCIAL_ACCOUNTS;
  }, [availableChannels]);

  const whatsappList = useMemo(() => {
    if (availableChannels.length > 0) {
      return availableChannels
        .filter((c) => c.type === 'whatsapp')
        .map((c) => `${c.name}${c.label ? ` (${c.label})` : ''}`);
    }
    return PRESET_WHATSAPP_LINES;
  }, [availableChannels]);

  const toggleRole = (role: StaffJobRole) => {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const toggleSocial = (acc: string) => {
    setSocialAccounts((prev) =>
      prev.includes(acc) ? prev.filter((a) => a !== acc) : [...prev, acc]
    );
  };

  const toggleWhatsApp = (line: string) => {
    setWhatsappLines((prev) =>
      prev.includes(line) ? prev.filter((l) => l !== line) : [...prev, line]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    const result = await createStaffMember({
      name,
      username,
      password,
      email: email || undefined,
      phone: phone || undefined,
      jobRoles: roles,
      assignedSocialAccounts: socialAccounts,
      assignedWhatsAppLines: whatsappLines,
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSuccess(`Staff "${result.user.name}" created. Login: ${result.user.username}`);
    setName('');
    setUsername('');
    setPassword('');
    setEmail('');
    setPhone('');
    setRoles([]);
    setSocialAccounts([]);
    setWhatsappLines([]);
    onCreated?.();
    onSuccess?.();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>
      )}
      {success && (
        <p className="text-sm text-gray-800 bg-gray-100 border border-gray-200 rounded-xl px-3 py-2">
          {success}
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Full name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
            placeholder="Priya Sharma"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Username</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
            placeholder="priya"
          />
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
            placeholder="••••••••"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Email (optional)</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
            placeholder="priya@plantsingarden.com"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Office mobile (optional)</label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-gray-400"
          placeholder="+91 98765 43210"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-2">Roles (select multiple)</label>
        <div className="flex flex-wrap gap-2">
          {STAFF_JOB_ROLE_OPTIONS.map((opt) => {
            const selected = roles.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleRole(opt.id)}
                className={`text-xs px-3 py-2 rounded-full border font-medium transition-colors ${
                  selected
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-gray-400'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Social Media Account Assignment Dropdown */}
      <div className="p-3 bg-pink-50/50 rounded-2xl border border-pink-100 space-y-2">
        <label className="block text-xs font-semibold text-gray-800">
          📸 Assign Social Media Accounts
        </label>
        <p className="text-[11px] text-gray-500">
          Select brand accounts managed by this staff member
        </p>

        <select
          value=""
          onChange={(e) => {
            const val = e.target.value;
            if (val && !socialAccounts.includes(val)) {
              setSocialAccounts((prev) => [...prev, val]);
            }
          }}
          className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-pink-400 text-gray-700"
        >
          <option value="">+ Select Social Account to Assign…</option>
          {socialList
            .filter((acc) => !socialAccounts.includes(acc))
            .map((acc) => (
              <option key={acc} value={acc}>
                {acc}
              </option>
            ))}
        </select>

        {/* Selected Social Accounts Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {socialAccounts.length === 0 ? (
            <span className="text-[11px] text-gray-400 italic">No social accounts assigned</span>
          ) : (
            socialAccounts.map((acc) => (
              <span
                key={acc}
                className="inline-flex items-center gap-1.5 bg-pink-100 text-pink-900 border border-pink-200 text-xs px-2.5 py-1 rounded-xl font-medium"
              >
                <span>{acc}</span>
                <button
                  type="button"
                  onClick={() => setSocialAccounts((prev) => prev.filter((a) => a !== acc))}
                  className="w-4 h-4 rounded-full bg-pink-200 hover:bg-pink-300 text-pink-800 flex items-center justify-center text-[10px] font-bold"
                  title="Remove account"
                >
                  ✕
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      {/* WhatsApp Line Assignment Dropdown */}
      <div className="p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-2">
        <label className="block text-xs font-semibold text-gray-800">
          💬 Assign Official WhatsApp Lines
        </label>
        <p className="text-[11px] text-gray-500">
          Select WhatsApp Business numbers routed to this staff member
        </p>

        <select
          value=""
          onChange={(e) => {
            const val = e.target.value;
            if (val && !whatsappLines.includes(val)) {
              setWhatsappLines((prev) => [...prev, val]);
            }
          }}
          className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-emerald-400 text-gray-700"
        >
          <option value="">+ Select WhatsApp Line to Assign…</option>
          {whatsappList
            .filter((line) => !whatsappLines.includes(line))
            .map((line) => (
              <option key={line} value={line}>
                {line}
              </option>
            ))}
        </select>

        {/* Selected WhatsApp Lines Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {whatsappLines.length === 0 ? (
            <span className="text-[11px] text-gray-400 italic">No WhatsApp lines assigned</span>
          ) : (
            whatsappLines.map((line) => (
              <span
                key={line}
                className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs px-2.5 py-1 rounded-xl font-medium"
              >
                <span>{line}</span>
                <button
                  type="button"
                  onClick={() => setWhatsappLines((prev) => prev.filter((l) => l !== line))}
                  className="w-4 h-4 rounded-full bg-emerald-200 hover:bg-emerald-300 text-emerald-800 flex items-center justify-center text-[10px] font-bold"
                  title="Remove line"
                >
                  ✕
                </button>
              </span>
            ))
          )}
        </div>
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full sm:w-auto bg-gray-900 hover:bg-gray-800 text-white px-6 py-3 rounded-2xl text-sm font-semibold disabled:opacity-60"
      >
        {loading ? 'Creating…' : 'Create staff member'}
      </button>
    </form>
  );
}

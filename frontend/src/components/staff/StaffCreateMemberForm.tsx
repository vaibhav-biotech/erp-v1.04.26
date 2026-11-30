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

      {/* Social Media Account Assignment */}
      <div className="p-3 bg-pink-50/50 rounded-2xl border border-pink-100">
        <label className="block text-xs font-semibold text-gray-800 mb-1">
          📸 Assign Social Media Accounts
        </label>
        <p className="text-[11px] text-gray-500 mb-2">
          Assign brand social handles to this staff member
        </p>
        <div className="flex flex-wrap gap-1.5">
          {socialList.map((acc) => {
            const selected = socialAccounts.includes(acc);
            return (
              <button
                key={acc}
                type="button"
                onClick={() => toggleSocial(acc)}
                className={`text-xs px-2.5 py-1.5 rounded-xl border font-medium transition-colors ${
                  selected
                    ? 'bg-pink-600 text-white border-pink-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-pink-300'
                }`}
              >
                {selected ? '✓ ' : '+ '}
                {acc}
              </button>
            );
          })}
        </div>
      </div>

      {/* WhatsApp Line Assignment */}
      <div className="p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100">
        <label className="block text-xs font-semibold text-gray-800 mb-1">
          💬 Assign Official WhatsApp Lines
        </label>
        <p className="text-[11px] text-gray-500 mb-2">
          Assign WhatsApp Business numbers for chat and lead management
        </p>
        <div className="flex flex-wrap gap-1.5">
          {whatsappList.map((line) => {
            const selected = whatsappLines.includes(line);
            return (
              <button
                key={line}
                type="button"
                onClick={() => toggleWhatsApp(line)}
                className={`text-xs px-2.5 py-1.5 rounded-xl border font-medium transition-colors ${
                  selected
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                }`}
              >
                {selected ? '✓ ' : '+ '}
                {line}
              </button>
            );
          })}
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

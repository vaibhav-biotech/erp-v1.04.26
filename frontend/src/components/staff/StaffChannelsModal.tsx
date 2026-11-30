'use client';

import { useState, useEffect } from 'react';
import { apiFetchStaffChannels, apiCreateStaffChannel, apiDeleteStaffChannel } from '@/lib/staffApi';
import { getStaffToken } from '@/lib/staffAuth';
import type { StaffCompanyChannel } from '@/lib/staffMockData';
import { FiPlus, FiTrash2, FiX, FiCheck } from 'react-icons/fi';

interface StaffChannelsModalProps {
  onClose: () => void;
  onChannelsUpdated?: () => void;
}

export default function StaffChannelsModal({ onClose, onChannelsUpdated }: StaffChannelsModalProps) {
  const [channels, setChannels] = useState<StaffCompanyChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [type, setType] = useState<'social_media' | 'whatsapp'>('social_media');
  const [platform, setPlatform] = useState<string>('instagram');
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');

  const loadChannels = async () => {
    const token = getStaffToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetchStaffChannels(token);
      if (res.ok && res.channels) {
        setChannels(res.channels);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChannels();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a name, handle, or phone number');
      return;
    }

    const token = getStaffToken();
    if (!token) return;

    setSaving(true);
    setError('');
    try {
      const res = await apiCreateStaffChannel(token, {
        type,
        platform: type === 'whatsapp' ? 'whatsapp' : platform,
        name: name.trim(),
        label: label.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error || 'Failed to add channel');
      } else {
        setName('');
        setLabel('');
        await loadChannels();
        onChannelsUpdated?.();
      }
    } catch (err: any) {
      setError(err?.message || 'Error saving channel');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this channel/line?')) return;
    const token = getStaffToken();
    if (!token) return;

    try {
      const res = await apiDeleteStaffChannel(token, id);
      if (res.ok) {
        setChannels((prev) => prev.filter((c) => c.id !== id));
        onChannelsUpdated?.();
      }
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const socialChannels = channels.filter((c) => c.type === 'social_media');
  const whatsappChannels = channels.filter((c) => c.type === 'whatsapp');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-gray-100 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Company Channels & WhatsApp Lines</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Configure brand social handles and WhatsApp Business numbers to assign to staff.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition"
          >
            <FiX />
          </button>
        </div>

        {/* Add Channel Form */}
        <form onSubmit={handleCreate} className="mt-5 bg-gray-50/80 p-4 rounded-2xl border border-gray-200/80 space-y-3">
          <span className="text-xs font-bold text-gray-800 uppercase tracking-wide">
            + Add New Channel or WhatsApp Line
          </span>

          {error && <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Asset Type</label>
              <select
                value={type}
                onChange={(e) => {
                  const t = e.target.value as 'social_media' | 'whatsapp';
                  setType(t);
                  if (t === 'whatsapp') setPlatform('whatsapp');
                  else setPlatform('instagram');
                }}
                className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-gray-400"
              >
                <option value="social_media">📸 Social Media Account</option>
                <option value="whatsapp">💬 WhatsApp Line</option>
              </select>
            </div>

            {type === 'social_media' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Platform</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white font-medium outline-none focus:ring-2 focus:ring-gray-400"
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook Page</option>
                  <option value="youtube">YouTube Channel</option>
                  <option value="pinterest">Pinterest</option>
                  <option value="other">Other Platform</option>
                </select>
              </div>
            )}

            <div className={type === 'whatsapp' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                {type === 'whatsapp' ? 'Phone Number (+91...)' : 'Handle / Page Name'}
              </label>
              <input
                type="text"
                placeholder={type === 'whatsapp' ? '+91 98765 43210' : '@plantsingarden'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white outline-none focus:ring-2 focus:ring-gray-400"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-center">
            <div className="flex-1 w-full">
              <input
                type="text"
                placeholder="Label / Purpose (e.g. Sales Team Line, Reels Account, Customer Support)"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full text-xs border border-gray-200 rounded-xl px-3 py-2 bg-white outline-none focus:ring-2 focus:ring-gray-400"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2 bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition disabled:opacity-50 shrink-0"
            >
              <FiPlus />
              {saving ? 'Adding…' : 'Save Channel'}
            </button>
          </div>
        </form>

        {/* Directory Lists */}
        <div className="mt-6 space-y-6">
          {/* Social Media Accounts */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-800 uppercase tracking-wide flex items-center gap-1.5">
                📸 Active Social Media Accounts ({socialChannels.length})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {socialChannels.length === 0 ? (
                <p className="text-xs text-gray-400 italic col-span-2">No social accounts added yet.</p>
              ) : (
                socialChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3 bg-pink-50/50 border border-pink-100 rounded-2xl flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-gray-900">{ch.name}</p>
                      <p className="text-[11px] text-gray-500 capitalize">{ch.label || ch.platform}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(ch.id)}
                      className="text-gray-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-white transition"
                      title="Remove channel"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* WhatsApp Lines */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-800 uppercase tracking-wide flex items-center gap-1.5">
                💬 Official WhatsApp Business Lines ({whatsappChannels.length})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {whatsappChannels.length === 0 ? (
                <p className="text-xs text-gray-400 italic col-span-2">No WhatsApp lines added yet.</p>
              ) : (
                whatsappChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-2xl flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-gray-900">{ch.name}</p>
                      <p className="text-[11px] text-gray-500">{ch.label || 'WhatsApp Business'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(ch.id)}
                      className="text-gray-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-white transition"
                      title="Remove line"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800 rounded-xl transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { User, Lock, Bell, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { PasswordInput } from '../../components/PasswordInput.js';

export function PortalSettings() {
  const { user, token, updateUser, logout } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  // Profile fields state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [businessName, setBusinessName] = useState(user?.businessName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Notification toggles
  const [notifMilestones, setNotifMilestones] = useState(user?.notificationsEnabled?.projectMilestones ?? true);
  const [notifSupport, setNotifSupport] = useState(user?.notificationsEnabled?.supportReplies ?? true);
  const [notifInvoices, setNotifInvoices] = useState(user?.notificationsEnabled?.invoices ?? true);
  const [notifMaintenance, setNotifMaintenance] = useState(user?.notificationsEnabled?.maintenanceNotices ?? true);

  // Password fields state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    try {
      setIsSavingProfile(true);
      setProfileSuccess(null);
      setProfileError(null);

      const res = await fetch('/api/portal/auth/profile', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName,
          businessName,
          phone,
          notificationsEnabled: {
            projectMilestones: notifMilestones,
            supportReplies: notifSupport,
            invoices: notifInvoices,
            maintenanceNotices: notifMaintenance,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update profile');

      updateUser(json.user);
      setProfileSuccess('Profile updated successfully.');
    } catch (err: any) {
      setProfileError(err.message || 'Error updating profile');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    if (newPassword !== confirmPassword) {
      setPassError('New passwords do not match.');
      return;
    }

    if (newPassword.length < 8) {
      setPassError('New password must be at least 8 characters.');
      return;
    }

    try {
      setIsChangingPass(true);
      setPassSuccess(null);
      setPassError(null);

      const res = await fetch('/api/portal/auth/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to change password');

      setPassSuccess('Password changed securely.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPassError(err.message || 'Error updating password');
    } finally {
      setIsChangingPass(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      {/* Profile Form */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-inherit">
          <h3 className="text-sm font-bold">Profile details</h3>
          <span className={`text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Role: {user?.role}
          </span>
        </div>

        {profileSuccess && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{profileSuccess}</span>
          </div>
        )}

        {profileError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{profileError}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Full name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className={`px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Business name</label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
                className={`px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Email</label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className={`px-3 py-2 rounded-lg border text-xs opacity-60 cursor-not-allowed ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Phone / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-inherit flex flex-col gap-2">
            <span className="text-xs font-semibold opacity-80">Notification preferences</span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifMilestones}
                  onChange={(e) => setNotifMilestones(e.target.checked)}
                />
                <span>Project milestones</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSupport}
                  onChange={(e) => setNotifSupport(e.target.checked)}
                />
                <span>Support replies</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifInvoices}
                  onChange={(e) => setNotifInvoices(e.target.checked)}
                />
                <span>Invoices</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifMaintenance}
                  onChange={(e) => setNotifMaintenance(e.target.checked)}
                />
                <span>Maintenance</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider ${
                isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
              }`}
            >
              {isSavingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Password Change */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-inherit">
          <h3 className="text-sm font-bold">Security & credentials</h3>
        </div>

        {passSuccess && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{passSuccess}</span>
          </div>
        )}

        {passError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{passError}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Current password</label>
              <PasswordInput
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className={`w-full px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">New password</label>
              <PasswordInput
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Min 8 chars"
                className={`w-full px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold opacity-80">Confirm new</label>
              <PasswordInput
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className={`w-full px-3 py-2 rounded-lg border text-xs ${
                  isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                }`}
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isChangingPass || !currentPassword || !newPassword}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider ${
                isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
              }`}
            >
              {isChangingPass ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

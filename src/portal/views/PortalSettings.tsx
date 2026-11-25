import React, { useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { PasswordInput } from '../../components/PasswordInput.js';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  Badge,
  Button,
  Field,
  Input,
  NoticeBanner,
  ErrorBanner,
} from '../../components/portal-ui';

export function PortalSettings() {
  const { user, token, updateUser } = usePortalAuth();

  // Profile fields state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [businessName, setBusinessName] = useState(user?.businessName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Notification toggles
  const [notifMilestones, setNotifMilestones] = useState(
    user?.notificationsEnabled?.projectMilestones ?? true
  );
  const [notifSupport, setNotifSupport] = useState(
    user?.notificationsEnabled?.supportReplies ?? true
  );
  const [notifInvoices, setNotifInvoices] = useState(
    user?.notificationsEnabled?.invoices ?? true
  );
  const [notifMaintenance, setNotifMaintenance] = useState(
    user?.notificationsEnabled?.maintenanceNotices ?? true
  );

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
      setProfileSuccess('Profile and notification preferences updated.');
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

  const portalPasswordInputClass =
    'w-full rounded-lg border text-xs sm:text-sm min-h-[38px] px-3 py-2 text-[var(--portal-text)] placeholder-[var(--portal-text-muted)] bg-[var(--portal-surface)] border-[var(--portal-border)] hover:border-[var(--portal-border-strong)] focus:outline-none focus:border-[var(--portal-accent)] focus:ring-2 focus:ring-[var(--portal-accent-soft)] transition-colors duration-150';

  const notificationOptions = [
    {
      id: 'notif-milestones',
      label: 'Project milestones',
      description: 'Deliverable ready-for-review alerts and stage updates',
      checked: notifMilestones,
      onChange: setNotifMilestones,
    },
    {
      id: 'notif-support',
      label: 'Support replies',
      description: 'Notifications when engineering responds to your tickets',
      checked: notifSupport,
      onChange: setNotifSupport,
    },
    {
      id: 'notif-invoices',
      label: 'Invoices & receipts',
      description: 'Issued tax invoices and payment settlement confirmations',
      checked: notifInvoices,
      onChange: setNotifInvoices,
    },
    {
      id: 'notif-maintenance',
      label: 'Maintenance notices',
      description: 'Scheduled hosting maintenance and security advisories',
      checked: notifMaintenance,
      onChange: setNotifMaintenance,
    },
  ];

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      {/* Section 1 & 2: Profile Information & Notification Preferences */}
      <form onSubmit={handleSaveProfile} className="flex flex-col gap-6">
        <Card padding="md" className="flex flex-col gap-5">
          <CardHeader className="mb-0">
            <div>
              <CardTitle>Profile details</CardTitle>
              <CardDescription>
                Primary contact and business identity used on invoices and support threads.
              </CardDescription>
            </div>
            {user?.role && (
              <Badge tone="neutral" size="sm" className="capitalize">
                {user.role} account
              </Badge>
            )}
          </CardHeader>

          {profileSuccess && (
            <NoticeBanner
              tone="success"
              message={profileSuccess}
              onDismiss={() => setProfileSuccess(null)}
            />
          )}

          {profileError && <ErrorBanner message={profileError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full name" htmlFor="settings-full-name" required>
              <Input
                id="settings-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </Field>

            <Field label="Business name" htmlFor="settings-business-name" required>
              <Input
                id="settings-business-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </Field>

            <Field
              label="Account email"
              htmlFor="settings-email"
              hint="Managed by your administrator"
            >
              <Input
                id="settings-email"
                type="email"
                value={user?.email || ''}
                disabled
              />
            </Field>

            <Field label="Phone / WhatsApp" htmlFor="settings-phone">
              <Input
                id="settings-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+27..."
              />
            </Field>
          </div>
        </Card>

        <Card padding="none" className="overflow-hidden">
          <CardHeader className="px-5 pt-5 pb-4 mb-0">
            <div>
              <CardTitle>Notification preferences</CardTitle>
              <CardDescription>
                Choose which portal events generate notifications for your account.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="divide-y divide-[var(--portal-border)]">
            {notificationOptions.map((item) => (
              <label
                key={item.id}
                htmlFor={item.id}
                className="px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[var(--portal-surface-hover)]/40 transition-colors"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-xs sm:text-sm font-medium text-[var(--portal-text)]">
                    {item.label}
                  </span>
                  <span className="text-xs text-[var(--portal-text-secondary)]">
                    {item.description}
                  </span>
                </div>
                <input
                  id={item.id}
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.onChange(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--portal-border-strong)] accent-[#18181B] dark:accent-[#F4F4F5] cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>

          <div className="px-5 py-4 border-t border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/40 flex justify-end">
            <Button type="submit" variant="primary" isLoading={isSavingProfile}>
              Save profile & preferences
            </Button>
          </div>
        </Card>
      </form>

      {/* Section 3: Security & Credentials */}
      <Card padding="md" className="flex flex-col gap-5">
        <CardHeader className="mb-0">
          <div>
            <CardTitle>Security & credentials</CardTitle>
            <CardDescription>
              Update your account password. Use at least 8 characters.
            </CardDescription>
          </div>
        </CardHeader>

        {passSuccess && (
          <NoticeBanner
            tone="success"
            message={passSuccess}
            onDismiss={() => setPassSuccess(null)}
          />
        )}

        {passError && <ErrorBanner message={passError} />}

        <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Current password" htmlFor="settings-current-password" required>
              <PasswordInput
                id="settings-current-password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className={portalPasswordInputClass}
              />
            </Field>

            <Field label="New password" htmlFor="settings-new-password" required>
              <PasswordInput
                id="settings-new-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Min 8 chars"
                className={portalPasswordInputClass}
              />
            </Field>

            <Field label="Confirm new password" htmlFor="settings-confirm-password" required>
              <PasswordInput
                id="settings-confirm-password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className={portalPasswordInputClass}
              />
            </Field>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              variant="primary"
              isLoading={isChangingPass}
              disabled={!currentPassword || !newPassword}
            >
              Update password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

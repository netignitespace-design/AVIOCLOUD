import React, { useEffect, useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
import { PasswordInput } from '../../components/PasswordInput';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, ErrorBanner, Field, Input, NoticeBanner } from '../../components/portal-ui';
import { Building2, LockKeyhole, Save, ShieldCheck, UserRound } from 'lucide-react';

interface AffiliateProfile { fullName: string; email: string; whatsapp: string; referralCode: string; status: string; }
const passwordInputClass = 'w-full rounded-lg border text-xs sm:text-sm min-h-[38px] px-3 py-2 text-[var(--portal-text)] placeholder-[var(--portal-text-muted)] bg-[var(--portal-surface)] border-[var(--portal-border)] hover:border-[var(--portal-border-strong)] focus:outline-none focus:border-[var(--portal-accent)] focus:ring-2 focus:ring-[var(--portal-accent-soft)] transition-colors duration-150';

export function AffiliateSettingsView() {
  const { token, user, refreshUser } = usePortalAuth();
  const { navigate } = useRouter();
  const [profile, setProfile] = useState<AffiliateProfile>({ fullName: user?.fullName || '', email: user?.email || '', whatsapp: user?.phone || '', referralCode: user?.affiliateCode || '', status: user?.affiliateStatus || 'Approved' });
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.whatsapp);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      if (!token) { if (active) setIsLoading(false); return; }
      try {
        const response = await fetch('/api/portal/affiliates/me', { headers: { Authorization: `Bearer ${token}` } });
        const result = await response.json();
        if (!response.ok || !result.success || !result.affiliate) throw new Error(result.error || 'Unable to load your affiliate profile.');
        if (!active) return;
        const next: AffiliateProfile = { fullName: result.affiliate.fullName || '', email: result.affiliate.email || '', whatsapp: result.affiliate.whatsapp || '', referralCode: result.affiliate.referralCode || '', status: result.affiliate.status || 'Approved' };
        setProfile(next); setFullName(next.fullName); setPhone(next.whatsapp);
      } catch (error: any) { if (active) setProfileError(error.message || 'Unable to load your profile.'); }
      finally { if (active) setIsLoading(false); }
    };
    void loadProfile();
    return () => { active = false; };
  }, [token]);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    if (!fullName.trim() || fullName.trim().length > 120) { setProfileError('Enter a valid full name (maximum 120 characters).'); return; }
    if (phone.trim().length > 40) { setProfileError('Phone number must be 40 characters or fewer.'); return; }
    try {
      setIsSaving(true); setProfileError(null); setProfileSuccess(null);
      const response = await fetch('/api/portal/affiliates/profile', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: fullName.trim(), phone: phone.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.affiliate) throw new Error(result.error || 'Unable to save your profile.');
      const next = { ...profile, fullName: result.affiliate.fullName || '', whatsapp: result.affiliate.whatsapp || '' };
      setProfile(next); setFullName(next.fullName); setPhone(next.whatsapp);
      await refreshUser('affiliate'); setProfileSuccess('Your profile details have been updated.');
    } catch (error: any) { setProfileError(error.message || 'Unable to save your profile.'); }
    finally { setIsSaving(false); }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    if (newPassword.length < 8) { setPasswordError('Your new password must be at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setPasswordError('Your new passwords do not match.'); return; }
    try {
      setIsChangingPassword(true); setPasswordError(null); setPasswordSuccess(null);
      const response = await fetch('/api/portal/auth/change-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to change your password.');
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setPasswordSuccess('Your password has been changed securely.');
    } catch (error: any) { setPasswordError(error.message || 'Unable to change your password.'); }
    finally { setIsChangingPassword(false); }
  };

  return <div className="flex flex-col gap-6 max-w-3xl">
    <Card padding="md" className="flex flex-col gap-5">
      <CardHeader className="mb-0">
        <div className="flex items-center gap-2"><div className="h-9 w-9 rounded-xl bg-[var(--portal-accent-soft)] text-[var(--portal-accent)] flex items-center justify-center"><UserRound className="w-4 h-4" aria-hidden="true" /></div><div><CardTitle>Personal profile</CardTitle><CardDescription>Keep your contact information up to date.</CardDescription></div></div>
        <Badge tone="neutral" size="sm">Affiliate account</Badge>
      </CardHeader>
      {profileSuccess && <NoticeBanner tone="success" title="Profile saved" message={profileSuccess} />}
      {profileError && <ErrorBanner message={profileError} />}
      <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
        <Field label="Full name" htmlFor="affiliate-profile-name" required><Input id="affiliate-profile-name" autoComplete="name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={isLoading || isSaving} required /></Field>
        <Field label="Account email" htmlFor="affiliate-profile-email" hint="Email changes are not available here to protect account access."><Input id="affiliate-profile-email" type="email" value={profile.email} readOnly disabled /></Field>
        <Field label="Phone / WhatsApp" htmlFor="affiliate-profile-phone" hint="Use the number where AVIO CLOUD can reach you."><Input id="affiliate-profile-phone" type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={isLoading || isSaving} /></Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Field label="Referral code"><Input value={profile.referralCode || '—'} readOnly disabled className="font-mono" /></Field><Field label="Account status"><Input value={profile.status || '—'} readOnly disabled /></Field></div>
        <div className="pt-3 border-t border-[var(--portal-border)] flex justify-end"><Button type="submit" variant="primary" size="lg" isLoading={isSaving} disabled={isLoading || isSaving}><Save className="w-3.5 h-3.5 mr-2" aria-hidden="true" />Save profile</Button></div>
      </form>
    </Card>
    <Card padding="md" className="flex flex-col gap-5">
      <CardHeader className="mb-0"><div className="flex items-center gap-2"><div className="h-9 w-9 rounded-xl bg-[var(--portal-accent-soft)] text-[var(--portal-accent)] flex items-center justify-center"><LockKeyhole className="w-4 h-4" aria-hidden="true" /></div><div><CardTitle>Password and security</CardTitle><CardDescription>Verify your current password before choosing a new one.</CardDescription></div></div></CardHeader>
      {passwordSuccess && <NoticeBanner tone="success" title="Password updated" message={passwordSuccess} />}
      {passwordError && <ErrorBanner message={passwordError} />}
      <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
        <Field label="Current password" htmlFor="affiliate-current-password" required><PasswordInput id="affiliate-current-password" autoComplete="current-password" className={passwordInputClass} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={isChangingPassword} required /></Field>
        <Field label="New password" htmlFor="affiliate-new-password" required hint="Use at least 8 characters."><PasswordInput id="affiliate-new-password" autoComplete="new-password" className={passwordInputClass} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={isChangingPassword} required /></Field>
        <Field label="Confirm new password" htmlFor="affiliate-confirm-password" required><PasswordInput id="affiliate-confirm-password" autoComplete="new-password" className={passwordInputClass} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} disabled={isChangingPassword} required /></Field>
        <div className="pt-3 border-t border-[var(--portal-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"><span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--portal-text-muted)]"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />Current password is verified server-side.</span><Button type="submit" variant="secondary" size="lg" isLoading={isChangingPassword} disabled={isChangingPassword}>Update password</Button></div>
      </form>
    </Card>
    <Card padding="md" className="flex flex-col gap-4">
      <CardHeader className="mb-0"><div className="flex items-center gap-2"><div className="h-9 w-9 rounded-xl bg-[var(--portal-accent-soft)] text-[var(--portal-accent)] flex items-center justify-center"><Building2 className="w-4 h-4" aria-hidden="true" /></div><div><CardTitle>Payout information</CardTitle><CardDescription>Bank account details are managed separately from your personal profile.</CardDescription></div></div></CardHeader>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-3"><div className="min-w-0"><p className="text-sm font-medium text-[var(--portal-text)]">EFT banking details</p><p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">Manage your nominated payout account.</p></div><Button type="button" variant="secondary" onClick={() => navigate('/affiliate/banking')}>Manage <Building2 className="w-3.5 h-3.5 ml-1.5" aria-hidden="true" /></Button></div>
    </Card>
  </div>;
}

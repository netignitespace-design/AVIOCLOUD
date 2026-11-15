import type { ServicePackage } from '../portal/types';

export type PackagePendingAction =
  | { type: 'toggle'; pkg: ServicePackage; targetActive: boolean }
  | { type: 'delete'; pkg: ServicePackage };

export interface PackageActionNotice {
  type: 'success' | 'error';
  text: string;
}

export function createDeletePendingAction(pkg: ServicePackage): PackagePendingAction {
  return { type: 'delete', pkg };
}

export function createTogglePendingAction(pkg: ServicePackage): PackagePendingAction {
  return { type: 'toggle', pkg, targetActive: !pkg.isActive };
}

export function canDismissPendingAction(isExecuting: boolean): boolean {
  return !isExecuting;
}

export interface ExecutePackagePendingActionParams {
  action: PackagePendingAction | null;
  token: string | null | undefined;
  lockRef: { current: boolean };
  fetcher?: typeof fetch;
  onSetExecuting: (val: boolean) => void;
  onSetPendingError: (err: string | null) => void;
  onCloseModal: () => void;
  onSetNotice: (notice: PackageActionNotice | null) => void;
  onPackageRemoved: (packageId: string) => void;
  onPackageUpdated?: (updatedPkg: ServicePackage) => void;
  onRefreshCatalogue: () => Promise<void>;
}

export async function executePackagePendingAction({
  action,
  token,
  lockRef,
  fetcher = fetch,
  onSetExecuting,
  onSetPendingError,
  onCloseModal,
  onSetNotice,
  onPackageRemoved,
  onPackageUpdated,
  onRefreshCatalogue,
}: ExecutePackagePendingActionParams): Promise<boolean> {
  if (!token || !action || lockRef.current) {
    return false;
  }

  lockRef.current = true;
  onSetExecuting(true);
  onSetPendingError(null);

  try {
    if (action.type === 'toggle') {
      const res = await fetcher(
        `/api/portal/admin/packages/${encodeURIComponent(action.pkg.id)}/status`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isActive: action.targetActive }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update package status.');
      }

      if (json.package && onPackageUpdated) {
        onPackageUpdated(json.package);
      }

      onSetNotice({
        type: 'success',
        text: action.targetActive
          ? `Activated "${action.pkg.name}" — now visible in public pricing & checkout.`
          : `Deactivated "${action.pkg.name}" — hidden from public pricing while preserving historical records.`,
      });
      onCloseModal();
      await onRefreshCatalogue();
      return true;
    }

    const res = await fetcher(
      `/api/portal/admin/packages/${encodeURIComponent(action.pkg.id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success || json.deleted !== true) {
      throw new Error(json.error || `Unable to delete "${action.pkg.name}".`);
    }

    onPackageRemoved(action.pkg.id);
    onSetNotice({
      type: 'success',
      text: `Deleted service package "${action.pkg.name}" (${action.pkg.id}).`,
    });
    onCloseModal();
    await onRefreshCatalogue();
    return true;
  } catch (err: any) {
    const message = err?.message || 'Operation could not be completed.';
    // Keep the confirmation modal open and usable with the exact error displayed
    onSetPendingError(message);
    return false;
  } finally {
    lockRef.current = false;
    onSetExecuting(false);
  }
}

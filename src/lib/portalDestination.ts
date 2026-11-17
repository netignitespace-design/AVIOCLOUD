export type PortalRole = 'admin' | 'client' | 'affiliate';
export type PortalLoginRole = PortalRole | 'pending' | 'none';

/**
 * Resolve an authenticated account to an authorized destination.
 * Invitation links are handled separately by LoginPage and must not use this redirect.
 */
export function getSafePortalDestination(
  role: PortalLoginRole,
  availableRoles?: PortalRole[],
  requestedPath?: string | null
): string {
  const roles: PortalRole[] = availableRoles !== undefined
    ? availableRoles
    : role === 'none' || role === 'pending'
      ? []
      : [role];

  if (roles.length === 0) return '/access-denied';
  if (roles.length > 1) return '/select-portal';
  if (roles.includes('admin')) return '/admin/dashboard';
  if (roles.includes('affiliate')) return '/affiliate/dashboard';
  if (roles.includes('client')) {
    return requestedPath?.startsWith('/portal') ? requestedPath : '/portal';
  }

  return '/access-denied';
}

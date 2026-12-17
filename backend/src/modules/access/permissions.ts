// The permission catalogue. Permissions are fixed in code; roles (stored per company)
// grant a subset of them, each with a scope where the permission is scoped.

export enum Scope {
  Own = 'own',
  Team = 'team',
  Branch = 'branch',
  Company = 'company',
}

// Wider scopes come later in the list.
export const SCOPE_ORDER: Scope[] = [Scope.Own, Scope.Team, Scope.Branch, Scope.Company];

export interface PermissionDefinition {
  key: string;
  group: string;
  label: string;
  description: string;
  // Scoped permissions apply to records owned by a user, team or branch.
  // Unscoped permissions are company-wide when granted.
  scoped: boolean;
}

export const PERMISSIONS: PermissionDefinition[] = [
  // Users and access
  { key: 'users.read', group: 'Users', label: 'View users', description: 'See staff profiles, roles and status.', scoped: true },
  { key: 'users.invite', group: 'Users', label: 'Invite users', description: 'Invite new staff and resend or revoke invitations.', scoped: true },
  { key: 'users.update', group: 'Users', label: 'Edit users', description: 'Edit profile, branch, team, manager, targets and commission.', scoped: true },
  { key: 'users.assign_role', group: 'Users', label: 'Change roles', description: 'Give users a role. Only roles within your own permissions.', scoped: true },
  { key: 'users.suspend', group: 'Users', label: 'Suspend and deactivate', description: 'Suspend, reactivate or deactivate accounts.', scoped: true },
  { key: 'users.reset_password', group: 'Users', label: 'Reset passwords', description: 'Create a password reset link for a user.', scoped: true },
  { key: 'users.manage_sessions', group: 'Users', label: 'Manage sessions', description: "See and sign out other users' devices.", scoped: true },
  { key: 'users.transfer', group: 'Users', label: 'Transfer records', description: "Move a user's customers, properties and sales to another user.", scoped: true },
  { key: 'roles.read', group: 'Roles', label: 'View roles', description: 'See roles and the permission matrix.', scoped: false },
  { key: 'roles.manage', group: 'Roles', label: 'Manage roles', description: 'Create, edit and delete custom roles.', scoped: false },
  // Organisation
  { key: 'branches.read', group: 'Organisation', label: 'View branches', description: 'See branches and offices.', scoped: false },
  { key: 'branches.manage', group: 'Organisation', label: 'Manage branches', description: 'Create, edit and close branches.', scoped: false },
  { key: 'teams.read', group: 'Organisation', label: 'View teams', description: 'See sales teams and their members.', scoped: true },
  { key: 'teams.manage', group: 'Organisation', label: 'Manage teams', description: 'Create and edit sales teams and their leaders.', scoped: true },
  { key: 'company.manage', group: 'Organisation', label: 'Company settings', description: 'Edit company name and settings.', scoped: false },
  { key: 'activity.read', group: 'Organisation', label: 'View activity log', description: 'See the audit log of user actions.', scoped: true },
  // Sales records
  { key: 'customers.read', group: 'Customers', label: 'View customers', description: 'See customer records.', scoped: true },
  { key: 'customers.create', group: 'Customers', label: 'Add customers', description: 'Add customers. New customers are owned by their creator.', scoped: false },
  { key: 'customers.update', group: 'Customers', label: 'Edit customers', description: 'Edit customer records.', scoped: true },
  { key: 'customers.delete', group: 'Customers', label: 'Delete customers', description: 'Delete customer records.', scoped: true },
  { key: 'customers.assign', group: 'Customers', label: 'Assign customers', description: 'Give customers to another agent.', scoped: true },
  { key: 'properties.read', group: 'Properties', label: 'View properties', description: 'See property listings.', scoped: true },
  { key: 'properties.create', group: 'Properties', label: 'Add properties', description: 'Add property listings.', scoped: false },
  { key: 'properties.update', group: 'Properties', label: 'Edit properties', description: 'Edit listings, prices and status.', scoped: true },
  { key: 'properties.delete', group: 'Properties', label: 'Delete properties', description: 'Delete property listings.', scoped: true },
  { key: 'properties.assign', group: 'Properties', label: 'Assign properties', description: 'Give a listing to another agent.', scoped: true },
  { key: 'equipment_sales.read', group: 'Equipment sales', label: 'View equipment sales', description: 'See equipment and add-on sales.', scoped: true },
  { key: 'equipment_sales.create', group: 'Equipment sales', label: 'Record equipment sales', description: 'Record new equipment sales.', scoped: false },
  { key: 'equipment_sales.update', group: 'Equipment sales', label: 'Edit equipment sales', description: 'Change equipment sales and their status.', scoped: true },
  { key: 'equipment_sales.delete', group: 'Equipment sales', label: 'Delete equipment sales', description: 'Delete equipment sales.', scoped: true },
];

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
const BY_KEY = new Map(PERMISSIONS.map((p) => [p.key, p]));

export function getPermission(key: string): PermissionDefinition | undefined {
  return BY_KEY.get(key);
}

// A role's grants: permission key -> scope. Unscoped permissions are stored as 'company'.
export type PermissionGrants = Record<string, Scope>;

export function scopeRank(scope: Scope): number {
  return SCOPE_ORDER.indexOf(scope);
}

export function widerOrEqual(a: Scope, b: Scope): boolean {
  return scopeRank(a) >= scopeRank(b);
}

// Normalises grants from user input: drops unknown keys, forces unscoped permissions to 'company'.
export function normaliseGrants(input: Record<string, string>): PermissionGrants {
  const out: PermissionGrants = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    const def = getPermission(key);
    if (!def) continue;
    if (!def.scoped) {
      out[key] = Scope.Company;
      continue;
    }
    if (!SCOPE_ORDER.includes(value as Scope)) continue;
    out[key] = value as Scope;
  }
  return out;
}

// True when every grant in `inner` is held by `outer` with an equal or wider scope.
// Used to stop users from giving away more access than they have.
export function grantsWithin(inner: PermissionGrants, outer: PermissionGrants): boolean {
  return Object.entries(inner).every(([key, scope]) => {
    const held = outer[key];
    return held !== undefined && widerOrEqual(held, scope);
  });
}

// Lists the permissions in `inner` that `outer` doesn't cover, for error messages.
export function grantsBeyond(inner: PermissionGrants, outer: PermissionGrants): string[] {
  return Object.entries(inner)
    .filter(([key, scope]) => outer[key] === undefined || !widerOrEqual(outer[key], scope))
    .map(([key]) => key);
}

export function allGrants(): PermissionGrants {
  return Object.fromEntries(PERMISSIONS.map((p) => [p.key, Scope.Company]));
}

import { PermissionGrants } from './permissions';

// The signed-in user, put on the request by the auth guard.
export interface AuthUser {
  id: string;
  companyId: string;
  sessionId: string;
  fullName: string;
  email: string;
  roleId: string;
  roleKey: string;
  roleLocked: boolean;
  grants: PermissionGrants;
  branchId: string | null;
  teamId: string | null;
  // Teams this user leads. Team scope covers these as well as their own team.
  ledTeamIds: string[];
  ip: string | null;
  userAgent: string | null;
}

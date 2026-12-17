import { User } from './user.entity';

// What the API returns for a user. Never includes the password hash.
export function userView(u: User, extra: Record<string, unknown> = {}) {
  return {
    id: u.id,
    companyId: u.companyId,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    jobTitle: u.jobTitle,
    employeeCode: u.employeeCode,
    hiredOn: u.hiredOn,
    language: u.language,
    calendar: u.calendar,
    timeZone: u.timeZone,
    commissionRate: u.commissionRate,
    monthlyTargetAmount: u.monthlyTargetAmount,
    monthlyTargetUnits: u.monthlyTargetUnits,
    status: u.status,
    statusReason: u.statusReason,
    statusChangedAt: u.statusChangedAt,
    lastLoginAt: u.lastLoginAt,
    lockedUntil: u.lockedUntil && u.lockedUntil > new Date() ? u.lockedUntil : null,
    createdAt: u.createdAt,
    roleId: u.roleId,
    role: u.role ? { id: u.role.id, key: u.role.key, name: u.role.name, isLocked: u.role.isLocked } : undefined,
    branchId: u.branchId,
    branch: u.branch ? { id: u.branch.id, name: u.branch.name, code: u.branch.code } : null,
    teamId: u.teamId,
    team: u.team ? { id: u.team.id, name: u.team.name } : null,
    managerId: u.managerId,
    manager: u.manager ? { id: u.manager.id, fullName: u.manager.fullName } : null,
    ...extra,
  };
}

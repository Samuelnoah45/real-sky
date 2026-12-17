import { allGrants, grantsBeyond, grantsWithin, normaliseGrants, Scope, widerOrEqual } from './permissions';
import { SYSTEM_ROLES } from '../roles/system-roles';

describe('permissions', () => {
  it('orders scopes from own to company', () => {
    expect(widerOrEqual(Scope.Company, Scope.Own)).toBe(true);
    expect(widerOrEqual(Scope.Team, Scope.Branch)).toBe(false);
    expect(widerOrEqual(Scope.Branch, Scope.Branch)).toBe(true);
  });

  it('drops unknown keys and stores unscoped permissions as company', () => {
    const grants = normaliseGrants({ 'roles.manage': Scope.Own, 'made.up': Scope.Company } as never);
    expect(grants).toEqual({ 'roles.manage': Scope.Company });
  });

  it('only lets a role grant what it already holds, at the same or narrower scope', () => {
    const manager = { 'users.read': Scope.Team, 'customers.read': Scope.Team };
    expect(grantsWithin({ 'customers.read': Scope.Own }, manager)).toBe(true);
    expect(grantsWithin({ 'customers.read': Scope.Branch }, manager)).toBe(false);
    expect(grantsBeyond({ 'customers.read': Scope.Branch, 'roles.manage': Scope.Company }, manager)).toEqual([
      'customers.read',
      'roles.manage',
    ]);
  });

  it('gives the owner role every permission at company scope', () => {
    const owner = SYSTEM_ROLES.find((r) => r.key === 'owner')!;
    expect(owner.grants).toEqual(allGrants());
  });

  it('keeps every built-in role within the owner role', () => {
    for (const role of SYSTEM_ROLES) expect(grantsWithin(role.grants, allGrants())).toBe(true);
  });
});

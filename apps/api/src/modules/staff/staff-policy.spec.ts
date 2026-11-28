import { describe, expect, it } from 'vitest';
import {
  canManageStaff,
  canSeeStaff,
  holdsAll,
  withinBranchScope,
  type StaffActor,
  type StaffTarget,
} from './staff-policy.js';

const owner: StaffActor = {
  userId: 'owner',
  grantedPermissions: new Set([
    'staff.manage',
    'settings.manage',
    'order.create',
    'order.void_item',
  ]),
  branchScope: '*',
};
const branchManager: StaffActor = {
  userId: 'manager',
  grantedPermissions: new Set(['staff.manage', 'order.create', 'order.void_item']),
  branchScope: ['A'],
};
const target = (over: Partial<StaffTarget>): StaffTarget => ({
  id: 'target',
  grantedPermissions: new Set(['order.create']),
  allBranches: false,
  branchIds: ['A'],
  ...over,
});

describe('staff policy', () => {
  it('never lets anyone grant more than they hold', () => {
    expect(holdsAll(branchManager, ['order.create'])).toBe(true);
    expect(holdsAll(branchManager, ['order.create', 'settings.manage'])).toBe(false);
  });

  it('keeps branch-limited managers inside their branches', () => {
    expect(withinBranchScope(branchManager, false, ['A'])).toBe(true);
    expect(withinBranchScope(branchManager, false, ['A', 'B'])).toBe(false);
    expect(withinBranchScope(branchManager, true, [])).toBe(false);
    expect(withinBranchScope(owner, true, [])).toBe(true);
  });

  it('forbids managing yourself, someone more powerful, or staff of other branches', () => {
    expect(canManageStaff(branchManager, target({}))).toBe(true);
    expect(canManageStaff(branchManager, target({ id: 'manager' }))).toBe(false);
    expect(
      canManageStaff(branchManager, target({ grantedPermissions: new Set(['settings.manage']) })),
    ).toBe(false);
    expect(canManageStaff(branchManager, target({ branchIds: ['A', 'B'] }))).toBe(false);
    expect(canManageStaff(branchManager, target({ allBranches: true, branchIds: [] }))).toBe(false);
    expect(canManageStaff(owner, target({ allBranches: true, branchIds: [] }))).toBe(true);
  });

  it('lists only the staff of the actor’s branches (and themselves)', () => {
    expect(canSeeStaff(branchManager, target({ branchIds: ['B', 'A'] }))).toBe(true);
    expect(canSeeStaff(branchManager, target({ branchIds: ['B'] }))).toBe(false);
    expect(canSeeStaff(branchManager, target({ allBranches: true, branchIds: [] }))).toBe(false);
    expect(canSeeStaff(branchManager, target({ id: 'manager', branchIds: [] }))).toBe(true);
    expect(canSeeStaff(owner, target({ branchIds: ['Z'] }))).toBe(true);
  });
});

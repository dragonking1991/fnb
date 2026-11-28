/**
 * Who may manage whom. Pure functions so every rule is unit-tested:
 * - nobody grants more than they hold (roles ⊆ the actor's granted permissions);
 * - nobody manages an account with more rights than themselves, or themselves;
 * - branch-limited managers only see and assign their own branches.
 */
export interface StaffActor {
  readonly userId: string;
  readonly grantedPermissions: ReadonlySet<string>;
  /** `*` = every branch of the business. */
  readonly branchScope: '*' | readonly string[];
}

export interface StaffTarget {
  readonly id: string;
  readonly grantedPermissions: ReadonlySet<string>;
  readonly allBranches: boolean;
  readonly branchIds: readonly string[];
}

export function holdsAll(actor: StaffActor, permissions: Iterable<string>): boolean {
  for (const p of permissions) if (!actor.grantedPermissions.has(p)) return false;
  return true;
}

/** Branch scope the actor may hand out (or that a target must stay within). */
export function withinBranchScope(
  actor: StaffActor,
  allBranches: boolean,
  branchIds: readonly string[],
): boolean {
  if (actor.branchScope === '*') return true;
  const scope = actor.branchScope;
  return !allBranches && branchIds.every((id) => scope.includes(id));
}

/** Accounts listed to the actor: everyone for all-branch actors, otherwise their branches' staff. */
export function canSeeStaff(actor: StaffActor, target: StaffTarget): boolean {
  if (target.id === actor.userId || actor.branchScope === '*') return true;
  const scope = actor.branchScope;
  return !target.allBranches && target.branchIds.some((id) => scope.includes(id));
}

/** The account's rights and branches lie within the actor's own. */
export function withinAuthority(actor: StaffActor, target: StaffTarget): boolean {
  return (
    holdsAll(actor, target.grantedPermissions) &&
    withinBranchScope(actor, target.allBranches, target.branchIds)
  );
}

export function canManageStaff(actor: StaffActor, target: StaffTarget): boolean {
  return target.id !== actor.userId && withinAuthority(actor, target);
}

/**
 * Changing a role's permissions changes every holder at once, so it is only
 * allowed when the actor could manage each of them individually.
 */
export function canChangeRoleHolders(actor: StaffActor, holders: readonly StaffTarget[]): boolean {
  return holders.every((h) => h.id === actor.userId || withinAuthority(actor, h));
}

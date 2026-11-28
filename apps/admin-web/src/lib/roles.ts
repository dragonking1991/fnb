import { PERMISSIONS, type PermissionKey, type RoleSummary } from '@fnb/contracts';
import type { Translate } from '@fnb/web-kit';

/** Built-in roles are shown in the reader's language; custom roles by their own name. */
export function roleLabel(t: Translate, role: Pick<RoleSummary, 'key' | 'name' | 'isSystem'>) {
  return role.isSystem ? t(`roles.${role.key}`) : role.name;
}

export const isSensitivePermission = (permission: PermissionKey) =>
  PERMISSIONS[permission].sensitive;

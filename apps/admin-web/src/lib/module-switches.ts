import type { ModuleKey } from '@fnb/contracts';

/**
 * Module settings shown as on/off switches on the Features page. Only options
 * the API enforces today are listed, so no switch is a placebo; labels live at
 * `modules.<key>.settings.<option>`.
 */
export const MODULE_SWITCHES: Partial<Record<ModuleKey, readonly string[]>> = {
  qr_ordering: ['autoConfirm', 'requireStaffOpenedSession'],
  voice_ordering: ['guestVoice'],
};

export function isModuleSwitch(key: ModuleKey, option: string): boolean {
  return MODULE_SWITCHES[key]?.includes(option) ?? false;
}

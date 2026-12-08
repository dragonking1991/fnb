import { describe, expect, it } from 'vitest';
import { resolveEnabledModules } from '@fnb/contracts';
import { industryPreview } from './industry-preview.js';

describe('industry change preview', () => {
  it('does not reapply defaults when the preset is already selected', () => {
    const enabled = resolveEnabledModules('pro', [
      { key: 'qr_ordering', enabled: false },
      { key: 'tables', enabled: false },
    ]);
    const preview = industryPreview('fnb', 'fnb', 'pro', '7', enabled, {});
    expect(preview.enabledModules).toEqual([...enabled]);
    expect(preview.modulesToEnable).toEqual([]);
    expect(preview.modulesToDisable).toEqual([]);
    expect(preview.terminologyChanges).toEqual([]);
  });

  it('shows planned terminology without claiming missing workflows are available', () => {
    const enabled = resolveEnabledModules('core', []);
    const preview = industryPreview('fnb', 'clinic', 'core', '1', enabled, {
      en: { 'terms.client': 'My clients' },
    });
    expect(preview.available).toBe(false);
    expect(preview.enabledModules).toEqual([...enabled]);
    expect(preview.modulesToEnable).toEqual([]);
    expect(preview.modulesToDisable).toEqual([]);
    expect(preview.terminologyChanges).not.toContainEqual(
      expect.objectContaining({ locale: 'en', key: 'terms.client' }),
    );
    expect(preview.terminologyChanges).toContainEqual({
      locale: 'vi',
      key: 'terms.client',
      from: 'Khách',
      to: 'Bệnh nhân',
    });
  });

  it('applies plan gating and dependencies when switching to an available preset', () => {
    const enabled = resolveEnabledModules('core', [
      { key: 'tables', enabled: false },
      { key: 'customers', enabled: true },
      { key: 'appointments', enabled: true },
    ]);
    const preview = industryPreview('spa', 'fnb', 'core', '3', enabled, {});
    expect(preview.available).toBe(true);
    expect(preview.modulesToEnable).toContain('tables');
    expect(preview.modulesToDisable).toEqual(['customers', 'appointments']);
    expect(preview.enabledModules).not.toContain('inventory');
    expect(preview.enabledModules).not.toContain('qr_ordering');
    expect(preview.preservesData).toBe(true);
  });
});

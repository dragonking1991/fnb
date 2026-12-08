import { describe, expect, it } from 'vitest';
import { changeIndustryRequestSchema, previewIndustryRequestSchema } from './industries.js';

describe('industry requests', () => {
  it('requires a concurrency token and accepts the existing step-up password shape', () => {
    expect(changeIndustryRequestSchema.safeParse({ industryKey: 'fnb' }).success).toBe(false);
    expect(
      changeIndustryRequestSchema.safeParse({
        industryKey: 'fnb',
        configVersion: '12',
        currentPassword: 'a password',
      }).success,
    ).toBe(true);
    for (const configVersion of ['-1', '0', '1.2', '', '1'.repeat(17)]) {
      expect(
        changeIndustryRequestSchema.safeParse({ industryKey: 'fnb', configVersion }).success,
      ).toBe(false);
    }
  });

  it('rejects unknown presets and client-controlled defaults or plan fields', () => {
    expect(previewIndustryRequestSchema.safeParse({ industryKey: 'unknown' }).success).toBe(false);
    expect(
      changeIndustryRequestSchema.safeParse({
        industryKey: 'fnb',
        configVersion: '1',
        plan: 'pro',
      }).success,
    ).toBe(false);
    expect(previewIndustryRequestSchema.safeParse({ industryKey: 'spa' }).success).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { renderMessage } from './messaging.js';

describe('renderMessage', () => {
  it('fills only the known placeholders and clips oversized values', () => {
    const text = renderMessage('vi', 'appointment_reminder', {
      shop: 'Spa {name}',
      name: 'A'.repeat(100),
      time: '09:30',
      date: '08/12/2026',
    });
    expect(text).toBe(
      `Spa {name}: Nhắc ${'A'.repeat(40)} có lịch hẹn lúc 09:30 ngày 08/12/2026. Hẹn gặp bạn!`,
    );
  });
});

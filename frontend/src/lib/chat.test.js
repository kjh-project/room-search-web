import { describe, expect, it } from 'vitest';
import { formatTime, lastId, mergeMessages, preview } from './chat.js';

describe('mergeMessages', () => {
  it('폴링으로 받은 메시지를 중복 없이 id 순으로 합친다', () => {
    const prev = [{ id: 1, body: 'a' }, { id: 2, body: 'b' }];
    const out = mergeMessages(prev, [{ id: 2, body: 'b' }, { id: 4, body: 'd' }, { id: 3, body: 'c' }]);
    expect(out.map((m) => m.id)).toEqual([1, 2, 3, 4]);
  });
  it('새 메시지가 없으면 같은 배열을 그대로 (불필요한 다시 그리기 방지)', () => {
    const prev = [{ id: 1 }];
    expect(mergeMessages(prev, [])).toBe(prev);
  });
  it('lastId', () => {
    expect(lastId([])).toBe(0);
    expect(lastId([{ id: 3 }, { id: 7 }])).toBe(7);
  });
});

describe('표시', () => {
  it('미리보기는 한 줄 40자', () => {
    expect(preview(null)).toContain('없어요');
    expect(preview('a\n  b')).toBe('a b');
    expect(preview('x'.repeat(50))).toHaveLength(41);
  });
  it('오늘이 아니면 날짜를 붙인다', () => {
    const now = new Date('2026-11-30T12:00:00');
    expect(formatTime('2026-11-29T15:05:00', now)).toMatch(/^11\.29 /);
    expect(formatTime('2026-11-30T15:05:00', now)).not.toMatch(/^11\./);
    expect(formatTime('bad', now)).toBe('');
  });
});

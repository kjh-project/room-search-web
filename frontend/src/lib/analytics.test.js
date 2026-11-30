import { describe, expect, it } from 'vitest';
import { sanitizeLocation } from './analytics.js';

describe('sanitizeLocation (SIR-003: OAuth 코드 등 쿼리는 GA로 보내지 않음)', () => {
  it('쿼리스트링과 해시를 제거한다', () => {
    expect(sanitizeLocation('http://localhost:5173/oauth/kakao?code=SECRET&state=1#x'))
      .toBe('http://localhost:5173/oauth/kakao');
  });
  it('경로는 유지한다', () => {
    expect(sanitizeLocation('https://example.com/mypage')).toBe('https://example.com/mypage');
  });
  it('잘못된 주소는 빈 문자열', () => {
    expect(sanitizeLocation('not a url')).toBe('');
  });
});

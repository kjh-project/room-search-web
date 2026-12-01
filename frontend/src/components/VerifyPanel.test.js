import { describe, it, expect } from 'vitest';
import { checkDoc } from './VerifyPanel.jsx';

const f = (type, size = 1000) => ({ type, size });
describe('checkDoc 증빙 서류 검사', () => {
  it('파일이 없으면 안내', () => expect(checkDoc(null)).toMatch('선택'));
  it('이미지와 PDF는 통과', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) expect(checkDoc(f(t))).toBeNull();
  });
  it('다른 형식은 거부', () => expect(checkDoc(f('text/plain'))).toMatch('pdf'));
  it('10MB 초과는 거부', () => expect(checkDoc(f('application/pdf', 10 * 1024 * 1024 + 1))).toMatch('10MB'));
});

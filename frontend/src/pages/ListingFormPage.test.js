import { describe, expect, it } from 'vitest';
import { checkImage, validateListing } from './ListingFormPage.jsx';

const ok = { title: '원룸', address: '부산 부산진구', deposit: '500', rent: '40', area: '20', room_type: '원룸', description: '', contact_public: false };

describe('validateListing (서버 validate 와 같은 규칙)', () => {
  it('정상 입력은 오류 없음', () => expect(validateListing(ok)).toEqual({}));
  it('필수 항목 누락', () => {
    const e = validateListing({ ...ok, title: ' ', address: '', rent: '' });
    expect(Object.keys(e).sort()).toEqual(['address', 'rent', 'title']);
  });
  it('음수·문자 금액은 오류', () => {
    expect(validateListing({ ...ok, deposit: '-1' }).deposit).toBeTruthy();
    expect(validateListing({ ...ok, rent: 'abc' }).rent).toBeTruthy();
  });
  it('면적 0은 오류, 허용 안 된 방 유형은 오류', () => {
    expect(validateListing({ ...ok, area: '0' }).area).toBeTruthy();
    expect(validateListing({ ...ok, room_type: '쓰리룸' }).room_type).toBeTruthy();
  });
});

describe('checkImage (SIR-002 업로드 형식·용량)', () => {
  it('jpg·png·webp 5MB 이하만 허용', () => {
    expect(checkImage({ type: 'image/png', size: 1000 })).toBeNull();
    expect(checkImage({ type: 'image/gif', size: 1000 })).toMatch(/jpg/);
    expect(checkImage({ type: 'image/jpeg', size: 6 * 1024 * 1024 })).toMatch(/5MB/);
  });
});

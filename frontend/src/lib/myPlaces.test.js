import { describe, expect, it } from 'vitest';
import { addPlace, removePlace, MAX_PLACES } from './myPlaces.js';

const P = { label: '알바', name: '부산시청', lat: 35.1798, lng: 129.0750 };

describe('내 바로가기', () => {
  it('추가하고 지울 수 있다', () => {
    const { list } = addPlace([], P);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ label: '알바', name: '부산시청' });
    expect(removePlace(list, list[0].id)).toHaveLength(0);
  });
  it('이름이 비었거나 너무 길면 처리', () => {
    expect(addPlace([], { ...P, label: '  ' }).error).toBeTruthy();
    expect(addPlace([], { ...P, label: '아주아주아주긴바로가기이름' }).list[0].label).toHaveLength(10);
  });
  it('같은 이름·50m 안 같은 장소·개수 초과는 막는다', () => {
    const { list } = addPlace([], P);
    expect(addPlace(list, { ...P, lat: 35.2 }).error).toMatch('같은 이름');
    expect(addPlace(list, { ...P, label: '시청', lat: P.lat + 0.0002 }).error).toMatch('이미');
    const full = Array.from({ length: MAX_PLACES }, (_, i) => ({ id: i, label: `p${i}`, lat: 35 + i, lng: 129 }));
    expect(addPlace(full, P).error).toMatch(`${MAX_PLACES}개`);
  });
  it('위치가 없으면 막는다', () => {
    expect(addPlace([], { label: 'x', lat: NaN, lng: 1 }).error).toBeTruthy();
  });
});

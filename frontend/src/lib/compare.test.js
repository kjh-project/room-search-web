import { describe, expect, it } from 'vitest';
import { bestIds, compareRows, toggleCompare } from './compare.js';

const A = { listing_id: 1, title: 'A', deposit: 500, rent: 40, area: 20, lat: 35.1446, lng: 129.0343, owner_verified: true };
const B = { listing_id: 2, title: 'B', deposit: 1000, rent: 55, area: 33, lat: 35.15, lng: 129.04, listing_verified: true };

describe('찜 매물 비교', () => {
  it('최대 3개까지 고른다', () => {
    let r = toggleCompare([], 1); r = toggleCompare(r.ids, 2); r = toggleCompare(r.ids, 3);
    expect(r.ids).toEqual([1, 2, 3]);
    expect(toggleCompare(r.ids, 4).error).toBeTruthy();
    expect(toggleCompare(r.ids, 2).ids).toEqual([1, 3]);
  });
  it('㎡당 월세·시세 대비·거리를 계산한다', () => {
    const [a, b] = compareRows([A, B], { 1: 44, 2: 50 }, { lat: 35.1446, lng: 129.0343 });
    expect(a.perArea).toBe(2);
    expect(a.vsAvg).toBe(-9);
    expect(b.vsAvg).toBe(10);
    expect(a.dist).toBe(0);
    expect(b.dist).toBeGreaterThan(700);
    expect(b.walkMin).toBe(Math.round(b.dist / 80));
  });
  it('항목별 가장 좋은 매물을 찾는다', () => {
    const best = bestIds(compareRows([A, B], { 1: 44, 2: 50 }, { lat: 35.1446, lng: 129.0343 }));
    expect(best.rent).toEqual([1]);
    expect(best.area).toEqual([2]);
    expect(best.perArea).toEqual([2]);
    expect(best.dist).toEqual([1]);
  });
  it('시세나 기준 장소가 없으면 비워 둔다', () => {
    const [a] = compareRows([A]);
    expect(a.vsAvg).toBeNull();
    expect(a.dist).toBeNull();
    expect(bestIds([a])).toEqual({});
  });
});

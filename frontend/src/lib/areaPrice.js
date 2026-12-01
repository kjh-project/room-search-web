/**
 * 지역(구) 평균 월세 — 매물 상세의 시세 비교와 같은 계산(최근 3개월 거래 가중 평균)을 목록에서도 쓰기 위해
 * 구 코드별로 한 번만 불러와 기억해 둔다. (목록에 매물이 많아도 구 개수만큼만 요청)
 */
import { api } from '../api/client.js';
import { regionAverage } from './price.js';

const cache = new Map(); // lawd_cd → Promise<number|null>

export function areaAvgRent(lawdCd) {
  if (!/^\d{5}$/.test(String(lawdCd || ''))) return Promise.resolve(null);
  if (!cache.has(lawdCd)) {
    cache.set(lawdCd, api.getPriceTrend({ lawdCd, months: 12 })
      .then((trend) => regionAverage(trend)?.avgRent ?? null)
      .catch(() => { cache.delete(lawdCd); return null; })); // 실패하면 다음에 다시 시도
  }
  return cache.get(lawdCd);
}

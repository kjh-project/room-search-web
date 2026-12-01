/** 찜한 매물 비교: 표에 넣을 값 계산 (화면과 분리해서 테스트) */
import { haversine } from './geo.js';

export const MAX_COMPARE = 3;
const WALK_M_PER_MIN = 80;

/** 선택 토글 (최대 3개). 반환: { ids } 또는 { ids, error } */
export function toggleCompare(ids, id) {
  if (ids.includes(id)) return { ids: ids.filter((x) => x !== id) };
  if (ids.length >= MAX_COMPARE) return { ids, error: `비교는 ${MAX_COMPARE}개까지 고를 수 있어요.` };
  return { ids: [...ids, id] };
}

/**
 * 비교 행 만들기
 * @param listings 찜한 매물들 (deposit, rent, area, lat, lng …)
 * @param avgs     { [listing_id]: 지역 평균 월세(만원) | null }
 * @param place    기준 장소 { lat, lng } | null
 */
export function compareRows(listings, avgs = {}, place = null) {
  return listings.map((l) => {
    const perArea = l.area > 0 ? Math.round((l.rent / l.area) * 100) / 100 : null; // ㎡당 월세(만원)
    const avg = avgs[l.listing_id] ?? null;
    const vsAvg = avg ? Math.round(((l.rent - avg) / avg) * 100) : null; // + 비쌈 / - 저렴 (%)
    const dist = place ? Math.round(haversine(place.lat, place.lng, Number(l.lat), Number(l.lng))) : null;
    return {
      id: l.listing_id, title: l.title, deposit: l.deposit, rent: l.rent, area: l.area, room_type: l.room_type,
      perArea, avg, vsAvg, dist, walkMin: dist == null ? null : Math.max(1, Math.round(dist / WALK_M_PER_MIN)),
      owner_verified: !!l.owner_verified, listing_verified: !!l.listing_verified, hidden: !!l.hidden,
    };
  });
}

/** 항목별로 가장 좋은 값을 가진 매물 id (동점이면 여러 개). 2개 이상일 때만 표시 */
export function bestIds(rows) {
  if (rows.length < 2) return {};
  const pick = (key, better) => {
    const vals = rows.map((r) => r[key]).filter((v) => v != null);
    if (vals.length < 2) return [];
    const best = better === 'low' ? Math.min(...vals) : Math.max(...vals);
    return rows.filter((r) => r[key] === best).map((r) => r.id);
  };
  return {
    rent: pick('rent', 'low'), deposit: pick('deposit', 'low'), area: pick('area', 'high'),
    perArea: pick('perArea', 'low'), vsAvg: pick('vsAvg', 'low'), dist: pick('dist', 'low'),
  };
}

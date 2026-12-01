/** 찜한 매물 2~3개 나란히 비교 (마이페이지 관심 매물 탭) */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { BUSAN_CENTERS } from '../lib/busan.js';
import { loadPlaces } from '../lib/myPlaces.js';
import { regionAverage } from '../lib/price.js';
import { bestIds, compareRows } from '../lib/compare.js';
import { formatDistance } from '../lib/geo.js';
import { track } from '../lib/analytics.js';
import VerifyBadges from './VerifyBadges.jsx';

const pctText = (v) => (v == null ? '시세 정보 없음' : v === 0 ? '평균과 같음' : v < 0 ? `${-v}% 저렴` : `${v}% 비쌈`);

export default function CompareView({ listings, userId, onClose }) {
  const places = useMemo(() => [
    ...loadPlaces(userId).map((p) => ({ key: `my-${p.id}`, label: `⭐ ${p.label}`, lat: p.lat, lng: p.lng })),
    ...BUSAN_CENTERS.map((c) => ({ key: c.name, label: c.short, lat: c.lat, lng: c.lng })),
  ], [userId]);
  const [placeKey, setPlaceKey] = useState(places[0]?.key || '');
  const place = places.find((p) => p.key === placeKey) || null;

  // 매물마다 지역 평균 월세 (최근 1년 실거래, 같은 방 유형)
  const [avgs, setAvgs] = useState({});
  const idsKey = listings.map((l) => l.listing_id).join(',');
  useEffect(() => {
    let alive = true;
    Promise.all(listings.map(async (l) => {
      if (!l.lawd_cd) return [l.listing_id, null];
      try {
        const trend = await api.getPriceTrend({ lawdCd: l.lawd_cd, months: 12, roomType: l.room_type });
        return [l.listing_id, regionAverage(trend)?.avgRent ?? null];
      } catch { return [l.listing_id, null]; }
    })).then((pairs) => alive && setAvgs(Object.fromEntries(pairs)));
    return () => { alive = false; };
  }, [idsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { track('compare_listings', { count: listings.length }); }, [idsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = compareRows(listings, avgs, place);
  const best = bestIds(rows);
  const cell = (key, r, text) => (
    <td key={r.id} className={best[key]?.includes(r.id) ? 'best' : ''}>{text}{best[key]?.includes(r.id) && <span className="best-mark"> 👍</span>}</td>
  );

  return (
    <section className="compare-view" aria-label="찜한 매물 비교">
      <div className="compare-head">
        <h2>매물 비교</h2>
        <label>기준 장소
          <select value={placeKey} onChange={(e) => setPlaceKey(e.target.value)}>
            {places.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        <button className="btn small outline" onClick={onClose}>닫기</button>
      </div>
      <div className="compare-scroll">
        <table className="compare-table">
          <thead>
            <tr><th />{rows.map((r) => <th key={r.id}>{r.title}{r.hidden && <span className="tag danger">숨김 매물</span>}</th>)}</tr>
          </thead>
          <tbody>
            <tr><th>인증</th>{rows.map((r) => <td key={r.id}><VerifyBadges listing={r} small showNone /></td>)}</tr>
            <tr><th>월세</th>{rows.map((r) => cell('rent', r, `${r.rent}만원`))}</tr>
            <tr><th>보증금</th>{rows.map((r) => cell('deposit', r, `${Number(r.deposit).toLocaleString()}만원`))}</tr>
            <tr><th>방 유형·면적</th>{rows.map((r) => cell('area', r, `${r.room_type} · ${r.area}㎡`))}</tr>
            <tr><th>㎡당 월세</th>{rows.map((r) => cell('perArea', r, r.perArea == null ? '-' : `${r.perArea}만원`))}</tr>
            <tr><th>지역 시세 대비</th>{rows.map((r) => cell('vsAvg', r,
              <>{pctText(r.vsAvg)}{r.avg != null && <span className="muted"> (평균 {r.avg}만)</span>}</>))}</tr>
            <tr><th>{place ? `${place.label}까지` : '거리'}</th>{rows.map((r) => cell('dist', r,
              r.dist == null ? '-' : `도보 ${r.walkMin}분 · ${formatDistance(r.dist)}`))}</tr>
            <tr><th />{rows.map((r) => <td key={r.id}><Link className="btn small outline" to={`/?listing=${r.id}`}>지도에서 보기</Link></td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="footnote">👍 항목별로 가장 유리한 매물 · 지역 시세는 국토교통부 실거래가(최근 1년, 같은 방 유형) 평균 · 도보 시간은 직선거리 기준이라 실제와 다를 수 있어요.</p>
    </section>
  );
}

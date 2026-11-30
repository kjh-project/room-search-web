/**
 * 주변 편의시설 결과 정리 (카카오 카테고리 검색 결과 → 화면용)
 *  - 반경 밖 결과 제거 (원 안에 있는 것만 지도·개수에 표시)
 *  - 지하철역은 노선별로 따로 오는 결과(예: "서면역 1호선", "서면역 2호선")를 역 하나로 합침
 */

// "서면역 1호선" → { base: "서면역", line: "1호선" }, "부전역 동해선" → { base: "부전역", line: "동해선" }
export function splitStation(name) {
  const m = String(name || '').trim().match(/^(.+?역)\s*(.*)$/);
  return m ? { base: m[1], line: m[2].trim() } : { base: String(name || '').trim(), line: '' };
}

/** 같은 역의 여러 노선을 하나로: 가장 가까운 출입 좌표·거리를 쓰고 노선 목록을 붙인다 */
export function mergeStations(list) {
  const byBase = new Map();
  for (const p of list) {
    const { base, line } = splitStation(p.name);
    const cur = byBase.get(base);
    if (!cur) {
      byBase.set(base, { ...p, name: base, lines: line ? [line] : [] });
    } else {
      if (line && !cur.lines.includes(line)) cur.lines.push(line);
      if (p.distance_m < cur.distance_m) Object.assign(cur, { id: p.id, lat: p.lat, lng: p.lng, distance_m: p.distance_m });
    }
  }
  return [...byBase.values()]
    .map((s) => {
      const lines = [...s.lines].sort((x, y) => x.localeCompare(y, 'ko', { numeric: true })); // 1호선·2호선 순서 고정
      return { ...s, lines, label: lines.length ? `${s.name} (${lines.join('·')})` : s.name };
    })
    .sort((a, b) => a.distance_m - b.distance_m);
}

/** 카카오 결과 정리: 반경 안만, 중복 id 제거, 거리순 */
export function tidyInfra(raw, radius) {
  const inside = (arr) => {
    const seen = new Set();
    return (arr || [])
      .filter((p) => Number.isFinite(p.distance_m) && p.distance_m <= radius)
      .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
      .sort((a, b) => a.distance_m - b.distance_m);
  };
  return {
    subway: mergeStations(inside(raw.subway)),
    convenience: inside(raw.convenience),
    mart: inside(raw.mart),
  };
}

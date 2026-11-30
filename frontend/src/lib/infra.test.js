import { describe, it, expect } from 'vitest';
import { splitStation, mergeStations, tidyInfra } from './infra.js';

describe('지하철역 정리', () => {
  it('역 이름과 노선을 나눈다', () => {
    expect(splitStation('서면역 1호선')).toEqual({ base: '서면역', line: '1호선' });
    expect(splitStation('부전역 동해선')).toEqual({ base: '부전역', line: '동해선' });
    expect(splitStation('가야역')).toEqual({ base: '가야역', line: '' });
  });
  it('같은 역의 여러 노선은 하나로 합치고 가장 가까운 거리를 쓴다', () => {
    const r = mergeStations([
      { id: 'a', name: '서면역 1호선', distance_m: 300, lat: 1, lng: 1 },
      { id: 'b', name: '서면역 2호선', distance_m: 120, lat: 2, lng: 2 },
      { id: 'c', name: '부전역 1호선', distance_m: 900, lat: 3, lng: 3 },
    ]);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ name: '서면역', distance_m: 120, id: 'b', label: '서면역 (1호선·2호선)' });
    expect(r[1].name).toBe('부전역');
  });
});

describe('tidyInfra', () => {
  it('반경 밖과 중복은 빼고 거리순으로 정렬한다', () => {
    const r = tidyInfra({
      subway: [{ id: 's1', name: '서면역 1호선', distance_m: 2100 }],
      convenience: [{ id: 'c2', distance_m: 500 }, { id: 'c1', distance_m: 100 }, { id: 'c1', distance_m: 100 }],
      mart: undefined,
    }, 2000);
    expect(r.subway).toHaveLength(0);
    expect(r.convenience.map((x) => x.id)).toEqual(['c1', 'c2']);
    expect(r.mart).toEqual([]);
  });
});

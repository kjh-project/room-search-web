import { describe, it, expect } from 'vitest';
import { bandInfra } from './InfraChart.jsx';

describe('bandInfra', () => {
  it('도보 시간대(400m/800m 경계)로 나눈다', () => {
    const rows = bandInfra({
      subway: [{ distance_m: 400 }, { distance_m: 401 }],
      convenience: [{ distance_m: 50 }, { distance_m: 800 }, { distance_m: 801 }],
      mart: [],
    });
    expect(rows[0]).toMatchObject({ name: '지하철역', b5: 1, b10: 1, bFar: 0 });
    expect(rows[1]).toMatchObject({ name: '편의점', b5: 1, b10: 1, bFar: 1 });
    expect(rows[2]).toMatchObject({ name: '대형마트', b5: 0, b10: 0, bFar: 0 });
  });
  it('데이터가 없거나 거리가 이상해도 깨지지 않는다', () => {
    expect(bandInfra(undefined).every((r) => r.b5 + r.b10 + r.bFar === 0)).toBe(true);
    expect(bandInfra({ subway: [{ distance_m: 'x' }] })[0].b5).toBe(0);
  });
});

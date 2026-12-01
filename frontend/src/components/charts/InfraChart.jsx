/**
 * 주변 생활 인프라 그래프 (SFR-001 보조)
 * - 도넛: 반경 안 편의시설이 걸어서 몇 분 거리에 얼마나 있는지 비율
 * - 누적 가로 막대: 종류(지하철역·편의점·대형마트)별로 도보 시간대 분포
 * 도보 속도 분당 80m 기준: 5분 = 400m, 10분 = 800m
 */
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const BANDS = [
  { key: 'b5', label: '도보 5분 이내', max: 400, color: '#3b6ef5' },
  { key: 'b10', label: '5~10분', max: 800, color: '#8aa8f8' },
  { key: 'bFar', label: '10분 이상', max: Infinity, color: '#cdd6e4' },
];

const KINDS = [
  { key: 'subway', label: '지하철역' },
  { key: 'convenience', label: '편의점' },
  { key: 'mart', label: '대형마트' },
];

/** infra({subway:[{distance_m}], ...}) → 종류별 도보 시간대 개수 */
export function bandInfra(infra) {
  return KINDS.map(({ key, label }) => {
    const row = { name: label, b5: 0, b10: 0, bFar: 0 };
    for (const p of infra?.[key] || []) {
      const d = Number(p.distance_m);
      if (!Number.isFinite(d)) continue;
      row[BANDS.find((b) => d <= b.max).key] += 1;
    }
    return row;
  });
}

export default function InfraChart({ infra }) {
  const rows = bandInfra(infra);
  const totals = BANDS.map((b) => ({ ...b, value: rows.reduce((s, r) => s + r[b.key], 0) }));
  const total = totals.reduce((s, t) => s + t.value, 0);
  if (!total) return <p className="muted">반경 안에 편의시설이 없어요.</p>;
  const near = totals[0].value;

  return (
    <div className="infra-chart">
      <div className="infra-donut">
        <ResponsiveContainer width="100%" height={150}>
          <PieChart>
            <Pie data={totals.filter((t) => t.value)} dataKey="value" nameKey="label" innerRadius={42} outerRadius={64}
              paddingAngle={2} isAnimationActive={false}>
              {totals.filter((t) => t.value).map((t) => <Cell key={t.key} fill={t.color} />)}
            </Pie>
            <Tooltip formatter={(v, n) => [`${v}곳`, n]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong>{Math.round((near / total) * 100)}%</strong>
          <span>5분 이내</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={150}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} fontSize={12} width={60} />
          <Tooltip formatter={(v, n) => [`${v}곳`, n]} cursor={{ fill: '#f5f7fa' }} />
          <Legend iconSize={9} wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: '#555' }}>{v}</span>} />
          {BANDS.map((b, i) => (
            <Bar key={b.key} dataKey={b.key} name={b.label} stackId="walk" fill={b.color} isAnimationActive={false}
              radius={i === BANDS.length - 1 ? [0, 4, 4, 0] : 0} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

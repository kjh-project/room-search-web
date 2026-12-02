/**
 * 발표 시연용 예시 매물 넣기 (준희)
 *   node scripts/seed-demo.js          예시 매물 넣기 (이전에 넣은 예시 매물은 지우고 다시)
 *   node scripts/seed-demo.js --clear  예시 매물만 지우기
 *
 * - 학교 '안'이 아니라 학교 주변 자취촌 동네에 배치: 카카오 주소 검색으로 동네 중심 좌표를 받고,
 *   학교에서 그 동네 방향으로 350m~1km 떨어진 곳에 흩어 놓는다.
 * - 주소는 실제 건물 번지 대신 "○○동 일대 (시연용 예시)"로만 적는다 (실제 집 주소가 노출되지 않게).
 * - 월세는 화면의 시세 비교와 같은 기준(구 평균 월세, 최근 거래 3개월 가중 평균)에서 정하고,
 *   저렴 · 시세 수준 · 비쌈이 골고루 섞이게 한다 (일부는 일부러 아주 싸게/비싸게).
 * - 예시 집주인 계정(provider='demo') 3명이 등록, 그중 1명은 '인증 집주인'.
 * - 심사 대기 예시 2개를 남겨 관리자 '매물 심사' 시연에 쓴다.
 * - 인증 2단계 시연: 집주인 A 매물 일부는 🏠 매물 인증(승인), 집주인 B 매물 1개는 매물 인증 '심사 대기'(예시 서류 포함)
 */
const path = require('path');
const APP = process.env.APP_DIR || path.join(__dirname, '..');
require(path.join(APP, 'node_modules/dotenv')).config({ path: path.join(APP, '.env') });
const db = require(path.join(APP, 'src/db'));
const { geocode, searchPlaces } = require(path.join(APP, 'src/utils/kakao'));

// 중심지(학교·생활권) → 주변 자취촌 동네
const AREAS = [
  { place: '서면역', short: '서면', dong: '부산 부산진구 부전동', dongName: '부전동' },
  { place: '부산대학교', short: '부산대', dong: '부산 금정구 장전동', dongName: '장전동' },
  { place: '부경대학교 대연캠퍼스', short: '부경대', dong: '부산 남구 대연동', dongName: '대연동' },
  { place: '경성대학교', short: '경성대', dong: '부산 남구 대연동', dongName: '대연동' },
  { place: '동아대학교 승학캠퍼스', short: '동아대', dong: '부산 사하구 하단동', dongName: '하단동' },
  { place: '동의대학교', short: '동의대', dong: '부산 부산진구 가야동', dongName: '가야동' },
  { place: '동서대학교', short: '동서대', dong: '부산 사상구 주례동', dongName: '주례동' },
  { place: '신라대학교', short: '신라대', dong: '부산 사상구 괘법동', dongName: '괘법동' },
  { place: '부산외국어대학교', short: '부산외대', dong: '부산 금정구 남산동', dongName: '남산동' },
  { place: '부산교육대학교', short: '부산교대', dong: '부산 연제구 거제동', dongName: '거제동' },
  { place: '한국해양대학교', short: '해양대', dong: '부산 영도구 동삼동', dongName: '동삼동' },
];
const PER_AREA = 3;

// 고정 시드 난수 → 다시 돌려도 같은 결과
let seed = 20261207;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const R = 6371000;
const toRad = (d) => (d * Math.PI) / 180;
function distance(a, b) {
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return Math.atan2(y, x);
}
function offset(p, meters, theta) {
  return {
    lat: p.lat + (meters * Math.cos(theta)) / 111320,
    lng: p.lng + (meters * Math.sin(theta)) / (111320 * Math.cos(toRad(p.lat))),
  };
}

const TYPES = [
  { type: '원룸', area: [16, 23], deposits: [300, 500, 1000] },
  { type: '원룸', area: [17, 24], deposits: [300, 500] },
  { type: '오피스텔', area: [20, 28], deposits: [500, 1000] },
  { type: '투룸', area: [30, 40], deposits: [1000, 2000] },
];
const OPTIONS = ['풀옵션(에어컨·세탁기·냉장고)', '에어컨·냉장고 기본 옵션', '신축 풀옵션', '복층 구조', '남향 채광 좋음', '분리형 원룸'];
const EXTRAS = ['관리비 5만원(인터넷 포함)', '관리비 7만원', '관리비 별도 없음', '주차 가능', '반려동물 협의 가능', '보안 CCTV·도어락'];

// 화면(시세 그래프·목록 표시)과 똑같은 기준: 최근 12개월 중 거래가 있는 마지막 3개월의 가중 평균
async function areaAvgRent(lawd) {
  const [rows] = await db.query(
    `SELECT avg_rent, sample_count FROM price_cache WHERE lawd_cd = ? ORDER BY deal_ym DESC LIMIT 12`, [lawd]);
  const recent = rows.filter((r) => r.sample_count > 0).slice(0, 3);
  const total = recent.reduce((n, r) => n + r.sample_count, 0);
  if (!total) return 40;
  return Math.round((recent.reduce((n, r) => n + r.avg_rent * r.sample_count, 0) / total) * 10) / 10;
}

// 매물마다 시세 대비 비율: 저렴(-8~-15%) · 시세 수준(±0) · 비쌈(+8~+18%)이 고르게 돌아가게
const PRICE_PATTERN = [0.88, 1.0, 1.12, 0.92, 1.0, 1.18, 0.85, 1.0, 1.08];

async function demoOwners() {
  const owners = [
    { pid: 'demo-a', nickname: '예시 집주인 A' },
    { pid: 'demo-b', nickname: '예시 집주인 B' },
    { pid: 'demo-c', nickname: '예시 집주인 C' },
  ];
  for (const o of owners) {
    await db.query(
      `INSERT INTO users (provider, provider_id, nickname) VALUES ('demo', ?, ?)
       ON DUPLICATE KEY UPDATE nickname = VALUES(nickname)`, [o.pid, o.nickname]);
    const [[u]] = await db.query("SELECT id FROM users WHERE provider = 'demo' AND provider_id = ?", [o.pid]);
    o.id = u.id;
  }
  // A 는 인증 집주인 (배지 시연용)
  const [v] = await db.query("SELECT 1 FROM landlord_verifications WHERE user_id = ? AND status = 'approved'", [owners[0].id]);
  if (!v.length) {
    await db.query(
      "INSERT INTO landlord_verifications (user_id, doc_type, note, status, reviewed_at) VALUES (?, '등기부등본', '시연용 예시 계정', 'approved', NOW())",
      [owners[0].id]);
  }
  return owners;
}

async function clearDemo() {
  const [r] = await db.query(
    "DELETE l FROM listings l JOIN users u ON u.id = l.owner_id WHERE u.provider = 'demo'");
  const dir = path.join(APP, 'private/verifications'); // 예전 예시 서류 파일 정리
  for (const f of (require('fs').existsSync(dir) ? require('fs').readdirSync(dir) : [])) {
    if (f.startsWith('demo-deed-')) require('fs').unlinkSync(path.join(dir, f));
  }
  return r.affectedRows;
}

(async () => {
  const removed = await clearDemo();
  console.log(`이전 예시 매물 ${removed}개 삭제`);
  if (process.argv.includes('--clear')) return;

  const owners = await demoOwners();
  let made = 0, pendingLeft = 2;
  for (const a of AREAS) {
    const [school] = await searchPlaces(a.place, 1);
    const dong = await geocode(a.dong);
    if (!school || !dong) { console.log(`! ${a.short}: 위치를 찾지 못해 건너뜀`); continue; }
    const avg = await areaAvgRent(dong.lawd_cd);
    const toward = distance(school, dong) > 150 ? bearing(school, dong) : rnd() * Math.PI * 2;

    for (let i = 0; i < PER_AREA; i++) {
      const t = TYPES[(made + i) % TYPES.length];
      // 학교에서 동네 방향 ±60°, 350m~1km
      const theta = toward + (rnd() - 0.5) * (Math.PI * 2 / 3);
      const p = offset(school, 350 + rnd() * 650, theta);
      const walk = Math.max(3, Math.round(distance(school, p) / 80));
      let factor = PRICE_PATTERN[(made + i) % PRICE_PATTERN.length];
      if (made + i === 4) factor = 0.65; // 시세보다 아주 싼 매물 ("너무 싸면 허위 의심" 시연)
      if (made + i === 10) factor = 1.38; // 시세보다 아주 비싼 매물
      const rent = Math.max(20, Math.round(avg * factor));
      const area = Math.round((t.area[0] + rnd() * (t.area[1] - t.area[0])) * 10) / 10;
      const title = `${a.short} 도보 ${walk}분 ${t.type}`;
      const description = `${a.place.replace(/ .*$/, '')}까지 걸어서 약 ${walk}분. ${pick(OPTIONS)}, ${pick(EXTRAS)}.\n※ 발표 시연용 예시 매물입니다.`;
      const owner = owners[(made + i) % owners.length];
      const [r] = await db.query(
        `INSERT INTO listings (owner_id, title, address, lat, lng, lawd_cd, deposit, rent, area, room_type, description, contact_public)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [owner.id, title, `${a.dong.replace(/^부산 /, '부산광역시 ')} 일대 (시연용 예시)`,
          p.lat.toFixed(7), p.lng.toFixed(7), dong.lawd_cd, pick(t.deposits), rent, area, t.type, description, i % 2]);
      // 마지막 두 지역의 마지막 매물은 '심사 대기'로 남김 (관리자 매물 심사 시연)
      if (pendingLeft > 0 && i === PER_AREA - 1 && AREAS.indexOf(a) >= AREAS.length - 2) {
        await db.query("INSERT INTO listing_reviews (listing_id, status) VALUES (?, 'pending')", [r.insertId]);
        pendingLeft--;
      }
    }
    made += PER_AREA;
    console.log(`✔ ${a.short} 주변 ${a.dongName}: ${PER_AREA}개 (지역 평균 월세 ${Math.round(avg)}만원)`);
  }
  // ---- 매물 인증 예시 ----
  const fs = require('fs');
  const [aRows] = await db.query('SELECT id FROM listings WHERE owner_id = ? ORDER BY id', [owners[0].id]);
  for (const r of aRows.filter((_, i) => i % 2 === 0)) { // A 매물의 절반: 매물 인증 완료
    await db.query(
      "INSERT INTO listing_verifications (listing_id, user_id, doc_type, note, status, reviewed_at) VALUES (?, ?, '등기부등본', '시연용 예시', 'approved', NOW())",
      [r.id, owners[0].id]);
  }
  const [[bRow]] = await db.query(
    `SELECT l.id FROM listings l WHERE l.owner_id = ? AND NOT EXISTS
       (SELECT 1 FROM listing_reviews lr WHERE lr.listing_id = l.id AND lr.status <> 'approved') ORDER BY l.id LIMIT 1`, [owners[1].id]);
  if (bRow) { // B 매물 1개: 매물 인증 심사 대기 (관리자 '매물 인증 심사' 시연용 예시 서류)
    const dir = path.join(APP, 'private/verifications');
    fs.mkdirSync(dir, { recursive: true });
    const name = `demo-deed-${bRow.id}.svg`;
    fs.writeFileSync(path.join(dir, name), `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560"><rect width="100%" height="100%" fill="#fff" stroke="#999"/>
<text x="210" y="60" font-size="22" text-anchor="middle" font-family="sans-serif">등기사항전부증명서 (예시)</text>
<text x="40" y="120" font-size="14" font-family="sans-serif">발표 시연용 샘플 서류입니다. 실제 정보가 아닙니다.</text>
<text x="40" y="160" font-size="14" font-family="sans-serif">소유자: 예시 집주인 B</text></svg>`);
    await db.query(
      "INSERT INTO listing_verifications (listing_id, user_id, doc_path, doc_type, note) VALUES (?, ?, ?, '등기부등본', '이 원룸 건물 소유자입니다. (시연용 예시)')",
      [bRow.id, owners[1].id, name]);
  }
  console.log(`완료: 예시 매물 ${made}개 (그중 심사 대기 ${2 - pendingLeft}개), 매물 인증 ${Math.ceil(aRows.length / 2)}개, 매물 인증 대기 ${bRow ? 1 : 0}개`);
})()
  .catch((e) => { console.error('실패:', e.message); process.exitCode = 1; })
  .finally(() => db.end());

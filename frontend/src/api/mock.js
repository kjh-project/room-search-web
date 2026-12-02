/**
 * 서버가 준비되기 전 화면 개발·발표 시연용 가짜 데이터.
 * 부산 주요 대학교·생활권(lib/busan.js) 주변에 매물을 흩어 둔다. 주소·편의시설 이름은 예시.
 */
import { haversine } from '../lib/geo.js';
import { BUSAN_CENTERS } from '../lib/busan.js';

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

// 시드 고정 난수 → 새로고침해도 같은 데이터
let seed = 7;
const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

const ROOM_TYPES = ['원룸', '투룸', '오피스텔'];
const PER_CENTER = 4;
let LISTINGS = Array.from({ length: BUSAN_CENTERS.length * PER_CENTER }, (_, i) => {
  const c = BUSAN_CENTERS[i % BUSAN_CENTERS.length];
  const room_type = ROOM_TYPES[i % 3];
  const base = room_type === '원룸' ? 38 : room_type === '투룸' ? 55 : 48;
  return {
    listing_id: i + 1,
    title: `${c.short} 근처 ${room_type} ${i + 1}호`,
    address: `부산광역시 ${c.gu} ${c.short} 인근 ${100 + i}-${i % 7} (예시 주소)`,
    lat: c.lat + (rand() - 0.5) * 0.012, // 반경 1km 안에 대부분 들어오도록
    lng: c.lng + (rand() - 0.5) * 0.014,
    deposit: [300, 500, 1000, 2000][Math.floor(rand() * 4)],
    rent: Math.round(base + (rand() - 0.5) * 20),
    area: Math.round(16 + rand() * 30),
    room_type,
    lawd_cd: c.lawd,
    owner_id: i < 2 ? 1 : 100 + i, // 1·2번 매물은 목업 사용자(준희)가 등록한 매물
    description: '역세권, 풀옵션(에어컨·세탁기·냉장고). 관리비 5만원 별도.',
    contact_public: i % 2,
    image_path: null,
  };
});

// 중심지마다 예시 편의시설 (지하철 1·편의점 5·마트 1)
const around = (c, spread) => ({ lat: c.lat + (rand() - 0.5) * spread, lng: c.lng + (rand() - 0.5) * spread * 1.2 });
const INFRA_SEED = { subway: [], convenience: [], mart: [] };
for (const c of BUSAN_CENTERS) {
  INFRA_SEED.subway.push({ name: `${c.short} 인근 지하철역 (예시)`, ...around(c, 0.012) });
  for (let k = 0; k < 5; k++) {
    INFRA_SEED.convenience.push({ name: `편의점 ${['CU', 'GS25', '세븐일레븐'][k % 3]} ${c.short}${k + 1}호점`, ...around(c, 0.016) });
  }
  INFRA_SEED.mart.push({ name: `${c.short} 인근 대형마트 (예시)`, ...around(c, 0.02) });
}

let favorites = new Set([2, 5, 7]); // 7번은 신고 누적 숨김 매물 (찜 목록 경고 시연용)

export async function getListings({ lat, lng, radius, maxRent, maxDeposit, roomType, sort = 'distance', verified = '' }) {
  await wait();
  let rows = LISTINGS.map((l) => ({ ...withFlags(l), distance_m: Math.round(haversine(lat, lng, l.lat, l.lng)) }))
    .filter((l) => !l.hidden && l.review_status === 'approved') // 신고 누적·심사 전 매물은 목록에서 숨김
    .filter((l) => l.distance_m <= radius)
    .filter((l) => !maxRent || l.rent <= Number(maxRent))
    .filter((l) => !maxDeposit || l.deposit <= Number(maxDeposit))
    .filter((l) => !roomType || l.room_type === roomType)
    .filter((l) => (verified === 'listing' ? l.listing_verified : verified === 'user' ? l.listing_verified || l.owner_verified : true));
  const byKey = sort === 'price' ? (a, b) => a.rent - b.rent : (a, b) => a.distance_m - b.distance_m;
  // 매물 인증 → 사용자 인증 → 미인증 순, 그 안에서 거리순/가격순
  rows.sort((a, b) => (b.listing_verified - a.listing_verified) || (b.owner_verified - a.owner_verified) || byKey(a, b));
  return rows;
}

export async function getInfra({ lat, lng, radius }) {
  await wait(150);
  const out = {};
  for (const [k, list] of Object.entries(INFRA_SEED)) {
    out[k] = list
      .map((p, i) => ({ id: `${k}-${i}`, ...p, distance_m: Math.round(haversine(lat, lng, p.lat, p.lng)) }))
      .filter((p) => p.distance_m <= radius)
      .sort((a, b) => a.distance_m - b.distance_m);
  }
  return out;
}

export async function getPriceTrend({ months = 12, roomType }) {
  await wait();
  const bump = roomType === '투룸' ? 14 : roomType === '오피스텔' ? 8 : 0;
  const end = new Date(2026, 9, 1); // 2026-10 (실거래 신고 시차 고려)
  return Array.from({ length: Number(months) }, (_, i) => {
    const d = new Date(end.getFullYear(), end.getMonth() - (months - 1 - i), 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const season = [2, 3, 8].includes(d.getMonth()) ? 3 : 0; // 개강 시즌 상승
    return {
      ym,
      avg_rent: Math.round(40 + bump + i * 0.35 + season + Math.sin(i) * 1.5),
      avg_deposit: Math.round(700 + i * 10 + Math.cos(i) * 60),
      count: 20 + Math.round(Math.abs(Math.sin(i * 1.3)) * 25),
    };
  });
}

// 시연용: 목업 사용자는 관리자 화면까지 볼 수 있게 관리자로 둔다
const MOCK_USER = { id: 1, nickname: '최준희', provider: 'kakao', is_admin: true };
export async function login(provider) { await wait(); return { token: 'mock-token', user: { ...MOCK_USER, provider } }; }
export async function me() { await wait(50); return { ...MOCK_USER, verified: meVerified() }; }
export async function getFavorites() { await wait(); return LISTINGS.filter((l) => favorites.has(l.listing_id)).map(withFlags); }
export async function addFavorite(id) { await wait(50); favorites.add(Number(id)); return null; }
export async function removeFavorite(id) { await wait(50); favorites.delete(Number(id)); return null; }
// 회원 탈퇴 (목업): 내 매물·찜·인증 신청을 지운다. 목업에선 다시 로그인하면 같은 테스트 계정으로 시작.
export async function deleteAccount() {
  await wait(300);
  const before = LISTINGS.length;
  for (let i = LISTINGS.length - 1; i >= 0; i--) if (LISTINGS[i].owner_id === MOCK_USER.id) LISTINGS.splice(i, 1);
  favorites = new Set();
  myVerification = { status: 'none' };
  return { ok: true, deletedListings: before - LISTINGS.length };
}
export async function getMyListings() { await wait(); return LISTINGS.filter((l) => l.owner_id === MOCK_USER.id).map(withFlags); }

// ---- SFR-012·013 매물 등록·관리·신고 ----
const fail = (status, message) => Object.assign(new Error(message), { status });
const reported = new Set();

export async function getListing(id) {
  await wait(150);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  return { ...withFlags(l), id: l.listing_id }; // 목업 사용자는 관리자라 숨김 매물도 볼 수 있음
}

function formToObject(form) {
  const o = {};
  for (const [k, v] of form.entries()) if (!(v instanceof File)) o[k] = v;
  return o;
}

export async function createListing(form) {
  await wait(500);
  const b = formToObject(form);
  const id = Math.max(...LISTINGS.map((l) => l.listing_id)) + 1;
  // 목업은 주소 변환을 못 하므로 주소에 들어 있는 학교·구 이름으로 위치를 고른다 (없으면 서면)
  const addr = String(b.address || '');
  const near = BUSAN_CENTERS.find((c) => addr.includes(c.short) || addr.includes(c.gu)) || BUSAN_CENTERS[0];
  LISTINGS = [...LISTINGS, {
    listing_id: id, title: b.title, address: b.address,
    lat: near.lat + (rand() - 0.5) * 0.01, lng: near.lng + (rand() - 0.5) * 0.01,
    deposit: Number(b.deposit), rent: Number(b.rent), area: Number(b.area), room_type: b.room_type,
    lawd_cd: near.lawd, owner_id: MOCK_USER.id, description: b.description || '', contact_public: Number(b.contact_public || 0),
    image_path: null,
  }];
  const avg = 44;
  const r = Number(b.rent);
  const warning = r > avg * 1.5 ? `입력한 월세가 지역 평균(약 ${avg}만원)보다 매우 높습니다.`
    : r < avg * 0.5 ? `입력한 월세가 지역 평균(약 ${avg}만원)보다 매우 낮습니다.` : null;
  // 인증 집주인은 바로 공개, 미인증이면 심사 대기 (목업 사용자는 관리자지만 심사 흐름을 보여 주려고 인증 여부로만 판단)
  const status = meVerified() ? 'approved' : 'pending';
  reviews.set(id, { status, reason: null, submitted_at: new Date().toISOString() });
  return { id, warning, review_status: status };
}

export async function updateListing(id, form) {
  await wait(400);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  if (l.owner_id !== MOCK_USER.id) throw fail(403, '본인이 등록한 매물만 수정/삭제할 수 있습니다.');
  const b = formToObject(form);
  for (const k of ['deposit', 'rent', 'area']) if (b[k] !== undefined) b[k] = Number(b[k]);
  if (b.contact_public !== undefined) b.contact_public = Number(b.contact_public);
  if (b.address !== undefined && b.address !== l.address) { // 주소가 바뀌면 매물 인증 만료
    for (const v of listingVerifs) if (v.listing_id === l.listing_id && v.status === 'approved') v.status = 'expired';
  }
  Object.assign(l, b);
  const status = meVerified() ? 'approved' : 'pending';
  reviews.set(l.listing_id, { status, reason: null, submitted_at: new Date().toISOString() });
  return { ok: true, review_status: status };
}

export async function deleteListing(id) {
  await wait(300);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  if (l.owner_id !== MOCK_USER.id) throw fail(403, '본인이 등록한 매물만 수정/삭제할 수 있습니다.');
  LISTINGS = LISTINGS.filter((x) => x !== l);
  favorites.delete(l.listing_id);
  return { ok: true };
}

export async function reportListing(id) {
  await wait(300);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (l.owner_id === MOCK_USER.id) throw fail(400, '본인 매물은 신고할 수 없습니다.');
  if (reported.has(l.listing_id)) throw fail(409, '이미 신고한 매물입니다.');
  reported.add(l.listing_id);
  reportCounts.set(l.listing_id, (reportCounts.get(l.listing_id) || 0) + 1);
  return { ok: true };
}

// ---- SFR-007·008 AI (실제는 Gemini). 목업은 매물 숫자로 문장을 만든다 ----
export async function getAiComment(id) {
  await wait(900);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  const market = { months: 6, avgRent: 44, avgDeposit: 780, samples: 312, oldest: 42, latest: 45 };
  const diff = Math.round(((l.rent - market.avgRent) / market.avgRent) * 100);
  const infra = [
    { label: '지하철역', radius: 1000, count: 2, nearestM: 640 },
    { label: '대형마트', radius: 1000, count: 1, nearestM: 820 },
    { label: '편의점', radius: 500, count: 9, nearestM: 70 },
    { label: '약국', radius: 500, count: 3, nearestM: 210 },
  ];
  const cmp = diff > 0 ? `약 ${diff}% 비싼` : diff < 0 ? `약 ${-diff}% 저렴한` : '비슷한';
  return {
    listingId: l.listing_id,
    comment: `이 ${l.room_type}의 월세 ${l.rent}만원은 최근 6개월 부산진구 평균 ${market.avgRent}만원보다 ${cmp} 수준입니다. `
      + '반경 500m 안에 편의점 9곳, 약국 3곳이 있어 생활 편의성은 좋은 편이고, 지하철역은 약 640m 거리입니다. '
      + `보증금 ${l.deposit}만원 조건과 관리비 포함 항목을 계약 전에 직접 확인해 보세요.`,
    cached: false,
    basis: { market, infra },
  };
}

export async function getAiChecklist(id) {
  await wait(1500);
  return {
    listingId: Number(id),
    cached: false,
    items: [
      { category: '시설', text: '수압과 온수가 바로 나오는지 샤워기와 싱크대에서 직접 틀어 보기' },
      { category: '시설', text: '창문 주변과 벽지 모서리에 곰팡이·누수 흔적이 있는지 확인하기' },
      { category: '시설', text: '옵션 가전(에어컨·세탁기·냉장고)이 정상 작동하는지 켜 보기' },
      { category: '계약', text: '등기부등본으로 집주인 이름과 근저당 금액 확인하기' },
      { category: '계약', text: '전입신고·확정일자 가능 여부를 집주인에게 확인하기' },
      { category: '비용', text: '관리비에 포함된 항목(인터넷·수도·가스)을 명확히 물어보기' },
      { category: '비용', text: '월세가 시세와 다른 이유(층수·채광·옵션)를 확인하기' },
      { category: '안전', text: '현관 도어락과 창문 잠금장치 상태 확인하기' },
      { category: '안전', text: '밤에 집 앞 골목 가로등과 CCTV가 있는지 둘러보기' },
      { category: '주변', text: '가장 가까운 지하철역까지 실제로 걸어서 시간 재 보기' },
    ],
  };
}

// ---- SFR-014~016 채팅 (목업: 집주인이 2초 뒤 자동 답장) ----
let rooms = [];
let messages = [];
let msgSeq = 0;
const OWNER_NAMES = { 1: '최준희' };
const nick = (uid) => OWNER_NAMES[uid] || `집주인${uid}`;

function roomView(r) {
  const me = MOCK_USER.id;
  const l = LISTINGS.find((x) => x.listing_id === r.listing_id) || {};
  const iAmTenant = r.tenant_id === me;
  return {
    id: r.id,
    listing: { id: r.listing_id, title: l.title, deposit: l.deposit, rent: l.rent, room_type: l.room_type, hidden: (reportCounts.get(r.listing_id) || 0) >= REPORT_HIDE },
    role: iAmTenant ? 'tenant' : 'landlord',
    other: { id: iAmTenant ? r.landlord_id : r.tenant_id, nickname: nick(iAmTenant ? r.landlord_id : r.tenant_id), role: iAmTenant ? 'landlord' : 'tenant' },
    myLastRead: iAmTenant ? r.tenant_last_read : r.landlord_last_read,
    otherLastRead: iAmTenant ? r.landlord_last_read : r.tenant_last_read,
  };
}
const unreadOf = (r) => messages.filter((m) => m.room_id === r.id && m.sender_id !== MOCK_USER.id
  && m.id > (r.tenant_id === MOCK_USER.id ? r.tenant_last_read : r.landlord_last_read)).length;
const findRoom = (id) => {
  const r = rooms.find((x) => x.id === Number(id));
  if (!r) throw fail(404, '채팅방을 찾을 수 없습니다.');
  return r;
};

export async function openChat(listingId) {
  await wait(200);
  const l = LISTINGS.find((x) => x.listing_id === Number(listingId));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  if (l.owner_id === MOCK_USER.id) throw fail(400, '본인 매물에는 문의할 수 없습니다.');
  let r = rooms.find((x) => x.listing_id === l.listing_id && x.tenant_id === MOCK_USER.id);
  if (!r) {
    r = { id: rooms.length + 1, listing_id: l.listing_id, tenant_id: MOCK_USER.id, landlord_id: l.owner_id,
      tenant_last_read: 0, landlord_last_read: 0, last_at: Date.now() };
    rooms.push(r);
  }
  return roomView(r);
}
export async function getChats() {
  await wait(150);
  return [...rooms].sort((a, b) => b.last_at - a.last_at).map((r) => {
    const last = [...messages].reverse().find((m) => m.room_id === r.id);
    return { ...roomView(r), lastMessage: last?.body || null, lastMessageAt: last?.created_at || null, unread: unreadOf(r) };
  });
}
export async function getChat(id) { await wait(100); return roomView(findRoom(id)); }
export async function getUnreadCount() {
  await wait(50);
  return { count: rooms.reduce((s, r) => s + unreadOf(r), 0) };
}
export async function getMessages(roomId, after = 0) {
  await wait(100);
  const r = findRoom(roomId);
  const list = messages.filter((m) => m.room_id === r.id && m.id > Number(after));
  return { messages: list.map(({ room_id, ...m }) => m), otherLastRead: roomView(r).otherLastRead };
}
export async function sendMessage(roomId, body) {
  await wait(120);
  const r = findRoom(roomId);
  const text = String(body || '').trim();
  if (!text) throw fail(400, '메시지를 입력해 주세요.');
  if (text.length > 1000) throw fail(400, '메시지는 1000자 이하로 보내 주세요.');
  const m = { id: ++msgSeq, room_id: r.id, sender_id: MOCK_USER.id, body: text, created_at: new Date().toISOString() };
  messages.push(m);
  r.last_at = Date.now();
  if (r.tenant_id === MOCK_USER.id) r.tenant_last_read = m.id;
  // 집주인이 1.5초 뒤 읽고, 2.5초 뒤 답장 (시연용)
  setTimeout(() => { r.landlord_last_read = Math.max(r.landlord_last_read, m.id); }, 1500);
  setTimeout(() => {
    messages.push({ id: ++msgSeq, room_id: r.id, sender_id: r.landlord_id, created_at: new Date().toISOString(),
      body: '문의 감사합니다! 아직 계약 가능해요. 방문 원하시는 날짜와 시간을 알려 주세요.' });
    r.last_at = Date.now();
  }, 2500);
  const { room_id, ...out } = m;
  return out;
}
export async function markRead(roomId, lastId) {
  await wait(50);
  const r = findRoom(roomId);
  const max = Math.max(0, ...messages.filter((m) => m.room_id === r.id).map((m) => m.id));
  const v = Math.min(Number(lastId) || 0, max);
  if (r.tenant_id === MOCK_USER.id) r.tenant_last_read = Math.max(r.tenant_last_read, v);
  else r.landlord_last_read = Math.max(r.landlord_last_read, v);
  return { ok: true };
}

// ---- 집주인 인증·관리자 (목업) ----
const REPORT_HIDE = 3;
const reportCounts = new Map([[7, 3], [12, 1]]); // 7번은 신고 누적으로 숨겨진 상태, 12번은 1건
const reportReasons = new Map([[7, ['사진이랑 실제 방이 달라요', '이미 계약된 방이래요', '연락이 안 돼요']], [12, ['관리비를 숨겼어요']]]);
const verifiedOwners = new Set([103, 106, 109, 112, 115, 118, 121]);
let myVerification = { status: 'none' };
let verSeq = 2;
let verifications = [{
  id: 1, user_id: 120, nickname: '부암동 집주인', provider: 'kakao', doc_type: '등기부등본',
  note: '부암동 원룸 건물 소유자입니다.', status: 'pending', reject_reason: null, has_doc: true,
  created_at: '2026-11-28T10:00:00Z', reviewed_at: null, listing_count: 1, file: null,
}];

// 매물 인증 (목업): 사용자 인증된 집주인들의 첫 매물은 매물 인증까지 된 상태로 시작, 심사 대기 예시 1건
let lvSeq = 1;
const listingVerifs = [];
for (const owner of verifiedOwners) {
  const l = LISTINGS.find((x) => x.owner_id === owner);
  if (l) listingVerifs.push({ id: lvSeq++, listing_id: l.listing_id, user_id: owner, doc_type: '등기부등본', note: null, status: 'approved', reject_reason: null, has_doc: false, created_at: '2026-11-20T10:00:00Z', reviewed_at: '2026-11-21T10:00:00Z', file: null });
}
{
  const l = LISTINGS.find((x) => x.owner_id > 1 && !verifiedOwners.has(x.owner_id) && x.owner_id !== 120 && x.listing_id !== 24);
  if (l) listingVerifs.push({ id: lvSeq++, listing_id: l.listing_id, user_id: l.owner_id, doc_type: '등기부등본', note: '이 원룸 건물 소유자입니다.', status: 'pending', reject_reason: null, has_doc: true, created_at: '2026-11-30T12:00:00Z', reviewed_at: null, file: null });
}
const lastVerif = (listingId) => [...listingVerifs].reverse().find((v) => v.listing_id === listingId);
const userVerified = (uid) => verifiedOwners.has(uid)
  || (uid === MOCK_USER.id && myVerification.status === 'approved')
  || listingVerifs.some((v) => v.user_id === uid && (v.status === 'approved' || v.status === 'expired'));
const meVerified = () => userVerified(MOCK_USER.id);

function withFlags(l) {
  const n = reportCounts.get(l.listing_id) || 0;
  const verified = userVerified(l.owner_id);
  const rv = reviews.get(l.listing_id);
  const lv = lastVerif(l.listing_id);
  return {
    ...l, report_count: n, hidden: n >= REPORT_HIDE, owner_verified: verified,
    listing_verified: lv?.status === 'approved', listing_verify_status: lv ? lv.status : 'none',
    listing_verify_reason: lv ? lv.reject_reason : null,
    review_status: rv ? rv.status : 'approved', review_reason: rv ? rv.reason : null,
  };
}

export async function getMyVerification() { await wait(100); return myVerification; }

export async function applyVerification(form) {
  await wait(400);
  if (myVerification.status === 'pending') throw fail(409, '이미 심사 중인 신청이 있습니다.');
  if (myVerification.status === 'approved') throw fail(409, '이미 사용자 인증을 받았어요.');
  const file = form.get('doc');
  if (!(file instanceof File) || !file.size) throw fail(400, '증빙 서류 파일을 올려주세요.');
  const v = {
    id: verSeq++, user_id: MOCK_USER.id, nickname: MOCK_USER.nickname, provider: MOCK_USER.provider,
    doc_type: form.get('docType') || '기타', note: form.get('note') || null, status: 'pending', reject_reason: null,
    has_doc: true, created_at: new Date().toISOString(), reviewed_at: null, listing_count: 2, file,
  };
  verifications = [...verifications, v];
  myVerification = { status: 'pending', docType: v.doc_type, createdAt: v.created_at };
  return { id: v.id, status: 'pending' };
}

export async function adminVerifications(status = 'pending') {
  await wait();
  return verifications.filter((v) => v.status === status).map(({ file, ...v }) => v);
}

const SAMPLE_DOC = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560"><rect width="100%" height="100%" fill="#fff" stroke="#999"/>
<text x="210" y="60" font-size="22" text-anchor="middle" font-family="sans-serif">등기사항전부증명서 (예시)</text>
<text x="40" y="120" font-size="14" font-family="sans-serif">시연용 샘플 서류입니다. 실제 정보가 아닙니다.</text></svg>`;

export async function adminVerificationDocUrl(id) {
  await wait(100);
  const v = verifications.find((x) => x.id === Number(id));
  if (!v || !v.has_doc) throw fail(404, '서류가 없거나 이미 삭제되었습니다.');
  return URL.createObjectURL(v.file || new Blob([SAMPLE_DOC], { type: 'image/svg+xml' }));
}

function review(id, status, reason) {
  const v = verifications.find((x) => x.id === Number(id));
  if (!v) throw fail(404, '신청을 찾을 수 없습니다.');
  if (v.status !== 'pending') throw fail(409, '이미 처리된 신청입니다.');
  Object.assign(v, { status, reject_reason: reason, reviewed_at: new Date().toISOString(), has_doc: false, file: null });
  if (v.user_id === MOCK_USER.id) myVerification = { status, docType: v.doc_type, rejectReason: reason, createdAt: v.created_at, reviewedAt: v.reviewed_at };
  if (status === 'approved' && v.user_id !== MOCK_USER.id) verifiedOwners.add(v.user_id);
  // 인증되면 그 집주인의 심사 대기 매물도 함께 공개
  return { ok: true, status, listingsApproved: status === 'approved' ? publishPendingOf(v.user_id) : 0 };
}
export async function approveVerification(id) { await wait(); return review(id, 'approved', null); }
export async function rejectVerification(id, reason) {
  await wait();
  if (!String(reason || '').trim()) throw fail(400, '반려 사유를 입력해주세요.');
  return review(id, 'rejected', String(reason).trim());
}

// ---- 매물 인증 (목업) ----
const ownerName = (uid) => (uid === MOCK_USER.id ? MOCK_USER.nickname : `집주인 ${uid}`);
function publishPendingOf(uid) {
  let n = 0;
  for (const l of LISTINGS) {
    const rv = reviews.get(l.listing_id);
    if (l.owner_id === uid && rv && rv.status === 'pending') { rv.status = 'approved'; n++; }
  }
  return n;
}
export async function applyListingVerification(id, form) {
  await wait(400);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  if (l.owner_id !== MOCK_USER.id) throw fail(403, '본인이 등록한 매물만 인증을 신청할 수 있습니다.');
  const file = form.get('doc');
  if (!(file instanceof File) || !file.size) throw fail(400, '증빙 서류 파일을 올려주세요.');
  const last = lastVerif(l.listing_id);
  if (last?.status === 'pending') throw fail(409, '이미 심사 중인 매물 인증 신청이 있습니다.');
  if (last?.status === 'approved') throw fail(409, '이미 인증된 매물입니다.');
  const v = { id: lvSeq++, listing_id: l.listing_id, user_id: MOCK_USER.id, doc_type: form.get('docType') || '기타', note: form.get('note') || null, status: 'pending', reject_reason: null, has_doc: true, created_at: new Date().toISOString(), reviewed_at: null, file };
  listingVerifs.push(v);
  return { id: v.id, status: 'pending' };
}
export async function adminListingVerifications(status = 'pending') {
  await wait();
  return listingVerifs.filter((v) => v.status === status).sort((a, b) => (status === 'pending' ? a.id - b.id : b.id - a.id)).map(({ file, ...v }) => {
    const l = LISTINGS.find((x) => x.listing_id === v.listing_id) || {};
    return { ...v, nickname: ownerName(v.user_id), provider: 'kakao', title: l.title, address: l.address, deposit: l.deposit, rent: l.rent, room_type: l.room_type };
  });
}
export async function adminListingVerificationDocUrl(id) {
  await wait(100);
  const v = listingVerifs.find((x) => x.id === Number(id));
  if (!v || !v.has_doc) throw fail(404, '서류가 없거나 이미 삭제되었습니다.');
  return URL.createObjectURL(v.file || new Blob([SAMPLE_DOC], { type: 'image/svg+xml' }));
}
function reviewListingVerif(id, status, reason) {
  const v = listingVerifs.find((x) => x.id === Number(id));
  if (!v) throw fail(404, '신청을 찾을 수 없습니다.');
  if (v.status !== 'pending') throw fail(409, '이미 처리된 신청입니다.');
  Object.assign(v, { status, reject_reason: reason, reviewed_at: new Date().toISOString(), has_doc: false, file: null });
  return { ok: true, status, listingsApproved: status === 'approved' ? publishPendingOf(v.user_id) : 0 };
}
export async function approveListingVerification(id) { await wait(); return reviewListingVerif(id, 'approved', null); }
export async function rejectListingVerification(id, reason) {
  await wait();
  if (!String(reason || '').trim()) throw fail(400, '반려 사유를 입력해주세요.');
  return reviewListingVerif(id, 'rejected', String(reason).trim());
}

export async function adminStats() {
  await wait(100);
  const flags = LISTINGS.map(withFlags);
  return {
    users: 1 + new Set(LISTINGS.map((l) => l.owner_id)).size, users_today: 1,
    public_listings: flags.filter((l) => !l.hidden && (l.review_status || 'approved') === 'approved').length,
    pending_reviews: [...reviews.values()].filter((r) => r.status === 'pending').length,
    pending_listing_verifications: listingVerifs.filter((v) => v.status === 'pending').length,
    pending_user_verifications: verifications.filter((v) => v.status === 'pending').length,
    hidden_listings: flags.filter((l) => l.hidden).length,
  };
}

export async function adminReported() {
  await wait();
  return LISTINGS.filter((l) => reportCounts.get(l.listing_id))
    .map((l) => ({
      id: l.listing_id, title: l.title, address: l.address, deposit: l.deposit, rent: l.rent, room_type: l.room_type,
      owner_id: l.owner_id, owner_nickname: `집주인 ${l.owner_id}`, report_count: reportCounts.get(l.listing_id),
      hidden: reportCounts.get(l.listing_id) >= REPORT_HIDE, reasons: reportReasons.get(l.listing_id) || [],
    }))
    .sort((a, b) => b.report_count - a.report_count);
}
export async function restoreListing(id) {
  await wait();
  reportCounts.delete(Number(id)); reportReasons.delete(Number(id)); reported.delete(Number(id));
  return { ok: true };
}
export async function adminDeleteListing(id) {
  await wait();
  const before = LISTINGS.length;
  LISTINGS = LISTINGS.filter((l) => l.listing_id !== Number(id));
  if (LISTINGS.length === before) throw fail(404, '매물을 찾을 수 없습니다.');
  reportCounts.delete(Number(id)); favorites.delete(Number(id));
  return { ok: true };
}

// ---- 매물 등록 심사 (목업) ----
// 시연용으로 다른 집주인이 올린 심사 대기 매물 1개를 넣어 둔다 (24번 매물)
const reviews = new Map([[24, { status: 'pending', reason: null, submitted_at: '2026-11-30T09:00:00Z' }]]);

export async function adminListings(status = 'pending') {
  await wait();
  return LISTINGS.filter((l) => reviews.get(l.listing_id)?.status === status).map((l) => {
    const rv = reviews.get(l.listing_id);
    return {
      id: l.listing_id, title: l.title, address: l.address, deposit: l.deposit, rent: l.rent, area: l.area,
      room_type: l.room_type, description: l.description, image_path: l.image_path, owner_id: l.owner_id,
      owner_nickname: l.owner_id === MOCK_USER.id ? MOCK_USER.nickname : `집주인 ${l.owner_id}`,
      owner_verified: withFlags(l).owner_verified, listing_verified: withFlags(l).listing_verified, status: rv.status, reject_reason: rv.reason,
      submitted_at: rv.submitted_at, reviewed_at: rv.reviewed_at || null, area_avg_rent: 44,
    };
  });
}
function reviewListingMock(id, status, reason) {
  const rv = reviews.get(Number(id));
  if (!rv) throw fail(404, '심사 대기 중인 매물이 아닙니다.');
  if (rv.status !== 'pending') throw fail(409, '이미 처리된 매물입니다.');
  Object.assign(rv, { status, reason, reviewed_at: new Date().toISOString() });
  return { ok: true, status };
}
export async function approveListing(id) { await wait(); return reviewListingMock(id, 'approved', null); }
export async function rejectListing(id, reason) {
  await wait();
  if (!String(reason || '').trim()) throw fail(400, '반려 사유를 입력해주세요.');
  return reviewListingMock(id, 'rejected', String(reason).trim());
}

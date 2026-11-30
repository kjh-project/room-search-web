/**
 * 서버가 준비되기 전 화면 개발·발표 시연용 가짜 데이터.
 * 동의대학교(부산진구 가야동, 법정동 앞 5자리 26230) 주변 기준.
 */
import { haversine } from '../lib/geo.js';

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const BASE = { lat: 35.1446, lng: 129.0343 };

// 시드 고정 난수 → 새로고침해도 같은 데이터
let seed = 7;
const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

const ROOM_TYPES = ['원룸', '투룸', '오피스텔'];
let LISTINGS = Array.from({ length: 24 }, (_, i) => {
  const room_type = ROOM_TYPES[i % 3];
  const base = room_type === '원룸' ? 38 : room_type === '투룸' ? 55 : 48;
  return {
    listing_id: i + 1,
    title: `${['가야', '개금', '당감', '부암'][i % 4]}동 ${room_type} ${i + 1}호`,
    address: `부산광역시 부산진구 ${['가야동', '개금동', '당감동', '부암동'][i % 4]} ${100 + i}-${i % 7}`,
    lat: BASE.lat + (rand() - 0.5) * 0.03,
    lng: BASE.lng + (rand() - 0.5) * 0.035,
    deposit: [300, 500, 1000, 2000][Math.floor(rand() * 4)],
    rent: Math.round(base + (rand() - 0.5) * 20),
    area: Math.round(16 + rand() * 30),
    room_type,
    lawd_cd: '26230',
    owner_id: i < 2 ? 1 : 100 + i, // 1·2번 매물은 목업 사용자(준희)가 등록한 매물
    description: '역세권, 풀옵션(에어컨·세탁기·냉장고). 관리비 5만원 별도.',
    contact_public: i % 2,
    image_path: null,
  };
});

const INFRA_SEED = {
  subway: [
    { name: '가야역 2호선', lat: 35.1555, lng: 129.0440 },
    { name: '동의대역 1호선', lat: 35.1593, lng: 129.0371 },
    { name: '개금역 2호선', lat: 35.1527, lng: 129.0214 },
  ],
  convenience: Array.from({ length: 10 }, (_, i) => ({
    name: `편의점 ${['CU', 'GS25', '세븐일레븐'][i % 3]} ${i + 1}호점`,
    lat: BASE.lat + (rand() - 0.5) * 0.025,
    lng: BASE.lng + (rand() - 0.5) * 0.03,
  })),
  mart: [
    { name: '홈플러스 가야점', lat: 35.1531, lng: 129.0412 },
    { name: '이마트 메트로 개금점', lat: 35.1488, lng: 129.0251 },
  ],
};

let favorites = new Set([2, 5]);

export async function getListings({ lat, lng, radius, maxRent, maxDeposit, roomType, sort = 'distance' }) {
  await wait();
  let rows = LISTINGS.map((l) => ({ ...l, distance_m: Math.round(haversine(lat, lng, l.lat, l.lng)) }))
    .filter((l) => l.distance_m <= radius)
    .filter((l) => !maxRent || l.rent <= Number(maxRent))
    .filter((l) => !maxDeposit || l.deposit <= Number(maxDeposit))
    .filter((l) => !roomType || l.room_type === roomType);
  rows.sort(sort === 'price' ? (a, b) => a.rent - b.rent : (a, b) => a.distance_m - b.distance_m);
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

const MOCK_USER = { id: 1, nickname: '최준희', provider: 'kakao' };
export async function login(provider) { await wait(); return { token: 'mock-token', user: { ...MOCK_USER, provider } }; }
export async function me() { await wait(50); return MOCK_USER; }
export async function getFavorites() { await wait(); return LISTINGS.filter((l) => favorites.has(l.listing_id)); }
export async function addFavorite(id) { await wait(50); favorites.add(Number(id)); return null; }
export async function removeFavorite(id) { await wait(50); favorites.delete(Number(id)); return null; }
export async function getMyListings() { await wait(); return LISTINGS.filter((l) => l.owner_id === MOCK_USER.id); }

// ---- SFR-012·013 매물 등록·관리·신고 ----
const fail = (status, message) => Object.assign(new Error(message), { status });
const reported = new Set();

export async function getListing(id) {
  await wait(150);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  return { ...l, id: l.listing_id };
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
  LISTINGS = [...LISTINGS, {
    listing_id: id, title: b.title, address: b.address,
    lat: BASE.lat + (rand() - 0.5) * 0.01, lng: BASE.lng + (rand() - 0.5) * 0.01,
    deposit: Number(b.deposit), rent: Number(b.rent), area: Number(b.area), room_type: b.room_type,
    lawd_cd: '26230', owner_id: MOCK_USER.id, description: b.description || '', contact_public: Number(b.contact_public || 0),
    image_path: null,
  }];
  const avg = 44;
  const r = Number(b.rent);
  const warning = r > avg * 1.5 ? `입력한 월세가 지역 평균(약 ${avg}만원)보다 매우 높습니다.`
    : r < avg * 0.5 ? `입력한 월세가 지역 평균(약 ${avg}만원)보다 매우 낮습니다.` : null;
  return { id, warning };
}

export async function updateListing(id, form) {
  await wait(400);
  const l = LISTINGS.find((x) => x.listing_id === Number(id));
  if (!l) throw fail(404, '매물을 찾을 수 없습니다.');
  if (l.owner_id !== MOCK_USER.id) throw fail(403, '본인이 등록한 매물만 수정/삭제할 수 있습니다.');
  const b = formToObject(form);
  for (const k of ['deposit', 'rent', 'area']) if (b[k] !== undefined) b[k] = Number(b[k]);
  if (b.contact_public !== undefined) b.contact_public = Number(b.contact_public);
  Object.assign(l, b);
  return { ok: true };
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
    listing: { id: r.listing_id, title: l.title, deposit: l.deposit, rent: l.rent, room_type: l.room_type },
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

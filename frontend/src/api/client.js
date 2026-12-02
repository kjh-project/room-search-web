/**
 * 서버(Express, ../backend)와 주고받는 모든 요청을 여기 모아 둔다.
 * .env 가 없거나 VITE_USE_MOCK 이 false 가 아니면 서버 없이 mock.js 데이터를 돌려준다.
 *
 * ── 종환 님 backend 와 연결되는 API ──
 * GET  /api/listings?lat&lng&radius&maxRent&maxDeposit&roomType&sort
 *      → [{ id, title, address, lat, lng, lawd_cd, deposit, rent, area, room_type, distance }]
 * GET  /api/listings/mine (JWT), GET /api/listings/:id
 * POST/PUT /api/listings (multipart), DELETE /api/listings/:id, POST /api/listings/:id/report
 * GET  /api/ai/comment/:id, GET /api/ai/checklist/:id  (자세한 형식은 docs/api.md)
 * /api/chats …  세입자↔집주인 채팅 (backend/src/routes/chat.js 주석 참고)
 * (주변 편의시설: 실제 모드는 MapPage 에서 브라우저 카카오 SDK 로 직접 조회, 아래 getInfra 는 목업 전용)
 *
 * ── 준희 담당 backend 라우트 ──
 * POST /api/auth/:provider { code, redirectUri } → { token, user }   (routes/auth.js)
 * GET  /api/me                                                       (routes/auth.js)
 * GET/POST/DELETE /api/favorites[/:listingId]                        (routes/favorites.js)
 * GET  /api/prices/trend?lawdCd&months → [{ ym, avg_rent, avg_deposit, count }] (routes/prices.js)
 *
 * 서버는 매물 PK 를 id, 거리를 distance 로 주므로 화면용으로 listing_id, distance_m 으로 맞춰 쓴다.
 */
import * as mock from './mock.js';

// .env 가 없거나 값이 비어 있으면 목업 모드. 실제 서버에 붙일 때만 VITE_USE_MOCK=false 로 지정.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const TOKEN_KEY = 'jachui_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, query } = {}) {
  const qs = query
    ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()
    : '';
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = isForm ? {} : { 'Content-Type': 'application/json' }; // multipart 는 브라우저가 boundary 포함해 설정
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}${qs}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  if (res.status === 401) tokenStore.clear(); // 만료된 토큰 정리
  if (!res.ok) {
    let msg = `요청 실패 (${res.status})`;
    try { const j = await res.json(); msg = j.error || j.message || msg; } catch { /* 본문 없음 */ }
    throw new ApiError(res.status, msg);
  }
  return res.status === 204 ? null : res.json();
}

// 관리자 서류 보기처럼 JSON 이 아닌 파일을 받을 때 (Authorization 헤더가 필요해서 <img src> 로는 못 씀)
async function requestBlob(path) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, { headers });
  if (!res.ok) {
    let msg = `요청 실패 (${res.status})`;
    try { const j = await res.json(); msg = j.error || msg; } catch { /* 본문 없음 */ }
    throw new ApiError(res.status, msg);
  }
  return res.blob();
}

/** 서버 응답(id, distance) → 화면에서 쓰는 이름(listing_id, distance_m) */
const toListing = (r) => ({
  ...r,
  listing_id: r.listing_id ?? r.id,
  distance_m: r.distance_m ?? r.distance,
  deposit: Number(r.deposit),
  rent: Number(r.rent),
  area: Number(r.area),
});
const toListings = (p) => p.then((rows) => rows.map(toListing));

export const api = {
  // SFR-001
  loginWithCode: (provider, code, redirectUri) =>
    USE_MOCK ? mock.login(provider) : request(`/auth/${provider}`, { method: 'POST', body: { code, redirectUri } }),
  me: () => (USE_MOCK ? mock.me() : request('/me')),
  deleteAccount: () => (USE_MOCK ? mock.deleteAccount() : request('/me', { method: 'DELETE', body: { confirm: true } })),
  getFavorites: () => (USE_MOCK ? mock.getFavorites() : toListings(request('/favorites'))),
  addFavorite: (id) => (USE_MOCK ? mock.addFavorite(id) : request(`/favorites/${id}`, { method: 'POST' })),
  removeFavorite: (id) => (USE_MOCK ? mock.removeFavorite(id) : request(`/favorites/${id}`, { method: 'DELETE' })),
  getMyListings: () => (USE_MOCK ? mock.getMyListings() : toListings(request('/listings/mine'))),

  // SFR-002 (종환) → SFR-003 지도 핀
  getListings: (params) => (USE_MOCK ? mock.getListings(params) : toListings(request('/listings', { query: params }))),
  getInfra: (params) => mock.getInfra(params), // 목업 전용

  // SFR-002 price_cache → SFR-005 그래프
  getPriceTrend: (params) => (USE_MOCK ? mock.getPriceTrend(params) : request('/prices/trend', { query: params })),

  // SFR-012·013 매물 등록·관리·신고 (종환 백엔드)
  getListing: (id) => (USE_MOCK ? mock.getListing(id) : request(`/listings/${id}`).then(toListing)),
  createListing: (form) => (USE_MOCK ? mock.createListing(form) : request('/listings', { method: 'POST', body: form })),
  updateListing: (id, form) => (USE_MOCK ? mock.updateListing(id, form) : request(`/listings/${id}`, { method: 'PUT', body: form })),
  deleteListing: (id) => (USE_MOCK ? mock.deleteListing(id) : request(`/listings/${id}`, { method: 'DELETE' })),
  reportListing: (id, reason) =>
    USE_MOCK ? mock.reportListing(id, reason) : request(`/listings/${id}/report`, { method: 'POST', body: { reason } }),

  // SFR-014~016 세입자↔집주인 채팅 (3초 폴링)
  openChat: (listingId) => (USE_MOCK ? mock.openChat(listingId) : request('/chats', { method: 'POST', body: { listingId } })),
  getChats: () => (USE_MOCK ? mock.getChats() : request('/chats')),
  getChat: (roomId) => (USE_MOCK ? mock.getChat(roomId) : request(`/chats/${roomId}`)),
  getUnreadCount: () => (USE_MOCK ? mock.getUnreadCount() : request('/chats/unread')),
  getMessages: (roomId, after = 0) =>
    USE_MOCK ? mock.getMessages(roomId, after) : request(`/chats/${roomId}/messages`, { query: { after } }),
  sendMessage: (roomId, body) =>
    USE_MOCK ? mock.sendMessage(roomId, body) : request(`/chats/${roomId}/messages`, { method: 'POST', body: { body } }),
  markRead: (roomId, lastId) =>
    USE_MOCK ? mock.markRead(roomId, lastId) : request(`/chats/${roomId}/read`, { method: 'POST', body: { lastId } }),

  // SFR-007·008 AI 코멘트·체크리스트 (종환 백엔드, Gemini)
  // 사용자 인증 (집주인) · 관리자
  getMyVerification: () => (USE_MOCK ? mock.getMyVerification() : request('/verifications/me')),
  applyVerification: (form) => (USE_MOCK ? mock.applyVerification(form) : request('/verifications', { method: 'POST', body: form })),
  adminVerifications: (status) => (USE_MOCK ? mock.adminVerifications(status) : request('/admin/verifications', { query: { status } })),
  adminVerificationDocUrl: (id) => (USE_MOCK ? mock.adminVerificationDocUrl(id)
    : requestBlob(`/admin/verifications/${id}/doc`).then((b) => URL.createObjectURL(b))),
  approveVerification: (id) => (USE_MOCK ? mock.approveVerification(id) : request(`/admin/verifications/${id}/approve`, { method: 'POST' })),
  rejectVerification: (id, reason) => (USE_MOCK ? mock.rejectVerification(id, reason)
    : request(`/admin/verifications/${id}/reject`, { method: 'POST', body: { reason } })),
  // 매물 인증 (매물별 등기부등본 등) · 관리자 심사
  applyListingVerification: (id, form) => (USE_MOCK ? mock.applyListingVerification(id, form)
    : request(`/listings/${id}/verification`, { method: 'POST', body: form })),
  adminListingVerifications: (status) => (USE_MOCK ? mock.adminListingVerifications(status)
    : request('/admin/listing-verifications', { query: { status } })),
  adminListingVerificationDocUrl: (id) => (USE_MOCK ? mock.adminListingVerificationDocUrl(id)
    : requestBlob(`/admin/listing-verifications/${id}/doc`).then((b) => URL.createObjectURL(b))),
  approveListingVerification: (id) => (USE_MOCK ? mock.approveListingVerification(id)
    : request(`/admin/listing-verifications/${id}/approve`, { method: 'POST' })),
  rejectListingVerification: (id, reason) => (USE_MOCK ? mock.rejectListingVerification(id, reason)
    : request(`/admin/listing-verifications/${id}/reject`, { method: 'POST', body: { reason } })),
  adminListings: (status) => (USE_MOCK ? mock.adminListings(status) : request('/admin/listings', { query: { status } })),
  approveListing: (id) => (USE_MOCK ? mock.approveListing(id) : request(`/admin/listings/${id}/approve`, { method: 'POST' })),
  rejectListing: (id, reason) => (USE_MOCK ? mock.rejectListing(id, reason)
    : request(`/admin/listings/${id}/reject`, { method: 'POST', body: { reason } })),
  adminReported: () => (USE_MOCK ? mock.adminReported() : request('/admin/reported')),
  adminStats: () => (USE_MOCK ? mock.adminStats() : request('/admin/stats')),
  restoreListing: (id) => (USE_MOCK ? mock.restoreListing(id) : request(`/admin/listings/${id}/restore`, { method: 'POST' })),
  adminDeleteListing: (id) => (USE_MOCK ? mock.adminDeleteListing(id) : request(`/admin/listings/${id}`, { method: 'DELETE' })),

  getAiComment: (id) => (USE_MOCK ? mock.getAiComment(id) : request(`/ai/comment/${id}`)),
  getAiChecklist: (id) => (USE_MOCK ? mock.getAiChecklist(id) : request(`/ai/checklist/${id}`)),
};

/**
 * 내 바로가기 장소 (직장·알바·본가 등) — 이 브라우저에만 저장 (localStorage)
 * 로그인한 사용자마다 따로 저장하고, 로그인 전에는 'guest' 로 저장한다.
 */
import { haversine } from './geo.js';

export const MAX_PLACES = 6;
export const LABEL_MAX = 10;
const key = (userId) => `jachui_my_places_${userId || 'guest'}`;

export function loadPlaces(userId) {
  try {
    const v = JSON.parse(localStorage.getItem(key(userId)) || '[]');
    return Array.isArray(v) ? v.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.label) : [];
  } catch {
    return [];
  }
}

export function savePlaces(userId, list) {
  try { localStorage.setItem(key(userId), JSON.stringify(list)); } catch { /* 저장 불가(사생활 보호 모드 등)면 이번 화면에서만 유지 */ }
}

/** 장소 추가 → { list } 또는 { error } (같은 곳 50m 이내·이름 중복·개수 초과 방지) */
export function addPlace(list, { label, name, lat, lng }) {
  const l = String(label || '').trim().slice(0, LABEL_MAX);
  if (!l) return { error: '바로가기 이름을 입력해주세요.' };
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { error: '위치 정보가 없어요. 먼저 장소를 검색해 주세요.' };
  if (list.length >= MAX_PLACES) return { error: `바로가기는 ${MAX_PLACES}개까지 저장할 수 있어요.` };
  if (list.some((p) => p.label === l)) return { error: '같은 이름의 바로가기가 이미 있어요.' };
  const near = list.find((p) => haversine(p.lat, p.lng, lat, lng) < 50);
  if (near) return { error: `이미 '${near.label}'(으)로 저장된 장소예요.` };
  return { list: [...list, { id: Date.now(), label: l, name: name || l, lat, lng }] };
}

export const removePlace = (list, id) => list.filter((p) => p.id !== id);

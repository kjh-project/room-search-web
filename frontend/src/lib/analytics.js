/**
 * SFR-011 GA4 사용자 행동 트래킹 — 담당 최준희
 *
 * - .env 의 VITE_GA_MEASUREMENT_ID(G-XXXXXXX)가 있을 때만 gtag.js 를 불러온다. 없으면 아무것도 보내지 않는다.
 * - SPA 라서 자동 page_view 를 끄고(send_page_view:false), 화면이 바뀔 때마다 trackPageView 로 직접 보낸다.
 * - 개인정보 보호 (SIR-003): 주소창의 쿼리스트링(?code=… OAuth 인가 코드 등)은 GA 로 보내지 않고,
 *   이벤트 파라미터에도 닉네임·이메일 같은 개인 정보는 넣지 않는다.
 *
 * 수집 이벤트 전체 목록과 파라미터·GA4 맞춤 측정기준 설정법은 docs/analytics.md 참고.
 * 금액·거리는 정확한 값 대신 구간(rentBand·distanceBand)으로 보내 리포트에서 묶어 보기 쉽게 한다.
 */
const MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID || '';
const DEBUG = import.meta.env.DEV; // 개발 중에는 GA4 DebugView 에 표시 + 콘솔 로그

let enabled = false;
let lastPath = null; // 같은 화면 page_view 중복 방지 (React StrictMode 개발 모드의 이중 실행 포함)

/** 주소에서 쿼리스트링·해시를 뗀다: http://x/oauth/kakao?code=abc → http://x/oauth/kakao */
export function sanitizeLocation(href) {
  try {
    const u = new URL(href);
    return u.origin + u.pathname;
  } catch {
    return '';
  }
}

export function initAnalytics(id = MEASUREMENT_ID) {
  if (enabled || typeof window === 'undefined') return enabled;
  if (!/^G-[A-Z0-9]+$/.test(id)) {
    if (DEBUG && id) console.warn('[GA4] 측정 ID 형식이 아닙니다:', id);
    return false;
  }
  window.dataLayer = window.dataLayer || [];
  // gtag.js 가 내려받아지기 전에 호출해도 dataLayer 에 쌓였다가 전송된다
  window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());
  window.gtag('config', id, {
    send_page_view: false,
    page_location: sanitizeLocation(window.location.href),
    debug_mode: DEBUG,
  });

  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(s);
  enabled = true;
  return true;
}

/** 화면 전환 시 호출 (App.jsx 에서 라우트가 바뀔 때마다) */
export function trackPageView(pathname, title = document.title) {
  if (!enabled || pathname === lastPath) return;
  lastPath = pathname;
  const page_location = window.location.origin + pathname;
  // 이후 이벤트에도 쿼리 없는 주소가 붙도록 갱신
  window.gtag('set', { page_location, page_title: title });
  window.gtag('event', 'page_view', { page_location, page_path: pathname, page_title: title });
  if (DEBUG) console.debug('[GA4] page_view', pathname);
}

export function track(eventName, params = {}) {
  if (!enabled) return;
  window.gtag('event', eventName, params);
  if (DEBUG) console.debug('[GA4]', eventName, params);
}

/* ---------- 분석용 구간 값: 정확한 금액·거리 대신 구간으로 보내 리포트에서 묶어 보기 쉽게 ---------- */
export function rentBand(rent) {
  const r = Number(rent);
  if (!Number.isFinite(r)) return 'unknown';
  if (r < 30) return '~30';
  if (r < 40) return '30~40';
  if (r < 50) return '40~50';
  if (r < 60) return '50~60';
  return '60+';
}
export function distanceBand(m) {
  const d = Number(m);
  if (!Number.isFinite(d)) return 'unknown';
  if (d <= 500) return '~500m';
  if (d <= 1000) return '500m~1km';
  if (d <= 2000) return '1~2km';
  return '2km+';
}

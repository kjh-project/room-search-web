/** 매물 공유 링크: https://사이트/?listing=번호 */
export const listingLink = (id, origin = window.location.origin) => `${origin}/?listing=${encodeURIComponent(id)}`;

/** URL 의 ?listing= 값 → 양의 정수 또는 null */
export function sharedListingId(search) {
  const v = new URLSearchParams(search).get('listing');
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * 휴대폰은 공유 창(카카오톡 등), PC는 클립보드 복사.
 * 반환: 'share' | 'copy' | 'cancel'
 */
export async function shareListing({ id, title }) {
  const url = listingLink(id);
  const narrow = window.matchMedia?.('(max-width: 760px)').matches;
  if (narrow && navigator.share) {
    try {
      await navigator.share({ title: `${title} | 자취방 탐색기`, url });
      return 'share';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancel';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // 클립보드 권한이 없을 때: 임시 입력칸으로 복사
    const t = document.createElement('textarea');
    t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  return 'copy';
}

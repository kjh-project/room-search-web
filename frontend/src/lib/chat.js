/** 채팅 메시지 목록 도우미 (화면과 분리해서 테스트) */

/** 기존 목록에 새 메시지를 id 기준으로 중복 없이 합치고 id 순으로 정렬 */
export function mergeMessages(prev, incoming) {
  if (!incoming?.length) return prev;
  const map = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.id - b.id);
}

export const lastId = (list) => (list.length ? list[list.length - 1].id : 0);

/** '오후 3:05' / 날짜가 다르면 '11.30 오후 3:05' */
export function formatTime(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const time = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const same = d.toDateString() === now.toDateString();
  return same ? time : `${d.getMonth() + 1}.${d.getDate()} ${time}`;
}

/** 목록 미리보기: 한 줄, 40자 */
export function preview(body) {
  if (!body) return '아직 메시지가 없어요';
  const one = body.replace(/\s+/g, ' ').trim();
  return one.length > 40 ? `${one.slice(0, 40)}…` : one;
}

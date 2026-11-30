/**
 * SFR-007 AI 주거 환경 코멘트 / SFR-008 방문 체크리스트 — 화면 (백엔드: 종환 routes/ai.js)
 *   - 코멘트: 매물을 열면 자동으로 불러온다. 근거(시세·주변 시설 숫자)를 함께 보여 준다.
 *   - 체크리스트: 처음 생성에 몇 초 걸리므로 버튼으로 요청하고 로딩을 표시한다.
 *   - 실패(429 호출 제한, 502 AI 오류)해도 화면이 깨지지 않게 안내 문구로 대체한다.
 *   - AI 결과는 참고용이라는 표시를 항상 붙인다.
 */
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { track } from '../lib/analytics.js';

const CATEGORY_ORDER = ['계약', '비용', '시설', '안전', '주변'];
const CHECK_KEY = (id) => `jachui_checklist_${id}`;

function errorText(e, what) {
  if (e?.status === 429) return `요청이 많아 ${what}을(를) 잠시 불러올 수 없어요. 1분 뒤 다시 시도해 주세요.`;
  return `${what}을(를) 불러오지 못했어요. 잠시 후 다시 시도해 주세요.`;
}

function loadChecked(id) {
  try { return new Set(JSON.parse(localStorage.getItem(CHECK_KEY(id))) || []); } catch { return new Set(); }
}

export default function AiPanel({ listingId }) {
  const [comment, setComment] = useState(null);
  const [commentErr, setCommentErr] = useState(null);
  const [checklist, setChecklist] = useState(null);
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkErr, setCheckErr] = useState(null);
  const [checked, setChecked] = useState(() => loadChecked(listingId));

  // 매물이 바뀌면 코멘트 다시 불러오기
  useEffect(() => {
    let alive = true;
    setComment(null); setCommentErr(null); setChecklist(null); setCheckErr(null);
    setChecked(loadChecked(listingId));
    api.getAiComment(listingId)
      .then((r) => {
        if (!alive) return;
        setComment(r);
        track('view_ai_comment', { listing_id: listingId, cached: !!r.cached });
      })
      .catch((e) => alive && setCommentErr(errorText(e, 'AI 코멘트')));
    return () => { alive = false; };
  }, [listingId]);

  const makeChecklist = async () => {
    setCheckLoading(true); setCheckErr(null);
    try {
      const r = await api.getAiChecklist(listingId);
      setChecklist(r.items || []);
      track('view_ai_checklist', { listing_id: listingId, cached: !!r.cached });
    } catch (e) {
      setCheckErr(errorText(e, '체크리스트'));
    } finally {
      setCheckLoading(false);
    }
  };

  const toggle = (key) => {
    const next = new Set(checked);
    next.has(key) ? next.delete(key) : next.add(key);
    setChecked(next);
    try { localStorage.setItem(CHECK_KEY(listingId), JSON.stringify([...next])); } catch { /* 무시 */ }
  };

  const grouped = useMemo(() => {
    if (!checklist) return [];
    const map = new Map();
    for (const it of checklist) map.set(it.category, [...(map.get(it.category) || []), it]);
    return [...map.entries()].sort((a, b) => CATEGORY_ORDER.indexOf(a[0]) - CATEGORY_ORDER.indexOf(b[0]));
  }, [checklist]);

  const m = comment?.basis?.market;
  const infra = comment?.basis?.infra;

  return (
    <section className="ai-panel">
      <div className="panel-head">
        <h3>✨ AI 주거 환경 코멘트</h3>
        {comment?.cached && <span className="muted">저장된 분석</span>}
      </div>

      {!comment && !commentErr && <p className="muted ai-loading">AI가 시세와 주변 시설을 분석하고 있어요…</p>}
      {commentErr && <p className="ai-fallback">{commentErr}</p>}
      {comment && (
        <>
          <p className="ai-comment">{comment.comment}</p>
          {(m || infra) && (
            <details className="ai-basis">
              <summary>분석 근거 보기</summary>
              {m && (
                <p>최근 {m.months}개월 지역 평균 월세 {m.avgRent}만원 · 보증금 {Number(m.avgDeposit).toLocaleString()}만원
                  (실거래 {Number(m.samples).toLocaleString()}건)</p>
              )}
              {infra && (
                <ul>
                  {infra.map((i) => (
                    <li key={i.label}>
                      {i.label}: 반경 {i.radius}m 안 {i.count}곳{i.nearestM != null && ` · 가장 가까운 곳 ${i.nearestM}m`}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          )}
        </>
      )}

      <div className="ai-checklist">
        {!checklist && (
          <button className="btn outline" onClick={makeChecklist} disabled={checkLoading}>
            {checkLoading ? '체크리스트 만드는 중… (몇 초 걸려요)' : '📋 방문 체크리스트 만들기'}
          </button>
        )}
        {checkErr && <p className="ai-fallback">{checkErr}</p>}
        {checklist && (
          <>
            <h4>방문할 때 확인할 것 <span className="muted">({checked.size}/{checklist.length})</span></h4>
            {grouped.map(([cat, items]) => (
              <div key={cat} className="check-group">
                <div className="check-cat">{cat}</div>
                {items.map((it) => {
                  const key = `${it.category}:${it.text}`;
                  return (
                    <label key={key} className={`check-item${checked.has(key) ? ' done' : ''}`}>
                      <input type="checkbox" checked={checked.has(key)} onChange={() => toggle(key)} />
                      <span>{it.text}</span>
                    </label>
                  );
                })}
              </div>
            ))}
          </>
        )}
      </div>

      <p className="footnote">AI가 공공 실거래 시세와 카카오 주변 시설 데이터를 바탕으로 만든 참고용 정보예요. 실제 매물 상태와 계약 조건은 직접 확인하세요.</p>
    </section>
  );
}

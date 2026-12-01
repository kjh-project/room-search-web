/** SFR-013 허위 매물 신고 (로그인 사용자, 본인 매물 제외). 같은 매물은 한 번만 신고 가능(서버 409). */
import { useState } from 'react';
import { api } from '../api/client.js';
import { track } from '../lib/analytics.js';

const REASONS = ['실제와 다른 가격', '이미 계약된 매물', '사진·정보가 실제와 다름', '기타'];

export default function ReportBox({ listingId }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState('');
  const [state, setState] = useState(null); // 'sending' | 'done' | 에러 메시지

  const send = async () => {
    setState('sending');
    try {
      await api.reportListing(listingId, `${reason}${detail.trim() ? ` - ${detail.trim()}` : ''}`.slice(0, 200));
      setState('done');
      track('report_listing', { reason }); // 사유 분류만 (상세 내용은 보내지 않음)
    } catch (e) {
      setState(e.status === 409 ? '이미 신고한 매물이에요.' : e.message);
    }
  };

  if (state === 'done') return <p className="notice">신고가 접수됐어요. 확인 후 조치할게요.</p>;
  if (!open) return <button className="link report-link" onClick={() => setOpen(true)}>🚩 허위 매물 신고</button>;
  return (
    <div className="report-box">
      <strong>허위 매물 신고</strong>
      <select value={reason} onChange={(e) => setReason(e.target.value)}>
        {REASONS.map((r) => <option key={r}>{r}</option>)}
      </select>
      <input value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={150} placeholder="자세한 내용 (선택)" />
      {state && state !== 'sending' && <p className="error">{state}</p>}
      <div className="row-btns">
        <button className="btn small danger" onClick={send} disabled={state === 'sending'}>신고하기</button>
        <button className="btn small outline" onClick={() => { setOpen(false); setState(null); }}>취소</button>
      </div>
    </div>
  );
}

/** 사용자 인증 신청 (마이페이지 탭). 증빙 서류 → 관리자 승인 → 내 매물 전체에 '👤 사용자 인증' 배지 */
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { track } from '../lib/analytics.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { BadgeIcon, ListingBadge, UserBadge } from './VerifyBadges.jsx';

const DOC_KINDS = ['등기부등본', '재산세 고지서', '임대사업자 등록증', '기타'];
const MAX_MB = 10;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export function checkDoc(file) {
  if (!file) return '증빙 서류 파일을 선택해주세요.';
  if (!ACCEPT.includes(file.type)) return 'jpg, png, webp, pdf 파일만 올릴 수 있어요.';
  if (file.size > MAX_MB * 1024 * 1024) return `파일은 ${MAX_MB}MB 이하만 올릴 수 있어요.`;
  return null;
}

const fmt = (d) => (d ? new Date(d).toLocaleDateString('ko-KR') : '');

export default function VerifyPanel({ onChange }) {
  const { user } = useAuth();
  const [state, setState] = useState(null);
  const [docType, setDocType] = useState(DOC_KINDS[0]);
  const [note, setNote] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // 관리자가 그사이 승인했을 수 있으니 로그인 정보(verified)도 같이 새로고침
    api.getMyVerification().then((st) => { setState(st); onChange?.(); }).catch((e) => setError(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    const err = checkDoc(file);
    if (err) return setError(err);
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.append('doc', file);
      form.append('docType', docType);
      form.append('note', note.trim());
      await api.applyVerification(form);
      track('apply_verification', { doc_type: docType });
      setState(await api.getMyVerification());
      onChange?.();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  };

  if (!state) return <p className="muted">{error || '불러오는 중…'}</p>;

  return (
    <section className="verify-panel">
      <p className="muted">
        사용자 인증을 받으면 내 매물 전체에 <UserBadge /> 표시가 붙고, 새 매물은 심사 없이 바로 공개돼요.
        매물마다 등기부등본을 올려 <ListingBadge />을 받으면(내가 등록한 매물 탭) 사용자 인증도 함께 인정돼요.
        올린 서류는 관리자만 볼 수 있고, 심사가 끝나면 바로 삭제돼요.
      </p>

      {state.status === 'approved' && (
        <p className="notice"><BadgeIcon kind="user" /> 사용자 인증을 받았어요. ({fmt(state.reviewedAt)} 승인)</p>
      )}
      {state.status === 'pending' && (
        <p className="notice">⏳ 심사 중이에요. ({fmt(state.createdAt)} 신청 · {state.docType}) 관리자가 확인하면 결과가 여기에 표시돼요.</p>
      )}
      {state.status === 'rejected' && (
        <p className="error">반려되었어요: {state.rejectReason} — 서류를 다시 올려 재신청할 수 있어요.</p>
      )}

      {user?.verified && state.status !== 'approved' && (
        <p className="notice"><BadgeIcon kind="user" /> 매물 인증을 승인받아 사용자 인증이 인정됐어요. 따로 신청하지 않아도 돼요.</p>
      )}
      {(state.status === 'none' || state.status === 'rejected') && !user?.verified && (
        <form className="verify-form" onSubmit={submit}>
          <label>서류 종류
            <select value={docType} onChange={(e) => setDocType(e.target.value)}>
              {DOC_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
          <label>증빙 서류 (jpg·png·webp·pdf, {MAX_MB}MB 이하)
            <input type="file" accept={ACCEPT.join(',')} onChange={(e) => { setFile(e.target.files[0] || null); setError(null); }} />
          </label>
          <label>관리자에게 남길 말 (선택)
            <input value={note} maxLength={200} placeholder="예: 가야동 ○○빌라 소유자입니다" onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className="footnote">주민등록번호 뒷자리 등 필요 없는 개인정보는 가리고 올려주세요.</p>
          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? '보내는 중…' : '인증 신청하기'}</button>
        </form>
      )}
      {state.status !== 'none' && state.status !== 'rejected' && error && <p className="error">{error}</p>}
    </section>
  );
}

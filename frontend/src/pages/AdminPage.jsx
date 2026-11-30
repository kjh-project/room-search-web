/** 관리자: 집주인 인증 심사 + 신고된 매물 관리 (허위 매물 대응) */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const STATUS = { pending: '심사 대기', approved: '승인', rejected: '반려' };
const fmt = (d) => (d ? new Date(d).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '');

function Verifications({ setNotice, setError }) {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState(null);
  const [doc, setDoc] = useState(null); // { id, url }
  const [rejecting, setRejecting] = useState(null); // 반려 사유 입력 중인 신청 id
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    setRows(null);
    api.adminVerifications(status).then(setRows).catch((e) => { setRows([]); setError(e.message); });
  }, [status, setError]);
  useEffect(load, [load]);

  // 서류 미리보기 URL 정리 (메모리 누수 방지)
  useEffect(() => () => doc && URL.revokeObjectURL(doc.url), [doc]);

  const showDoc = async (id) => {
    try { setDoc({ id, url: await api.adminVerificationDocUrl(id) }); } catch (e) { setError(e.message); }
  };
  const approve = async (v) => {
    try { await api.approveVerification(v.id); setNotice(`${v.nickname} 님을 인증 집주인으로 승인했어요.`); setDoc(null); load(); }
    catch (e) { setError(e.message); }
  };
  const reject = async (v) => {
    if (!reason.trim()) return setError('반려 사유를 입력해주세요.');
    try {
      await api.rejectVerification(v.id, reason.trim());
      setNotice(`${v.nickname} 님의 신청을 반려했어요.`); setRejecting(null); setReason(''); setDoc(null); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <>
      <div className="seg">
        {Object.entries(STATUS).map(([k, v]) => (
          <button key={k} className={status === k ? 'on' : ''} onClick={() => { setStatus(k); setDoc(null); }}>{v}</button>
        ))}
      </div>
      {!rows ? <p className="muted">불러오는 중…</p> : !rows.length ? <p className="muted">{STATUS[status]} 신청이 없어요.</p> : (
        <ul className="rows admin-rows">
          {rows.map((v) => (
            <li key={v.id}>
              <div>
                <strong>{v.nickname}</strong> <span className="muted">({v.provider} · 등록 매물 {v.listing_count}개)</span>
                <span className="muted">{v.doc_type} · {fmt(v.created_at)} 신청{v.reviewed_at && ` · ${fmt(v.reviewed_at)} 처리`}</span>
                {v.note && <span className="note">“{v.note}”</span>}
                {v.reject_reason && <span className="error-text">반려 사유: {v.reject_reason}</span>}
                {doc?.id === v.id && (
                  <div className="doc-view">
                    <object data={doc.url} aria-label="증빙 서류">
                      <a href={doc.url} target="_blank" rel="noreferrer">서류 열기</a>
                    </object>
                  </div>
                )}
                {rejecting === v.id && (
                  <div className="reject-box">
                    <input autoFocus value={reason} maxLength={200} placeholder="반려 사유 (신청자에게 보여요)"
                      onChange={(e) => setReason(e.target.value)} />
                    <button className="btn small danger" onClick={() => reject(v)}>반려 확정</button>
                    <button className="btn small outline" onClick={() => { setRejecting(null); setReason(''); }}>취소</button>
                  </div>
                )}
              </div>
              {v.status === 'pending' && (
                <div className="row-btns">
                  {v.has_doc && <button className="btn small outline" onClick={() => (doc?.id === v.id ? setDoc(null) : showDoc(v.id))}>
                    {doc?.id === v.id ? '서류 닫기' : '서류 보기'}</button>}
                  <button className="btn small" onClick={() => approve(v)}>승인</button>
                  <button className="btn small outline" onClick={() => setRejecting(v.id)}>반려</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="footnote">승인·반려하면 서류 파일은 서버에서 바로 삭제돼요 (개인정보 최소 보관).</p>
    </>
  );
}

function Reported({ setNotice, setError }) {
  const [rows, setRows] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const load = useCallback(() => {
    api.adminReported().then(setRows).catch((e) => { setRows([]); setError(e.message); });
  }, [setError]);
  useEffect(load, [load]);

  const restore = async (l) => {
    try { await api.restoreListing(l.id); setNotice(`'${l.title}' 신고 기록을 지우고 다시 노출했어요.`); load(); }
    catch (e) { setError(e.message); }
  };
  const remove = async (l) => {
    if (confirmDel !== l.id) return setConfirmDel(l.id);
    try { await api.adminDeleteListing(l.id); setNotice(`'${l.title}' 매물을 삭제했어요.`); setConfirmDel(null); load(); }
    catch (e) { setError(e.message); }
  };

  if (!rows) return <p className="muted">불러오는 중…</p>;
  if (!rows.length) return <p className="muted">신고된 매물이 없어요.</p>;
  return (
    <>
      <p className="muted">신고가 3건 이상 쌓이면 지도에서 자동으로 숨겨져요. 확인 후 복구하거나 삭제하세요.</p>
      <ul className="rows admin-rows">
        {rows.map((l) => (
          <li key={l.id}>
            <div>
              <strong>{l.title}</strong>{' '}
              {l.hidden ? <span className="tag danger">숨김 · 신고 {l.report_count}건</span> : <span className="tag">신고 {l.report_count}건</span>}
              <span className="muted">{l.address} · {l.room_type} · {Number(l.deposit).toLocaleString()}/{l.rent}만원 · 등록자 {l.owner_nickname}</span>
              {l.reasons.length > 0 && <span className="note">신고 사유: {l.reasons.join(' / ')}</span>}
            </div>
            <div className="row-btns">
              <button className="btn small outline" onClick={() => restore(l)}>문제없음 · 복구</button>
              <button className={`btn small ${confirmDel === l.id ? 'danger' : 'outline'}`} onClick={() => remove(l)}>
                {confirmDel === l.id ? '정말 삭제' : '허위 매물 삭제'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function AdminPage() {
  const [tab, setTab] = useState('verify');
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const say = useCallback((m) => { setNotice(m); setError(null); }, []);
  const oops = useCallback((m) => { setError(m); setNotice(null); }, []);
  return (
    <main className="mypage admin-page">
      <h1>관리자</h1>
      <div className="tabs">
        <button className={tab === 'verify' ? 'on' : ''} onClick={() => setTab('verify')}>집주인 인증 심사</button>
        <button className={tab === 'reported' ? 'on' : ''} onClick={() => setTab('reported')}>신고된 매물</button>
      </div>
      {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error" onClick={() => setError(null)}>{error}</p>}
      {tab === 'verify' ? <Verifications setNotice={say} setError={oops} /> : <Reported setNotice={say} setError={oops} />}
    </main>
  );
}

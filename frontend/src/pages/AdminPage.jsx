/** 관리자: 매물 심사 · 매물 인증 심사 · 사용자 인증 심사 · 신고된 매물 관리 (허위 매물 대응) */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { track } from '../lib/analytics.js';
import VerifyBadges from '../components/VerifyBadges.jsx';

const STATUS = { pending: '심사 대기', approved: '승인', rejected: '반려' };
const fmt = (d) => (d ? new Date(d).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '');

// 사용자 인증과 매물 인증은 화면이 같고 API만 달라서 kind 로 나눈다
const KINDS = {
  user: {
    list: (st) => api.adminVerifications(st), doc: (id) => api.adminVerificationDocUrl(id),
    approve: (id) => api.approveVerification(id), reject: (id, r) => api.rejectVerification(id, r),
    event: 'review_verification',
    approvedMsg: (v) => `${v.nickname} 님을 사용자 인증으로 승인했어요.`,
  },
  listing: {
    list: (st) => api.adminListingVerifications(st), doc: (id) => api.adminListingVerificationDocUrl(id),
    approve: (id) => api.approveListingVerification(id), reject: (id, r) => api.rejectListingVerification(id, r),
    event: 'review_listing_verification',
    approvedMsg: (v) => `'${v.title}' 매물을 매물 인증으로 승인했어요. ${v.nickname} 님은 사용자 인증도 함께 인정돼요.`,
  },
};

function Verifications({ kind = 'user', setNotice, setError }) {
  const K = KINDS[kind];
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState(null);
  const [doc, setDoc] = useState(null); // { id, url }
  const [rejecting, setRejecting] = useState(null); // 반려 사유 입력 중인 신청 id
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    setRows(null);
    K.list(status).then(setRows).catch((e) => { setRows([]); setError(e.message); });
  }, [status, setError, K]);
  useEffect(load, [load]);

  // 서류 미리보기 URL 정리 (메모리 누수 방지)
  useEffect(() => () => doc && URL.revokeObjectURL(doc.url), [doc]);

  const showDoc = async (id) => {
    try { setDoc({ id, url: await K.doc(id) }); } catch (e) { setError(e.message); }
  };
  const approve = async (v) => {
    try {
      const r = await K.approve(v.id); track(K.event, { result: 'approved' });
      setNotice(`${K.approvedMsg(v)}${r?.listingsApproved ? ` 심사 대기 중이던 매물 ${r.listingsApproved}개도 함께 공개됐어요.` : ''}`); setDoc(null); load(); }
    catch (e) { setError(e.message); }
  };
  const reject = async (v) => {
    if (!reason.trim()) return setError('반려 사유를 입력해주세요.');
    try {
      await K.reject(v.id, reason.trim());
      track(K.event, { result: 'rejected' });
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
                {kind === 'listing' ? (
                  <>
                    <strong>{v.title}</strong>
                    <span className="muted">{v.address} · {v.room_type} · 보증금 {Number(v.deposit).toLocaleString()} / 월세 {v.rent}만원</span>
                    <span className="muted">등록자 {v.nickname} ({v.provider})</span>
                  </>
                ) : (
                  <><strong>{v.nickname}</strong> <span className="muted">({v.provider} · 등록 매물 {v.listing_count}개)</span></>
                )}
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
      <p className="footnote">
        {kind === 'listing' && '서류의 소재지·소유자가 매물 주소·등록자와 같은지 확인하세요. '}
        승인·반려하면 서류 파일은 서버에서 바로 삭제돼요 (개인정보 최소 보관).
      </p>
    </>
  );
}

// ---- 매물 등록 심사: 승인해야 지도에 공개 ----
function ListingReviews({ setNotice, setError, onCount }) {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    setRows(null);
    api.adminListings(status).then((r) => { setRows(r); if (status === 'pending') onCount?.(r.length); })
      .catch((e) => { setRows([]); setError(e.message); });
  }, [status, setError, onCount]);
  useEffect(load, [load]);

  const approve = async (l) => {
    try { await api.approveListing(l.id); track('review_listing', { result: 'approved' }); setNotice(`'${l.title}' 매물을 승인했어요. 이제 지도에 보여요.`); load(); }
    catch (e) { setError(e.message); }
  };
  const reject = async (l) => {
    if (!reason.trim()) return setError('반려 사유를 입력해주세요.');
    try {
      await api.rejectListing(l.id, reason.trim());
      track('review_listing', { result: 'rejected' });
      setNotice(`'${l.title}' 매물을 반려했어요. 등록자에게 사유가 보여요.`); setRejecting(null); setReason(''); load();
    } catch (e) { setError(e.message); }
  };
  const vsAvg = (l) => {
    if (!l.area_avg_rent) return null;
    const pct = Math.round(((l.rent - l.area_avg_rent) / l.area_avg_rent) * 100);
    return `지역 평균 ${l.area_avg_rent}만원 대비 ${pct > 0 ? '+' : ''}${pct}%`;
  };

  return (
    <>
      <div className="seg">
        {Object.entries(STATUS).map(([k, v]) => (
          <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{v}</button>
        ))}
      </div>
      {!rows ? <p className="muted">불러오는 중…</p> : !rows.length ? <p className="muted">{STATUS[status]} 매물이 없어요.</p> : (
        <ul className="rows admin-rows">
          {rows.map((l) => (
            <li key={l.id}>
              <div className="review-card">
                {l.image_path
                  ? <img className="review-thumb" src={l.image_path} alt="" />
                  : <span className="review-thumb empty">사진 없음</span>}
                <div>
                  <strong>{l.title}</strong>{' '}
                  <VerifyBadges listing={l} small showNone />
                  <span className="muted">{l.address}</span>
                  <span>{l.room_type} · {l.area}㎡ · 보증금 {Number(l.deposit).toLocaleString()} / 월세 {l.rent}만원
                    {vsAvg(l) && <span className="muted"> ({vsAvg(l)})</span>}</span>
                  {l.description && <span className="note">{l.description}</span>}
                  <span className="muted">등록자 {l.owner_nickname} · {fmt(l.submitted_at)} 신청{l.reviewed_at && ` · ${fmt(l.reviewed_at)} 처리`}</span>
                  {l.reject_reason && <span className="error-text">반려 사유: {l.reject_reason}</span>}
                  {rejecting === l.id && (
                    <div className="reject-box">
                      <input autoFocus value={reason} maxLength={200} placeholder="반려 사유 (등록자에게 보여요)"
                        onChange={(e) => setReason(e.target.value)} />
                      <button className="btn small danger" onClick={() => reject(l)}>반려 확정</button>
                      <button className="btn small outline" onClick={() => { setRejecting(null); setReason(''); }}>취소</button>
                    </div>
                  )}
                </div>
              </div>
              {l.status === 'pending' && (
                <div className="row-btns">
                  <button className="btn small" onClick={() => approve(l)}>승인 · 공개</button>
                  <button className="btn small outline" onClick={() => setRejecting(l.id)}>반려</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="footnote">새로 등록되거나 수정된 매물은 여기서 승인해야 지도에 보여요. 반려된 매물은 등록자가 고쳐서 다시 올리면 심사 대기로 돌아와요.</p>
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
    try { await api.restoreListing(l.id); track('moderate_listing', { action: 'restore' }); setNotice(`'${l.title}' 신고 기록을 지우고 다시 노출했어요.`); load(); }
    catch (e) { setError(e.message); }
  };
  const remove = async (l) => {
    if (confirmDel !== l.id) return setConfirmDel(l.id);
    try { await api.adminDeleteListing(l.id); track('moderate_listing', { action: 'delete' }); setNotice(`'${l.title}' 매물을 삭제했어요.`); setConfirmDel(null); load(); }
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

/** 관리자 첫 화면 요약 카드 (누르면 해당 탭으로) */
function StatCards({ stats, onPick }) {
  if (!stats) return null;
  const cards = [
    { label: '회원', value: stats.users, sub: stats.users_today ? `오늘 +${stats.users_today}` : null },
    { label: '공개 매물', value: stats.public_listings },
    { label: '매물 심사 대기', value: stats.pending_reviews, tab: 'listings', warn: true },
    { label: '매물 인증 대기', value: stats.pending_listing_verifications, tab: 'listing-verify', warn: true },
    { label: '사용자 인증 대기', value: stats.pending_user_verifications, tab: 'verify', warn: true },
    { label: '신고 숨김', value: stats.hidden_listings, tab: 'reported', warn: true },
  ];
  return (
    <div className="stat-cards">
      {cards.map((c) => {
        const body = (<><span className="stat-label">{c.label}</span><strong>{c.value.toLocaleString()}</strong>{c.sub && <span className="stat-sub">{c.sub}</span>}</>);
        const cls = `stat-card${c.warn && c.value > 0 ? ' warn' : ''}`;
        return c.tab
          ? <button key={c.label} type="button" className={cls} onClick={() => onPick(c.tab)}>{body}</button>
          : <div key={c.label} className={cls}>{body}</div>;
      })}
    </div>
  );
}

export default function AdminPage() {
  const [tab, setTab] = useState('listings');
  const [pendingCount, setPendingCount] = useState(null);
  const [stats, setStats] = useState(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  // 승인·반려 등으로 안내 문구가 바뀔 때마다 요약 숫자도 다시 불러온다
  useEffect(() => { api.adminStats().then(setStats).catch(() => {}); }, [notice]);
  useEffect(() => { if (stats) setPendingCount(stats.pending_reviews); }, [stats]);
  const say = useCallback((m) => { setNotice(m); setError(null); }, []);
  const oops = useCallback((m) => { setError(m); setNotice(null); }, []);
  return (
    <main className="mypage admin-page">
      <h1>관리자</h1>
      <StatCards stats={stats} onPick={setTab} />
      <div className="tabs">
        <button className={tab === 'listings' ? 'on' : ''} onClick={() => setTab('listings')}>
          매물 심사{pendingCount ? ` ${pendingCount}` : ''}
        </button>
        <button className={tab === 'listing-verify' ? 'on' : ''} onClick={() => setTab('listing-verify')}>매물 인증 심사</button>
        <button className={tab === 'verify' ? 'on' : ''} onClick={() => setTab('verify')}>사용자 인증 심사</button>
        <button className={tab === 'reported' ? 'on' : ''} onClick={() => setTab('reported')}>신고된 매물</button>
      </div>
      {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error" onClick={() => setError(null)}>{error}</p>}
      {tab === 'listings' && <ListingReviews setNotice={say} setError={oops} onCount={setPendingCount} />}
      {tab === 'listing-verify' && <Verifications key="listing" kind="listing" setNotice={say} setError={oops} />}
      {tab === 'verify' && <Verifications key="user" kind="user" setNotice={say} setError={oops} />}
      {tab === 'reported' && <Reported setNotice={say} setError={oops} />}
    </main>
  );
}

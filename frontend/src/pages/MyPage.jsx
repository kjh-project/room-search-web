/** SFR-001 마이페이지: 관심 매물(찜) · 최근 조회 · 내가 등록한 매물(SFR-013 수정·삭제, 매물 인증) · 사용자 인증 */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { getRecent } from '../lib/recent.js';
import VerifyPanel, { checkDoc } from '../components/VerifyPanel.jsx';
import CompareView from '../components/CompareView.jsx';
import { MAX_COMPARE, toggleCompare } from '../lib/compare.js';
import { track } from '../lib/analytics.js';
import { ListingBadge, UserBadge } from '../components/VerifyBadges.jsx';

const LISTING_DOC_KINDS = ['등기부등본', '건축물대장', '기타'];

/** 매물 인증 신청: 이 매물의 등기부등본 등 → 관리자 승인 → 🏠 매물 인증 (+ 👤 사용자 인증) */
function ListingVerifyForm({ listing, onDone, onCancel }) {
  const [docType, setDocType] = useState(LISTING_DOC_KINDS[0]);
  const [note, setNote] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const err = checkDoc(file);
    if (err) return setError(err);
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.append('doc', file); form.append('docType', docType); form.append('note', note.trim());
      await api.applyListingVerification(listing.listing_id, form);
      track('apply_listing_verification', { doc_type: docType });
      onDone();
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="verify-form listing-verify-form" onSubmit={submit}>
      <p className="muted">이 매물 주소의 소유자가 나라는 걸 보여주는 서류를 올려주세요. 관리자가 확인하면 매물에 <ListingBadge small />이 붙고, 내 계정에도 <UserBadge small />이 붙어요.</p>
      <label>서류 종류
        <select value={docType} onChange={(e) => setDocType(e.target.value)}>
          {LISTING_DOC_KINDS.map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      <label>증빙 서류 (jpg·png·webp·pdf, 10MB 이하)
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { setFile(e.target.files[0] || null); setError(null); }} />
      </label>
      <label>관리자에게 남길 말 (선택)
        <input value={note} maxLength={200} placeholder="예: 3층 건물 전체 소유자입니다" onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="footnote">주민등록번호 뒷자리 등 필요 없는 개인정보는 가리고 올려주세요. 서류는 심사가 끝나면 바로 삭제돼요.</p>
      {error && <p className="error">{error}</p>}
      <div className="row-btns">
        <button className="btn small" disabled={busy}>{busy ? '보내는 중…' : '매물 인증 신청'}</button>
        <button type="button" className="btn small outline" onClick={onCancel}>취소</button>
      </div>
    </form>
  );
}

const LV_TAG = {
  approved: <ListingBadge small text="매물 인증됨" />,
  pending: <span className="tag warn">⏳ 매물 인증 심사 중</span>,
  expired: <span className="tag">주소가 바뀌어 매물 인증이 만료됐어요 · 다시 신청할 수 있어요</span>,
};

function ListingRows({ rows, empty, action, extra, hiddenText = '신고 누적으로 숨김 · 관리자 확인 중' }) {
  if (!rows) return <p className="muted">불러오는 중…</p>;
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="rows">
      {rows.map((l) => (
        <li key={l.listing_id}>
          <div>
            <strong>{l.title}</strong>
            {l.hidden && <span className="tag danger">{hiddenText}</span>}
            {l.review_status === 'pending' && <span className="tag warn">⏳ 관리자 심사 중 · 승인되면 지도에 공개돼요</span>}
            {l.review_status === 'rejected' && (
              <span className="tag danger">반려됨: {l.review_reason || '사유 없음'} · 수정하면 다시 심사돼요</span>
            )}
            <span className="muted">{l.room_type} · 보증금 {Number(l.deposit).toLocaleString()} / 월세 {l.rent}만원</span>
            {extra?.(l)}
          </div>
          {action?.(l)}
        </li>
      ))}
    </ul>
  );
}

export default function MyPage() {
  const { user, refreshUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState(location.state?.tab || 'fav');
  const [notice, setNotice] = useState(location.state?.notice || null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [verifying, setVerifying] = useState(null); // 매물 인증 신청 폼을 연 매물 id // 삭제 확인 중인 매물 id (브라우저 confirm 창 대신 버튼 2번 누르기)
  const [favs, setFavs] = useState(null);
  const [picked, setPicked] = useState([]); // 비교할 찜 매물 id
  const [comparing, setComparing] = useState(false);
  const pick = (id) => {
    const r = toggleCompare(picked, id);
    setPicked(r.ids); setError(r.error || null);
    if (r.ids.length < 2) setComparing(false);
  };
  const [mine, setMine] = useState(null);
  const [error, setError] = useState(null);
  const recent = getRecent();

  useEffect(() => {
    api.getFavorites().then(setFavs).catch((e) => { setFavs([]); setError(e.message); });
    api.getMyListings().then(setMine).catch(() => setMine([]));
  }, []);
  const reloadMine = () => api.getMyListings().then(setMine).catch(() => {});

  const unfav = async (id) => {
    await api.removeFavorite(id);
    setFavs((f) => f.filter((x) => x.listing_id !== id));
  };

  const remove = async (id) => {
    if (confirmDel !== id) { setConfirmDel(id); return; }
    try {
      await api.deleteListing(id);
      setMine((m) => m.filter((x) => x.listing_id !== id));
      setFavs((f) => f?.filter((x) => x.listing_id !== id));
      setNotice('매물을 삭제했어요.');
    } catch (e) {
      setError(e.message);
    } finally {
      setConfirmDel(null);
    }
  };

  return (
    <main className="mypage">
      <h1>{user.nickname} 님의 마이페이지</h1>
      <p className="muted">{user.provider === 'kakao' ? '카카오' : 'Google'} 계정으로 로그인</p>
      <div className="tabs">
        <button className={tab === 'fav' ? 'on' : ''} onClick={() => setTab('fav')}>관심 매물 {favs?.length ?? ''}</button>
        <button className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>최근 조회 {recent.length}</button>
        <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>내가 등록한 매물 {mine?.length ?? ''}</button>
        <button className={tab === 'verify' ? 'on' : ''} onClick={() => setTab('verify')}>사용자 인증 {user.verified ? '✔' : ''}</button>
      </div>
      {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error">{error}</p>}
      {tab === 'fav' && (
        <>
          {favs?.length >= 2 && (
            <div className="compare-bar">
              <span className="muted">비교할 매물을 2~{MAX_COMPARE}개 고르세요 ({picked.length}개 선택)</span>
              <button className="btn small" disabled={picked.length < 2} onClick={() => setComparing(true)}>선택한 매물 비교하기</button>
            </div>
          )}
          {comparing && picked.length >= 2 && (
            <CompareView userId={user.id} onClose={() => setComparing(false)}
              listings={picked.map((id) => favs.find((f) => f.listing_id === id)).filter(Boolean)} />
          )}
          <ListingRows rows={favs} empty="찜한 매물이 없어요." hiddenText="⚠️ 신고가 누적돼 숨김 처리된 매물이에요. 거래에 주의하세요"
            action={(l) => (
              <div className="row-btns">
                {favs.length >= 2 && (
                  <label className="compare-check">
                    <input type="checkbox" checked={picked.includes(l.listing_id)} onChange={() => pick(l.listing_id)} /> 비교
                  </label>
                )}
                <button className="btn small outline" onClick={() => { unfav(l.listing_id); setPicked((p) => p.filter((x) => x !== l.listing_id)); }}>찜 해제</button>
              </div>
            )} />
        </>
      )}
      {tab === 'recent' && <ListingRows rows={recent} empty="최근 본 매물이 없어요." />}
      {tab === 'verify' && <VerifyPanel onChange={refreshUser} />}
      {tab === 'mine' && (
        <>
          <Link className="btn small" to="/listings/new">+ 새 매물 등록</Link>
          <ListingRows rows={mine} empty="등록한 매물이 없어요."
            extra={(l) => (
              <>
                {LV_TAG[l.listing_verify_status]}
                {l.listing_verify_status === 'rejected' && (
                  <span className="tag danger">매물 인증 반려: {l.listing_verify_reason || '사유 없음'} · 서류를 다시 올릴 수 있어요</span>
                )}
                {verifying === l.listing_id && (
                  <ListingVerifyForm listing={l} onCancel={() => setVerifying(null)}
                    onDone={() => { setVerifying(null); setNotice('매물 인증을 신청했어요. 관리자가 확인하면 배지가 붙어요.'); reloadMine(); refreshUser(); }} />
                )}
              </>
            )}
            action={(l) => (
              <div className="row-btns">
                {['none', 'rejected', 'expired'].includes(l.listing_verify_status ?? 'none') && verifying !== l.listing_id && (
                  <button className="btn small" onClick={() => setVerifying(l.listing_id)}>매물 인증 신청</button>
                )}
                <button className="btn small outline" onClick={() => navigate(`/listings/${l.listing_id}/edit`)}>수정</button>
                <button className={`btn small ${confirmDel === l.listing_id ? 'danger' : 'outline'}`} onClick={() => remove(l.listing_id)}>
                  {confirmDel === l.listing_id ? '정말 삭제' : '삭제'}
                </button>
              </div>
            )} />
        </>
      )}
    </main>
  );
}

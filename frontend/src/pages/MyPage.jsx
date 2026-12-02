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

/** 회원 탈퇴: 무엇이 지워지는지 보여 주고, '탈퇴'를 직접 입력해야 진행 */
function WithdrawSection({ mineCount, favCount, isAdmin, onDone }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const go = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.deleteAccount();
      track('delete_account', { listings: r.deletedListings ?? 0 });
      onDone(r);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  const ready = typed.trim() === '탈퇴';
  const close = () => { setOpen(false); setTyped(''); setError(null); };
  if (!open) {
    return (
      <div className="withdraw">
        <button type="button" className="withdraw-open" onClick={() => setOpen(true)}>
          <LeaveIcon /><span>회원 탈퇴</span>
        </button>
      </div>
    );
  }
  return (
    <section className="withdraw open" aria-label="회원 탈퇴">
      <div className="wd-head">
        <span className="wd-icon" aria-hidden="true"><LeaveIcon /></span>
        <div>
          <h2>정말 탈퇴하시겠어요?</h2>
          <p>아래 정보가 바로 삭제되고 <b>되돌릴 수 없어요.</b></p>
        </div>
      </div>
      <ul className="wd-list">
        <li><b>내 매물 {mineCount}개</b><span>사진과 그 매물에 온 문의 채팅까지 함께 삭제</span></li>
        <li><b>관심 매물 {favCount}개</b><span>찜 목록, 사용자·매물 인증 정보와 제출한 서류</span></li>
        <li><b>계정 정보</b><span>닉네임·이메일 삭제 · 다른 매물에 보낸 채팅은 상대방 기록이라 '탈퇴한 사용자'로 남아요</span></li>
      </ul>
      {isAdmin && <p className="wd-note">관리자 계정이에요. 다른 관리자가 없으면 탈퇴할 수 없어요.</p>}
      <label className="wd-confirm">
        <span>계속하려면 아래 칸에 <b>탈퇴</b>라고 입력해 주세요</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="탈퇴"
          className={ready ? 'ok' : ''} autoFocus />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="wd-btns">
        <button type="button" className="btn wd-cancel" onClick={close}>취소</button>
        <button type="button" className="btn danger wd-go" disabled={!ready || busy} onClick={go}>
          {busy ? '탈퇴 처리 중…' : '회원 탈퇴하기'}
        </button>
      </div>
    </section>
  );
}

function LeaveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

const KakaoMark = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="#191919" d="M12 3.5C6.75 3.5 2.5 6.86 2.5 11c0 2.66 1.76 5 4.4 6.33l-.9 3.3c-.08.3.26.54.52.37l3.93-2.6c.5.06 1.02.1 1.55.1 5.25 0 9.5-3.36 9.5-7.5S17.25 3.5 12 3.5z"/></svg>
);
const GoogleMark = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-7.9z"/>
    <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/>
    <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z"/>
    <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/>
  </svg>
);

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
  const { user, refreshUser, logout } = useAuth();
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
      <section className="profile-card" aria-label="내 프로필">
        <div className="pf-avatar" aria-hidden="true">{[...(user.nickname || '?')][0]}</div>
        <div className="pf-main">
          <h1>{user.nickname} <small>님</small></h1>
          <div className="pf-chips">
            <span className={`pf-provider ${user.provider === 'kakao' ? 'kakao' : 'google'}`}>
              {user.provider === 'kakao' ? <KakaoMark /> : <GoogleMark />}
              {user.provider === 'kakao' ? '카카오' : 'Google'} 로그인
            </span>
            {user.verified
              ? <UserBadge />
              : <button type="button" className="pf-verify-cta" onClick={() => setTab('verify')}>사용자 인증 받기 →</button>}
            {user.is_admin && <Link to="/admin" className="pf-admin">관리자</Link>}
          </div>
        </div>
      </section>
      <div className="tabs pf-tabs" role="tablist">
        {[
          ['fav', '관심 매물', favs?.length],
          ['recent', '최근 조회', recent.length],
          ['mine', <><span className="pf-long">내가 등록한 매물</span><span className="pf-short">내 매물</span></>, mine?.length],
          ['verify', '사용자 인증', null],
        ].map(([key, label, n]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>
            <span className="pf-label">{label}</span>
            {key === 'verify'
              ? user.verified && <span className="pf-count ok" aria-label="인증됨">✔</span>
              : n != null && <span className="pf-count">{n}</span>}
          </button>
        ))}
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

      <WithdrawSection mineCount={mine?.length ?? 0} favCount={favs?.length ?? 0} isAdmin={!!user.is_admin}
        onDone={(r) => { logout(); navigate('/', { replace: true, state: { notice: `탈퇴가 완료됐어요. 등록한 매물 ${r.deletedListings ?? 0}개를 함께 삭제했어요. 그동안 이용해 주셔서 감사해요.` } }); }} />
    </main>
  );
}

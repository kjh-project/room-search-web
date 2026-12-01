/** SFR-001 마이페이지: 관심 매물(찜) · 최근 조회 · 내가 등록한 매물(SFR-013 수정·삭제) */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { getRecent } from '../lib/recent.js';
import VerifyPanel from '../components/VerifyPanel.jsx';

function ListingRows({ rows, empty, action, hiddenText = '신고 누적으로 숨김 · 관리자 확인 중' }) {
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
  const [confirmDel, setConfirmDel] = useState(null); // 삭제 확인 중인 매물 id (브라우저 confirm 창 대신 버튼 2번 누르기)
  const [favs, setFavs] = useState(null);
  const [mine, setMine] = useState(null);
  const [error, setError] = useState(null);
  const recent = getRecent();

  useEffect(() => {
    api.getFavorites().then(setFavs).catch((e) => { setFavs([]); setError(e.message); });
    api.getMyListings().then(setMine).catch(() => setMine([]));
  }, []);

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
        <button className={tab === 'verify' ? 'on' : ''} onClick={() => setTab('verify')}>집주인 인증 {user.verified ? '✔' : ''}</button>
      </div>
      {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error">{error}</p>}
      {tab === 'fav' && (
        <ListingRows rows={favs} empty="찜한 매물이 없어요." hiddenText="⚠️ 신고가 누적돼 숨김 처리된 매물이에요. 거래에 주의하세요"
          action={(l) => <button className="btn small outline" onClick={() => unfav(l.listing_id)}>찜 해제</button>} />
      )}
      {tab === 'recent' && <ListingRows rows={recent} empty="최근 본 매물이 없어요." />}
      {tab === 'verify' && <VerifyPanel onChange={refreshUser} />}
      {tab === 'mine' && (
        <>
          <Link className="btn small" to="/listings/new">+ 새 매물 등록</Link>
          <ListingRows rows={mine} empty="등록한 매물이 없어요."
            action={(l) => (
              <div className="row-btns">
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

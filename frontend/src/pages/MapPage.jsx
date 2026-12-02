/**
 * 메인 지도 화면: 중심지 검색·반경·필터(SFR-004 UI) + 지도(SFR-005·006) + 매물 상세/시세(SFR-009·010)
 * + AI 코멘트·체크리스트(SFR-007·008) + 허위 매물 신고(SFR-013) + 집주인 문의 채팅(SFR-014)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, USE_MOCK } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import KakaoMap from '../components/KakaoMap.jsx';
import LayerToggle from '../components/LayerToggle.jsx';
import PricePanel from '../components/PricePanel.jsx';
import AiPanel from '../components/AiPanel.jsx';
import VerifyBadges, { verifyHint } from '../components/VerifyBadges.jsx';
import ReportBox from '../components/ReportBox.jsx';
import { distanceBand, rentBand, track } from '../lib/analytics.js';
import { formatDistance } from '../lib/geo.js';
import { searchInfraWithSdk, searchKeyword } from '../lib/kakao.js';
import InfraChart from '../components/charts/InfraChart.jsx';
import { BUSAN_CENTERS, DEFAULT_CENTER } from '../lib/busan.js';
import { addPlace, loadPlaces, removePlace, savePlaces, LABEL_MAX } from '../lib/myPlaces.js';
import { shareListing, sharedListingId } from '../lib/share.js';
import { haversine } from '../lib/geo.js';
import { pushRecent } from '../lib/recent.js';
import { comparePrice, shortVerdict } from '../lib/price.js';
import { areaAvgRent } from '../lib/areaPrice.js';
import WelcomeCard, { markWelcomeSeen, welcomeSeen } from '../components/WelcomeCard.jsx';

const RADII = [500, 1000, 2000, 3000];

// 주변 편의시설은 브라우저 카카오 SDK 로 바로 조회 (서버에 /api/infra 없음). 목업 모드만 mock 데이터 사용
const DEFAULT_FILTERS = { maxRent: '', maxDeposit: '', roomType: '', sort: 'distance', verified: '' };

function fetchInfra(params) {
  return USE_MOCK ? api.getInfra(params) : searchInfraWithSdk(params);
}

export default function MapPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [radius, setRadius] = useState(1000);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [listings, setListings] = useState([]);
  // 목록 카드의 '시세 대비' 표시용 구별 평균 월세 { lawd_cd: 만원 }
  const [areaAvg, setAreaAvg] = useState({});
  useEffect(() => {
    const codes = [...new Set(listings.map((l) => l.lawd_cd).filter(Boolean))].filter((c) => !(c in areaAvg));
    if (!codes.length) return;
    let alive = true;
    Promise.all(codes.map((c) => areaAvgRent(c).then((v) => [c, v])))
      .then((pairs) => alive && setAreaAvg((m) => ({ ...m, ...Object.fromEntries(pairs) })));
    return () => { alive = false; };
  }, [listings]); // eslint-disable-line react-hooks/exhaustive-deps
  const [infra, setInfra] = useState({ subway: [], convenience: [], mart: [] });
  const [layers, setLayers] = useState({ listing: true, subway: true, convenience: true, mart: true });
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [full, setFull] = useState(null); // GET /listings/:id (설명·사진·등록자)
  const [favIds, setFavIds] = useState(new Set());
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [msg, setMsg] = useState(null);
  // 내 바로가기 (직장·알바·본가 등): 사용자별로 이 브라우저에 저장
  const [myPlaces, setMyPlaces] = useState(() => loadPlaces(user?.id));
  const [adding, setAdding] = useState(null); // null | { label, error }
  useEffect(() => { setMyPlaces(loadPlaces(user?.id)); setAdding(null); }, [user?.id]);
  const isPreset = BUSAN_CENTERS.some((p) => p.name === center.name) || myPlaces.some((p) => p.name === center.name && p.lat === center.lat);
  const startAdd = () => setAdding({ label: isPreset ? '' : center.name.slice(0, LABEL_MAX), error: null });
  const saveAdd = (e) => {
    e.preventDefault();
    const r = addPlace(myPlaces, { label: adding.label, name: center.name, lat: center.lat, lng: center.lng });
    if (r.error) return setAdding({ ...adding, error: r.error });
    setMyPlaces(r.list); savePlaces(user?.id, r.list); setAdding(null);
    track('add_my_place', { count: r.list.length }); // 장소 이름은 보내지 않음
  };
  const delPlace = (p) => {
    const list = removePlace(myPlaces, p.id);
    setMyPlaces(list); savePlaces(user?.id, list);
    track('remove_my_place', { count: list.length });
  };
  const pickMyPlace = (p) => {
    setDetail(null); setResults([]); setQuery('');
    setCenter({ lat: p.lat, lng: p.lng, name: p.name, at: Date.now() });
    track('pick_center', { center: 'my_place' });
  };

  // 매물 조회 (중심·반경·필터 변경 시)
  useEffect(() => {
    let alive = true;
    api.getListings({ lat: center.lat, lng: center.lng, radius, ...filters })
      .then((rows) => alive && setListings(rows))
      .catch((e) => alive && setMsg(`매물 조회 실패: ${e.message}`));
    return () => { alive = false; };
  }, [center.lat, center.lng, radius, filters]);

  // 인프라 핀 조회 (중심·반경 변경 시)
  useEffect(() => {
    fetchInfra({ lat: center.lat, lng: center.lng, radius }).then(setInfra).catch(() => {});
  }, [center.lat, center.lng, radius]);

  // 필터 사용 기록 (입력 중 매번 보내지 않도록 1초 뒤 한 번). 금액은 구간으로만 보냄
  const lastFilterSent = useRef(JSON.stringify(DEFAULT_FILTERS));
  useEffect(() => {
    const key = JSON.stringify(filters);
    if (key === lastFilterSent.current) return undefined; // 처음 화면·같은 값이면 보내지 않음
    const t = setTimeout(() => {
      lastFilterSent.current = key;
      track('apply_filter', {
        room_type: filters.roomType || 'all', sort: filters.sort,
        max_rent_band: filters.maxRent ? rentBand(filters.maxRent) : 'none',
        has_max_deposit: filters.maxDeposit ? 'yes' : 'no', verified: filters.verified || 'all',
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [filters]);

  // 휴대폰(좁은 화면)에서는 상세가 지도 아래에 열리므로, 열리면 상세 위치로 스크롤
  const detailRef = useRef(null);
  useEffect(() => {
    if (detail && window.innerWidth <= 760) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [detail]);

  // 상세 정보(설명·사진·등록자) 불러오기
  useEffect(() => {
    setFull(null);
    if (!detail) return;
    let alive = true;
    api.getListing(detail.listing_id).then((r) => alive && setFull(r)).catch(() => {});
    return () => { alive = false; };
  }, [detail]);

  // 찜 목록
  useEffect(() => {
    if (!user) return setFavIds(new Set());
    api.getFavorites().then((rows) => setFavIds(new Set(rows.map((r) => r.listing_id)))).catch(() => {});
  }, [user]);

  // 인프라는 항상 '중심지 + 반경 원' 기준으로만 조회한다.
  // (예전에는 지도를 끌 때마다 화면 중앙 기준으로 다시 찾아서, 같은 반경인데도 개수가 달라졌음)

  const onSelectListing = useCallback((l) => setSelectedId(l ? l.listing_id : null), []);
  const openDetail = useCallback((l) => {
    setSelectedId(l.listing_id);
    setDetail(l);
    pushRecent(l);
    track('view_listing', {
      listing_id: l.listing_id, room_type: l.room_type, rent_band: rentBand(l.rent),
      distance_band: distanceBand(l.distance_m), owner_verified: l.listing_verified ? 'listing' : l.owner_verified ? 'user' : 'no',
    });
  }, []);

  // 공유 링크(?listing=번호)로 들어오면 그 매물 위치를 중심지로 하고 상세를 바로 연다
  const location = useLocation();
  // 다른 화면에서 넘어온 안내 (예: 회원 탈퇴 완료)
  const [notice, setNotice] = useState(() => location.state?.notice || null);
  // 첫 방문 환영 카드 (공유 링크로 들어온 경우엔 바로 매물을 보여주므로 띄우지 않음)
  const [welcome, setWelcome] = useState(() => !welcomeSeen() && !sharedListingId(window.location.search));
  useEffect(() => { if (welcome) track('welcome_show'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const closeWelcome = useCallback(() => { markWelcomeSeen(); setWelcome(false); track('welcome_skip'); }, []);
  useEffect(() => {
    const id = sharedListingId(location.search);
    if (!id) return;
    let alive = true;
    api.getListing(id)
      .then((r) => {
        if (!alive) return;
        setCenter({ lat: Number(r.lat), lng: Number(r.lng), name: r.title, at: Date.now() });
        openDetail({ ...r, distance_m: 0 });
        track('open_shared_listing', { result: 'ok' });
      })
      .catch(() => {
        if (!alive) return;
        setMsg('공유받은 매물을 찾을 수 없어요. 삭제됐거나 아직 공개되지 않은 매물이에요.');
        track('open_shared_listing', { result: 'not_found' });
      })
      .finally(() => alive && navigate('/', { replace: true })); // 주소창의 ?listing= 정리
    return () => { alive = false; };
  }, [location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  const [shared, setShared] = useState(null); // 'copy' | 'share' — 버튼에 잠깐 표시
  const share = async (l) => {
    const how = await shareListing({ id: l.listing_id, title: l.title });
    if (how === 'cancel') return;
    setShared(how); setTimeout(() => setShared(null), 2000);
    track('share_listing', { method: how });
  };

  const changeRadius = (r) => {
    setRadius(r);
    track('change_radius', { radius: r, center: center.name });
  };

  const doSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      const r = await searchKeyword(query.trim());
      setResults(r);
      track('search_center', { result_count: r.length }); // 검색어 자체는 보내지 않음
      if (!r.length) setMsg('검색 결과가 없어요.');
    } catch (err) {
      setMsg(err.message);
    }
  };

  // 부산 대학교·생활권 바로가기: 실제 모드는 카카오 장소 검색 좌표를 우선 사용 (기본 좌표와 3km 이상 차이 나면 무시)
  const pickCenter = async (p) => {
    setDetail(null); setResults([]); setQuery('');
    let c = { lat: p.lat, lng: p.lng, name: p.name };
    if (!USE_MOCK) {
      try {
        const [r] = await searchKeyword(p.name);
        if (r && haversine(r.lat, r.lng, p.lat, p.lng) < 3000) c = { lat: r.lat, lng: r.lng, name: p.name };
      } catch { /* SDK 실패 시 기본 좌표 사용 */ }
    }
    setCenter({ ...c, at: Date.now() });
    track('pick_center', { center: p.short });
  };

  const toggleFav = async (l) => {
    if (!user) return navigate('/login');
    const has = favIds.has(l.listing_id);
    const next = new Set(favIds);
    has ? next.delete(l.listing_id) : next.add(l.listing_id);
    setFavIds(next); // 낙관적 업데이트
    try {
      has ? await api.removeFavorite(l.listing_id) : await api.addFavorite(l.listing_id);
      track(has ? 'remove_favorite' : 'add_favorite', { listing_id: l.listing_id, room_type: l.room_type, rent_band: rentBand(l.rent) });
    } catch (e) {
      setFavIds(favIds); // 실패 시 되돌림
      setMsg(`찜 처리 실패: ${e.message}`);
    }
  };

  // SFR-014 매물 문의 → 채팅방 열기(이미 있으면 그 방으로)
  const startChat = async (l) => {
    if (!user) return navigate('/login');
    try {
      const room = await api.openChat(l.listing_id);
      track('start_chat', { listing_id: l.listing_id });
      navigate(`/chats/${room.id}`);
    } catch (e) {
      setMsg(`채팅을 시작하지 못했어요: ${e.message}`);
    }
  };

  const counts = useMemo(() => ({
    listing: listings.length,
    subway: infra.subway?.length ?? 0,
    convenience: infra.convenience?.length ?? 0,
    mart: infra.mart?.length ?? 0,
  }), [listings, infra]);

  const nearest = (key) => infra[key]?.[0];

  return (
    <main className="map-page">
      <aside className="sidebar">
        <form className="search" onSubmit={doSearch}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="학교·직장·역 이름으로 중심지 검색" />
          <button className="btn">검색</button>
        </form>
        {results.length > 0 && (
          <ul className="search-results">
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button onClick={() => { setCenter({ ...r, at: Date.now() }); setResults([]); setQuery(r.name); setDetail(null); }}>
                  <strong>{r.name}</strong><span className="muted">{r.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="quick-centers" aria-label="부산 중심지 바로가기">
          {BUSAN_CENTERS.map((p) => (
            <button key={p.name} type="button" title={`${p.name} (${p.gu})`}
              className={center.name === p.name ? 'on' : ''} onClick={() => pickCenter(p)}>
              {p.kind === '생활권' ? '🏙️' : '🎓'} {p.short}
            </button>
          ))}
          {myPlaces.map((p) => (
            <span key={p.id} className={`my-place${center.name === p.name && center.lat === p.lat ? ' on' : ''}`}>
              <button type="button" title={p.name} onClick={() => pickMyPlace(p)}>⭐ {p.label}</button>
              <button type="button" className="del" aria-label={`${p.label} 바로가기 삭제`} onClick={() => delPlace(p)}>×</button>
            </span>
          ))}
          <button type="button" className="add" onClick={() => (adding ? setAdding(null) : startAdd())}
            aria-expanded={!!adding}>{adding ? '닫기' : '+ 추가'}</button>
        </div>
        {adding && (
          isPreset ? (
            <p className="add-place-hint">
              {myPlaces.some((p) => p.name === center.name && p.lat === center.lat)
                ? '지금 중심지는 이미 ⭐ 바로가기에 저장돼 있어요. '
                : ''}
              위 검색창에서 직장·알바·본가 같은 장소를 검색해 중심지로 정한 뒤 <b>+ 추가</b>를 누르면 바로가기로 저장돼요.
            </p>
          ) : (
            <form className="add-place" onSubmit={saveAdd}>
              <span className="muted">📍 {center.name}</span>
              <input value={adding.label} maxLength={LABEL_MAX} autoFocus placeholder="이름 (예: 알바)"
                onChange={(e) => setAdding({ label: e.target.value, error: null })} />
              <button className="btn small">저장</button>
              {adding.error && <p className="error">{adding.error}</p>}
            </form>
          )
        )}
        <div className="center-label">📍 중심지: <strong>{center.name}</strong></div>

        <div className="seg radius">
          {RADII.map((r) => (
            <button key={r} className={radius === r ? 'on' : ''} onClick={() => changeRadius(r)}>
              {r >= 3000 ? '3km 이상' : formatDistance(r)}
            </button>
          ))}
        </div>

        <div className="filter-box">
        <div className="filter-head">
          <span>조건</span>
          {JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS) && (
            <button type="button" className="link small" onClick={() => setFilters(DEFAULT_FILTERS)}>초기화</button>
          )}
        </div>
        <div className="filters">
          <label>월세 최대
            <input type="number" min="0" placeholder="만원" value={filters.maxRent}
              onChange={(e) => setFilters({ ...filters, maxRent: e.target.value })} />
          </label>
          <label>보증금 최대
            <input type="number" min="0" placeholder="만원" value={filters.maxDeposit}
              onChange={(e) => setFilters({ ...filters, maxDeposit: e.target.value })} />
          </label>
          <label>방 유형
            <select value={filters.roomType} onChange={(e) => setFilters({ ...filters, roomType: e.target.value })}>
              <option value="">전체</option><option>원룸</option><option>투룸</option><option>오피스텔</option>
            </select>
          </label>
          <label>정렬
            <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
              <option value="distance">거리순</option><option value="price">가격순</option>
            </select>
          </label>
          <label className="span2">인증
            <select value={filters.verified} onChange={(e) => setFilters({ ...filters, verified: e.target.value })}>
              <option value="">전체 매물</option>
              <option value="user">인증 매물만 (사용자 인증 이상)</option>
              <option value="listing">매물 인증만 (등기부등본 확인)</option>
            </select>
          </label>
        </div>
        </div>

        {msg && <p className="error" onClick={() => setMsg(null)}>{msg}</p>}
        {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}

        {detail ? (
          <div className="detail" ref={detailRef}>
            <button className="back-btn" onClick={() => setDetail(null)}>← 목록으로</button>
            {full?.image_path && <img className="detail-img" src={full.image_path} alt={`${detail.title} 사진`} />}
            <div className="detail-head">
              <h2>{detail.title}</h2>
              <div className="detail-price">
                <span>보증금</span><b>{detail.deposit.toLocaleString()}</b><span>/ 월세</span><b>{detail.rent}</b><span>만원</span>
              </div>
              <VerifyBadges listing={full || detail} />
              <span className={(full || detail).listing_verified || (full || detail).owner_verified ? 'verify-hint' : 'unverified'}>
                {verifyHint(full || detail)}</span>
            </div>
            <div className="stat-tiles">
              <div><span>방 유형</span><strong>{detail.room_type}</strong></div>
              <div><span>면적</span><strong>{detail.area}㎡</strong></div>
              {detail.distance_m != null && <div><span>중심지까지</span><strong>{formatDistance(detail.distance_m)}</strong></div>}
            </div>
            <p className="detail-addr">📍 {detail.address}</p>
            {full?.description && <p className="desc">{full.description}</p>}
            <div className="row-btns detail-actions">
              <button className={`btn ${favIds.has(detail.listing_id) ? 'outline' : ''}`} onClick={() => toggleFav(detail)}>
                {favIds.has(detail.listing_id) ? '♥ 찜 해제' : '♡ 찜하기'}
              </button>
              {user && full && full.owner_id === user.id && (
                <Link className="btn outline" to={`/listings/${detail.listing_id}/edit`}>내 매물 수정</Link>
              )}
              {(!user || (full && full.owner_id !== user.id)) && (
                <button className="btn outline" onClick={() => startChat(detail)}>💬 집주인에게 문의하기</button>
              )}
              <button className="btn outline" onClick={() => share(detail)} aria-live="polite">
                {shared === 'copy' ? '✓ 링크 복사됨' : shared === 'share' ? '✓ 공유했어요' : '🔗 링크 공유'}
              </button>
            </div>

            <section className="infra-summary">
              <h3>주변 생활 인프라 <span className="muted">(반경 {formatDistance(radius)})</span></h3>
              <ul>
                <li>🚇 지하철역 {counts.subway}곳 {nearest('subway') && `· 가장 가까운 곳 ${nearest('subway').label || nearest('subway').name} (${formatDistance(nearest('subway').distance_m)})`}</li>
                <li>🏪 편의점 {counts.convenience >= 45 ? '45곳 이상' : `${counts.convenience}곳`}</li>
                <li>🛒 대형마트 {counts.mart}곳 {nearest('mart') && `· ${nearest('mart').name}`}</li>
              </ul>
              <InfraChart infra={infra} />
            </section>

            <PricePanel listing={detail} />

            <AiPanel listingId={detail.listing_id} />

            {user && full && full.owner_id !== user.id && <ReportBox listingId={detail.listing_id} />}
          </div>
        ) : (
          <>
          <div className="list-head">
            <strong>매물 {listings.length}개</strong>
            <span className="muted">{filters.sort === 'price' ? '가격 낮은 순' : '가까운 순'} · 인증 매물 먼저</span>
          </div>
          <ul className="listing-list">
            {listings.length === 0 && <li className="empty">조건에 맞는 매물이 없어요.<br /><span className="muted">반경을 넓히거나 조건을 바꿔 보세요.</span></li>}
            {listings.map((l) => (
              <li key={l.listing_id} className={selectedId === l.listing_id ? 'sel' : ''}>
                <button onClick={() => openDetail(l)}>
                  <span className="li-top">
                    <strong className="li-price">{l.deposit.toLocaleString()}<i>/</i>{l.rent}</strong>
                    {(() => {
                      const v = shortVerdict(comparePrice(l.rent, areaAvg[l.lawd_cd]));
                      return v && <span className={`price-tag ${v.tone}`} title={`구 평균 월세 ${areaAvg[l.lawd_cd]}만원 기준 (최근 3개월 실거래)`}>{v.text}</span>;
                    })()}
                  </span>
                  <span className="li-title">{l.title}</span>
                  <span className="li-meta">{l.room_type} · {l.area}㎡ · <b>{formatDistance(l.distance_m)}</b></span>
                  <VerifyBadges listing={l} small />
                </button>
              </li>
            ))}
          </ul>
          </>
        )}
      </aside>

      <section className="map-area">
        {welcome && (
          <WelcomeCard onClose={closeWelcome}
            onPick={(c) => { markWelcomeSeen(); setWelcome(false); track('welcome_pick', { center: c.short }); pickCenter(c); }} />
        )}
        <button type="button" className="about-btn" onClick={() => { setWelcome(true); track('welcome_reopen'); }}>서비스 소개</button>
        <LayerToggle layers={layers} counts={counts} onChange={setLayers} />
        <KakaoMap
          center={center}
          radius={radius}
          listings={listings}
          infra={infra}
          layers={layers}
          selectedId={selectedId}
          onSelectListing={onSelectListing}
          onOpenDetail={openDetail}
        />
      </section>
    </main>
  );
}

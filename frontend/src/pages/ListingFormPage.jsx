/**
 * SFR-012 임대인 매물 등록 / SFR-013 내 매물 수정 — 화면 (백엔드: 종환 routes/listings.js)
 *   /listings/new        등록  → POST /api/listings (multipart)
 *   /listings/:id/edit   수정  → PUT  /api/listings/:id (바뀐 항목만 전송)
 * 주소는 서버가 카카오 API 로 좌표·법정동 코드로 바꾼다. 월세가 지역 시세와 크게 다르면 서버가 warning 을 준다.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { BadgeIcon } from '../components/VerifyBadges.jsx';
import { track } from '../lib/analytics.js';

const ROOM_TYPES = ['원룸', '투룸', '오피스텔', '기타'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE = 5 * 1024 * 1024;
const EMPTY = { title: '', address: '', deposit: '', rent: '', area: '', room_type: '원룸', description: '', contact_public: false };
const FIELD_LABEL = { title: '제목', address: '주소', deposit: '보증금', rent: '월세', area: '면적', room_type: '방 유형' };

/** 입력값 검사 → { 필드: 메시지 } (서버 validate 와 같은 규칙) */
export function validateListing(v) {
  const e = {};
  if (!v.title.trim()) e.title = '제목을 입력해 주세요.';
  else if (v.title.length > 100) e.title = '제목은 100자 이하로 입력해 주세요.';
  if (!v.address.trim()) e.address = '주소를 입력해 주세요.';
  for (const k of ['deposit', 'rent', 'area']) {
    if (v[k] === '' || v[k] === null) e[k] = `${FIELD_LABEL[k]}을(를) 입력해 주세요.`;
    else if (Number.isNaN(Number(v[k])) || Number(v[k]) < 0) e[k] = '0 이상의 숫자로 입력해 주세요.';
  }
  if (v.area !== '' && Number(v.area) === 0) e.area = '면적은 0보다 커야 해요.';
  if (!ROOM_TYPES.includes(v.room_type)) e.room_type = '방 유형을 골라 주세요.';
  return e;
}

export function checkImage(file) {
  if (!file) return null;
  if (!IMAGE_TYPES.includes(file.type)) return 'jpg, png, webp 이미지만 올릴 수 있어요.';
  if (file.size > MAX_IMAGE) return '사진은 5MB 이하만 올릴 수 있어요.';
  return null;
}

export default function ListingFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { user } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [original, setOriginal] = useState(null);
  const [image, setImage] = useState(null);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null); // { id, warning }

  // 수정: 기존 값 불러오기
  useEffect(() => {
    if (!isEdit) return;
    api.getListing(id)
      .then((l) => {
        const v = {
          title: l.title || '', address: l.address || '', deposit: String(l.deposit), rent: String(l.rent),
          area: String(Number(l.area)), room_type: l.room_type, description: l.description || '', contact_public: !!Number(l.contact_public),
        };
        setValues(v); setOriginal(v);
      })
      .catch((e) => setServerError(e.message));
  }, [id, isEdit]);

  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const set = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setValues((v) => ({ ...v, [k]: val }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const onImage = (e) => {
    const f = e.target.files?.[0] || null;
    const msg = checkImage(f);
    setErrors((er) => ({ ...er, image: msg || undefined }));
    setImage(msg ? null : f);
    if (msg) e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError(null);
    const errs = validateListing(values);
    if (errors.image) errs.image = errors.image;
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const form = new FormData();
    const keys = Object.keys(EMPTY);
    for (const k of keys) {
      if (isEdit && original && String(values[k]) === String(original[k])) continue; // 수정은 바뀐 항목만
      form.append(k, k === 'contact_public' ? (values[k] ? '1' : '0') : String(values[k]).trim());
    }
    if (image) form.append('image', image);
    if (isEdit && [...form.keys()].length === 0) { setServerError('바뀐 내용이 없어요.'); return; }

    setSaving(true);
    try {
      if (isEdit) {
        const r = await api.updateListing(id, form);
        navigate('/mypage', { state: { tab: 'mine', notice: r?.review_status === 'pending'
          ? '매물을 수정했어요. 관리자 심사 후 지도에 다시 공개돼요.' : '매물을 수정했어요.' } });
      } else {
        const r = await api.createListing(form);
        track('submit_listing', { room_type: values.room_type, has_image: !!image });
        setDone(r);
      }
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <main className="form-page">
        <div className="card wide">
          <h1>매물을 등록했어요 🎉</h1>
          {done.review_status === 'pending' ? (
            <p className="notice">⏳ 관리자 심사 후 지도에 공개돼요. 심사 결과는 마이페이지 → 내가 등록한 매물에서 확인할 수 있어요.
              사용자 인증을 받으면 다음부터는 심사 없이 바로 공개돼요.</p>
          ) : <p className="notice">✓ 지도에 바로 공개됐어요.</p>}
          {done.warning
            ? <p className="warning">⚠️ {done.warning} 금액을 다시 확인해 주세요. 마이페이지에서 수정할 수 있어요.</p>
            : <p className="muted">입력한 월세가 지역 시세 범위 안에 있어요.</p>}
          <div className="row-btns">
            <Link className="btn" to="/mypage" state={{ tab: 'mine' }}>내 매물 보기</Link>
            <button className="btn outline" onClick={() => { setDone(null); setValues(EMPTY); setImage(null); }}>하나 더 등록</button>
          </div>
        </div>
      </main>
    );
  }

  const err = (k) => errors[k] && <span className="field-error">{errors[k]}</span>;

  return (
    <main className="form-page">
      <form className="card wide listing-form" onSubmit={submit} noValidate>
        <h1>{isEdit ? '매물 수정' : '매물 등록'}</h1>
        <p className="muted">주소를 입력하면 지도 위치와 지역 시세가 자동으로 연결돼요.</p>
        {user?.verified
          ? <p className="notice"><BadgeIcon kind="user" /> 사용자 인증을 받아서 {isEdit ? '수정 내용이' : '매물이'} 심사 없이 바로 지도에 공개돼요.</p>
          : !user?.is_admin && (
            <p className="notice">
              ⏳ 인증 전에는 관리자 심사를 거쳐 공개돼요. 사용자 인증을 받거나 매물 등록 후 등기부등본으로 매물 인증을 받으면 심사 없이 바로 공개되고, 목록 위쪽에 인증 배지와 함께 보여요.{' '}
              <Link to="/mypage" state={{ tab: 'verify' }}>사용자 인증하기 →</Link>
            </p>
          )}

        <label>제목 *<input value={values.title} onChange={set('title')} maxLength={100} placeholder="예: 동의대 정문 앞 풀옵션 원룸" />{err('title')}</label>
        <label>주소 *<input value={values.address} onChange={set('address')} placeholder="예: 부산광역시 부산진구 엄광로 176" />{err('address')}</label>

        <div className="grid3">
          <label>보증금(만원) *<input type="number" min="0" inputMode="numeric" value={values.deposit} onChange={set('deposit')} />{err('deposit')}</label>
          <label>월세(만원) *<input type="number" min="0" inputMode="numeric" value={values.rent} onChange={set('rent')} />{err('rent')}</label>
          <label>면적(㎡) *<input type="number" min="0" step="0.1" inputMode="decimal" value={values.area} onChange={set('area')} />{err('area')}</label>
        </div>

        <label>방 유형 *
          <select value={values.room_type} onChange={set('room_type')}>
            {ROOM_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>{err('room_type')}
        </label>

        <label>설명<textarea rows={4} value={values.description} onChange={set('description')} placeholder="옵션, 관리비, 입주 가능일 등" /></label>

        <div className="field">
          <span className="field-label">사진 <small>(선택)</small></span>
          <label className={`file-drop${preview ? ' has' : ''}`}>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onImage} />
            {preview
              ? <img className="img-preview" src={preview} alt="선택한 사진 미리보기" />
              : <span className="file-drop-empty"><b>📷 사진 선택</b><span className="muted">jpg·png·webp, 5MB 이하</span></span>}
            {preview && <span className="file-drop-change">사진 바꾸기</span>}
          </label>
          {err('image')}
        </div>

        <label className="inline"><input type="checkbox" checked={values.contact_public} onChange={set('contact_public')} /> 연락처 공개에 동의합니다</label>

        {serverError && <p className="error">{serverError}</p>}
        <div className="row-btns">
          <button className="btn" disabled={saving}>{saving ? '저장 중…' : isEdit ? '수정하기' : '등록하기'}</button>
          <Link className="btn outline" to={isEdit ? '/mypage' : '/'}>취소</Link>
        </div>
      </form>
    </main>
  );
}

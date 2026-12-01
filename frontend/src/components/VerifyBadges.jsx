/**
 * 인증 배지 2단계
 *  - 🏠 매물 인증: 이 매물의 등기부등본 등을 관리자가 확인함
 *  - 👤 사용자 인증: 등록자가 한 번이라도 인증을 받은 사람
 * 심볼: public/badges/*.svg (작게 줄여도 선명한 SVG)
 */
export const BadgeIcon = ({ kind }) => (
  <img className="badge-icon" src={`/badges/${kind === 'listing' ? 'listing' : 'user'}-verified.svg`} alt="" aria-hidden="true" />
);
export const UserBadge = ({ small, text = '사용자 인증' }) => (
  <span className={`verified-badge${small ? ' small' : ''}`}><BadgeIcon kind="user" />{text}</span>
);
export const ListingBadge = ({ small, text = '매물 인증' }) => (
  <span className={`verified-badge listing${small ? ' small' : ''}`}><BadgeIcon kind="listing" />{text}</span>
);

export default function VerifyBadges({ listing, small = false, showNone = false }) {
  const cls = `verified-badge${small ? ' small' : ''}`;
  const lv = !!listing?.listing_verified;
  const ov = !!listing?.owner_verified;
  if (!lv && !ov) return showNone ? <span className="tag">미인증</span> : null;
  return (
    <span className="badges">
      {lv && <span className={`${cls} listing`} title="관리자가 이 매물의 등기부등본 등 소유 서류를 확인했어요"><BadgeIcon kind="listing" />매물 인증</span>}
      {ov && <span className={cls} title="관리자가 증빙 서류로 확인한 사용자예요"><BadgeIcon kind="user" />사용자 인증</span>}
    </span>
  );
}

/** 상세 화면에 배지 아래 한 줄 안내 */
export function verifyHint(listing) {
  if (listing?.listing_verified) return '이 매물의 소유 서류를 관리자가 확인했어요.';
  if (listing?.owner_verified) return '인증된 사용자가 올린 매물이에요 · 이 집의 등기부등본은 계약 전에 직접 확인하세요';
  return '미인증 집주인 · 계약 전 등기부등본을 꼭 확인하세요';
}

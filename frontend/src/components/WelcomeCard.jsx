/**
 * 첫 방문 환영 카드: 서비스 한 줄 소개 + 핵심 기능 3개 + 학교 바로 고르기.
 * 한 번 닫으면 이 브라우저에서는 다시 안 뜬다. (지도 위 '서비스 소개' 버튼으로 다시 열 수 있음)
 */
import { useEffect, useRef } from 'react';
import { BUSAN_CENTERS } from '../lib/busan.js';

const KEY = 'jachui_welcome_seen';
export const welcomeSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const markWelcomeSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 저장 불가면 이번만 */ } };

const FEATURES = [
  { icon: '📊', title: '실거래 시세 비교', text: '국토교통부 실거래가로 "이 방이 싼지 비싼지" 바로 보여줘요' },
  { icon: '/badges/listing-verified.svg', title: '인증 매물', text: '등기부등본을 확인한 매물과 인증된 집주인을 먼저 보여줘요' },
  { icon: '✨', title: 'AI 주거 코멘트', text: '주변 편의시설·교통을 분석해 방문 체크리스트까지 만들어요' },
];

export default function WelcomeCard({ onPick, onClose }) {
  const boxRef = useRef(null);
  useEffect(() => {
    boxRef.current?.focus();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const schools = BUSAN_CENTERS.filter((c) => c.kind === '대학교');
  return (
    <div className="welcome-backdrop" onClick={onClose}>
      <div className="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title" tabIndex={-1} ref={boxRef}
        onClick={(e) => e.stopPropagation()}>
        <button className="welcome-close" aria-label="닫기" onClick={onClose}>×</button>
        <img src="/logo-64.png" alt="" className="welcome-logo" />
        <h2 id="welcome-title">부산 대학가 자취방,<br />시세 보고 똑똑하게 고르세요</h2>
        <ul className="welcome-features">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <span className="welcome-icon">{f.icon.startsWith('/') ? <img src={f.icon} alt="" /> : f.icon}</span>
              <span><strong>{f.title}</strong><span className="muted">{f.text}</span></span>
            </li>
          ))}
        </ul>
        <p className="welcome-ask">어느 학교 근처를 찾으세요?</p>
        <div className="welcome-schools">
          {schools.map((c) => <button key={c.name} type="button" onClick={() => onPick(c)}>🎓 {c.short}</button>)}
        </div>
        <button type="button" className="welcome-skip" onClick={onClose}>그냥 둘러볼게요 (서면 중심)</button>
      </div>
    </div>
  );
}

/**
 * 부산 지역 중심지 바로가기 (대학교 + 주요 생활권)
 * 좌표는 바로가기용 기본값이고, 실제로 누르면 카카오 장소 검색 결과 좌표를 우선 사용한다.
 * lawd: 법정동 코드 앞 5자리 (구 단위, 시세 조회용)
 */
export const BUSAN_CENTERS = [
  { name: '서면역', short: '서면', lat: 35.1578, lng: 129.0597, gu: '부산진구', lawd: '26230', kind: '생활권' },
  { name: '부산대학교', short: '부산대', lat: 35.2332, lng: 129.0790, gu: '금정구', lawd: '26410', kind: '대학교' },
  { name: '부경대학교 대연캠퍼스', short: '부경대', lat: 35.1340, lng: 129.1030, gu: '남구', lawd: '26290', kind: '대학교' },
  { name: '경성대학교', short: '경성대', lat: 35.1378, lng: 129.0995, gu: '남구', lawd: '26290', kind: '대학교' },
  { name: '동아대학교 승학캠퍼스', short: '동아대', lat: 35.1166, lng: 128.9680, gu: '사하구', lawd: '26380', kind: '대학교' },
  { name: '동의대학교', short: '동의대', lat: 35.1446, lng: 129.0343, gu: '부산진구', lawd: '26230', kind: '대학교' },
  { name: '동서대학교', short: '동서대', lat: 35.1456, lng: 129.0080, gu: '사상구', lawd: '26530', kind: '대학교' },
  { name: '신라대학교', short: '신라대', lat: 35.1688, lng: 128.9965, gu: '사상구', lawd: '26530', kind: '대학교' },
  { name: '부산외국어대학교', short: '부산외대', lat: 35.2671, lng: 129.0890, gu: '금정구', lawd: '26410', kind: '대학교' },
  { name: '부산교육대학교', short: '부산교대', lat: 35.1960, lng: 129.0740, gu: '연제구', lawd: '26470', kind: '대학교' },
  { name: '한국해양대학교', short: '해양대', lat: 35.0760, lng: 129.0870, gu: '영도구', lawd: '26200', kind: '대학교' },
];

// 첫 화면 중심: .env 의 VITE_DEFAULT_LAT/LNG 가 있으면 그것, 없으면 서면역(부산 도심)
export const DEFAULT_CENTER = (() => {
  const lat = Number(import.meta.env.VITE_DEFAULT_LAT);
  const lng = Number(import.meta.env.VITE_DEFAULT_LNG);
  if (lat && lng) return { lat, lng, name: import.meta.env.VITE_DEFAULT_NAME || '지정한 중심지' };
  const s = BUSAN_CENTERS[0];
  return { lat: s.lat, lng: s.lng, name: s.name };
})();

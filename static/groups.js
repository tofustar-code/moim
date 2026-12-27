// 처음부터 있던 모임. 새 모임은 관리자 화면의 '모임 추가'로 만들고, 서버에 저장됩니다.
export const GROUPS = [
  { id: 'gosamo', name: '고사모', folder: '1. 고사모', fee: true },
  { id: 'sarang', name: '사랑나라', folder: '2. 사랑나라', fee: true },
  { id: 'eagle', name: '봉명독수리', folder: '3. 봉명독수리' },
  // 서버와 비밀번호가 따로 있는 모임은 주소만 연결합니다.
  { id: 'romantic', name: '낭만1번지 여행스케치', page: 'https://tofustar-code.github.io/romantic/', admin: 'https://tofustar-code.github.io/romantic/admin.html' },
  { id: 'young', name: '영앤부', folder: '5. 영앤부', ledger: true },
  { id: 'korean', name: '국어과', folder: '6. 국어과', fee: true },
  { id: 'flower', name: '꽃보다서여', folder: '7. 꽃보다서여', fee: true },
];
// 표지에서 고르는 모임 색
export const COLORS = [['', '기본 색'], ['#234b43', '초록'], ['#8c3a2e', '벽돌'], ['#1f3f73', '남색'], ['#3a4a5e', '청회색'], ['#5b3a66', '보라'], ['#6b4a2a', '갈색'], ['#17595f', '청록'], ['#ad2f5b', '진분홍']];
// 회원 화면의 영역. 관리자 화면에서 이름과 순서를 바꾸거나 숨길 수 있습니다.
export const SECTIONS = { schedule: '다음 모임', notices: '공지', links: '바로가기', photos: '모임 사진', records: '모임 기록', pages: '모임 안내' };

// 모임 목록. 여기 순서대로 관리자 화면에 나옵니다. 이름과 색은 회원 화면에도 쓰입니다.
export const GROUPS = [
  { id: 'gosamo', name: '고사모', folder: '1. 고사모' },
  { id: 'sarang', name: '사랑나라', folder: '2. 사랑나라' },
  { id: 'eagle', name: '봉명독수리', folder: '3. 봉명독수리' },
  // 서버와 비밀번호가 따로 있는 모임은 주소만 연결합니다.
  { id: 'romantic', name: '낭만1번지 여행스케치', page: 'https://tofustar-code.github.io/romantic/', admin: 'https://tofustar-code.github.io/romantic/admin.html' },
  { id: 'young', name: '영앤부', folder: '5. 영앤부' },
];
// 회원 화면의 영역. 관리자 화면에서 이름과 순서를 바꾸거나 숨길 수 있습니다.
export const SECTIONS = { schedule: '다음 모임', notices: '공지', links: '바로가기', photos: '모임 사진', records: '모임 기록', pages: '모임 안내' };

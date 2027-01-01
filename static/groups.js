// 처음부터 있던 모임. 새 모임은 관리자 화면의 '모임 추가'로 만들고, 서버에 저장됩니다.
// blank: 회비 장부가 없으면 관리자 화면의 회비를 처음 열 때 빈 장부를 저절로 만듭니다.
// menu: 처음 상단 메뉴. 관리자 화면의 '내용 편집 > 상단 메뉴'에서 바꾸면 그것이 먼저입니다. map, photos, records는 화면 안의 영역, band, cafe, fee, ledger, address는 연결, 이름과 주소를 적은 것은 버튼입니다.
// 메뉴에 없는 바로가기는 화면 맨 아래 '함께 쓰는 문서'에 모입니다.
export const GROUPS = [
  { id: 'gosamo', name: '고사모', folder: '1. 고사모', fee: true, menu: ['map', 'band', 'cafe', 'fee', 'address'] },
  { id: 'sarang', name: '사랑나라', folder: '2. 사랑나라', fee: true, menu: ['map', 'records', 'band', 'cafe', 'fee'] },
  { id: 'eagle', name: '봉명독수리', folder: '3. 봉명독수리', fee: true, blank: true, menu: ['map', 'photos', 'band', 'fee'] },
  { id: 'romantic', name: '낭만1번지', folder: '4. 낭만일번지', fee: true, blank: true, menu: ['map', 'band', 'fee', { name: '온돌방', url: 'https://tofustar-code.github.io/ondolbang/' }] },
  { id: 'young', name: '영앤부', folder: '5. 영앤부', ledger: true, menu: ['band', 'cafe', 'ledger'] },
  { id: 'korean', name: '국어과', folder: '6. 국어과', fee: true, menu: ['map', 'band', 'cafe', 'fee'] },
  { id: 'flower', name: '꽃보다서여', folder: '7. 꽃보다서여', fee: true, menu: ['map', 'photos', 'band', 'fee'] },
];
// 추가한 모임의 표지 무늬. page.css의 [data-art=…]와 이름이 같습니다.
export const ARTS = [['', '동그라미'], ['wave', '물결'], ['arc', '부채'], ['grid', '격자'], ['plain', '무늬 없음']];
// 표지에서 고르는 모임 색
export const COLORS = [['', '기본 색'], ['#234b43', '초록'], ['#8c3a2e', '벽돌'], ['#1f3f73', '남색'], ['#3a4a5e', '청회색'], ['#5b3a66', '보라'], ['#6b4a2a', '갈색'], ['#17595f', '청록'], ['#ad2f5b', '진분홍']];
// 회원 화면의 영역과 처음 순서. 관리자 화면에서 이름과 순서를 바꾸거나 숨길 수 있습니다.
export const SECTIONS = { schedule: '다음 모임', notices: '공지', links: '바로가기', map: '다녀온 곳', albums: '모임 앨범', photos: '모임 사진', records: '모임 기록', pages: '모임 안내' };

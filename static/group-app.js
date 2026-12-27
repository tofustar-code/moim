// 관리자 화면에서 추가한 모임은 화면 파일을 함께 쓰므로, 앱 정보(manifest)를 주소의 모임 번호에 맞춰 만듭니다.
(() => {
  'use strict';
  const g = (/^g[0-9a-f]{8}$/.exec(new URLSearchParams(location.search).get('g')) || [])[0];
  if (!g) return;
  let name = '';
  for (const s of ['localStorage', 'sessionStorage']) try { name ||= JSON.parse(window[s].getItem(`moim-${g}-home`))?.data?.cover?.title || ''; } catch { /* 아직 로그인하지 않았습니다 */ }
  const page = `./?g=${g}`, at = (path) => new URL(path, location.href.split(/[?#]/)[0]).href, icon = at('../static/icon.png');
  const info = { name: name || '회원 페이지', short_name: name || '회원 페이지', lang: 'ko', id: at(page), start_url: at(page), scope: at('./'), display: 'standalone', background_color: '#234b43', theme_color: '#234b43', icons: ['any', 'maskable'].map((purpose) => ({ src: icon, sizes: '512x512', type: 'image/png', purpose })) };
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = URL.createObjectURL(new Blob([JSON.stringify(info)], { type: 'application/manifest+json' }));
  document.head.append(link);
})();

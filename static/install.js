// 앱 설치 버튼. 바로 설치할 수 있는 브라우저에서는 설치 창을 열고, 아니면 기기에 맞는 방법을 알려 줍니다.
// 로그인 화면이 window.appInstall()로 버튼을 받아 '들어가기' 아래에 놓습니다. 낭만1번지도 같은 파일을 씁니다.
(() => {
  'use strict';
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const pad = android ? !/Mobile/.test(ua) : ios && !/iPhone|iPod/.test(ua), device = pad ? '태블릿' : '휴대폰';
  // 카카오톡이나 패들렛 앱처럼 다른 앱 안에서 연 화면은 설치할 수 없습니다
  const inside = /KAKAOTALK|Instagram|FBA[NV]|FB_IAB|NAVER\(inapp|\bLine\/|Padlet/i.test(ua) || (android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua));
  let ready = null, done = false;
  const buttons = new Set();
  const isApp = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
  const finish = () => { done = true; for (const b of buttons) { b.textContent = '앱을 설치했습니다'; b.disabled = true; } };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e; });
  addEventListener('appinstalled', finish);

  function steps() {
    if (inside) return ['다른 앱 안에서는 설치할 수 없습니다. 아래 주소를 복사하세요.', [ios ? '사파리를 엽니다.' : '크롬이나 삼성 인터넷을 엽니다.', '주소 칸에 붙여 넣고 들어갑니다.', '이 화면에서 앱 설치를 다시 누릅니다.']];
    if (ios) return [`${/iPhone|iPod/.test(ua) ? '아이폰' : '아이패드'}에서는 직접 추가합니다.`, ['화면의 공유 버튼(네모에서 화살표가 위로 나온 모양)을 누릅니다. 보이지 않으면 점 세 개(…)를 먼저 누릅니다.', '목록을 내려 홈 화면에 추가를 누릅니다.', '오른쪽 위의 추가를 누릅니다.', '홈 화면의 아이콘으로 들어와 한 번 더 로그인합니다.']];
    if (/SamsungBrowser/.test(ua)) return [`삼성 인터넷에서 ${device} 홈 화면에 추가합니다.`, ['아래쪽 메뉴(줄 세 개)를 누릅니다.', '현재 페이지 추가를 누릅니다.', '홈 화면을 고르고 추가를 누릅니다.']];
    if (android) return [`${device} 홈 화면에 추가합니다.`, ['브라우저 메뉴(점 세 개)를 누릅니다.', '홈 화면에 추가 또는 앱 설치를 누릅니다.', '설치나 추가를 누릅니다.']];
    if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return ['맥의 사파리에서는 Dock에 추가합니다.', ['위쪽 메뉴의 파일을 누릅니다.', 'Dock에 추가를 누릅니다.']];
    if (/Firefox/.test(ua)) return ['파이어폭스에서는 설치할 수 없습니다.', ['크롬이나 엣지로 이 주소를 엽니다.', '앱 설치를 다시 누릅니다.']];
    return ['컴퓨터에서는 브라우저 메뉴로 설치합니다.', ['주소 칸 오른쪽의 설치 아이콘을 누릅니다.', '보이지 않으면 메뉴(점 세 개)에서 앱이나 저장 및 공유를 열고 이 페이지를 앱으로 설치를 누릅니다.', '이미 설치했다면 바탕 화면이나 시작 메뉴에서 엽니다.']];
  }
  const make = (tag, css, ...kids) => { const n = document.createElement(tag); n.style.cssText = css; n.append(...kids); return n; };
  function guide() {
    const [title, list] = steps(), css = 'min-height:46px;margin:0;padding:8px 18px;border:1px solid #23262f;border-radius:10px;font:700 16px/1.3 inherit;font-family:inherit;cursor:pointer;';
    const d = make('dialog', 'box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;padding:24px;border:0;border-radius:20px;background:#fff;color:#1d2125;font:17px/1.6 "Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;text-align:left;word-break:keep-all;');
    const copy = make('button', `${css}background:#fff;color:#23262f;`, '주소 복사'), close = make('button', `${css}background:#23262f;color:#fff;`, '닫기'), url = location.href.split('#')[0];
    copy.type = close.type = 'button';
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = '복사했습니다'; } catch { prompt('아래 주소를 복사해 주세요.', url); }
    };
    close.onclick = () => d.close();
    d.setAttribute('aria-label', '앱 설치 방법');
    d.append(make('h2', 'margin:0 0 6px;font-size:22px;line-height:1.35;', '앱 설치 방법'), make('p', 'margin:0;', title), make('ol', 'margin:12px 0 20px;padding-left:24px;list-style:decimal;', ...list.map((t) => make('li', 'margin:6px 0;', t))),
      make('div', 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;', copy, close));
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.className = 'm-dialog';
    d.showModal();
  }
  // 이미 앱으로 열었으면 버튼을 만들지 않습니다
  window.appInstall = (className = '') => {
    if (isApp()) return null;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = '앱 설치';
    if (done) { b.textContent = '앱을 설치했습니다'; b.disabled = true; }
    b.onclick = async () => {
      if (!ready) return guide();
      const e = ready;
      ready = null; // 설치 창은 한 번만 열 수 있습니다
      try { await e.prompt(); if ((await e.userChoice).outcome === 'accepted') finish(); } catch { guide(); }
    };
    buttons.add(b);
    return b;
  };
})();

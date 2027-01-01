// 회원 페이지와 관리자 화면이 함께 쓰는 기능
import { SERVER } from './config.js?v=27';

// 조금 오래된 브라우저(2022년 이전)에는 없는 기능을 채웁니다.
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

// 화면 파일을 기기에 보관해 다시 들어올 때 빨리 엽니다(sw.js). 회원 정보와 글은 여기에 보관하지 않습니다.
export const FILES = 'moim-files', EDITION = (/\?v=(\w+)/.exec(import.meta.url) || ['', '번호 없음'])[1];
if (navigator.serviceWorker && window.isSecureContext) addEventListener('load', () => navigator.serviceWorker.register(new URL('../sw.js', import.meta.url).href, { updateViaCache: 'none' }).catch(() => {}));

export const $ = (sel, root = document) => root.querySelector(sel);

// 다른 사이트가 이 화면을 몰래 끼워 넣지 못하게 합니다.
if (window.top !== window) {
  let same = false;
  try { same = window.top.location.origin === location.origin; } catch { /* 다른 사이트 */ }
  if (!same) { document.documentElement.replaceChildren(); throw new Error('허용되지 않는 화면입니다.'); }
}

// 글자는 항상 텍스트로만 넣습니다.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const link = (u) => (/^https?:\/\//i.test(String(u)) ? esc(u) : '#'); // 웹 주소가 아니면 열지 않습니다

// 추가한 모임의 색과 무늬를 입힙니다. 회원 화면과 회비 화면이 함께 씁니다.
export function dress({ color = '', art = '' } = {}) {
  const root = document.documentElement;
  if (/^#[0-9a-f]{6}$/i.test(color)) root.style.setProperty('--main', color); else root.style.removeProperty('--main');
  if (root.dataset.group) return; // 전용 주소 모임의 무늬는 HTML에 적혀 있습니다
  if (/^[a-z]{1,10}$/.test(art)) root.dataset.art = art; else delete root.dataset.art;
}

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS/.test(ua) ? 'Mac' : '기타 기기';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '브라우저';
  return `${os} · ${app}`;
}

const READS = new Set(['home', 'photos', 'smalls', 'admin/state', 'admin/logs', 'admin/have', 'admin/content', 'admin/photos', 'admin/smalls', 'admin/versions', 'fee', 'admin/fee', 'admin/fee/versions', 'ledger', 'admin/ledger', 'band', 'bandpic', 'pack', 'admin/band', 'admin/photo', 'admin/tidy', 'admin/clean']); // pack과 뒤의 셋은 두 번 보내도 결과가 같습니다
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function ask(action, body = {}, keys = {}) {
  if (!SERVER) throw Object.assign(new Error('아직 준비 중입니다. 관리자가 서버 주소를 넣으면 들어올 수 있습니다.'), { status: 503 });
  const payload = JSON.stringify({ action, body: { ...body, ...(/login$/.test(action) ? { device: deviceName() } : {}) }, ...keys });
  // 구글 서버가 잠깐 바쁠 때를 대비해, 내용을 바꾸지 않는 요청만 다시 시도합니다.
  for (let left = READS.has(action) ? 2 : 0; ; left--) {
    let data;
    try {
      const res = await fetch(SERVER, { method: 'POST', body: payload, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(READS.has(action) ? 60000 : 330000) });
      data = await res.json();
    } catch {
      if (left > 0) { await wait(600 + Math.random() * 1200); continue; }
      throw Object.assign(new Error(READS.has(action) ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : '처리 결과를 확인하지 못했습니다. 화면을 새로 고쳐 확인해 주세요.'), { status: 0 });
    }
    if (data.error) throw Object.assign(new Error(data.error), { status: data.status });
    return data;
  }
}

let toastTimer;
export function toast(message, label, action) {
  $('.m-toast')?.remove();
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(el('div', { class: 'm-toast', role: 'status' }, message, label && el('button', { type: 'button', onclick: () => { $('.m-toast')?.remove(); action(); } }, label)));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.m-toast')?.remove(), label ? 9000 : 4000);
}
export function dialog(title, ...content) {
  const d = el('dialog', { class: 'm-dialog', 'aria-label': title }, el('h2', {}, title), ...content);
  d.addEventListener('close', () => { const t = $('.m-toast', d); if (t) document.body.append(t); d.remove(); });
  document.body.append(d);
  d.showModal();
  return d;
}

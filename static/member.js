// 회원 로그인과 사진 불러오기. 모임 내용과 사진은 로그인한 뒤에만 서버에서 받습니다.
import { $, ask, dialog, el, toast } from './common.js?v=27';
import { named } from './named.js?v=27';
import { normalize } from './model.js?v=27';
import { photoLoader } from './photos.js?v=27';

// 관리자 화면에서 추가한 모임은 group/?g=모임번호 주소를 씁니다.
const OWN = document.documentElement.dataset.group, GROUP = OWN || (/^g[0-9a-f]{8}$/.exec(new URLSearchParams(location.search).get('g')) || [''])[0], KEY = `moim-${GROUP}-token`, BOX = `moim-${GROUP}-pics`, HOME = `moim-${GROUP}-home`, FEE = `moim-${GROUP}-fee2`, LEDGER = `moim-${GROUP}-ledger`, BAND = `moim-${GROUP}-band`;
for (const s of ['localStorage', 'sessionStorage']) try { window[s].removeItem(`moim-${GROUP}-fee`); } catch { /* 장부 전체를 담아 두던 예전 보관함은 지웁니다 */ }
export const WHICH = OWN ? '' : `?g=${GROUP}`; // 추가한 모임은 화면을 옮겨 다닐 때 모임 번호를 달고 다닙니다
const token = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
export const known = () => Boolean(token()); // 로그인해 둔 기기
const kept = () => Boolean(localStorage.getItem(KEY)); // 자동 접속 기기에만 사진을 보관합니다
const api = (action, body) => ask(action, body, { token: token() });
function forget() {
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  for (const s of [sessionStorage, localStorage]) for (const k of [HOME, FEE, LEDGER, BAND]) s.removeItem(k);
  try { for (const b of [BOX, `moim-${GROUP}-photos`]) caches.delete(b).catch(() => {}); } catch { /* 지원하지 않는 브라우저 */ }
}
// 화면을 10분 넘게 두었다가 돌아오면 새 내용을 받습니다. 보던 자리는 브라우저가 기억합니다.
let left = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) left = Date.now();
  else if (left && Date.now() - left > 600000 && token() && !$('dialog[open]') && !$('.m-gate')) location.reload();
});
const leave = () => { forget(); location.reload(); return new Promise(() => {}); };

const pinField = (label, name, auto) => el('label', { class: 'm-field' }, el('span', {}, label), el('input', { name, type: 'password', inputmode: 'numeric', pattern: '\\d{6}', maxlength: 6, autocomplete: auto, required: true }));

// ---------- 로그인 ----------
function loginForm() {
  return new Promise((done) => {
    const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, '들어가기');
    const first = el('div', {},
      el('label', { class: 'm-field' }, el('span', {}, '성명'), el('input', { name: 'name', autocomplete: 'username', maxlength: 40, required: true })),
      pinField('PIN(숫자 6자리)', 'pin', 'current-password'),
      el('label', { class: 'm-check' }, el('input', { type: 'checkbox', name: 'remember' }), el('span', {}, '이 기기에서 자동 접속', el('small', {}, '함께 쓰는 기기에서는 선택하지 마세요.'))));
    let second = null;
    const form = el('form', {
      class: 'm-gate',
      onsubmit: async (e) => {
        e.preventDefault();
        const f = new FormData(form), remember = f.get('remember') === 'on', body = { group: GROUP, name: f.get('name'), pin: f.get('pin'), remember };
        error.hidden = true;
        button.disabled = true;
        button.textContent = '확인하는 중…';
        try {
          if (second) {
            if (f.get('newPin') !== f.get('again')) throw new Error('새 PIN이 서로 다릅니다.');
            body.newPin = f.get('newPin');
          }
          const res = await ask('login', body);
          if (res.needNewPin) {
            first.hidden = true;
            second = el('div', {}, el('p', {}, '앞으로 쓸 나만의 PIN을 정해 주세요. 생년월일이나 연속된 숫자는 쓸 수 없습니다.'), pinField('새 PIN(숫자 6자리)', 'newPin', 'new-password'), pinField('새 PIN 다시 입력', 'again', 'new-password'));
            first.after(second);
            $('input', second).focus();
          } else {
            forget();
            (remember ? localStorage : sessionStorage).setItem(KEY, res.token);
            form.remove();
            return done(res.home);
          }
        } catch (err) { error.textContent = err.message; error.hidden = false; }
        button.disabled = false;
        button.textContent = second ? '등록하고 들어가기' : '들어가기';
      },
    }, el('h1', {}, named(document.title)), el('p', {}, '회원만 볼 수 있는 페이지입니다.'), first, error, button, window.appInstall?.('m-install'));
    document.body.append(form);
    $('input', form).focus();
  });
}

// ---------- 내 계정 ----------
function setupAccount(name) {
  const button = $('#account');
  button.textContent = name;
  button.addEventListener('click', () => {
    const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), submit = el('button', { class: 'm-main' }, 'PIN 바꾸기');
    const fail = (err) => { error.textContent = err.message; error.hidden = false; };
    const form = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        error.hidden = true;
        submit.disabled = true;
        try {
          if (f.get('newPin') !== f.get('again')) throw new Error('새 PIN이 서로 다릅니다.');
          await api('pin', { pin: f.get('pin'), newPin: f.get('newPin') });
          d.close();
          toast('PIN을 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.');
        } catch (err) { fail(err); } finally { submit.disabled = false; }
      },
    },
    pinField('현재 PIN', 'pin', 'current-password'), pinField('새 PIN', 'newPin', 'new-password'), pinField('새 PIN 다시 입력', 'again', 'new-password'), error,
    el('div', { class: 'm-actions' },
      el('button', { type: 'button', onclick: async () => { try { await api('logout'); leave(); } catch (err) { fail(err); } } }, '이 기기에서 로그아웃'),
      el('button', { type: 'button', onclick: () => d.close() }, '닫기'), submit));
    const d = dialog(`${name} 님`, form);
  });
}

// ---------- 들어가기 ----------
const openBox = async () => { try { return kept() ? await caches.open(BOX) : null; } catch { return null; } };
let loader = photoLoader(api, openBox);
export const watchPhotos = (root) => loader.watch(root);
export const photoUrl = (kind, id) => loader.url(kind, id);
export const sendPack = async (body) => { const got = (await api('pack', body)).pack, home = stored(); if (home) { home.pack = got; store(home); } return got; };
export const sendRsvp = (event, answer) => api('rsvp', { event, answer });

// 자동 접속이 아니면 창을 닫을 때 사라지는 곳에 둡니다.
const shelf = () => (kept() ? localStorage : sessionStorage);
function store(home) { try { shelf().setItem(HOME, JSON.stringify(home)); } catch { /* 저장 공간이 부족해도 화면은 보입니다 */ } }
function stored() { try { return JSON.parse(shelf().getItem(HOME)); } catch { return null; } }

// draw(내용, 처음인지)를 부릅니다. 한 번 받은 내용이 있으면 그것을 먼저 보이고, 바뀐 것이 있으면 다시 그립니다.
export async function enter(draw) {
  if (!GROUP) { document.body.append(el('p', { class: 'm-wait' }, '주소가 올바르지 않습니다. 모임에서 받은 주소로 들어와 주세요.')); return; }
  const open = (home) => {
    document.body.classList.remove('locked');
    draw({ data: normalize(GROUP, home.data, home.images), me: home.me, rsvp: home.rsvp || [], fee: Boolean(home.fee), ledger: Boolean(home.ledger), people: home.people || null, preview, band: home.band ? bandSaved() : null, pack: home.pack || null });
  };
  const empty = () => document.body.append(el('p', { class: 'm-wait' }, '아직 올린 내용이 없습니다. 관리자에게 알려 주세요.'));
  const note = el('p', { class: 'm-wait', role: 'status' }, '불러오는 중입니다…');
  // 관리자 화면에서 연 미리보기
  const admin = location.hash === '#preview' && sessionStorage.getItem('moim-admin'), preview = Boolean(admin);
  if (admin) {
    const read = (action, body) => ask(`admin/${action}`, { ...body, group: GROUP }, { admin });
    loader = photoLoader(read);
    document.body.append(note);
    try {
      const home = await read('content');
      note.remove();
      $('#account').hidden = true;
      return home.data ? open({ ...home, me: { name: '관리자', id: '' } }) : empty();
    } catch (e) { note.textContent = e.message; return; }
  }
  const saved = token() ? stored() : null;
  let home;
  if (saved?.data) { setupAccount(saved.me.name); open(saved); }
  if (token()) {
    if (!saved?.data) document.body.append(note);
    try { home = await api('home', saved?.at ? { at: saved.at } : {}); note.remove(); } catch (e) {
      if (e.status === 401) return leave();
      if (saved?.data) toast('새 내용을 확인하지 못했습니다. 저장해 둔 내용을 보여 드립니다.');
      note.textContent = e.message;
      return;
    }
  } else home = await loginForm();
  if (home.same) {
    const changed = JSON.stringify(home.rsvp) !== JSON.stringify(saved.rsvp) || Boolean(home.fee) !== Boolean(saved.fee) || Boolean(home.ledger) !== Boolean(saved.ledger) || Boolean(home.band) !== Boolean(saved.band) || JSON.stringify(home.people) !== JSON.stringify(saved.people) || JSON.stringify(home.pack) !== JSON.stringify(saved.pack);
    home = { ...saved, rsvp: home.rsvp, me: home.me, fee: home.fee, ledger: home.ledger, band: home.band, people: home.people, pack: home.pack };
    store(home);
    if (changed) open(home);
    afterwards(home);
    return;
  }
  if (!saved?.data) setupAccount(home.me.name);
  if (!home.data) return empty();
  store(home);
  open(home);
  loader.dropOld(Object.values(home.images)).catch(() => {});
  afterwards(home);
}
// 화면을 다 보인 뒤 한가할 때, 이어서 열 화면과 사진을 기기에 미리 받아 둡니다.
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
function afterwards(home) {
  const line = navigator.connection, slow = line?.saveData || /2g|3g/.test(line?.effectiveType || '');
  idle(async () => {
    const v = new URL(import.meta.url).search, page = location.href.split(/[?#]/)[0].replace(/[^/]*$/, ''), at = (f) => new URL(`./${f}${v}`, import.meta.url).href;
    const next = home.fee ? [`${page}fee.html`, at('fee.css'), at('fee.js'), at('fee-model.js'), at('rates.js')] : home.ledger ? [`${page}gagyebu.html`, at('fee.css'), at('ledger.js')] : [];
    navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ warm: next })).catch(() => {});
    if (slow) return;
    if (home.ledger) api('ledger', { year: 0 }).then((got) => got.data && sessionStorage.setItem(LEDGER, JSON.stringify(got))).catch(() => {});
    // 회비를 처음 누를 때도 바로 열리도록 미리 받습니다. 그 뒤에는 회비 화면이 바뀐 것만 확인합니다
    if (home.fee && !shelf().getItem(FEE)) api('fee').then((got) => got.data && shelf().setItem(FEE, JSON.stringify(got))).catch(() => {});
    if (kept()) navigator.storage?.persist?.().catch(() => {}); // 기기의 저장 공간이 모자라도 보관한 것을 먼저 지우지 않게 합니다
    if (kept()) loader.warm([...new Set(Object.values(home.images || {}))].slice(0, 300)).catch(() => {});
  });
}
// ---------- 밴드 사진 ----------
// 사진 주소만 기기에 적어 두고 먼저 보입니다. 30분이 지났으면 새로 확인합니다.
function bandSaved() { try { return JSON.parse(shelf().getItem(BAND)) || { photos: [] }; } catch { return { photos: [] }; } }
export async function bandNew() {
  const old = bandSaved();
  if (old.at && Date.now() - old.at < 1800000) return null;
  try {
    const got = await api('band');
    if (!Array.isArray(got.photos)) return null;
    try { shelf().setItem(BAND, JSON.stringify({ at: Date.now(), photos: got.photos })); } catch { /* 저장 공간이 부족해도 화면은 보입니다 */ }
    return JSON.stringify(got.photos) === JSON.stringify(old.photos) ? null : got;
  } catch { return null; } // 밴드에 연결되지 않으면 지난번 사진을 그대로 둡니다
}
export const bandPic = async (k) => (await api('bandpic', { k })).data;

// ---------- 회비 ----------
// 회비 화면(fee.html)이 씁니다. 관리자 화면에서 열면 관리자로, 그 밖에는 회원으로 들어갑니다.
export async function enterFee(draw) {
  if (!GROUP) { document.body.append(el('p', { class: 'm-wait' }, '주소가 올바르지 않습니다. 모임 화면에서 다시 들어와 주세요.')); return; }
  const key = () => sessionStorage.getItem('moim-admin') || '', admin = location.hash === '#admin' && Boolean(key());
  const io = {
    admin,
    read: (at) => (admin ? ask('admin/fee', { group: GROUP }, { admin: key() }) : api('fee', at ? { at } : {})),
    peek: (name) => (admin ? ask('admin/fee', { group: GROUP, view: 'member', name }, { admin: key() }) : api('fee', { view: 'member', name })), // 회원에게 보이는 그대로
    save: (body) => (admin ? ask('admin/fee/save', { ...body, group: GROUP }, { admin: key() }) : api('fee/save', body)),
    keep: (fee) => { if (!admin) try { shelf().setItem(FEE, JSON.stringify(fee)); } catch { /* 저장 공간이 부족해도 화면은 보입니다 */ } },
    // 고치는 사이에 로그인이 풀리면 고친 것을 둔 채 다시 로그인합니다.
    login: async () => {
      if (admin) return adminAgain();
      document.body.classList.add('locked');
      const home = await loginForm();
      store(home);
      document.body.classList.remove('locked');
    },
  };
  const note = el('p', { class: 'm-wait', role: 'status' }, '불러오는 중입니다…');
  if (!admin && !token()) store(await loginForm());
  let saved = null;
  try { saved = admin ? null : JSON.parse(shelf().getItem(FEE)); } catch { /* 새로 받습니다 */ }
  const open = (fee) => { document.body.classList.remove('locked'); draw(fee, io); };
  if (admin) $('#account').hidden = true;
  else if (saved || stored()) setupAccount((saved || stored()).me.name);
  if (saved?.data) open(saved); else document.body.append(note);
  try {
    let fee = await io.read(saved?.at);
    note.remove();
    if (fee.same) { fee = { ...saved, can: fee.can, me: fee.me, look: fee.look }; if (Boolean(fee.can) !== Boolean(saved.can) || JSON.stringify(fee.look) !== JSON.stringify(saved.look)) open(fee); io.keep(fee); return; }
    if (!admin && !saved && !$('#account').textContent) setupAccount(fee.me.name);
    if (!fee.data) { document.body.classList.add('locked'); $('.m-wait')?.remove(); document.body.append(el('p', { class: 'm-wait' }, '아직 회비 자료가 없습니다. 관리자에게 알려 주세요.', el('br'), el('a', { href: `./${WHICH}` }, '모임 화면으로'))); return; }
    io.keep(fee);
    open(fee);
  } catch (e) {
    if (e.status === 401 && !admin) return leave();
    if (saved?.data) toast('새 내용을 확인하지 못했습니다. 저장해 둔 내용을 보여 드립니다.');
    note.textContent = e.status === 404 ? '회비 기능을 준비하고 있습니다. 관리자가 서버를 새 버전으로 배포하면 열립니다.' : e.message;
  }
}
// ---------- 가계부 ----------
// 가계부 화면(gagyebu.html)이 씁니다. 금액은 창을 닫으면 사라지는 곳에만 잠시 두고, 먼저 보인 뒤 새로 받습니다.
export async function enterLedger(draw) {
  const key = () => sessionStorage.getItem('moim-admin') || '', admin = location.hash === '#admin' && Boolean(key());
  const read = (year) => (admin ? ask('admin/ledger', { group: GROUP, year }, { admin: key() }) : api('ledger', { year }));
  const note = el('p', { class: 'm-wait', role: 'status' }, '불러오는 중입니다…');
  if (admin) $('#account').hidden = true;
  else if (!token()) { const home = await loginForm(); store(home); setupAccount(home.me.name); } else if (stored()) setupAccount(stored().me.name);
  const show = (got) => { document.body.classList.remove('locked'); draw(got.data, async (year) => { try { return (await read(year)).data; } catch (e) { if (e.status === 401 && !admin) return leave(); throw e; } }); };
  let saved = null;
  try { saved = admin ? null : JSON.parse(sessionStorage.getItem(LEDGER)); } catch { /* 새로 받습니다 */ }
  if (saved?.data && token()) show(saved); else { saved = null; document.body.append(note); }
  try {
    const got = await read(0);
    if (!admin) try { if (got.data) sessionStorage.setItem(LEDGER, JSON.stringify(got)); else sessionStorage.removeItem(LEDGER); } catch { /* 저장하지 못해도 됩니다 */ }
    const same = saved && JSON.stringify({ ...saved.data, at: 0 }) === JSON.stringify({ ...got.data, at: 0 });
    if (same) return;
    if (!got.data) { $('main').replaceChildren(); document.body.classList.add('locked'); document.body.append(note); }
    if (!got.data) throw new Error('아직 가계부를 연결하지 않았습니다. 모임 관리의 가계부에서 연결해 주세요.');
    if (!admin && !$('#account').textContent) setupAccount(got.me.name);
    note.remove();
    show(got);
  } catch (e) {
    if (e.status === 401 && !admin) return leave();
    if (saved && !note.isConnected) return toast('새 금액을 확인하지 못했습니다. 조금 전에 받은 금액을 보여 드립니다.');
    note.replaceChildren(e.message, el('br'), el('a', { href: './' }, '모임 화면으로'));
  }
}
function adminAgain() {
  return new Promise((done, stop) => {
    const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), input = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const d = dialog('다시 로그인', el('p', {}, '시간이 지나 로그아웃되었습니다. 고친 내용은 그대로 있습니다.'), el('form', { onsubmit: async (e) => {
      e.preventDefault();
      error.hidden = true;
      try { sessionStorage.setItem('moim-admin', (await ask('admin/login', { password: input.value })).admin); done(); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; }
    } }, el('label', { class: 'm-field' }, el('span', {}, '관리자 비밀번호'), input), error, el('div', { class: 'm-actions' }, el('button', { class: 'm-main' }, '로그인하고 저장'))));
    d.addEventListener('close', () => stop(new Error('아직 저장하지 않았습니다.')));
    input.focus();
  });
}

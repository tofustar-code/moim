// 회원 로그인과 사진 불러오기. 모임 내용과 사진은 로그인한 뒤에만 서버에서 받습니다.
import { $, ask, dialog, el, toast } from './common.js';

const GROUP = document.documentElement.dataset.group, KEY = `moim-${GROUP}-token`, BOX = `moim-${GROUP}-photos`;
const token = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
const kept = () => Boolean(localStorage.getItem(KEY)); // 자동 접속 기기에만 사진을 보관합니다
const api = (action, body) => ask(action, body, { token: token() });
function forget() {
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  try { caches.delete(BOX).catch(() => {}); } catch { /* 지원하지 않는 브라우저 */ }
}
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
    }, el('h1', {}, document.title), el('p', {}, '회원만 볼 수 있는 페이지입니다.'), first, error, button);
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
let images = {};
export async function enter() {
  let home;
  if (token()) {
    const note = el('p', { class: 'm-wait', role: 'status' }, '불러오는 중입니다…');
    document.body.append(note);
    try { home = await api('home'); note.remove(); } catch (e) {
      if (e.status === 401) return leave();
      note.textContent = e.message;
      throw e;
    }
  } else home = await loginForm();
  setupAccount(home.me.name);
  if (!home.data) {
    document.body.append(el('p', { class: 'm-wait' }, '아직 올린 자료가 없습니다. 관리자에게 알려 주세요.'));
    return new Promise(() => {});
  }
  images = home.images;
  dropOld(Object.values(images));
  document.body.classList.remove('locked');
  return home.data;
}

// ---------- 사진 ----------
const got = new Map();
const openBox = async () => { try { return kept() ? await caches.open(BOX) : null; } catch { return null; } };
const boxKey = (kind, id) => new URL(`${kind}/${id}`, location.href).href;
async function dropOld(ids) { // 내린 사진은 기기에서도 지웁니다
  const box = await openBox(), keep = new Set(ids.flatMap((id) => [boxKey('photos', id), boxKey('smalls', id)]));
  for (const r of (await box?.keys()) || []) if (!keep.has(r.url)) box.delete(r);
}
// 거의 동시에 필요한 사진을 묶어 받고, 한 번에 세 묶음까지만 보냅니다.
function queue(kind, size) {
  const waiting = [];
  let running = 0, timer = 0;
  const pump = () => {
    timer = 0;
    while (running < 3 && waiting.length) {
      const jobs = waiting.splice(0, size);
      running++;
      api(kind, { ids: jobs.map((j) => j.id) }).then(({ photos }) => jobs.forEach((j) => (photos[j.id] ? j.done(photos[j.id]) : j.fail(new Error('사진 없음')))), (e) => jobs.forEach((j) => j.fail(e)))
        .finally(() => { running--; pump(); });
    }
  };
  return (id) => new Promise((done, fail) => { waiting.push({ id, done, fail }); timer ||= setTimeout(pump, 30); });
}
const from = { photos: queue('photos', 4), smalls: queue('smalls', 20) };
function photo(kind, id) {
  const key = `${kind}/${id}`;
  if (!got.has(key)) got.set(key, (async () => {
    const box = await openBox(), saved = await box?.match(boxKey(kind, id));
    if (saved) return saved.text();
    const data = await from[kind](id);
    box?.put(boxKey(kind, id), new Response(data)).catch(() => {});
    return data;
  })().catch((e) => { got.delete(key); throw e; }));
  return got.get(key);
}
async function load(img) {
  const id = images[img.dataset.photo], show = async (kind) => { try { img.src = await photo(kind, id); } catch { /* 사진 자리는 비워 둡니다 */ } };
  if (!id) return;
  await show('smalls');
  if ('full' in img.dataset) await show('photos'); // 크게 보이는 사진은 원본으로 바꿉니다
}
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); load(e.target); }
}, { rootMargin: '400px' });
export const watchPhotos = () => document.querySelectorAll('img[data-photo]').forEach((img) => seen.observe(img));

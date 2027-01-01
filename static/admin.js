// 모임 관리: 첫 화면, 회원, 백업. 게시물 편집은 editor.js에 있습니다.
import { $, EDITION, FILES, ask, dialog, el, toast } from './common.js?v=27';
import { ARTS, COLORS, GROUPS } from './groups.js?v=27';
import { normalize, partName } from './model.js?v=27';
import { pool } from './upload.js?v=27';
import { photoLoader } from './photos.js?v=27';
import { contentTab, load } from './editor.js?v=27';
import { backupTab, saveBackup } from './backup.js?v=27';
import { blank } from './fee-model.js?v=27';
import { qrSvg } from './qr.js?v=27';
import { feeTab } from './admin-fee.js?v=27';
import { ledgerTab } from './admin-ledger.js?v=27';
import { almanacTab } from './almanac.js?v=27';

const KEY = 'moim-admin', TABS = [['content', '내용 편집'], ['members', '회원'], ['almanac', '연감'], ['backup', '백업과 복원']];
let state = null, turn = 0;
export const api = async (action, body) => {
  try { return await ask(`admin/${action}`, body, { admin: sessionStorage.getItem(KEY) || '' }); } catch (e) {
    if (e.status === 401 && state && $('dialog[open]') && await relogin()) return api(action, body); // 쓰던 창을 그대로 두고 다시 로그인한 뒤 이어서 보냅니다
    if (e.status === 401) { sessionStorage.removeItem(KEY); show(false); }
    if (e.status === 404 && e.message === '찾을 수 없습니다.') e.message = '구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 새 버전으로 배포해 주세요.';
    throw e;
  }
};
let asking = null;
function relogin() {
  return asking ??= new Promise((done) => {
    const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, '로그인하고 이어서 저장');
    const input = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const d = dialog('다시 로그인', el('p', {}, '시간이 지나 로그아웃되었습니다. 쓰던 내용은 그대로 있습니다.'), el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        button.disabled = true;
        error.hidden = true;
        try { sessionStorage.setItem(KEY, (await ask('admin/login', { password: input.value })).admin); done(true); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; button.disabled = false; }
      },
    }, el('label', { class: 'm-field' }, el('span', {}, '관리자 비밀번호'), input), error, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '그만두기'), button)));
    d.addEventListener('close', () => { asking = null; done(false); });
    input.focus();
  });
}
export const pictures = photoLoader(api);
// 새로 고침할 때 먼저 보일 첫 화면 내용. 창을 닫거나 로그아웃하면 사라집니다.
const SAVED = 'moim-admin-state';
export const setState = (s) => { if (s) { state = s; try { sessionStorage.setItem(SAVED, JSON.stringify(s)); } catch { /* 저장하지 못해도 됩니다 */ } } };
export const savedAt = (g) => state?.groups.find((x) => x.id === g.id)?.at;
export const when = (ms) => new Date(ms).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
// 올리는 중에 화면을 닫거나 옮기지 않게 합니다.
let busy = 0;
export async function working(fn) { busy++; try { return await fn(); } finally { busy--; } }
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

function show(on) { $('#login').hidden = on; $('#app').hidden = !on; if (!on) { state = null; sessionStorage.removeItem(SAVED); document.querySelectorAll('dialog').forEach((d) => d.remove()); } }

// ---------- 주소에 따라 화면 바꾸기: #gosamo/content ----------
let here = location.hash;
addEventListener('hashchange', () => {
  if (busy) { if (location.hash !== here) { toast('저장하는 중입니다. 끝난 뒤에 옮겨 주세요.'); location.hash = here; } return; }
  here = location.hash;
  route();
  scrollTo(0, 0);
});
// 처음부터 있던 모임 뒤에 관리자 화면에서 추가한 모임을 붙입니다.
// 순서를 정해 두었으면 그대로 놓고, 그 뒤에 생긴 모임은 맨 뒤에 둡니다.
const known = () => {
  const place = (g) => (state.order || []).indexOf(g.id) + 1 || 99;
  return [...GROUPS, ...state.groups.filter((s) => s.added).map((s) => ({ id: s.id, name: s.name, added: true, fee: Boolean(s.fee), blank: true }))].sort((a, b) => place(a) - place(b));
};
const infoOf = (g) => state.groups.find((x) => x.id === g.id);
const pageOf = (g) => (g.added ? `group/?g=${g.id}` : `${g.id}/`);
export const feeUrl = (g) => (g.added ? `group/fee.html?g=${g.id}#admin` : `${g.id}/fee.html#admin`);
export async function route() {
  if (!state) return;
  const [id, tab = 'content'] = location.hash.slice(1).split('/'), g = known().find((x) => x.id === id), my = ++turn;
  if (!g) { document.title = '모임 관리'; return home(); }
  document.title = `${g.name} | 모임 관리`;
  const body = el('div', { class: 'tab' }, el('p', { class: 'hint' }, '불러오는 중입니다…'));
  $('#view').replaceChildren(
    el('div', { class: 'title' }, el('h1', {}, g.name), el('button', { type: 'button', onclick: () => window.open(`${pageOf(g)}#preview`) }, '회원 화면 미리보기')),
    el('nav', { class: 'tabs', 'aria-label': `${g.name} 관리` }, [TABS[0], ...(g.fee ? [['fee', '회비']] : []), ...(g.ledger ? [['ledger', '가계부']] : []), ...TABS.slice(1)].map(([t, name]) => el('a', { href: `#${g.id}/${t}`, 'aria-current': t === tab && 'page' }, name))), body);
  const info = state.groups.find((x) => x.id === g.id);
  if (!info) return body.replaceChildren(oldServer());
  try {
    const parts = await (tab === 'members' ? membersTab(g, info) : tab === 'fee' && g.fee ? feeTab(g, info) : tab === 'ledger' && g.ledger ? ledgerTab(g, info, state.version >= 7, setState) : tab === 'backup' ? backupTab(g) : tab === 'almanac' ? almanacTab(g) : contentTab(g, info.users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name })), new URL(pageOf(g), location.href).href));
    if (my === turn) body.replaceChildren(...[parts].flat());
  } catch (e) { if (my === turn) body.replaceChildren(el('p', { class: 'm-error', role: 'alert' }, e.message)); }
}
const oldServer = () => el('p', { class: 'warn' }, '구글 서버 코드가 예전 것입니다. Apps Script에 새 Code.gs를 붙여 넣고 배포 > 배포 관리 > 연필 > 새 버전으로 배포해 주세요.');

// ---------- 첫 화면 ----------
function home() {
  const go = (href, label, props = {}) => el('a', { class: 'btn', href, ...props }, label);
  const now = state.version >= 7;
  $('#view').replaceChildren(el('div', { class: 'title' }, el('h1', {}, '모임 고르기'), el('div', { class: 'row' }, now && el('button', { type: 'button', onclick: orderForm }, '순서 바꾸기'), el('button', { type: 'button', onclick: screenForm }, '앨범과 화면 한꺼번에'), now && el('button', { type: 'button', onclick: backupAll }, '모든 모임 백업'), state.version >= 12 && el('button', { type: 'button', onclick: bandForm }, '밴드 사진'), state.version >= 9 && el('button', { type: 'button', class: 'main', onclick: newGroup }, '모임 추가'))), ...(state.version >= 12 ? [] : [oldServer()]), state.move ? movePanel() : '', finder(), todo(), el('ul', { class: 'groups' }, known().map((g) => {
    const s = infoOf(g) || { users: [] };
    return el('li', {}, el('h2', {}, g.name),
      el('p', {}, s.at ? `회원 ${s.users.length}명, 사진 ${s.photos}장` : '아직 올린 내용이 없습니다. 백업과 복원에서 폴더를 가져오거나 바로 만들어 보세요.', s.at && el('br'), s.at && `${when(s.at)}에 고침`),
      el('div', { class: 'row' }, go(`#${g.id}/content`, '내용 편집', { class: 'btn main' }), g.fee && go(`#${g.id}/fee`, '회비'), g.ledger && go(`#${g.id}/ledger`, '가계부'), go(`#${g.id}/members`, '회원'), go(`#${g.id}/backup`, '백업'), el('button', { type: 'button', 'aria-label': `${g.name} 회원 페이지 주소 복사`, onclick: () => copyLink(g) }, '주소 복사'),
        g.added && el('button', { type: 'button', onclick: () => groupForm(g) }, '모임 설정'), g.added && !s.users.length && el('button', { type: 'button', class: 'danger', onclick: () => dropGroup(g) }, '모임 삭제')));
  })), ...[]);
}
const addressOf = (g) => new URL(pageOf(g), location.href.split('#')[0]).href;
async function copyLink(g) {
  try { await navigator.clipboard.writeText(addressOf(g)); toast(`${g.name} 회원 페이지 주소를 복사했습니다.`); } catch { prompt('아래 주소를 복사해 주세요.', addressOf(g)); }
}
// 시트에 들어 있던 예전 사진을 구글 드라이브로 나누어 옮깁니다. 멈췄다가 다시 눌러도 이어집니다.
function movePanel() {
  const say = el('p', { role: 'status', class: 'hint' }), button = el('button', { type: 'button', class: 'main', onclick: async () => {
    button.disabled = true;
    try {
      await working(async () => {
        for (let r = { left: 1 }, last = Infinity, stuck = 0; r.left;) {
          say.textContent = last < Infinity ? `옮기는 중입니다. 남은 묶음과 사진 ${last}개` : '옮기는 중입니다. 이 창을 닫지 마세요.';
          r = await api('tidy');
          stuck = r.left < last ? 0 : stuck + 1;
          if (stuck > 2) throw new Error('사진이 더 옮겨지지 않습니다. 잠시 뒤에 다시 눌러 주세요.');
          last = r.left;
          setState(r.state);
        }
      });
      toast('사진을 모두 옮겼습니다.');
      route();
    } catch (err) { say.textContent = `${err.message} 옮긴 사진은 그대로 있고, 다시 누르면 이어서 옮깁니다.`; button.disabled = false; }
  } }, '사진 옮기기');
  return el('section', { class: 'panel' }, el('h2', {}, '사진 보관 자리 옮기기'), el('p', {}, '구글 시트에 있는 사진을 내 구글 드라이브의 비공개 폴더로 옮깁니다. 한 번만 하면 되고, 옮기는 동안에도 회원 화면은 그대로 열립니다.'), button, say);
}
// 모임과 회원을 이름으로 찾습니다. 모임이 많아져도 여기서 바로 갑니다.
function finder() {
  const people = known().flatMap((g) => (infoOf(g)?.users || []).map((u) => ({ g, u }))), out = el('ul', { class: 'items found', hidden: true }), flat = (s) => s.normalize('NFC').replace(/\s+/g, '');
  const input = el('input', { type: 'search', autocomplete: 'off', placeholder: '모임이나 회원 이름', oninput: () => {
    const word = flat(input.value), hit = word ? people.filter((p) => flat(p.u.name).includes(word)) : [], groups = word ? known().filter((g) => flat(g.name).includes(word)) : [];
    out.hidden = !word;
    out.replaceChildren(...groups.map((g) => el('li', {}, el('div', { class: 'what' }, el('b', {}, g.name), el('small', {}, '모임')), el('a', { class: 'btn', href: `#${g.id}/content` }, '내용 편집'))), ...(hit.length ? hit.slice(0, 30).map(({ g, u }) => el('li', {}, el('div', { class: 'what' }, el('b', {}, u.name), el('small', {}, [g.name, statusOf(u)].join(', '))), el('a', { class: 'btn', href: `#${g.id}/members` }, '회원 관리'))) : groups.length ? [] : [el('li', {}, '찾는 모임이나 회원이 없습니다.')]));
  } });
  return el('section', { class: 'panel find' }, el('label', { class: 'm-field' }, el('span', {}, '모임, 회원 찾기'), input), out);
}
const statusOf = (u) => [!u.active ? '중지됨' : u.expired ? '임시 PIN 기간 지남' : u.waiting ? '첫 로그인 전' : '사용 중', u.locked && '잠김'].filter(Boolean).join(', ');
// 손이 가야 하는 일만 모읍니다. 없으면 나오지 않습니다.
const BACKUP_DAYS = 30;
function todo() {
  const list = known().flatMap((g) => {
    const s = infoOf(g);
    if (!s) return [];
    const count = (fn) => s.users.filter((u) => u.active && fn(u)).length, locked = count((u) => u.locked), expired = count((u) => u.expired), wait = count((u) => u.waiting && !u.expired), days = Math.floor((Date.now() - s.backup) / 864e5);
    return [
      locked && ['members', `PIN을 여러 번 틀려 잠긴 회원 ${locked}명`],
      expired && ['members', `임시 PIN 기간이 지난 회원 ${expired}명. PIN을 새로 발급해 주세요.`],
      wait && ['members', `아직 처음 로그인하지 않은 회원 ${wait}명`],
      g.fee && s.feeAt > 0 && !s.managers && s.users.length > 0 && ['fee', '회비를 적을 총무를 정하지 않았습니다.'],
      state.version >= 6 && s.at && (!s.backup || days >= BACKUP_DAYS) && ['backup', s.backup ? `백업한 지 ${days}일 지났습니다.` : '백업을 받은 기록이 없습니다.'],
    ].filter(Boolean).map(([tab, text]) => el('li', {}, el('div', { class: 'what' }, el('b', {}, g.name), el('small', {}, text)), el('a', { class: 'btn', href: `#${g.id}/${tab}`, 'aria-label': `${g.name} ${TAB_NAMES[tab]} 열기` }, '열기')));
  });
  return list.length ? el('details', { class: 'panel todo', open: list.length <= 5 }, el('summary', {}, `챙길 일 ${list.length}가지`), el('ul', { class: 'items' }, list)) : '';
}
const TAB_NAMES = { members: '회원', fee: '회비', backup: '백업' };
// 모든 모임의 앨범과 영역을 한 화면에서 보이거나 숨깁니다. 바꾼 모임만 저장합니다.
const SCREENS = ['albums', 'photos', 'map', 'schedule', 'notices', 'records', 'pages'];
async function screenForm(e) {
  const open = e.target, label = open.textContent, groups = known().filter(infoOf), got = new Map();
  if (!groups.length) return toast('모임이 없습니다.');
  open.disabled = true;
  try { await pool(groups, async (g) => { got.set(g.id, await load(g)); open.textContent = `불러오는 중 ${got.size} / ${groups.length}`; }); } catch (err) { toast(err.message); return; } finally { open.disabled = false; open.textContent = label; }
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), save = el('button', { type: 'button', class: 'm-main', disabled: true }, '저장'), boxes = [];
  const isOn = (data, k) => (k === 'band' ? data.opt.band !== false : !data.sections.find((s) => s.id === k).hidden);
  const changed = () => boxes.filter((b) => b.input.checked !== isOn(got.get(b.g.id).data, b.k));
  const mark = () => { const n = new Set(changed().map((b) => b.g.id)).size; save.disabled = !n; save.textContent = n ? `${n}개 모임 저장` : '저장'; };
  const rows = groups.map((g) => {
    const data = got.get(g.id).data;
    return el('fieldset', { class: 'm-band m-screens' }, el('legend', {}, g.name), [...SCREENS, 'band'].map((k) => {
      const name = k === 'band' ? '밴드 사진' : partName(g.id, data, k), input = el('input', { type: 'checkbox', checked: isOn(data, k), onchange: mark });
      boxes.push({ g, k, input });
      return el('label', { class: 'm-check' }, input, el('span', {}, name));
    }));
  });
  const all = (on) => el('button', { type: 'button', onclick: () => { boxes.forEach((b) => { if (b.k === 'albums') b.input.checked = on; }); mark(); } }, on ? '모든 모임 앨범 보이기' : '모든 모임 앨범 숨기기');
  save.onclick = async () => {
    const list = changed(), ids = [...new Set(list.map((b) => b.g.id))], bad = [];
    save.disabled = true;
    error.hidden = true;
    await working(async () => {
      for (const [i, id] of ids.entries()) {
        save.textContent = `저장하는 중 ${i + 1} / ${ids.length}`;
        const old = got.get(id), data = structuredClone(old.data);
        data.cover.title ||= groups.find((g) => g.id === id).name; // 아직 내용이 없던 모임
        for (const b of list) if (b.g.id === id) { if (b.k === 'band') data.opt.band = b.input.checked; else { const s = data.sections.find((x) => x.id === b.k); if (b.input.checked) delete s.hidden; else s.hidden = true; } }
        try { const r = await api('publish', { group: id, data, base: old.at, what: '앨범과 화면 한꺼번에' }); got.set(id, { ...old, data, at: r.at }); setState(r.state); } catch (err) { bad.push(`${groups.find((g) => g.id === id).name}: ${err.message}`); if (err.status === 401) break; }
      }
    });
    if (!d.isConnected) return;
    if (bad.length) { error.textContent = bad.join(' '); error.hidden = false; mark(); return; }
    d.close();
    route();
    toast(`${ids.length}개 모임의 화면을 바꿨습니다.`);
  };
  const leave = () => { if (!busy && (!changed().length || confirm('저장하지 않은 내용이 사라집니다. 닫을까요?'))) d.close(); };
  const d = dialog('앨범과 화면 한꺼번에', el('p', {}, '체크한 것만 회원의 메인 화면에 보입니다. 숨겨도 내용은 지워지지 않습니다. 내용이 없는 영역은 체크해도 나오지 않습니다.'), el('div', { class: 'row screens-all' }, all(true), all(false)), ...rows, error, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: leave }, '닫기'), save));
  d.classList.add('big');
  d.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
}
// 모임마다 밴드를 골라 두면, 밴드에 올린 글의 사진이 회원 화면에 저절로 나옵니다.
async function bandForm(e) {
  const open = e.target;
  open.disabled = true;
  let info;
  try { info = await api('band'); } catch (err) { toast(err.message); return; } finally { open.disabled = false; }
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), box = el('div', {}), close = () => d.close();
  if (!info.ready) {
    const d2 = dialog('밴드 사진 가져오기', el('p', {}, '아직 밴드 접속 토큰을 넣지 않았습니다. 아래 순서로 한 번만 준비합니다.'),
      el('ol', {}, ['밴드 개발자 센터(developers.band.us)에 밴드 계정으로 로그인해 서비스를 등록합니다.', '등록한 서비스 화면에서 내 밴드 계정을 연결하고 접속 토큰(Access Token)을 복사합니다.', '모임 서버의 Apps Script에서 프로젝트 설정 > 스크립트 속성에 BAND_TOKEN이라는 이름으로 붙여 넣습니다.', '이 창을 다시 열어 모임마다 밴드를 고릅니다.'].map((t) => el('li', {}, t))),
      el('p', {}, '토큰은 비밀번호와 같습니다. 이 화면이나 GitHub에는 적지 마세요.'), el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d2.close() }, '닫기')));
    return;
  }
  const row = (g) => {
    const now = info.links[g.id], plain = (t) => String(t).normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''), same = !now && info.bands.find((b) => plain(b.name) === plain(g.name)), pick = el('select', {}, el('option', { value: '' }, '가져오지 않음'), info.bands.map((b) => el('option', { value: b.key, selected: (now || same)?.key === b.key }, b.name))), from = el('input', { type: 'date', value: now?.from || '' });
    const say = el('small', { role: 'status' }, now ? `지금: ${now.name}` : same ? '이름이 같은 밴드를 골라 두었습니다. 저장을 눌러야 연결됩니다.' : ''), button = el('button', { type: 'button', onclick: async () => {
      button.disabled = true; error.hidden = true;
      try { const r = await working(() => api('band/link', { group: g.id, key: pick.value, from: from.value })); info.links = r.links; say.textContent = pick.value ? `연결했습니다. 사진 ${r.count}장이 보입니다.` : '가져오지 않습니다.'; } catch (err) { error.textContent = `${g.name}: ${err.message}`; error.hidden = false; }
      button.disabled = false;
    } }, '저장');
    return el('fieldset', { class: 'm-band' }, el('legend', {}, g.name), el('label', { class: 'm-field' }, el('span', {}, '밴드'), pick), el('label', { class: 'm-field' }, el('span', {}, '이 날짜부터(비우면 최근 사진 모두)'), from), button, say);
  };
  box.append(...known().map(row));
  const d = dialog('밴드 사진 가져오기', el('p', {}, '고른 밴드의 글에 올린 사진을 최근 것부터 90장까지 보여 줍니다. 글의 첫 줄에 지명이 있으면 다녀온 곳 지도에도 도장이 찍힙니다. 밴드에서 지운 사진은 여기에서도 사라집니다. 새 사진은 길어도 한 시간 안에 나옵니다.'), error, box, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: close }, '닫기')));
}
function orderForm() {
  const list = known(), box = el('ul', { class: 'items order' }), error = el('p', { class: 'm-error', role: 'alert', hidden: true }), save = el('button', { type: 'button', class: 'm-main' }, '저장');
  const draw = (focus) => {
    box.replaceChildren(...list.map((g, i) => {
      const move = (to, label, off) => el('button', { type: 'button', disabled: off, 'aria-label': `${g.name} ${label}`, 'data-move': `${g.id}/${label}`, onclick: () => { list.splice(i, 1); list.splice(to, 0, g); draw(`${g.id}/${label}`); } }, { 위로: '↑', 아래로: '↓' }[label] || label);
      return el('li', {}, el('div', { class: 'what' }, el('b', {}, `${i + 1}. ${g.name}`)), el('div', { class: 'row' }, move(0, '맨 위로', i === 0), move(i - 1, '위로', i === 0), move(i + 1, '아래로', i === list.length - 1)));
    }));
    if (!focus) return;
    const b = box.querySelector(`[data-move="${focus}"]`);
    (b.disabled ? b.parentNode.querySelector('button:enabled') : b)?.focus(); // 글쇠로 옮길 때 누르던 자리를 잃지 않습니다
  };
  draw();
  save.onclick = async () => {
    save.disabled = true;
    error.hidden = true;
    try { setState((await working(() => api('order', { ids: list.map((g) => g.id) }))).state); d.close(); route(); toast('모임 순서를 바꿨습니다.'); } catch (err) { error.textContent = err.message; error.hidden = false; save.disabled = false; }
  };
  const d = dialog('모임 순서 바꾸기', box, error, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '취소'), save));
}
// 모임마다 백업 파일을 하나씩 차례로 내려받습니다.
async function backupAll(e) {
  const list = known().filter((g) => infoOf(g)?.at), button = e.target, bad = [];
  if (!list.length) return toast('아직 백업할 내용이 없습니다.');
  if (!confirm(`${list.length}개 모임의 백업 파일을 차례로 내려받을까요? 여러 파일을 받아도 되는지 물으면 허용해 주세요. 이름과 사진, 회비가 들어 있으니 GitHub에 올리지 마세요.`)) return;
  document.querySelectorAll('#view button').forEach((b) => { b.disabled = true; });
  try {
    await working(async () => {
      for (const [i, g] of list.entries()) {
        button.textContent = `백업 ${i + 1} / ${list.length}`;
        try { if ((await saveBackup(g, (await load(g)).data, () => {})).lost) bad.push(g.name); } catch (err) { if (err.status === 401) throw err; bad.push(g.name); }
      }
    });
    toast(bad.length ? `${bad.join(', ')} 백업에서 빠진 것이 있습니다. 그 모임의 백업에서 다시 받아 주세요.` : `${list.length}개 모임의 백업을 받았습니다.`);
  } catch (err) { toast(err.message); }
  route();
}
// 새 모임을 한 번에 만듭니다: 모임 → 표지와 바로가기 → 회원 → 빈 회비 장부. 화면 파일은 group 폴더를 함께 씁니다.
function newGroup() {
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, '만들기');
  const line = (label, node, hint) => el('label', { class: 'm-field' }, el('span', {}, label), node, hint && el('small', {}, hint)), choose = (name, list) => el('select', { name }, list.map(([v, t]) => el('option', { value: v }, t)));
  const names = () => form.names.value.split('\n').map((v) => v.trim()).filter(Boolean);
  const form = el('form', { onsubmit: async (e) => {
    e.preventDefault();
    error.hidden = true;
    const list = names(), flat = list.map((v) => v.replace(/\s+/g, '')), url = form.band.value.trim(), fee = form.fee.checked, title = form.title_.value.trim();
    const stop = (text) => { error.textContent = text; error.hidden = false; };
    if (new Set(flat).size !== flat.length) return stop('회원 이름을 두 번 적었습니다. 같은 이름은 홍길동A처럼 구분해 주세요.');
    if (list.some((v) => !/[가-힣A-Za-z]/.test(v) || v.length > 30)) return stop('회원 이름은 한 줄에 한 명씩, 30자까지 적어 주세요.');
    if (list.length > 100) return stop('회원은 한 번에 100명까지 등록할 수 있습니다.');
    if (url && !/^https?:\/\/\S+$/i.test(url)) return stop('밴드 주소는 https://로 시작해야 합니다.');
    button.disabled = true;
    let g = null, issued = [];
    const say = (t) => { button.textContent = t; };
    try {
      await working(async () => {
        const like = known().find((x) => x.id === form.like.value);
        say('구성을 준비하는 중…');
        // 글과 사진은 가져오지 않고 짜임만 따릅니다. 앨범은 이 창에서 고른 대로 합니다
        const base = like ? (await load(like)).data : normalize('', { v: 2 }), sections = base.sections.map((s) => { const { hidden, ...rest } = s; return (s.id === 'albums' ? !form.album.checked : hidden) ? { ...rest, hidden: true } : rest; });
        say('모임을 만드는 중…');
        const made = await api('group', { name: title, fee });
        setState(made.state);
        g = known().find((x) => x.id === made.id);
        setState((await api('publish', { group: g.id, base: 0, what: '새 모임', data: { v: 2, tidy: 1, cover: { title, text: form.text.value.trim(), color: form.color.value, art: form.art.value }, links: url ? [{ id: 'l1', name: '밴드', note: '', url }] : [], sections, opt: base.opt } })).state);
        if (list.length) { say('회원을 등록하는 중…'); const r = await api('add', { group: g.id, names: list }); issued = r.issued; setState(r.state); }
        if (fee && list.length) { say('회비 장부를 만드는 중…'); await api('fee/save', { group: g.id, data: blank(issued.map((p) => p.name)), base: 0, keep: true, what: '빈 장부로 시작' }); setState(await api('state')); }
      });
      toast(`${title} 모임을 만들었습니다.`);
    } catch (err) {
      if (!g) { stop(err.message); button.disabled = false; say('만들기'); return; }
      toast(`모임은 만들었지만 일부를 마치지 못했습니다. 이 화면에서 이어서 해 주세요. (${err.message})`);
    }
    d.close();
    if (!sessionStorage.getItem(KEY)) return;
    location.hash = `${g.id}/${list.length && !issued.length ? 'members' : 'content'}`;
    if (issued.length) pins(g, issued);
  } },
  line('모임 이름', el('input', { name: 'title_', maxlength: 30, required: true, autocomplete: 'off' })),
  line('소개 글(선택)', el('input', { name: 'text', maxlength: 200, autocomplete: 'off' })),
  line('밴드 주소(선택)', el('input', { name: 'band', maxlength: 1000, inputmode: 'url', placeholder: 'https://', autocomplete: 'off' })),
  el('div', { class: 'pair' }, line('모임 색', choose('color', COLORS)), line('표지 무늬', choose('art', ARTS))),
  line('영역 이름과 순서', choose('like', [['', '기본 구성'], ...known().filter((g) => infoOf(g)?.at).map((g) => [g.id, `${g.name}처럼`])]), '글, 사진, 회원은 가져오지 않습니다.'),
  el('label', { class: 'm-check' }, el('input', { type: 'checkbox', name: 'fee', checked: true }), el('span', {}, '회비 쓰기', el('small', {}, '바로가기에 회비가 나오고 빈 장부로 시작합니다. 나중에 바꿀 수 있습니다.'))),
  el('label', { class: 'm-check' }, el('input', { type: 'checkbox', name: 'album', checked: true }), el('span', {}, '메인 화면에 앨범 보이기', el('small', {}, '나중에 내용 편집 > 앨범에서 언제든 바꿀 수 있습니다.'))),
  line('회원(선택)', el('textarea', { name: 'names', rows: 4 }), '한 줄에 한 명씩 적으면 등록하고 임시 PIN을 보여 드립니다. 나중에 등록해도 됩니다.'), error,
  el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '취소'), button));
  const d = dialog('모임 추가', form);
  d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
}
function groupForm(g) {
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, '저장'), name = el('input', { name: 'name', maxlength: 30, required: true, autocomplete: 'off' }), fee = el('input', { type: 'checkbox', checked: g.fee });
  name.value = g.name;
  const d = dialog('모임 설정', el('form', { onsubmit: async (e) => {
    e.preventDefault();
    error.hidden = true;
    button.disabled = true;
    try { setState((await working(() => api('group', { id: g.id, name: name.value, fee: fee.checked }))).state); d.close(); route(); toast('바꿨습니다.'); } catch (err) { error.textContent = err.message; error.hidden = false; }
    button.disabled = false;
  } }, el('label', { class: 'm-field' }, el('span', {}, '모임 이름'), name, el('small', {}, '회원 화면의 큰 제목은 내용 편집 > 표지에서 바꿉니다.')),
  el('label', { class: 'm-check' }, fee, el('span', {}, '회비 쓰기', el('small', {}, '끄면 회원 화면에서 회비가 사라집니다. 적어 둔 장부는 지우지 않습니다.'))), error,
  el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '취소'), button)));
}
async function dropGroup(g) {
  if (!confirm(`${g.name} 모임과 올린 내용을 모두 삭제할까요? 되돌릴 수 없으니 필요하면 먼저 백업을 내려받아 주세요.`)) return;
  try { setState((await working(() => api('group', { id: g.id, action: 'delete' }))).state); route(); toast('삭제했습니다.'); } catch (err) { toast(err.message); }
}

// ---------- 회원 ----------
function membersTab(g, info) {
  const redo = (s) => { setState(s); route(); };
  const form = el('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault();
    const button = $('button', form);
    button.disabled = true;
    try { const r = await working(() => api('add', { group: g.id, names: form.names.value.split('\n') })); redo(r.state); pins(g, r.issued); } catch (err) { toast(err.message); button.disabled = false; }
  } }, el('h2', {}, '회원 등록'), el('label', { class: 'm-field' }, el('span', {}, '성명을 한 줄에 한 명씩 적어 주세요.'), el('textarea', { name: 'names', rows: 3, required: true })), el('button', { class: 'main' }, '등록하고 임시 PIN 받기'));
  // 여러 회원을 골라 한꺼번에 처리합니다. 거르거나 찾아도 이미 고른 회원은 그대로 남습니다.
  const long = (u) => u.active && !u.waiting && Date.now() - u.lastLogin > 180 * 864e5;
  const KINDS = [['', '모든 회원', () => true], ['on', '사용 중', (u) => u.active && !u.waiting], ['wait', '첫 로그인 전', (u) => u.active && u.waiting && !u.expired], ['late', '임시 PIN 기간 지남', (u) => u.active && u.expired], ['lock', '잠김', (u) => u.locked], ['long', '6개월 넘게 안 들어옴', long], ['off', '중지됨', (u) => !u.active]].filter(([v, , test]) => !v || info.users.some(test));
  const boxes = new Map(info.users.map((u) => [u.id, el('input', { type: 'checkbox', 'aria-label': `${u.name} 고르기`, onchange: () => count() })])), lines = new Map();
  const chosen = () => info.users.filter((u) => boxes.get(u.id).checked), seen = () => info.users.filter((u) => !lines.get(u.id).hidden);
  const kind = el('select', { 'aria-label': '상태', onchange: () => sift() }, KINDS.map(([v, t, test]) => el('option', { value: v }, `${t} ${info.users.filter(test).length}`))), word = el('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', autocomplete: 'off', oninput: () => sift() });
  const sift = () => { const test = KINDS.find(([v]) => v === kind.value)[2], w = word.value.replace(/\s/g, ''); info.users.forEach((u) => { lines.get(u.id).hidden = !test(u) || !u.name.replace(/\s/g, '').includes(w); }); count(); };
  const all = el('button', { type: 'button', onclick: () => { const list = seen(), full = list.every((u) => boxes.get(u.id).checked); list.forEach((u) => { boxes.get(u.id).checked = !full; }); count(); } });
  const WORK = [
    ['PIN 재발급', (u) => u.active, (list) => reissue(g, list)],
    ['이름 고치기', () => state.version >= 10, (list) => renameForm(g, list)],
    ['잠금 해제', (u) => u.locked, (list) => together(g, list, 'unlock', '잠금 해제')],
    ['기기 로그아웃', (u) => u.devices > 0, (list) => together(g, list, 'logout', '기기 로그아웃', '자동 접속이 풀리고 다시 로그인해야 합니다.')],
    ['중지', (u) => u.active, (list) => together(g, list, 'suspend', '중지', '회원 화면에 들어올 수 없습니다. 언제든 다시 사용으로 되돌릴 수 있습니다.')],
    ['다시 사용', (u) => !u.active, (list) => together(g, list, 'activate', '다시 사용')],
    ['삭제', () => true, (list) => together(g, list, 'delete', '삭제', '되돌릴 수 없습니다. 잠시 막으려면 중지를 쓰세요. 회비 장부에 적힌 내역은 그대로 남습니다.', true)],
  ];
  const acts = el('div', { class: 'row' }), picked = el('b'), bulk = el('div', { class: 'picked', hidden: true }, picked, acts, el('button', { type: 'button', class: 'plain', onclick: () => { boxes.forEach((b) => { b.checked = false; }); count(); } }, '고른 것 풀기'));
  const count = () => {
    const list = chosen(), now = seen(), away = list.filter((u) => !now.includes(u)).length;
    bulk.hidden = !list.length;
    picked.textContent = `${list.length}명 고름${away ? ` (안 보이는 ${away}명 포함)` : ''}`;
    acts.replaceChildren(...WORK.map(([label, can, run]) => { const ok = list.filter(can); return ok.length ? el('button', { type: 'button', class: label === '삭제' ? 'danger' : '', onclick: () => run(ok) }, ok.length < list.length ? `${label} ${ok.length}명` : label) : ''; }));
    all.textContent = now.length && now.every((u) => boxes.get(u.id).checked) ? '모두 풀기' : '모두 고르기';
  };
  const bar = info.users.length ? el('div', { class: 'bulk' }, el('p', { class: 'hint' }, '회원을 고르면 여러 명을 한꺼번에 처리할 수 있습니다.'), el('div', { class: 'row' }, all, KINDS.length > 2 && kind, info.users.length > 8 && word, el('button', { type: 'button', onclick: () => saveList(g, info.users) }, '명단 저장(엑셀)')), bulk) : '';
  const list = el('ul', { class: 'items' }, info.users.map((u) => {
    const text = [statusOf(u), u.lastLogin && `마지막 로그인 ${when(u.lastLogin)}`, u.devices && `접속 기기 ${u.devices}대`];
    const line = el('li', {}, el('label', { class: 'what choose' }, boxes.get(u.id), el('span', {}, el('b', {}, u.name), el('small', {}, text.filter(Boolean).join(', ')))),
      el('div', { class: 'row' }, u.locked && el('button', { type: 'button', onclick: () => together(g, [u], 'unlock', '잠금 해제') }, '잠금 해제'), u.active ? el('button', { type: 'button', onclick: () => reissue(g, [u]) }, 'PIN 재발급') : el('button', { type: 'button', onclick: () => together(g, [u], 'activate', '다시 사용') }, '다시 사용')));
    lines.set(u.id, line);
    return line;
  }));
  count();
  return [form, el('section', { class: 'panel' }, el('h2', {}, `회원 ${info.users.length}명`), bar, info.users.length ? list : el('p', { class: 'hint' }, '등록한 회원이 없습니다.'))];
}
// 묻는 창. word가 있으면 그 낱말을 적어야 누를 수 있습니다.
function sure(title, text, label, word) {
  return new Promise((done) => {
    const go = el('button', { class: 'm-main', disabled: Boolean(word) }, label), input = word && el('input', { autocomplete: 'off', oninput: () => { go.disabled = input.value.trim() !== word; } });
    let ok = false;
    const d = dialog(title, el('form', { onsubmit: (e) => { e.preventDefault(); ok = true; d.close(); } }, el('p', {}, text), word ? el('label', { class: 'm-field' }, el('span', {}, `계속하려면 '${word}'라고 적어 주세요`), input) : '', el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '취소'), go)));
    d.addEventListener('close', () => done(ok));
  });
}
// 서버가 새 판이면 20명씩 한 번에, 예전 판이면 한 명씩 보냅니다. 도중에 끊겨도 끝난 것은 돌려줍니다.
async function send(title, users, action, more = {}) {
  const say = el('p', { role: 'status' }), wait = dialog(title, say, el('p', { class: 'hint' }, '끝날 때까지 이 화면을 닫지 마세요.')), keep = (e) => e.preventDefault(), size = state.version >= 10 ? 20 : 1, issued = [], bad = [];
  let why = '', done = 0;
  wait.addEventListener('cancel', keep);
  addEventListener('beforeunload', keep);
  try {
    for (let i = 0; i < users.length; i += size) {
      const part = users.slice(i, i + size);
      say.textContent = `${users.length}명 가운데 ${Math.min(i + size, users.length)}명째 처리하는 중입니다.`;
      try { const r = await working(() => (size > 1 ? api('users', { ids: part.map((u) => u.id), action, ...more }) : api('user', { id: part[0].id, action }))); setState(r.state); issued.push(...r.issued); done += part.length; } catch (err) {
        why = err.message;
        bad.push(...part.map((u) => u.name));
        if (err.status === 401 || err.status === 0) { bad.push(...users.slice(i + size).map((u) => u.name)); break; }
      }
    }
    if (bad.length && sessionStorage.getItem(KEY)) try { setState(await api('state')); } catch { /* 다음에 다시 받습니다 */ }
  } finally { removeEventListener('beforeunload', keep); wait.close(); }
  if (sessionStorage.getItem(KEY)) route();
  return { issued, bad, done, why };
}
async function together(g, users, action, label, text = '', strict = false) {
  const names = users.slice(0, 8).map((u) => u.name).join(', ') + (users.length > 8 ? ` 외 ${users.length - 8}명` : '');
  if (!await sure(`${users.length}명 ${label}`, `${names}. ${text}`, label, strict ? '삭제' : '')) return;
  const r = await send(label, users, action);
  if (!r.bad.length) return toast(`${r.done}명을 처리했습니다.`);
  const d = dialog(label, el('p', {}, `${r.done}명을 처리했습니다. ${r.why}`), el('p', { class: 'warn' }, `처리하지 못했거나 결과를 받지 못한 회원: ${r.bad.join(', ')}. 목록에서 확인해 주세요.`), el('div', { class: 'm-actions' }, el('button', { type: 'button', class: 'm-main', onclick: () => d.close() }, '확인')));
}
async function reissue(g, users) {
  const using = users.filter((u) => !u.waiting && !u.expired).length;
  if (!await sure(`${users.length}명 PIN 재발급`, `${users.map((u) => u.name).join(', ')}.${using ? ` 지금 사용 중인 ${using}명은 쓰던 PIN과 자동 접속이 해제됩니다.` : ''}`, '재발급')) return;
  const { issued, bad, why } = await send('PIN 재발급', users, 'reset');
  if (issued.length) pins(g, issued, bad); else toast(`PIN을 발급하지 못했습니다. ${why}`);
}
// 여러 명의 이름을 한 번에 고칩니다. 엑셀에서 복사한 이름을 첫 칸에 붙여 넣으면 아래로 채웁니다.
function renameForm(g, users) {
  const inputs = users.map((u) => { const i = el('input', { maxlength: 30, required: true, autocomplete: 'off', 'aria-label': `${u.name}의 새 이름` }); i.value = u.name; return i; });
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), save = el('button', { class: 'm-main', disabled: true }, '저장');
  const changed = () => users.filter((u, i) => inputs[i].value.trim() !== u.name), mark = () => { const n = changed().length; save.disabled = !n; save.textContent = n ? `${n}명 저장` : '저장'; };
  const form = el('form', { oninput: mark, onpaste: (e) => {
    const text = e.clipboardData.getData('text').replace(/\r/g, '').replace(/\n$/, ''), at = inputs.indexOf(e.target);
    if (at < 0 || !text.includes('\n')) return;
    e.preventDefault();
    text.split('\n').forEach((v, i) => { if (inputs[at + i]) inputs[at + i].value = v.split('\t')[0].trim(); });
    mark();
  }, onsubmit: async (e) => {
    e.preventDefault();
    const list = changed();
    save.disabled = true;
    error.hidden = true;
    try { const r = await working(() => api('users', { ids: list.map((u) => u.id), action: 'rename', names: Object.fromEntries(list.map((u) => [u.id, inputs[users.indexOf(u)].value])) })); setState(r.state); d.close(); route(); toast(`${list.length}명의 이름을 고쳤습니다.`); } catch (err) { error.textContent = err.message; error.hidden = false; save.disabled = false; }
  } }, el('p', { class: 'hint' }, '회원은 새 이름으로 로그인합니다. PIN은 그대로이고, 회비 장부의 같은 이름도 함께 바뀝니다.'), el('table', { class: 'pins' }, users.map((u, i) => el('tr', {}, el('td', {}, u.name), el('td', { class: 'edit' }, inputs[i])))), error, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '취소'), save));
  const d = dialog('이름 고치기', form);
}
// 엑셀에서 수식으로 바뀌지 않게 앞에 작은따옴표를 붙입니다.
function saveList(g, users) {
  const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; }, day = new Date().toLocaleDateString('sv-SE');
  const rows = [['성명', '상태', '마지막 로그인', '접속 기기'], ...users.map((u) => [u.name, statusOf(u), u.lastLogin ? when(u.lastLogin) : '', u.devices])];
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `${g.name} 회원 ${day}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('명단을 내려받았습니다. 이름이 들어 있으니 GitHub에 올리지 마세요.');
}
const lastDay = () => new Date(Date.now() + 13 * 864e5).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }); // 임시 PIN은 발급한 때부터 14일이라 하루 여유를 둡니다
const guide = (g, p) => `[${g.name}] 회원 페이지 안내\n${addressOf(g)}\n성명: ${p.name}\n임시 PIN: ${p.pin}\n${lastDay()}까지 처음 로그인하면서 나만의 PIN을 정해 주세요.`;
function pins(g, list, bad = []) {
  const copy = (label, text) => el('button', { type: 'button', onclick: async (e) => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = '복사했습니다'; setTimeout(() => { e.target.textContent = label; }, 2000); } catch { prompt('아래 글을 복사해 주세요.', text); }
  } }, label);
  const open = `[${g.name}] 회원 페이지 안내\n${addressOf(g)}\n성명과 임시 PIN으로 들어온 뒤 나만의 PIN을 정해 주세요. 임시 PIN은 한 분씩 따로 보내 드립니다. ${lastDay()}까지 처음 로그인해 주세요.`;
  const d = dialog(`임시 PIN ${list.length}명`, el('p', {}, '이 창을 닫으면 다시 볼 수 없습니다. PIN이 든 글은 회원 본인에게만 보내 주세요.'),
    bad.length ? el('p', { class: 'warn' }, `발급하지 못했거나 결과를 받지 못한 회원: ${bad.join(', ')}. 이 회원만 골라 다시 발급해 주세요.`) : '',
    el('div', { class: 'row bulk-out' }, el('button', { type: 'button', onclick: () => printGuide(g, list) }, '가입 안내 출력'), copy('전체 안내 글 복사', list.map((p) => guide(g, p)).join('\n\n----------\n\n')), copy('단체방 글 복사(PIN 없음)', open)),
    el('table', { class: 'pins' }, list.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'num' }, p.pin), el('td', {}, copy('안내 글 복사', guide(g, p)))))),
    el('div', { class: 'm-actions' }, el('button', { type: 'button', class: 'm-main', onclick: () => { if (confirm('임시 PIN을 모두 전했나요? 닫으면 다시 볼 수 없습니다.')) d.close(); } }, '닫기')));
  d.classList.add('big');
  d.addEventListener('cancel', (e) => e.preventDefault());
  d.addEventListener('close', () => $('.guide-print')?.remove());
}
// A4 한 장에 네 명씩 찍어 잘라서 나누어 줍니다.
function printGuide(g, list) {
  $('.guide-print')?.remove();
  document.body.append(el('div', { class: 'guide-print' }, list.map((p) => {
    const code = el('div', { class: 'qr' });
    code.innerHTML = qrSvg(addressOf(g));
    return el('section', {}, el('h2', {}, `${g.name} 회원 페이지`), el('div', { class: 'g-top' }, el('dl', {}, el('dt', {}, '성명'), el('dd', {}, p.name), el('dt', {}, '임시 PIN'), el('dd', { class: 'num' }, p.pin)), code),
      el('ol', {}, el('li', {}, '휴대폰 카메라로 QR코드를 비추거나 아래 주소로 들어갑니다.'), el('li', {}, '성명과 임시 PIN을 넣고 들어갑니다.'), el('li', {}, '나만의 PIN 숫자 6자리를 정합니다.')),
      el('p', { class: 'addr' }, addressOf(g)), el('p', {}, `${lastDay()}까지 처음 로그인해 주세요. PIN은 다른 사람에게 알려 주지 마세요.`));
  })));
  print();
}

// ---------- 사이트 점검 ----------
$('#check').addEventListener('click', async () => {
  const list = el('ul', { class: 'items' }), line = (title, text, ok) => list.append(el('li', {}, el('div', { class: 'what' }, el('b', {}, title), el('small', {}, text)), el('span', { class: ok ? 'ok' : 'bad' }, ok ? '정상' : '확인')));
  const fresh = el('button', { type: 'button', onclick: async () => { try { await caches.delete(FILES); } catch { /* 지원하지 않는 브라우저 */ } location.reload(); } }, '화면 파일 새로 받기');
  const d = dialog('사이트 점검', list, el('p', { class: 'hint' }, '새 파일을 올린 뒤에도 예전 화면이 나오면 화면 파일을 새로 받으세요. 로그인과 저장한 내용은 그대로입니다.'), el('div', { class: 'm-actions' }, fresh, el('button', { type: 'button', class: 'm-main', onclick: () => d.close() }, '닫기')));
  const from = Date.now();
  try { setState(await api('state')); const s = (Date.now() - from) / 1000; line('구글 서버', `${s.toFixed(1)}초 만에 답했습니다.${s > 10 ? ' 구글이 잠시 바쁜 것일 수 있으니 조금 뒤 다시 확인해 주세요.' : ''}`, s <= 10); } catch (err) { if (d.isConnected) line('구글 서버', err.message, false); return; }
  line('서버 코드', state.version >= 11 ? `${state.version}판` : `${state.version}판입니다. 새 Code.gs를 배포하면 일괄 관리가 빨라지고 총무도 답하지 않은 회원을 볼 수 있습니다.`, state.version >= 11);
  let n = 0;
  try { n = (await (await caches.open(FILES)).keys()).length; } catch { /* 지원하지 않는 브라우저 */ }
  line('화면 파일', `${EDITION}판. 이 기기에 ${n}개를 보관하고 있습니다.`, true);
  const bare = known().filter((g) => !infoOf(g)?.at).map((g) => g.name), old = known().filter((g) => infoOf(g)?.at && !(Date.now() - infoOf(g).backup < BACKUP_DAYS * 864e5)).map((g) => g.name);
  line('모임 내용', bare.length ? `아직 내용이 없는 모임: ${bare.join(', ')}` : '모든 모임에 내용이 있습니다.', !bare.length);
  line('백업', old.length ? `${BACKUP_DAYS}일 안에 백업하지 않은 모임: ${old.join(', ')}` : '모든 모임을 백업했습니다.', !old.length);
});

// ---------- 접속 기록, 로그인 ----------
$('#logs').addEventListener('click', async () => {
  try {
    const { logs } = await api('logs');
    const d = dialog('접속 기록', el('div', { class: 'logs' }, el('table', { class: 'pins' }, logs.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', {}, l.kind), el('td', {}, [l.who, l.detail].filter(Boolean).join(', ')))))), el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '닫기')));
    d.classList.add('big');
  } catch (err) { toast(err.message); }
});
$('#logout').addEventListener('click', async () => { try { await api('logout'); } catch { /* 이미 끊긴 상태 */ } sessionStorage.removeItem(KEY); show(false); });
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, error = $('.m-error', form), button = $('button', form);
  error.hidden = true;
  button.disabled = true;
  button.textContent = '확인하는 중…';
  try {
    const r = await ask('admin/login', { password: form.password.value });
    sessionStorage.setItem(KEY, r.admin);
    form.reset();
    setState(r.state);
    show(true);
    route();
    tidyUp();
  } catch (err) { error.textContent = err.message; error.hidden = false; } finally { button.disabled = false; button.textContent = '로그인'; }
});
// 하루 한 번 쓰지 않는 사진을 정리합니다. 기다리지 않습니다.
const tidyUp = () => { if (state?.version >= 8) api('clean').catch(() => {}); };
if (sessionStorage.getItem(KEY)) {
  try { state = JSON.parse(sessionStorage.getItem(SAVED)); } catch { /* 새로 받습니다 */ }
  const before = state && JSON.stringify(state);
  if (state) { show(true); route(); }
  api('state').then((s) => {
    const now = state && JSON.stringify(state); // 기다리는 사이에 고친 것이 있으면 그것이 더 새것입니다
    if (before && now !== before) return;
    setState(s);
    tidyUp();
    if (!before) { show(true); route(); return; }
    const [id, tab] = location.hash.slice(1).split('/');
    if (JSON.stringify(s) !== before && (!id || tab === 'members') && !busy && !$('dialog[open]') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) route(); // 쓰던 것을 지우지 않습니다
  }, (err) => toast(err.message));
}

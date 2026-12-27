// 모임 관리: 첫 화면, 회원, 백업. 게시물 편집은 editor.js에 있습니다.
import { $, ask, dialog, el, toast } from './common.js?v=21';
import { ARTS, COLORS, GROUPS } from './groups.js?v=21';
import { photoLoader } from './photos.js?v=21';
import { contentTab, load } from './editor.js?v=21';
import { backupTab, saveBackup } from './backup.js?v=21';
import { blank } from './fee-model.js?v=21';
import { qrSvg } from './qr.js?v=21';
import { feeTab } from './admin-fee.js?v=21';
import { ledgerTab } from './admin-ledger.js?v=21';
import { almanacTab } from './almanac.js?v=21';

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
    const parts = await (tab === 'members' ? membersTab(g, info) : tab === 'fee' && g.fee ? feeTab(g, info) : tab === 'ledger' && g.ledger ? ledgerTab(g, info, state.version >= 7, setState) : tab === 'backup' ? backupTab(g) : tab === 'almanac' ? almanacTab(g) : contentTab(g));
    if (my === turn) body.replaceChildren(...[parts].flat());
  } catch (e) { if (my === turn) body.replaceChildren(el('p', { class: 'm-error', role: 'alert' }, e.message)); }
}
const oldServer = () => el('p', { class: 'warn' }, '구글 서버 코드가 예전 것입니다. Apps Script에 새 Code.gs를 붙여 넣고 배포 > 배포 관리 > 연필 > 새 버전으로 배포해 주세요.');

// ---------- 첫 화면 ----------
function home() {
  const go = (href, label, props = {}) => el('a', { class: 'btn', href, ...props }, label);
  const now = state.version >= 7;
  $('#view').replaceChildren(el('div', { class: 'title' }, el('h1', {}, '모임 고르기'), el('div', { class: 'row' }, now && el('button', { type: 'button', onclick: orderForm }, '순서 바꾸기'), now && el('button', { type: 'button', onclick: backupAll }, '모든 모임 백업'), state.version >= 9 && el('button', { type: 'button', class: 'main', onclick: newGroup }, '모임 추가'))), ...(state.version >= 9 ? [] : [oldServer()]), state.move ? movePanel() : '', finder(), todo(), el('ul', { class: 'groups' }, known().map((g) => {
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
        const sections = like ? (await load(like)).data.sections : undefined;
        say('모임을 만드는 중…');
        const made = await api('group', { name: title, fee });
        setState(made.state);
        g = known().find((x) => x.id === made.id);
        setState((await api('publish', { group: g.id, base: 0, what: '새 모임', data: { v: 2, tidy: 1, cover: { title, text: form.text.value.trim(), color: form.color.value, art: form.art.value }, links: url ? [{ id: 'l1', name: '밴드', note: '', url }] : [], ...(sections ? { sections } : {}) } })).state);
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
  // 여러 회원을 골라 PIN을 한꺼번에 새로 발급합니다. 중지한 회원은 고를 수 없습니다.
  const boxes = new Map(info.users.map((u) => [u.id, el('input', { type: 'checkbox', disabled: !u.active, 'aria-label': `${u.name} 고르기`, onchange: () => count() })]));
  const chosen = () => info.users.filter((u) => boxes.get(u.id).checked), able = info.users.filter((u) => u.active), fresh = able.filter((u) => u.waiting || u.expired);
  const pickOnly = (test) => { info.users.forEach((u) => { boxes.get(u.id).checked = u.active && test(u); }); count(); };
  const go = el('button', { type: 'button', class: 'main', onclick: () => reissue(g, chosen()) }), all = el('button', { type: 'button', onclick: () => { const full = chosen().length === able.length; pickOnly(() => !full); } });
  const count = () => { const k = chosen().length; go.textContent = k ? `${k}명 PIN 재발급` : 'PIN 재발급'; go.disabled = !k; all.textContent = k && k === able.length ? '모두 풀기' : '모두 고르기'; };
  count();
  const bar = able.length ? el('div', { class: 'bulk' }, el('p', { class: 'hint' }, '회원을 골라 PIN을 한꺼번에 재발급하고, 가입 안내를 출력하거나 복사합니다.'), el('div', { class: 'row' }, all, fresh.length > 0 && fresh.length < able.length && el('button', { type: 'button', onclick: () => pickOnly((u) => fresh.includes(u)) }, `아직 로그인하지 않은 ${fresh.length}명 고르기`), go)) : '';
  const list = el('ul', { class: 'items' }, info.users.map((u) => {
    const act = (label, action, question) => el('button', { type: 'button', onclick: async (e) => {
      if (question && !confirm(question)) return;
      e.target.disabled = true;
      try { const r = await working(() => api('user', { id: u.id, action })); redo(r.state); if (r.issued.length) pins(g, r.issued); else toast('처리했습니다.'); } catch (err) { toast(err.message); e.target.disabled = false; }
    } }, label);
    const text = [!u.active ? '중지됨' : u.expired ? '임시 PIN 기간 지남' : u.waiting ? '첫 로그인 전' : '사용 중', u.locked && '잠김', u.lastLogin && `마지막 로그인 ${when(u.lastLogin)}`, u.devices && `접속 기기 ${u.devices}대`];
    return el('li', {}, el('label', { class: 'what choose' }, boxes.get(u.id), el('span', {}, el('b', {}, u.name), el('small', {}, text.filter(Boolean).join(', ')))), el('div', { class: 'row' },
      u.locked && act('잠금 해제', 'unlock'), act('PIN 새로 발급', 'reset', `${u.name} 님의 PIN을 새로 발급할까요? 쓰던 PIN과 자동 접속은 해제됩니다.`),
      u.devices > 0 && act('기기 로그아웃', 'logout'), u.active ? act('중지', 'suspend', `${u.name} 님의 접속을 막을까요?`) : act('다시 사용', 'activate'),
      act('삭제', 'delete', `${u.name} 님을 삭제할까요? 되돌릴 수 없습니다.`)));
  }));
  return [form, el('section', { class: 'panel' }, el('h2', {}, `회원 ${info.users.length}명`), bar, info.users.length ? list : el('p', { class: 'hint' }, '등록한 회원이 없습니다.'))];
}
// 한 명씩 차례로 발급합니다. 도중에 끊겨도 이미 발급한 PIN은 꼭 보여 줍니다.
async function reissue(g, users) {
  const using = users.filter((u) => !u.waiting && !u.expired).length;
  if (!confirm(`${users.map((u) => u.name).join(', ')}\n\n${users.length}명의 PIN을 새로 발급할까요?${using ? ` 지금 사용 중인 ${using}명은 쓰던 PIN과 자동 접속이 해제됩니다.` : ''}`)) return;
  const say = el('p', { role: 'status' }), wait = dialog('PIN 재발급', say, el('p', { class: 'hint' }, '끝날 때까지 이 화면을 닫지 마세요.')), issued = [], bad = [], keep = (e) => e.preventDefault();
  wait.addEventListener('cancel', keep);
  addEventListener('beforeunload', keep);
  try {
    for (const [i, u] of users.entries()) {
      say.textContent = `${i + 1} / ${users.length}명째 발급하는 중입니다.`;
      try { const r = await working(() => api('user', { id: u.id, action: 'reset' })); setState(r.state); issued.push(...r.issued); } catch (err) {
        bad.push(u.name);
        if (err.status === 401) { bad.push(...users.slice(i + 1).map((x) => x.name)); break; }
      }
    }
  } finally { removeEventListener('beforeunload', keep); wait.close(); }
  if (sessionStorage.getItem(KEY)) route();
  if (issued.length) pins(g, issued, bad); else toast('PIN을 발급하지 못했습니다. 잠시 뒤 다시 해 주세요.');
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

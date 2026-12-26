// 모임 관리: 첫 화면, 회원, 백업. 게시물 편집은 editor.js에 있습니다.
import { $, ask, dialog, el, toast } from './common.js?v=6';
import { GROUPS } from './groups.js?v=6';
import { photoLoader } from './photos.js?v=6';
import { contentTab } from './editor.js?v=6';
import { backupTab } from './backup.js?v=6';
import { feeTab } from './admin-fee.js?v=6';

const KEY = 'moim-admin', TABS = [['content', '내용 편집'], ['members', '회원'], ['backup', '백업과 복원']];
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
export const setState = (s) => { if (s) state = s; };
export const when = (ms) => new Date(ms).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
// 올리는 중에 화면을 닫거나 옮기지 않게 합니다.
let busy = 0;
export async function working(fn) { busy++; try { return await fn(); } finally { busy--; } }
addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

function show(on) { $('#login').hidden = on; $('#app').hidden = !on; if (!on) { state = null; document.querySelectorAll('dialog').forEach((d) => d.remove()); } }

// ---------- 주소에 따라 화면 바꾸기: #gosamo/content ----------
let here = location.hash;
addEventListener('hashchange', () => {
  if (busy) { if (location.hash !== here) { toast('저장하는 중입니다. 끝난 뒤에 옮겨 주세요.'); location.hash = here; } return; }
  here = location.hash;
  route();
  scrollTo(0, 0);
});
// 처음부터 있던 모임 뒤에 관리자 화면에서 추가한 모임을 붙입니다.
const known = () => [...GROUPS, ...state.groups.filter((s) => s.added).map((s) => ({ id: s.id, name: s.name, added: true }))];
const pageOf = (g) => (g.added ? `group/?g=${g.id}` : `${g.id}/`);
export async function route() {
  if (!state) return;
  const [id, tab = 'content'] = location.hash.slice(1).split('/'), g = known().find((x) => x.id === id && !x.admin), my = ++turn;
  if (!g) { document.title = '모임 관리'; return home(); }
  document.title = `${g.name} | 모임 관리`;
  const body = el('div', { class: 'tab' }, el('p', { class: 'hint' }, '불러오는 중입니다…'));
  $('#view').replaceChildren(
    el('div', { class: 'title' }, el('h1', {}, g.name), el('button', { type: 'button', onclick: () => window.open(`${pageOf(g)}#preview`) }, '회원 화면 미리보기')),
    el('nav', { class: 'tabs', 'aria-label': `${g.name} 관리` }, (g.fee ? [TABS[0], ['fee', '회비'], ...TABS.slice(1)] : TABS).map(([t, name]) => el('a', { href: `#${g.id}/${t}`, 'aria-current': t === tab && 'page' }, name))), body);
  const info = state.groups.find((x) => x.id === g.id);
  if (!info) return body.replaceChildren(oldServer());
  try {
    const parts = await (tab === 'members' ? membersTab(g, info) : tab === 'fee' && g.fee ? feeTab(g, info) : tab === 'backup' ? backupTab(g) : contentTab(g));
    if (my === turn) body.replaceChildren(...[parts].flat());
  } catch (e) { if (my === turn) body.replaceChildren(el('p', { class: 'm-error', role: 'alert' }, e.message)); }
}
const oldServer = () => el('p', { class: 'warn' }, '구글 서버 코드가 예전 것입니다. Apps Script에 새 Code.gs를 붙여 넣고 배포 > 배포 관리 > 연필 > 새 버전으로 배포해 주세요.');

// ---------- 첫 화면 ----------
function home() {
  const go = (href, label, props = {}) => el('a', { class: 'btn', href, ...props }, label), outside = { target: '_blank', rel: 'noopener noreferrer' };
  $('#view').replaceChildren(el('div', { class: 'title' }, el('h1', {}, '모임 고르기')), ...(state.version >= 4 ? [] : [oldServer()]), el('ul', { class: 'groups' }, known().map((g) => {
    if (g.admin) return el('li', {}, el('h2', {}, g.name), el('p', {}, '회원과 게시물을 전용 관리자 화면에서 관리합니다. 비밀번호가 따로 있습니다.'), el('div', { class: 'row' }, go(g.admin, '관리자 화면 열기', { ...outside, class: 'btn main' }), go(g.page, '홈페이지', outside)));
    const s = state.groups.find((x) => x.id === g.id) || { users: [] }, wait = s.users.filter((u) => u.waiting).length, locked = s.users.filter((u) => u.locked).length;
    return el('li', {}, el('h2', {}, g.name),
      el('p', {}, s.at ? `회원 ${s.users.length}명, 사진 ${s.photos}장` : '아직 올린 내용이 없습니다. 백업과 복원에서 폴더를 가져오거나 바로 만들어 보세요.', s.at && el('br'), s.at && `${when(s.at)}에 고침`),
      wait || locked ? el('p', { class: 'note' }, [wait && `첫 로그인 전 ${wait}명`, locked && `잠긴 회원 ${locked}명`].filter(Boolean).join(', ')) : null,
      el('div', { class: 'row' }, go(`#${g.id}/content`, '내용 편집', { class: 'btn main' }), g.fee && go(`#${g.id}/fee`, '회비'), go(`#${g.id}/members`, '회원'), go(`#${g.id}/backup`, '백업'),
        g.added && el('button', { type: 'button', onclick: () => groupForm(g) }, '이름 바꾸기'), g.added && !s.users.length && el('button', { type: 'button', class: 'danger', onclick: () => dropGroup(g) }, '모임 삭제')));
  })), ...(state.version >= 3 ? [el('p', {}, el('button', { type: 'button', onclick: () => groupForm() }, '모임 추가'))] : []));
}
function groupForm(g) {
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, g ? '바꾸기' : '추가하기'), name = el('input', { name: 'name', maxlength: 30, required: true, autocomplete: 'off' });
  name.value = g?.name || '';
  const d = dialog(g ? '모임 이름 바꾸기' : '모임 추가', el('form', { onsubmit: async (e) => {
    e.preventDefault();
    error.hidden = true;
    button.disabled = true;
    try { setState((await working(() => api('group', { id: g?.id, name: name.value }))).state); d.close(); route(); toast(g ? '바꿨습니다.' : '모임을 추가했습니다. 내용을 만들고 회원을 등록해 주세요.'); } catch (err) { error.textContent = err.message; error.hidden = false; }
    button.disabled = false;
  } }, el('label', { class: 'm-field' }, el('span', {}, '모임 이름'), name), g ? null : el('p', {}, '회원 페이지 주소는 자동으로 만들어집니다. 회원을 등록하면 주소가 든 안내 글을 복사할 수 있습니다.'), error,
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
  const list = el('ul', { class: 'items' }, info.users.map((u) => {
    const act = (label, action, question) => el('button', { type: 'button', onclick: async (e) => {
      if (question && !confirm(question)) return;
      e.target.disabled = true;
      try { const r = await working(() => api('user', { id: u.id, action })); redo(r.state); if (r.issued.length) pins(g, r.issued); else toast('처리했습니다.'); } catch (err) { toast(err.message); e.target.disabled = false; }
    } }, label);
    const text = [!u.active ? '중지됨' : u.expired ? '임시 PIN 기간 지남' : u.waiting ? '첫 로그인 전' : '사용 중', u.locked && '잠김', u.lastLogin && `마지막 로그인 ${when(u.lastLogin)}`, u.devices && `접속 기기 ${u.devices}대`];
    return el('li', {}, el('div', { class: 'what' }, el('b', {}, u.name), el('small', {}, text.filter(Boolean).join(', '))), el('div', { class: 'row' },
      u.locked && act('잠금 해제', 'unlock'), act('PIN 새로 발급', 'reset', `${u.name} 님의 PIN을 새로 발급할까요? 쓰던 PIN과 자동 접속은 해제됩니다.`),
      u.devices > 0 && act('기기 로그아웃', 'logout'), u.active ? act('중지', 'suspend', `${u.name} 님의 접속을 막을까요?`) : act('다시 사용', 'activate'),
      act('삭제', 'delete', `${u.name} 님을 삭제할까요? 되돌릴 수 없습니다.`)));
  }));
  return [form, el('section', { class: 'panel' }, el('h2', {}, `회원 ${info.users.length}명`), info.users.length ? list : el('p', { class: 'hint' }, '등록한 회원이 없습니다.'))];
}
function pins(g, list) {
  const copy = (p) => el('button', { type: 'button', onclick: async (e) => {
    const text = `[${g.name}] 회원 페이지 안내\n${new URL(pageOf(g), location.href.split('#')[0]).href}\n성명: ${p.name}\n임시 PIN: ${p.pin}\n14일 안에 처음 로그인하면서 나만의 PIN을 정해 주세요.`;
    try { await navigator.clipboard.writeText(text); e.target.textContent = '복사했습니다'; } catch { prompt('아래 글을 복사해 주세요.', text); }
  } }, '안내 글 복사');
  const d = dialog('임시 PIN', el('p', {}, '이 창을 닫으면 다시 볼 수 없습니다. 안내 글을 복사해 회원 본인에게만 보내 주세요.'),
    el('table', { class: 'pins' }, list.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'num' }, p.pin), el('td', {}, copy(p))))),
    el('div', { class: 'm-actions' }, el('button', { type: 'button', class: 'm-main', onclick: () => { if (confirm('임시 PIN을 모두 전했나요? 닫으면 다시 볼 수 없습니다.')) d.close(); } }, '닫기')));
  d.addEventListener('cancel', (e) => e.preventDefault());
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
    state = r.state;
    show(true);
    route();
  } catch (err) { error.textContent = err.message; error.hidden = false; } finally { button.disabled = false; button.textContent = '로그인'; }
});
if (sessionStorage.getItem(KEY)) api('state').then((s) => { state = s; show(true); route(); }, (err) => toast(err.message));

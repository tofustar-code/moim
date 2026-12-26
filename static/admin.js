import { $, ask, dialog, el, toast } from './common.js';

const KEY = 'moim-admin', FOLDERS = { gosamo: '1. 고사모', sarang: '2. 사랑나라', young: '5. 영앤부' };
const NEED = { gosamo: ['SCHEDULE', 'PHOTOS', 'BAND'], sarang: ['NEXT', 'TRIPS', 'MEETS', 'LOG'], young: ['GROUPS', 'BAND', 'CAFE'] };
let state = null, now = 'gosamo', busy = false;
const api = async (action, body) => {
  try { return await ask(`admin/${action}`, body, { admin: sessionStorage.getItem(KEY) || '' }); } catch (e) {
    if (e.status === 401) { sessionStorage.removeItem(KEY); show(false); }
    throw e;
  }
};
const when = (ms) => new Date(ms).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });

function show(on) { $('#login').hidden = on; $('#app').hidden = !on; if (!on) state = null; }

// ---------- 화면 ----------
function render(next) {
  if (next) state = next;
  const g = state.groups.find((x) => x.id === now);
  $('#tabs').replaceChildren(...state.groups.map((x) => el('button', { type: 'button', 'aria-pressed': String(x.id === now), onclick: () => { if (busy) return toast('자료를 올리는 중입니다. 끝난 뒤에 바꿔 주세요.'); now = x.id; $('#progress').textContent = ''; render(); } }, x.name)));
  $('#status').textContent = g.at ? `${when(g.at)}에 올린 자료, 사진 ${g.photos}장` : '아직 올린 자료가 없습니다.';
  $('#folder').textContent = `6. 모임 > ${FOLDERS[now]}`;
  $('#open').href = `${now}/`;
  $('#count').textContent = `${g.users.length}명`;
  $('#users').replaceChildren(...g.users.map((u) => {
    const act = (label, action, question) => el('button', { type: 'button', onclick: async (e) => {
      if (question && !confirm(question)) return;
      e.target.disabled = true;
      try { const r = await api('user', { id: u.id, action }); render(r.state); if (r.issued.length) pins(r.issued); else toast('처리했습니다.'); } catch (err) { toast(err.message); e.target.disabled = false; }
    } }, label);
    const info = [!u.active ? '중지됨' : u.expired ? '임시 PIN 기간 지남' : u.waiting ? '첫 로그인 전' : '사용 중', u.locked && '잠김', u.lastLogin && `마지막 로그인 ${when(u.lastLogin)}`, u.devices && `접속 기기 ${u.devices}대`];
    return el('li', {}, el('div', {}, el('b', {}, u.name), el('small', {}, info.filter(Boolean).join(', '))),
      u.locked && act('잠금 해제', 'unlock'), act('PIN 새로 발급', 'reset', `${u.name} 님의 PIN을 새로 발급할까요? 쓰던 PIN과 자동 접속은 해제됩니다.`),
      u.devices > 0 && act('기기 로그아웃', 'logout'), u.active ? act('중지', 'suspend', `${u.name} 님의 접속을 막을까요?`) : act('다시 사용', 'activate'),
      act('삭제', 'delete', `${u.name} 님을 삭제할까요? 되돌릴 수 없습니다.`));
  }));
}
function pins(list) {
  const d = dialog('임시 PIN', el('p', {}, '이 창을 닫으면 다시 볼 수 없습니다. 회원에게 따로 전해 주세요. 14일 안에 처음 로그인해야 합니다.'),
    el('table', { class: 'pins' }, el('tr', {}, el('th', {}, '성명'), el('th', {}, '임시 PIN')), list.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'num' }, p.pin)))),
    el('div', { class: 'm-actions' }, el('button', { type: 'button', class: 'm-main', onclick: () => d.close() }, '전달할 준비가 됐습니다')));
}

// ---------- 자료 올리기 ----------
// data.js는 격리된 틀(reader.html)에서 읽어 값만 받습니다.
function readData(text) {
  return new Promise((done, fail) => {
    const frame = el('iframe', { src: 'reader.html', sandbox: 'allow-scripts', hidden: true });
    const end = (fn, v) => { clearTimeout(timer); removeEventListener('message', hear); frame.remove(); fn(v); };
    const hear = (e) => { if (e.source !== frame.contentWindow) return; if (e.data.error) end(fail, new Error(`data.js에 잘못 쓴 곳이 있습니다. (${e.data.error})`)); else end(done, JSON.parse(e.data.json)); };
    const timer = setTimeout(() => end(fail, new Error('data.js를 읽지 못했습니다.')), 10000);
    addEventListener('message', hear);
    frame.addEventListener('load', () => frame.contentWindow.postMessage(text, '*'));
    document.body.append(frame);
  });
}
function usedImages(v, out = new Set()) {
  if (Array.isArray(v)) v.forEach((x) => usedImages(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'img' && typeof x === 'string') out.add(x); else usedImages(x, out); }
  return out;
}
async function photoId(file) {
  const hash = await crypto.subtle.digest('SHA-1', await file.arrayBuffer());
  return 'p' + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// 새로 그려서 올리므로 촬영 위치 같은 사진 속 정보는 빠집니다.
function shrink(img, side, quality, max) {
  const canvas = document.createElement('canvas');
  for (; ; side *= 0.85, quality = Math.max(0.65, quality - 0.05)) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= max || side < 100) return data;
  }
}
async function upload(files) {
  const group = now, say = (t) => { $('#progress').textContent = t; };
  const inFolder = (f) => f.webkitRelativePath.split('/').slice(1).join('/').normalize('NFC');
  const source = files.find((f) => inFolder(f) === 'data.js');
  if (!source) throw new Error(`고른 폴더에 data.js가 없습니다. ${FOLDERS[group]} 폴더를 골라 주세요.`);
  say('data.js를 읽는 중입니다.');
  const data = await readData(await source.text());
  if (NEED[group].some((k) => data[k] === undefined) || !data.LINKS || !data.COVER) throw new Error(`이 폴더는 ${FOLDERS[group]}의 자료가 아닌 것 같습니다. 위에서 고른 모임과 폴더를 확인해 주세요.`);
  const names = [...usedImages(data)], byName = new Map(files.filter((f) => inFolder(f).startsWith('images/')).map((f) => [inFolder(f).slice(7), f]));
  const picked = names.map((n) => [n, byName.get(n) || byName.get(`${n}.jpg`)]), missing = picked.filter(([, f]) => !f).map(([n]) => n);
  if (missing.length) throw new Error(`images 폴더에 없는 사진이 있습니다: ${missing.join(', ')}`);
  const images = {}, fileOf = {};
  for (const [n, f] of picked) { images[n] = await photoId(f); fileOf[images[n]] = f; }
  const ids = Object.keys(fileOf), have = new Set((await api('have', { ids })).ids), todo = ids.filter((id) => !have.has(id));
  for (const [i, id] of todo.entries()) {
    say(`사진을 올리는 중입니다. ${i + 1} / ${todo.length}`);
    let img;
    try { img = await createImageBitmap(fileOf[id], { imageOrientation: 'from-image' }); } catch { throw new Error(`열 수 없는 사진입니다: ${fileOf[id].name}`); }
    await api('photo', { id, data: shrink(img, 1600, 0.86, 880000), small: shrink(img, 640, 0.75, 88000) });
    img.close();
  }
  say('화면에 반영하는 중입니다.');
  const r = await api('publish', { group, data, images });
  render(r.state);
  say(`모두 올렸습니다. 새로 올린 사진 ${todo.length}장, 그대로 둔 사진 ${have.size}장입니다.`);
}

$('#choose').addEventListener('click', () => $('#pick').click());
$('#pick').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length || busy) return;
  busy = true;
  $('#choose').disabled = true;
  try { await upload(files); } catch (err) { $('#progress').textContent = err.message; } finally { busy = false; $('#choose').disabled = false; }
});
$('#add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, button = $('button', form);
  button.disabled = true;
  try { const r = await api('add', { group: now, names: form.names.value.split('\n') }); form.reset(); render(r.state); pins(r.issued); } catch (err) { toast(err.message); } finally { button.disabled = false; }
});
$('#logs').addEventListener('click', async () => {
  try {
    const { logs } = await api('logs');
    const d = dialog('접속 기록', el('div', { class: 'logs' }, el('table', { class: 'pins' }, logs.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', {}, l.kind), el('td', {}, [l.who, l.detail].filter(Boolean).join(', ')))))), el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => d.close() }, '닫기')));
  } catch (err) { toast(err.message); }
});
$('#logout').addEventListener('click', async () => { try { await api('logout'); } catch { /* 이미 끊긴 상태 */ } sessionStorage.removeItem(KEY); show(false); });
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target, error = $('.m-error', form), button = $('button', form);
  error.hidden = true;
  button.disabled = true;
  try {
    const r = await ask('admin/login', { password: form.password.value });
    sessionStorage.setItem(KEY, r.admin);
    form.reset();
    show(true);
    render(r.state);
  } catch (err) { error.textContent = err.message; error.hidden = false; } finally { button.disabled = false; }
});
if (sessionStorage.getItem(KEY)) try { const s = await api('state'); show(true); render(s); } catch (err) { toast(err.message); }

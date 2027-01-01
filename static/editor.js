// 게시물 편집: 영역마다 추가, 수정, 삭제, 순서 바꾸기. 저장하면 회원 화면에 바로 나옵니다.
import { $, dialog, el, toast } from './common.js?v=25';
import { ARTS, COLORS, GROUPS, SECTIONS } from './groups.js?v=25';
import { asDate, asking, dayText, isFull, late, nudge, silent, addressLink, bandLink, cafeLink, newId, newest, normalize, posCss, posOf, toDay, today } from './model.js?v=25';
import { api, pictures, route, savedAt, setState, working } from './admin.js?v=25';
import { uploadPhotos } from './upload.js?v=25';

const POS = { img: 'pos', img2: 'pos2', img3: 'pos3' }; // 표지 사진과 보일 부분
// 입력 칸: [이름, 제목, 종류, 설명]
const DAY_HINT = '일이나 월을 모르면 2026-10, 2026처럼 적어도 됩니다.';
const SPOT = ['spot', '지도에 찍을 곳', 'text', "비우면 제목과 장소에서 지명을 저절로 찾습니다. 다르게 찍혔으면 지명을 적고, 찍지 않으려면 '없음'이라고 적으세요."];
const KINDS = {
  cover: { name: '표지', one: '표지', fields: [['title', '모임 이름', 'text!'], ['text', '소개 글', 'text'], ['since', '모임을 시작한 날', 'day', '적으면 함께한 날 수가 나옵니다.'], ['img', '표지 사진', 'photo', '가로로 찍은 큰 사진(가로 1600픽셀 이상)이 가장 선명합니다. 카카오톡으로 받은 사진보다 휴대폰에 있는 원본이 좋습니다.'], ['caption', '사진 설명', 'text'], ['img2', '사진 2', 'photo'], ['img3', '사진 3', 'photo'], ['color', '모임 색', 'color', '표지 바탕과 강조에 쓰입니다.'], ['art', '표지 무늬', 'art']] },
  schedule: { name: '일정', one: '일정', fields: [['name', '모임 이름', 'text!'], ['start', '날짜', 'day', '정해지지 않았으면 비우거나 2026-11처럼 월까지만 적으세요.'], ['end', '마지막 날', 'day', '하루 모임이면 비워 두세요.'], ['due', '참석 답 마감일', 'day', '이날까지 답해 달라고 안내합니다. 아직 답하지 않은 회원은 일정 목록과 총무 화면에 나옵니다.'], ['place', '장소', 'text'], ['note', '안내', 'long'], ['url', '공지 주소', 'url'], ['img', '안내 그림', 'photo'], ['cancelled', '취소된 모임', 'check']],
    sort: (a, b) => (b.start || '9999').localeCompare(a.start || '9999'), title: (x) => x.name, info: (x) => [x.start ? dayText(x.start) + (x.end ? ` ~ ${dayText(x.end)}` : '') : '날짜 미정', x.place, x.due && `답 마감 ${dayText(x.due)}`, x.cancelled && '취소', isFull(x.end || x.start) && asDate(x.end || x.start) < today() && '지난 모임'] },
  notices: { name: '공지', one: '공지', fields: [['title', '제목', 'text!'], ['date', '날짜', 'day'], ['body', '내용', 'long'], ['img', '사진', 'photo'], ['url', '관련 주소', 'url'], ['pin', '중요 공지로 맨 위에 두기', 'check']],
    sort: (a, b) => Boolean(b.pin) - Boolean(a.pin) || newest(a, b), title: (x) => x.title, info: (x) => [x.pin && '중요', dayText(x.date)] },
  links: { name: '바로가기', one: '바로가기', fields: [['name', '이름', 'text!'], ['url', '주소', 'url!'], ['note', '짧은 설명', 'text']], title: (x) => x.name, info: (x) => [x.note] },
  photos: { name: '사진', one: '사진', fields: [['img', '사진', 'photo!'], ['title', '제목', 'text!'], ['date', '날짜', 'day', DAY_HINT], ['place', '장소', 'text'], SPOT, ['kind', '구분', 'kind', '예: 국내, 해외, 여행. 회원 화면에서 골라 볼 수 있습니다.'], ['album', '앨범', 'album'], ['url', '게시물 주소', 'url', '밴드나 카페 글 주소. 사진을 누르면 이 글이 열립니다.'], ['title2', '두 번째 게시물 제목', 'text'], ['url2', '두 번째 게시물 주소', 'url'], ['big', '크게 보이기', 'check'], ['wide', '가로로 긴 사진(두 칸 차지)', 'check']],
    sort: newest, title: (x) => x.title || '제목 없는 사진', info: (x, d) => [dayText(x.date), x.place, x.kind, d.albums.find((a) => a.id === x.album)?.name, x.big ? '크게' : x.wide && '가로로 길게'] },
  albums: { name: '앨범', one: '앨범', fields: [['name', '앨범 이름', 'text!'], ['period', '기간', 'text', '예: 2026. 6. 24. ~ 7. 2.'], ['url', '전체 앨범 주소', 'url']], title: (x) => x.name, info: (x, d) => [x.period, `사진 ${d.photos.filter((p) => p.album === x.id).length}장`] },
  records: { name: '기록', one: '기록', fields: [['title', '내용', 'text!'], ['date', '날짜', 'day!', DAY_HINT], ['kind', '구분', 'kind', '예: 여름, 겨울, 소식. 소식은 다녀온 곳 지도에서 뺍니다.'], SPOT, ['url', '게시물 주소', 'url']], sort: newest, title: (x) => x.title, info: (x) => [dayText(x.date), x.kind] },
  pages: { name: '모임 안내', one: '안내 글', fields: [['title', '제목', 'text!'], ['body', '내용', 'long'], ['img', '사진', 'photo'], ['url', '관련 주소', 'url']], title: (x) => x.title, info: () => ['회칙, 회비, 모임 소개처럼 오래 두는 글'] },
};
const ORDERED = new Set(['links', 'albums', 'pages']); // 관리자가 순서를 정하는 영역
const PAGE = 30;
let g, d, at, rsvp, people = [], page = '', open = 'cover', word = '', room = PAGE;

// 받은 내용은 창을 닫을 때까지 갖고 있습니다. 1분 안에 다시 열면 묻지 않고, 그 뒤에는 바뀌었는지만 묻습니다.
const had = new Map();
const keep = (id, v) => { had.set(id, { ...v, t: Date.now() }); return v; };
export async function load(group) {
  const old = had.get(group.id);
  if (old?.at && old.at === savedAt(group) && Date.now() - old.t < 60000) return old;
  const r = await api('content', { group: group.id, ...(old?.at ? { at: old.at } : {}) });
  return keep(group.id, r.same ? { data: old.data, at: old.at, rsvp: r.rsvp || [] } : { data: normalize(group.id, r.data, r.images), at: r.at, rsvp: r.rsvp || [] });
}
export async function contentTab(group, users = [], url = '') {
  people = users; page = url;
  if (g?.id !== group.id) { open = 'cover'; word = ''; room = PAGE; }
  g = group;
  ({ data: d, at, rsvp } = await load(group));
  d.cover.title ||= group.name;
  return paint();
}

// ---------- 저장 ----------
async function save(next, message, undo = true) {
  const before = d, r = await working(() => api('publish', { group: g.id, data: next, base: at, what: KINDS[open]?.name || '영역 이름과 순서' }));
  d = next;
  at = r.at;
  keep(g.id, { data: d, at, rsvp });
  setState(r.state);
  refresh();
  toast(message, undo && '되돌리기', () => save(before, '되돌렸습니다.', false).catch(problem));
}
function problem(err) {
  if (err.status === 409) { toast(err.message, '새로 불러오기', () => route()); return; }
  toast(err.message);
}
const change = (fn) => { const next = structuredClone(d); fn(next); return next; };

// ---------- 화면 ----------
const box = el('div', { class: 'editor' });
function paint() { refresh(); return box; }
function refresh() {
  const tabs = [...Object.keys(KINDS), 'layout'];
  const count = (k) => (Array.isArray(d[k]) ? ` ${d[k].length}` : '');
  box.replaceChildren(el('nav', { class: 'side', 'aria-label': '편집할 영역' }, tabs.map((k) => el('button', { type: 'button', 'aria-pressed': String(k === open), onclick: () => { open = k; word = ''; room = PAGE; refresh(); } }, k === 'layout' ? '영역 이름과 순서' : KINDS[k].name, el('span', {}, count(k))))),
    el('section', { class: 'panel' }, open === 'layout' ? layout() : open === 'cover' ? coverPanel() : listPanel(open)));
  pictures.watch(box);
}
const thumb = (id, pos) => { const img = el('img', { 'data-photo': id, alt: '', class: 'thumb' }); if (pos) img.style.objectPosition = posCss(pos); return img; };
function coverPanel() {
  const c = d.cover, imgs = [[c.img, c.pos], [c.img2, c.pos2], [c.img3, c.pos3]].filter(([id]) => id);
  return [el('div', { class: 'head' }, el('h2', {}, '표지'), el('button', { type: 'button', class: 'main', onclick: () => edit('cover', c) }, '표지 수정')),
    el('dl', {}, [['모임 이름', c.title], ['소개 글', c.text], ['시작한 날', dayText(c.since)], ['사진 설명', c.caption], ['모임 색', COLORS.find(([v]) => v === (c.color || ''))?.[1]]].flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v || '없음')])), el('div', { class: 'thumbs' }, imgs.map(([id, pos]) => thumb(id, pos)))];
}
// 답을 받는 모임마다 아직 답하지 않은 회원
function unanswered(s) {
  const left = silent(s, rsvp, people), slow = late(s, rsvp);
  return [people.length > 0 && el('small', { class: left.length ? 'left' : '' }, left.length ? `아직 답하지 않은 회원 ${left.length}명: ${left.map((p) => p.name).join(', ')}` : '모든 회원이 답했습니다.'),
    slow.length > 0 && el('small', {}, `마감 뒤에 답한 회원: ${slow.map((r) => `${r.name}(${r.yes ? '참석' : '불참'})`).join(', ')}`),
    left.length > 0 && el('button', { type: 'button', onclick: async () => { const text = nudge(d.cover.title || g.name, s, left, page); try { await navigator.clipboard.writeText(text); toast('알림 글을 복사했습니다. 단체방에 붙여 넣으세요.'); } catch { prompt('아래 글을 복사해 주세요.', text); } } }, '알림 글 복사')].filter(Boolean);
}
function listPanel(kind) {
  const k = KINDS[kind], all = k.sort ? [...d[kind]].sort(k.sort) : d[kind], key = word.replace(/\s/g, '').toLowerCase();
  const list = all.filter((x) => !key || [k.title(x), ...k.info(x, d), x.body, x.date].filter(Boolean).join('').replace(/\s/g, '').toLowerCase().includes(key));
  const move = (x, by) => { const next = change((n) => { const l = n[kind], i = l.findIndex((y) => y.id === x.id); l.splice(i + by, 0, l.splice(i, 1)[0]); }); lock(); save(next, '순서를 바꿨습니다.').catch(fix); };
  const ask = kind === 'schedule' ? asking(d.schedule) : [];
  const items = list.slice(0, room).map((x) => {
    const i = all.indexOf(x), mine = kind === 'schedule' ? rsvp.filter((r) => r.e === x.id) : [], yes = mine.filter((r) => r.yes), no = mine.filter((r) => !r.yes);
    return el('li', {}, 'img' in x && x.img && thumb(x.img), el('div', { class: 'what' }, el('b', {}, k.title(x)), el('small', {}, k.info(x, d).filter(Boolean).join(', ')),
      mine.length ? el('small', {}, [yes.length && `참석 ${yes.length}명(${yes.map((r) => r.name).join(', ')})`, no.length && `불참 ${no.length}명(${no.map((r) => r.name).join(', ')})`].filter(Boolean).join(' / ')) : null, ask.includes(x) ? unanswered(x) : null),
    el('div', { class: 'row' }, ORDERED.has(kind) && !key && [el('button', { type: 'button', disabled: i === 0, 'aria-label': `${k.title(x)} 위로`, onclick: () => move(x, -1) }, '↑'), el('button', { type: 'button', disabled: i === all.length - 1, 'aria-label': `${k.title(x)} 아래로`, onclick: () => move(x, 1) }, '↓')].flat(),
      el('button', { type: 'button', onclick: () => edit(kind, x) }, '수정'), el('button', { type: 'button', class: 'danger', onclick: () => drop(kind, x) }, '삭제')));
  });
  const search = all.length > 10 && el('input', { type: 'search', placeholder: `${k.name} 검색`, 'aria-label': `${k.name} 검색`, value: word, oninput: (e) => { word = e.target.value; room = PAGE; clearTimeout(search.timer); search.timer = setTimeout(() => { refresh(); const s = $('input[type=search]', box); s?.focus(); s?.setSelectionRange(word.length, word.length); }, 200); } });
  return [el('div', { class: 'head' }, el('h2', {}, k.name), search, kind === 'photos' && el('button', { type: 'button', onclick: many }, '여러 장 올리기'), el('button', { type: 'button', class: 'main', onclick: () => edit(kind) }, `${k.one} 추가`)), kind === 'links' && noAddress(),
    items.length ? el('ul', { class: 'items' }, items) : el('p', { class: 'hint' }, key ? '찾는 내용이 없습니다.' : `아직 ${k.name} 내용이 없습니다. 비어 있는 영역은 회원 화면에 나오지 않습니다.`),
    list.length > room && el('button', { type: 'button', class: 'wide', onclick: () => { room += PAGE; refresh(); } }, `${list.length - room}개 더 보기`)].filter(Boolean);
}
// 상단 메뉴에 나오기로 했는데 주소가 없는 것
function noAddress() {
  const menu = GROUPS.find((x) => x.id === g.id)?.menu || [], none = [['band', '밴드', bandLink], ['cafe', '카페', cafeLink], ['address', '주소록', addressLink]].filter(([k, , find]) => menu.includes(k) && !find(d)).map(([, n]) => n);
  return none.length ? el('p', { class: 'warn' }, `상단 메뉴의 ${none.join(', ')}에 연결할 주소가 없어 회원 화면에 나오지 않습니다. 바로가기 추가를 눌러 이름을 ${none.map((n) => `'${n}'`).join(', ')}(으)로 적고 주소를 넣어 주세요.`) : null;
}
const lock = () => box.querySelectorAll('button').forEach((b) => { b.disabled = true; });
const fix = (err) => { refresh(); problem(err); };
function drop(kind, x) {
  const k = KINDS[kind];
  if (!confirm(`'${k.title(x)}'을(를) 삭제할까요?`)) return;
  lock();
  save(change((n) => { n[kind] = n[kind].filter((y) => y.id !== x.id); if (kind === 'albums') n.photos.forEach((p) => { if (p.album === x.id) p.album = ''; }); }), '삭제했습니다.').catch(fix);
}
function layout() {
  const row = (s, i) => {
    const set = (fn) => { lock(); save(change((n) => fn(n.sections, i)), '저장했습니다.').catch(fix); };
    const name = el('input', { value: s.title || SECTIONS[s.id], maxlength: 20, 'aria-label': `${SECTIONS[s.id]} 이름`, onchange: () => set((l) => { l[i].title = name.value.trim() === SECTIONS[s.id] ? '' : name.value.trim(); }) });
    return el('li', { class: s.hidden && 'off' }, el('div', { class: 'what' }, name), el('div', { class: 'row' },
      el('button', { type: 'button', disabled: i === 0, 'aria-label': '위로', onclick: () => set((l) => l.splice(i - 1, 0, l.splice(i, 1)[0])) }, '↑'), el('button', { type: 'button', disabled: i === d.sections.length - 1, 'aria-label': '아래로', onclick: () => set((l) => l.splice(i + 1, 0, l.splice(i, 1)[0])) }, '↓'),
      el('button', { type: 'button', onclick: () => set((l) => { l[i].hidden = !s.hidden; }) }, s.hidden ? '보이기' : '숨기기')));
  };
  return [el('div', { class: 'head' }, el('h2', {}, '영역 이름과 순서')), el('p', { class: 'hint' }, '회원 화면에 나오는 순서입니다. 이름을 고치고 칸 밖을 누르면 저장됩니다.'), el('ul', { class: 'items' }, d.sections.map(row))];
}

// ---------- 입력 창 ----------
function webUrl(v) {
  const s = v.trim();
  if (!s) return '';
  const u = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { if (/\s/.test(s) || !new URL(u).hostname.includes('.')) throw 0; } catch { throw new Error('주소가 올바르지 않습니다. 인터넷 주소를 그대로 붙여 넣어 주세요.'); }
  return u;
}
let listNo = 0;
function field([key, label, type, hint], value) {
  const need = type.endsWith('!'), t = type.replace('!', '');
  if (t === 'check') return { key, node: el('label', { class: 'm-check' }, el('input', { type: 'checkbox', name: key, checked: Boolean(value) }), el('span', {}, label)), read: (f) => f.elements[key].checked };
  if (t === 'photo') return photoField(key, label, need, value, hint);
  let input, extra = null;
  if (t === 'long') input = el('textarea', { name: key, rows: 6, maxlength: 5000 });
  else if (t === 'color') input = el('select', { name: key }, COLORS.map(([v, name]) => el('option', { value: v }, name)));
  else if (t === 'art') input = el('select', { name: key }, ARTS.map(([v, name]) => el('option', { value: v }, name)));
  else if (t === 'album') { input = el('select', { name: key }, el('option', { value: '' }, '없음'), d.albums.map((a) => el('option', { value: a.id }, a.name))); if (!d.albums.length) hint = "먼저 '앨범' 영역에서 앨범을 만들면 고를 수 있습니다."; }
  else input = el('input', { name: key, maxlength: t === 'url' ? 1000 : 200, autocomplete: 'off', inputmode: t === 'url' ? 'url' : null, placeholder: t === 'day' ? '2026-10-09' : t === 'url' ? 'https://' : null });
  if (t === 'kind') { const id = `kinds${listNo++}`; input.setAttribute('list', id); extra = el('datalist', { id }, [...new Set(d[open].map((x) => x.kind).filter(Boolean))].map((v) => el('option', { value: v }))); }
  input.value = value || '';
  input.required = need;
  if (t === 'day') { // 직접 적거나 달력에서 고를 수 있습니다
    const cal = el('input', { type: 'date', tabindex: -1, 'aria-label': `${label} 달력에서 고르기`, onchange: () => { if (cal.value) input.value = cal.value; } });
    if (isFull(value)) cal.value = value;
    extra = cal;
  }
  return { key, node: el('label', { class: `m-field ${t === 'day' ? 'day' : ''}` }, el('span', {}, label, need ? '' : el('i', {}, '선택')), el('div', {}, input, extra), hint && el('small', {}, hint)), read: () => {
    const v = input.value.trim();
    try { if (t === 'url') return webUrl(v); if (t === 'day' && v) { const s = toDay(v); if (!s) throw new Error('날짜를 2026-10-09처럼 적어 주세요.'); return s; } } catch (err) { input.focus(); throw new Error(`${label}: ${err.message}`); }
    return v;
  } };
}
// 표지에서 보일 부분 고르기: 사진을 끌거나 막대를 움직입니다. 회원 화면과 같은 비율의 틀에 보여 줍니다.
function frame(value) {
  let [x, y] = posOf(value);
  const img = el('img', { alt: '', draggable: 'false' }), box = el('div', { class: 'frame' }, img), bar = el('input', { type: 'range', min: 0, max: 100, step: 1 });
  const word = el('span'), row = el('label', { class: 'where' }, word, bar), tell = el('small', {}, '사진을 끌거나 막대를 움직여 회원 화면에 보일 부분을 고릅니다.'), node = el('div', { class: 'framing', hidden: true }, box, row, tell);
  // 틀보다 넘치는 길이. 가로나 세로 가운데 한쪽만 넘칩니다.
  const spare = () => { const w = box.clientWidth, h = box.clientHeight, k = Math.max(w / (img.naturalWidth || 1), h / (img.naturalHeight || 1)); return [img.naturalWidth * k - w, img.naturalHeight * k - h]; };
  const paint = () => {
    const [sx, sy] = spare(), side = sx > sy;
    img.style.objectPosition = `${x}% ${y}%`;
    row.hidden = tell.hidden = Math.max(sx, sy) < 2;
    word.textContent = side ? '왼쪽 ↔ 오른쪽' : '위 ↔ 아래';
    bar.value = side ? x : y;
  };
  const clip = (v) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  bar.addEventListener('input', () => { const [sx, sy] = spare(); if (sx > sy) x = +bar.value; else y = +bar.value; paint(); });
  let from = null;
  box.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); from = [e.clientX, e.clientY, x, y]; try { box.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ } });
  box.addEventListener('pointermove', (e) => { if (!from) return; const [sx, sy] = spare(); if (sx > 1) x = clip(from[2] - (e.clientX - from[0]) / sx * 100); if (sy > 1) y = clip(from[3] - (e.clientY - from[1]) / sy * 100); paint(); });
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, () => { if (from) { from = null; box.dispatchEvent(new Event('change', { bubbles: true })); } });
  img.addEventListener('load', paint);
  new ResizeObserver(paint).observe(box);
  return { node, img, reset: () => { x = y = 50; }, read: () => (x === 50 && y === 50 ? '' : `${x} ${y}`) };
}
// 사진이 석 장이면 첫 사진은 회원 화면에서 더 납작하게 보입니다.
const fitFrames = () => { const all = [...document.querySelectorAll('.framing:not([hidden])')]; all.forEach((n, i) => n.classList.toggle('flat', all.length === 3 && !i)); };
function photoField(key, label, need, value, hint) {
  let id = value || '', file = null, made = '';
  const crop = POS[key] && open === 'cover' ? frame(d.cover[POS[key]]) : null, img = crop?.img || el('img', { alt: '', class: 'thumb large' }), pick = el('input', { type: 'file', accept: 'image/*', hidden: true }), remove = el('button', { type: 'button' }, '사진 빼기');
  const note = el('small', { role: 'status' });
  img.addEventListener('load', () => { const [w, h] = [img.naturalWidth, img.naturalHeight]; note.textContent = file && open === 'cover' && Math.max(w, h) < 1200 ? `작은 사진입니다(${w}×${h}). 표지에서 흐릿하게 보일 수 있습니다.` : ''; });
  const show = async () => {
    remove.hidden = need || !(id || file);
    (crop?.node || img).hidden = !(id || file);
    if (crop) requestAnimationFrame(fitFrames);
    if (made) URL.revokeObjectURL(made);
    made = '';
    if (file) img.src = made = URL.createObjectURL(file); else if (id) try { img.src = await pictures.url('smalls', id); } catch { /* 미리보기만 비웁니다 */ }
  };
  pick.addEventListener('change', () => { if (pick.files[0]) { file = pick.files[0]; crop?.reset(); show(); } });
  remove.addEventListener('click', () => { file = null; id = ''; pick.value = ''; crop?.reset(); show(); });
  show();
  return { key, node: el('div', { class: 'm-field' }, el('span', {}, label, need ? '' : el('i', {}, '선택')), crop?.node || img, el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => pick.click() }, value ? '사진 바꾸기' : '사진 고르기'), remove, pick), hint && el('small', {}, hint), note),
    read: () => { if (need && !id && !file) throw new Error('사진을 골라 주세요.'); return id; }, file: () => file, pos: crop && (() => crop.read()) };
}
function formDialog(title, content, onsave) {
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true }), button = el('button', { class: 'm-main' }, '저장'), cancel = el('button', { type: 'button' }, '취소');
  let dirty = false, wait = false;
  const form = el('form', { oninput: () => { dirty = true; }, onsubmit: async (e) => {
    e.preventDefault();
    if (wait) return;
    wait = true;
    error.hidden = true;
    button.disabled = cancel.disabled = true;
    const say = (t) => { button.textContent = t; };
    say('저장하는 중…');
    try { await working(() => onsave(form, say)); box_.close(); } catch (err) { error.textContent = err.message; error.hidden = false; error.scrollIntoView({ block: 'nearest' }); }
    wait = false;
    button.disabled = cancel.disabled = false;
    say('저장');
  } }, content, error, el('div', { class: 'm-actions' }, cancel, button));
  form.addEventListener('change', () => { dirty = true; });
  const box_ = dialog(title, form), leave = () => { if (!wait && (!dirty || confirm('저장하지 않은 내용이 사라집니다. 닫을까요?'))) box_.close(); };
  box_.classList.add('big');
  cancel.addEventListener('click', leave);
  box_.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  return box_;
}
function edit(kind, x) {
  const k = KINDS[kind], now = x || (['notices', 'photos', 'records'].includes(kind) ? { date: dayNow() } : {}), fields = k.fields.filter((f) => f[2] !== 'art' || g.added).map((f) => field(f, now[f[0]]));
  formDialog(x ? `${k.one} 수정` : `${k.one} 추가`, fields.map((f) => f.node), async (form, say) => {
    const next = { ...x, id: x?.id || newId(), ...(!x && { added: dayNow() }) }; // added: 회원 화면에서 7일 동안 new를 붙이는 기준
    for (const f of fields) next[f.key] = f.read(form);
    if (kind === 'schedule' && next.end) { if (!isFull(next.start) || !isFull(next.end)) throw new Error('마지막 날을 적으려면 날짜를 모두 2026-10-09처럼 적어 주세요.'); if (next.end < next.start) throw new Error('마지막 날이 시작하는 날보다 빠릅니다.'); }
    if (kind === 'schedule' && next.due) { if (!isFull(next.due)) throw new Error('참석 답 마감일은 2026-10-09처럼 날짜까지 적어 주세요.'); if (isFull(next.start) && next.due > next.start) throw new Error('참석 답 마감일이 모임 날짜보다 늦습니다.'); }
    if (kind === 'cover' && next.since && !isFull(next.since)) throw new Error('모임을 시작한 날은 2005-02-20처럼 적어 주세요.');
    const picked = fields.filter((f) => f.file?.());
    if (picked.length) { const { ids } = await uploadPhotos(api, picked.map((f) => f.file()), say, kind === 'cover'); picked.forEach((f, i) => { next[f.key] = ids[i]; }); }
    for (const f of fields) if (f.pos) { const v = f.pos(); if (v && next[f.key]) next[POS[f.key]] = v; else delete next[POS[f.key]]; }
    if (kind === 'cover') { delete next.id; delete next.added; if (next.img !== d.cover.img) next.alt = ''; }
    say('저장하는 중…');
    await save(change((n) => { if (kind === 'cover') n.cover = next; else if (x) n[kind] = n[kind].map((y) => (y.id === x.id ? next : y)); else if (ORDERED.has(kind)) n[kind].push(next); else n[kind].unshift(next); }), '저장했습니다. 회원 화면에 바로 나옵니다.');
  });
}
const dayNow = () => { const t = today(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };

// 사진 여러 장을 같은 날짜, 구분, 주소로 한꺼번에 올립니다.
function many() {
  const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: () => {
    const files = [...pick.files].slice(0, 40), urls = files.map((f) => URL.createObjectURL(f));
    if (!files.length) return;
    const common = [['date', '날짜', 'day', DAY_HINT], ['place', '장소', 'text'], ['kind', '구분', 'kind'], ['album', '앨범', 'album'], ['url', '게시물 주소', 'url']].map((f) => field(f, f[0] === 'date' ? dayNow() : ''));
    const titles = files.map((_, i) => el('input', { maxlength: 200, placeholder: '제목', 'aria-label': `${i + 1}번째 사진 제목` }));
    const w = formDialog(`사진 ${files.length}장 올리기`, [el('p', {}, '아래 내용은 모든 사진에 똑같이 들어갑니다. 올린 뒤 하나씩 고칠 수 있습니다.'), common.map((f) => f.node), el('ul', { class: 'items' }, files.map((_, i) => el('li', {}, el('img', { src: urls[i], alt: '', class: 'thumb' }), el('div', { class: 'what m-field' }, titles[i]))))], async (form, say) => {
      const same = Object.fromEntries(common.map((f) => [f.key, f.read(form)])), { ids } = await uploadPhotos(api, files, say);
      await save(change((n) => n.photos.unshift(...ids.map((img, i) => ({ id: newId(), added: dayNow(), img, title: titles[i].value.trim(), ...same })))), `사진 ${files.length}장을 올렸습니다.`);
    });
    w.addEventListener('close', () => urls.forEach((u) => URL.revokeObjectURL(u)));
  } });
  pick.click();
}

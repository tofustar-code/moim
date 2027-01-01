// 회원 화면. 모든 모임이 이 파일 하나를 함께 쓰고, 내용은 관리자 화면에서 고칩니다.
import { $, dialog, dress, el, esc, link, toast } from './common.js?v=27';
import { named } from './named.js?v=27';
import { GROUPS } from './groups.js?v=27';
import { WHICH, known, bandNew, bandPic, enter, photoUrl, sendPack, sendRsvp, watchPhotos } from './member.js?v=27';
import { FEE_GROUPS, asDate, asking, dayText, isFull, isPast, lastDay, late, newest, nudge, silent, today, posCss, sortLinks, menuOf, partName, visible, bandLink as bandOf, cafeLink as cafeOf, addressLink } from './model.js?v=27';

const out = 'target="_blank" rel="noopener noreferrer"', DAY = 864e5, FIRST_PHOTOS = 12, FIRST_YEARS = 4;
const pic = (id, alt = '', full = false, pos = '') => `<img ${pos ? `data-pos="${esc(pos)}"` : ''} data-photo="${esc(id)}" ${full ? `data-full="${full}"` : ''} alt="${esc(alt)}" decoding="async">`;
const more = (u, label) => (u ? `<a class="more" href="${link(u)}" ${out}>${label}</a>` : '');
// 넣은 지 7일이 안 된 글, 바로가기, 사진, 기록에 붙는 new. 예전에 넣은 공지는 적힌 날짜로 봅니다
const newTag = (day) => { const n = isFull(day) ? Math.round((today() - asDate(day)) / DAY) : -1; return n >= 0 && n < 7 ? ' <em class="tag new">new</em>' : ''; };
const GROUP = document.documentElement.dataset.group, YOUNG = GROUP === 'young'; // 영앤부는 여행 수첩 모양입니다
const MENU = GROUPS.find((g) => g.id === GROUP)?.menu; // 처음 상단 메뉴. 관리자 화면에서 바꾼 것이 있으면 그것을 씁니다(model.js의 menuOf)
// 다녀온 곳 지도. 로그인 화면은 지도를 기다리지 않습니다. 다시 들어온 기기에서는 보관한 파일이라 바로 읽힙니다
let atlas = null, loading = null;
const needAtlas = () => (loading ||= import('./atlas.js?v=27').then((m) => { atlas = m; if ($('#map .body')) redraw('map'); }, () => { loading = null; }));
let data, me, rsvp, preview, fee, ledger, people, band, pack, stamps = []; // pack: 여행 준비물(영앤부), people: 총무에게만 오는 회원 명단, band: 밴드에서 온 사진
const view = { filter: '', word: '', all: false, kind: '', years: false, atlas: '', stamps: false }; // 골라 보기 상태

// ---------- 표지 ----------
function since(s) {
  if (!isFull(s)) return '';
  const from = asDate(s), now = today();
  const years = now.getFullYear() - from.getFullYear() - (now < new Date(now.getFullYear(), from.getMonth(), from.getDate()) ? 1 : 0);
  return `<p class="since">${from.getFullYear()}년 ${from.getMonth() + 1}월 ${from.getDate()}일부터 ${years > 0 ? `${years}년, ` : ''}${(Math.round((now - from) / DAY) + 1).toLocaleString('ko-KR')}일째</p>`;
}
// 영앤부 표지의 여권 칸: 시작한 날, 함께한 날, 남긴 사진
function passport(s) {
  const next = nextTrip(), left = next && daysTo(next);
  const list = [next && ['다음 여행', left > 0 ? `${left}일 남음` : left === 0 ? '오늘 출발' : '여행 중'], isFull(s) && ['시작한 날', s.split('-').map(Number).join('. ') + '.'], isFull(s) && ['함께한 날', `${(Math.round((today() - asDate(s)) / DAY) + 1).toLocaleString('ko-KR')}일`], data.photos.length && ['남긴 사진', `${data.photos.length.toLocaleString('ko-KR')}장`]].filter(Boolean);
  return list.length ? `<dl class="pass">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '';
}
function cover() {
  const c = data.cover, imgs = [[c.img, c.pos], [c.img2, c.pos2], [c.img3, c.pos3]].filter(([id]) => id);
  return `<section class="cover${imgs.length ? '' : ' plain'}"><div class="wrap"><div><h1></h1>${c.text ? `<p>${esc(c.text)}</p>` : ''}${YOUNG ? passport(c.since) : since(c.since)}</div>
    ${imgs.length ? `<figure class="n${imgs.length}">${imgs.map(([id, pos], i) => pic(id, i ? '' : c.alt, 'cover', pos)).join('')}${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ''}</figure>` : ''}</div></section>`;
}

// ---------- 다음 모임 ----------
const daysTo = (s) => Math.round((asDate(s.start) - today()) / DAY);
const nextTrip = () => data.schedule.filter((s) => !isPast(s) && !s.cancelled && isFull(s.start)).sort((a, b) => a.start.localeCompare(b.start))[0];
const span = (s) => dayText(s.start) + (s.end && s.end !== s.start ? ` ~ ${dayText(s.end)}` : '');
function dueLine(s, mine) {
  if (!isFull(s.due)) return '';
  const left = Math.round((asDate(s.due) - today()) / DAY);
  return `<p class="due${left >= 0 && !mine ? ' call' : ''}">${left < 0 ? `참석 답은 ${dayText(s.due)}까지 받았습니다. 지금 답하거나 바꾸면 총무에게도 알려 주세요.` : `${dayText(s.due)}까지 답해 주세요. ${left ? `${left}일 남았습니다.` : '오늘이 마감입니다.'}`}</p>`;
}
// 총무에게만 보이는 부분
function waiting(s) {
  if (!people) return '';
  const left = silent(s, rsvp, people), slow = late(s, rsvp);
  return `<div class="wait"><b>${left.length ? `아직 답하지 않은 회원 ${left.length}명` : '모든 회원이 답했습니다'}</b>${left.length ? `<p>${left.map((p) => esc(p.name)).join(', ')}</p>` : ''}${slow.length ? `<p>마감 뒤에 답한 회원: ${slow.map((r) => `${esc(r.name)}(${r.yes ? '참석' : '불참'})`).join(', ')}</p>` : ''}<small>총무에게만 보입니다.</small>${left.length ? `<button type="button" class="more" data-nudge="${esc(s.id)}">알림 글 복사</button>` : ''}</div>`;
}
function answers(s) {
  const list = rsvp.filter((r) => r.e === s.id), yes = list.filter((r) => r.yes), no = list.length - yes.length, mine = list.find((r) => r.u === me.id);
  const b = (v, t) => `<button type="button" data-event="${esc(s.id)}" data-answer="${v}" aria-pressed="${Boolean(mine) && mine.yes === (v === 'yes')}" ${preview ? 'disabled' : ''}>${t}</button>`;
  return `<div class="rsvp">${dueLine(s, mine)}<div>${b('yes', '참석')}${b('no', '불참')}</div><p>${yes.length ? `참석 ${yes.length}명: ${yes.map((r) => esc(r.name)).join(', ')}` : '아직 참석을 알린 회원이 없습니다.'}${no ? `<br>불참 ${no}명` : ''}</p>${waiting(s)}</div>`;
}
function schedule() {
  const list = data.schedule.filter((s) => !isPast(s)).sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  if (!data.schedule.length) return YOUNG ? '<p class="text">다음 여행이 정해지면 남은 날과 준비물이 여기에 나옵니다. 모임 관리의 영앤부 내용에서 일정을 넣어 주세요.</p>' : '';
  const next = list.find((s) => !s.cancelled && isFull(s.start)), rest = list.filter((s) => s !== next), ask = asking(data.schedule);
  const left = next && Math.round((asDate(next.start) - today()) / DAY);
  const main = next ? `<div class="next${next.img ? ' has-pic' : ''}"><div>
      <p class="dday">${left > 0 ? `${left}일 남았습니다` : left === 0 ? '오늘입니다' : '지금 진행 중입니다'}</p>
      <h3>${esc(next.name)}</h3><p class="when">${span(next)}${next.place ? `<br>${esc(next.place)}` : ''}</p>${next.note ? `<p class="text">${esc(next.note)}</p>` : ''}
      <p class="acts">${more(next.url, '공지 보기')}<button type="button" class="more" data-ics="${esc(next.id)}">내 달력에 넣기</button></p>${answers(next)}</div>
      ${next.img ? pic(next.img, `${next.name} 안내 그림`, true) : ''}</div>` : '<p class="text">새 일정이 정해지면 알려 드리겠습니다.</p>';
  return main + (next ? packing(next) : '') + (rest.length ? `<ul class="later">${rest.map((s) => `<li${s.cancelled ? ' class="off"' : ''}><b>${esc(s.name)}</b><span>${s.cancelled ? '취소' : span(s) || '날짜 미정'}</span>${s.note ? `<p>${esc(s.note)}</p>` : ''}${ask.includes(s) ? answers(s) : ''}</li>`).join('')}</ul>` : '');
}
// ---------- 준비물 나누기(영앤부) ----------
const whoList = (now) => [['', '함께'], ...pack.people.map((p) => [p.id, p.name])].map(([v, t]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('');
const packFor = (id) => pack.list.filter((x) => x.e === id);
function packList(s) {
  const list = packFor(s.id), done = list.filter((x) => x.done).length, off = preview ? ' disabled' : '', old = pack.list.filter((x) => x.e !== s.id).at(-1);
  const each = [...pack.people, { id: '', name: '함께' }].map((p) => [p.name, list.filter((x) => x.who === p.id)]).filter(([, l]) => l.length).map(([n, l]) => `${esc(n)} ${l.filter((x) => x.done).length}/${l.length}`).join(', ');
  return `<p class="text" role="status">${!list.length ? '아직 넣은 준비물이 없습니다.' : done === list.length ? `${list.length}가지를 모두 챙겼습니다.` : `${list.length}가지 가운데 ${done}가지를 챙겼습니다. ${each}`}</p>${list.length ? `<ul>${list.map((x) => `<li${x.done ? ' class="done"' : ''}><label><input type="checkbox" data-pack="${esc(x.id)}"${x.done ? ' checked' : ''}${off}><span>${esc(x.item)}</span></label><select data-who="${esc(x.id)}" aria-label="${esc(x.item)} 맡을 사람"${off}>${whoList(x.who)}</select><button type="button" data-unpack="${esc(x.id)}" aria-label="${esc(x.item)} 지우기"${off}>×</button></li>`).join('')}</ul>` : ''}
    ${preview ? '' : `<p class="acts">${list.length < 6 ? '<button type="button" class="more" data-kit="base">기본 준비물 넣기</button>' : ''}${old && list.length < 6 ? `<button type="button" class="more" data-kit="${esc(old.e)}">지난 여행 준비물 가져오기</button>` : ''}</p>`}`;
}
const packing = (s) => (!YOUNG || !pack ? '' : `<section class="pack" data-event-id="${esc(s.id)}"><h3>준비물 나누기</h3><div id="pack-list">${packList(s)}</div>${preview ? '' : `<form id="pack-add"><input name="item" maxlength="40" autocomplete="off" required placeholder="예: 여권" aria-label="준비물"><select name="who" aria-label="맡을 사람">${whoList('')}</select><button class="more">추가</button></form>`}</section>`);
// 누르면 화면을 먼저 바꾸고 차례로 저장합니다. 저장하지 못하면 마지막으로 저장된 모습으로 되돌립니다
let packJobs = 0, packLine = Promise.resolve(), packSafe = null;
function packDo(body, change) {
  const paint = () => { const s = nextTrip(), box = $('#pack-list'); if (s && box) { const on = document.activeElement, key = ['pack', 'who'].find((k) => on?.dataset?.[k]), id = key && on.dataset[key]; box.innerHTML = packList(s); if (id) box.querySelector(`[data-${key}="${id}"]`)?.focus(); } };
  packSafe ||= structuredClone(pack);
  pack = structuredClone(pack);
  change(pack); paint(); packJobs++;
  packLine = packLine.then(() => sendPack(body)).then((got) => { packSafe = got; }, (e) => { toast(e.message); }).then(() => { if (!--packJobs) { pack = packSafe; packSafe = null; paint(); } });
}
function packAdd(items) {
  const s = nextTrip(), had = new Set(packFor(s.id).map((x) => x.item.replace(/\s/g, ''))), add = items.filter((x) => x.item && !had.has(x.item.replace(/\s/g, ''))).slice(0, 40).map((x, i) => ({ id: `k${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 7)}`, item: x.item, who: x.who || '' }));
  if (!add.length) return toast('이미 들어 있는 준비물입니다.');
  packDo({ event: s.id, add }, (p) => { p.list.push(...add.map((x) => ({ ...x, e: s.id, done: 0 }))); });
}
$('main').addEventListener('change', (e) => {
  const { pack: id, who } = e.target.dataset;
  if (id) { const done = e.target.checked ? 1 : 0; packDo({ set: { id, done } }, (p) => { p.list.find((x) => x.id === id).done = done; }); }
  if (who) { const v = e.target.value; packDo({ set: { id: who, who: v } }, (p) => { p.list.find((x) => x.id === who).who = v; }); }
});
$('main').addEventListener('submit', (e) => {
  if (e.target.id !== 'pack-add') return;
  e.preventDefault();
  const f = e.target.elements;
  packAdd([{ item: f.item.value.normalize('NFC').trim(), who: f.who.value }]);
  f.item.value = ''; f.item.focus();
});

// ---------- 다녀온 곳 ----------
// 사진, 기록, 지난 일정, 밴드 사진의 제목과 장소에서 지명을 찾습니다. 경조사와 회원 소식은 나들이가 아니므로 뺍니다
const NEWS = /경조|소식|애사|경사/;
const bandPics = () => (data.opt.band === false ? [] : band?.photos || []); // 관리자가 밴드 사진을 숨길 수 있습니다
function map() {
  if (!atlas) { needAtlas(); return '<p class="text map-wait" role="status">지도를 펼치는 중입니다…</p>'; }
  const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, next = nextTrip(), now = day(Date.now()), list = [...data.photos.filter((p) => !NEWS.test(p.kind || '')), ...data.records.filter((r) => !NEWS.test(r.kind || '')), ...data.schedule.filter((s) => !s.cancelled && isFull(s.start) && isPast(s)).map((s) => ({ title: s.name, place: s.place, date: s.start, url: s.url, spot: s.spot })), ...bandPics().map((p) => ({ k: p.k, src: p.u, title: p.title || '', date: p.t ? day(p.t) : '', url: bandLink()?.url || '' }))];
  stamps = atlas.stampsOf(list, now);
  return atlas.atlas(stamps, next ? atlas.findPlaces(`${next.name} ${next.place || ''}`) : [], view.atlas, view.stamps, dayText);
}
function calendarFile(s) {
  const d = (t) => `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`, end = lastDay(s), t = (v) => String(v || '').replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
  end.setDate(end.getDate() + 1);
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//moim//KO', 'BEGIN:VEVENT', `UID:${s.id}@moim`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d(asDate(s.start))}`, `DTEND;VALUE=DATE:${d(end)}`, `SUMMARY:${t(`${data.cover.title || document.title} ${s.name}`)}`, `LOCATION:${t(s.place)}`, `DESCRIPTION:${t(s.note)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: `${s.name}.ics` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- 공지, 안내, 바로가기 ----------
const post = (n, open) => `<details class="post"${open ? ' open' : ''}><summary><b>${esc(n.title)}</b>${n.pin ? '<span class="tag">중요</span>' : ''}${newTag(n.added || n.date)}${n.date ? `<time>${dayText(n.date)}</time>` : ''}</summary>
  <div>${n.img ? pic(n.img, '', true) : ''}${n.body ? `<p class="text">${esc(n.body)}</p>` : ''}${more(n.url, '자세히 보기')}</div></details>`;
const notices = () => [...data.notices].sort((a, b) => Boolean(b.pin) - Boolean(a.pin) || newest(a, b)).map((n, i) => post(n, i === 0)).join('');
const pages = () => data.pages.map((p) => post(p)).join('');
// 회비 화면이 있으면 예전 '회비' 문서 버튼 자리에 넣습니다.
const feePage = () => `fee.html${WHICH}${preview ? '#admin' : ''}`;
const ledgerPage = () => (preview ? 'gagyebu.html#admin' : 'gagyebu.html');
const bandLink = () => bandOf(data), cafeLink = () => cafeOf(data);
// 상단 메뉴 하나하나: 화면 안의 영역이면 at, 다른 화면이면 own, 바깥 주소면 url이 있습니다
function menuItem(k, parts) {
  if (k.name) return { url: k.url, name: k.name, button: !k.plain };
  if (k === 'band') return bandLink() && { ...bandLink(), name: '밴드' };
  if (k === 'cafe') return cafeLink() && { ...cafeLink(), name: '카페' };
  if (k === 'address') return addressLink(data) && { ...addressLink(data), name: '주소록' };
  if (k === 'fee') return fee && { name: '회비', own: feePage() };
  if (k === 'ledger') return ledger && { name: '가계부', own: ledgerPage() };
  const part = parts.find(([s]) => s.id === k);
  return part && { name: nameOf(part[0]), at: k };
}
const anchor = (l) => `<a href="${l.at ? `#${l.at}` : l.own || link(l.url)}" ${l.at || l.own ? '' : out}${l.button ? ' class="room"' : ''}><b>${esc(l.name)}${newTag(l.added)}</b></a>`;
// 상단 메뉴에 나오지 않는 바로가기
const papers = (menu) => data.links.filter((l) => !menu.some((m) => m.url && m.url === l.url) && !(fee && l.name.trim() === '회비') && !(ledger && l.name.trim() === '가계부'));
function linkList() {
  if (ledger) { // 예전 '가계부' 문서 버튼이 있으면 그 자리에, 없으면 맨 앞에 넣습니다
    const at = data.links.findIndex((l) => l.name.trim() === '가계부'), rest = data.links.filter((l) => l.name.trim() !== '가계부');
    rest.splice(Math.max(0, at), 0, { name: '가계부', own: ledgerPage() });
    return rest;
  }
  if (!fee) return data.links;
  const at = data.links.findIndex((l) => l.name === '회비'), rest = data.links.filter((l) => l.name !== '회비');
  rest.splice(Math.max(0, at), 0, { name: '회비', own: feePage() });
  return sortLinks(rest);
}
// 상단 오른쪽에 모읍니다. 두 개까지는 버튼으로 바로 보이고, 셋부터는 '바로가기'를 눌러 펼칩니다.
function drawGo(section) {
  const list = section.hidden ? [] : linkList(), fold = list.length > 2, a = (l) => `<a href="${l.own || link(l.url)}" ${l.own ? '' : out}><b>${esc(l.name)}${newTag(l.added)}</b>${l.note && fold ? `<span>${esc(l.note)}</span>` : ''}</a>`;
  $('#go').hidden = !list.length;
  $('#go').innerHTML = fold ? `<details><summary>${esc(nameOf(section))}${list.map((l) => newTag(l.added)).find(Boolean) || ''}</summary><ul>${list.map((l) => `<li>${a(l)}</li>`).join('')}</ul></details>` : list.map(a).join('');
}
const closeGo = (back) => { const d = $('#go details[open]'); if (d) { d.open = false; if (back) $('summary', d).focus(); } };
document.addEventListener('click', (e) => { if (!e.target.closest('#go summary')) closeGo(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeGo(true); });

// 상단 메뉴로 옮겨 갈 때: 가는 동안 사진이 그려져 자리가 밀리면, 멈춘 뒤에 그 영역의 맨 위로 다시 맞춥니다
let trip = 0;
$('#menu').addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'), to = a && document.getElementById(a.hash.slice(1));
  if (!to) return;
  e.preventDefault();
  history.replaceState(null, '', a.hash);
  const my = ++trip, gap = () => to.getBoundingClientRect().top - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0), stop = () => { trip++; };
  for (const k of ['wheel', 'touchstart', 'keydown']) addEventListener(k, stop, { once: true, passive: true });
  to.scrollIntoView();
  let last = NaN, calm = 0, left = 60;
  const check = () => {
    if (my !== trip || !left--) return;
    calm = scrollY === last ? calm + 1 : 0; last = scrollY;
    if (calm >= 2 && (gap() < -4 || (gap() > 4 && scrollY + innerHeight < document.documentElement.scrollHeight - 4))) { scrollBy({ top: gap(), behavior: 'instant' }); calm = 0; }
    setTimeout(check, 100);
  };
  setTimeout(check, 100);
});

// ---------- 사진 ----------
const firstPhotos = () => (data.opt.first === 0 ? Infinity : data.opt.first || FIRST_PHOTOS); // 처음에 보일 사진 수
let shown = []; // 지금 목록에 있는 사진. 크게 보기에서 앞뒤로 넘길 때 씁니다
const chips = (name, list, on) => (list.length > 2 ? `<div class="chips" data-chips="${name}" role="group" aria-label="골라 보기">${list.map(([v, t]) => `<button type="button" data-value="${esc(v)}" aria-pressed="${v === on}">${esc(t)}</button>`).join('')}</div>` : '');
// 밴드에 올린 사진. 기기에서 바로 열고, 열리지 않으면 작은 크기 → 원래 크기 → 서버 순서로 받습니다
let bandShown = [], small = true;
const sized = (u) => (small && !u.includes('?') ? `${u}?type=w640` : u);
const bandList = () => { const to = bandLink()?.url || ''; return bandPics().map((p) => { const d = new Date(p.t); return { k: p.k, src: p.u, title: p.title || '밴드 사진', date: p.t ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '', url: to }; }); };
function film() {
  if (!bandPics().length) return '';
  const to = bandLink()?.url || '';
  bandShown = bandList();
  return `<section class="from-band"><div class="group"><h3>밴드에 올린 사진</h3>${more(to, '밴드에서 보기')}</div><ul class="film" tabindex="0" aria-label="밴드에 올린 사진">${bandShown.map((p, i) => `<li><button type="button" class="pic" data-film="${i}" aria-label="${esc(p.title)}, 크게 보기"><img data-band="${esc(p.k)}" src="${esc(sized(p.src))}" alt="" loading="lazy" decoding="async"></button><b>${esc(p.title)}${newTag(p.date)}</b>${p.date ? `<small>${dayText(p.date)}</small>` : ''}</li>`).join('')}</ul></section>`;
}
$('main').addEventListener('error', async (e) => {
  const img = e.target, p = img.dataset?.band && bandShown.find((x) => x.k === img.dataset.band);
  if (!p) return;
  const step = img.dataset.step = +(img.dataset.step || 0) + 1;
  if (step === 1 && img.src !== p.src) { small = false; img.src = p.src; return; }
  if (step > 2) return img.closest('li').remove();
  img.dataset.step = 2;
  try { img.src = await bandPic(p.k); } catch { img.closest('li')?.remove(); }
}, true);
// ---------- 모임 앨범 ----------
// 관리자가 만든 앨범을 표지로 보입니다. 만든 앨범이 없으면 사진을 연도별로, 사진도 없으면 밴드 사진을 묶습니다
let books = [];
function albums() {
  const all = [...data.photos].sort(newest);
  books = data.albums.map((a) => ({ name: a.name, period: a.period, url: a.url, pics: all.filter((p) => p.album === a.id) }));
  if (data.autoAlbums) {
    books = [...new Set(all.map((p) => (p.date || '').slice(0, 4)))].map((y) => ({ name: y ? `${y}년` : '그 밖의 사진', pics: all.filter((p) => (p.date || '').slice(0, 4) === y) }));
    if (!books.length && bandPics().length) { bandShown = bandList(); books = [{ name: '밴드에 올린 사진', url: bandLink()?.url, pics: bandShown }]; }
  }
  if (!books.length) return data.autoAlbums ? '<p class="text">아직 올린 앨범이 없습니다. 사진을 올리면 여기에 앨범으로 모입니다.</p>' : '';
  return `<ul class="grid books">${books.map((b, i) => {
    const top = b.pics.find((p) => p.big || p.wide) || b.pics[0], face = top ? (top.src ? `<img data-band="${esc(top.k)}" src="${esc(sized(top.src))}" alt="" loading="lazy" decoding="async">` : pic(top.img)) : `<span>${b.url ? '앨범 열기' : '사진을 기다리는 중'}</span>`, label = esc(b.name);
    return `<li>${top ? `<button type="button" class="pic" data-book="${i}" aria-label="${label} 앨범 열기">${face}</button>` : b.url ? `<a class="pic none" href="${link(b.url)}" ${out} aria-label="${label} 앨범 열기">${face}</a>` : `<div class="pic none">${face}</div>`}<b>${label}</b><small>${[b.period && esc(b.period), b.pics.length && `사진 ${b.pics.length}장`].filter(Boolean).join(', ')}</small></li>`;
  }).join('')}</ul>`;
}
function openBook(b) {
  const d = dialog(b.name, b.period && el('p', {}, b.period), el('ul', { class: 'grid' }, b.pics.map((p, i) => el('li', {}, el('button', { type: 'button', class: 'pic', 'aria-label': `${p.title || '사진'}, 크게 보기`, onclick: () => zoom(i, b.pics) }, p.src ? el('img', { src: sized(p.src), alt: '', loading: 'lazy' }) : el('img', { 'data-photo': p.img, alt: '' })), el('b', {}, p.title || ''), el('small', {}, [dayText(p.date), p.place].filter(Boolean).join(', '))))),
    el('div', { class: 'm-actions' }, b.url && el('a', { class: 'more', href: link(b.url), target: '_blank', rel: 'noopener noreferrer' }, '앨범 전체 보기'), el('button', { type: 'button', class: 'm-main', onclick: () => d.close() }, '닫기')));
  d.classList.add('book-open');
  watchPhotos(d);
}
// 지난해들의 같은 달에 찍은 사진 한 장. 날마다 다른 사진을 고릅니다
function memory() {
  const now = today(), list = data.photos.filter((p) => p.img && +(p.date || '').slice(5, 7) === now.getMonth() + 1 && +p.date.slice(0, 4) < now.getFullYear());
  if (!(data.opt.memory ?? YOUNG) || !list.length) return '';
  const p = list[Math.floor(now / DAY) % list.length], n = now.getFullYear() - +p.date.slice(0, 4);
  return `<section class="memory">${pic(p.img, p.title || '', true)}<div><h3>${n}년 전 이맘때</h3><p><b>${esc(p.title || '')}</b>${[dayText(p.date), p.place].filter(Boolean).map((t) => `<br>${esc(t)}`).join('')}</p>${more(p.url, '그날의 글 보기')}</div></section>`;
}
function photos() {
  if (!data.photos.length) return film() || (MENU ? '<p class="text">아직 올린 사진이 없습니다. 사진을 올리면 여기에 모입니다.</p>' : '');
  const kinds = [...new Set(data.photos.map((p) => p.kind).filter(Boolean))], tools = chips('filter', [['', '전체'], ...kinds.map((k) => [`k:${k}`, k]), ...data.albums.map((a) => [`a:${a.id}`, a.name])], view.filter);
  return `${memory()}${film()}<div class="tools">${tools}${data.photos.length > 8 ? `<input type="search" id="word" placeholder="제목, 장소, 연도" aria-label="사진 검색" value="${esc(view.word)}">` : ''}</div><div id="photo-list">${photoList()}</div>`;
}
function photoList() {
  const word = view.word.replace(/\s/g, '').toLowerCase(), [type, value] = [view.filter[0], view.filter.slice(2)];
  const albumOf = (p) => data.albums.find((a) => a.id === p.album);
  shown = [...data.photos].sort(newest).filter((p) => (!type || (type === 'k' ? p.kind === value : p.album === value)) && (!word || [p.date, dayText(p.date), p.title, p.title2, p.place, p.kind, albumOf(p)?.name].join('').replace(/\s/g, '').toLowerCase().includes(word)));
  if (!shown.length) return '<p class="text">찾는 사진이 없습니다.</p>';
  // 같은 연도끼리 묶고, 여행 앨범은 따로 묶습니다
  const groups = new Map();
  for (const p of shown) { const a = albumOf(p), key = a ? `a${a.id}` : `y${(p.date || '').slice(0, 4)}`; if (!groups.has(key)) groups.set(key, { a, y: (p.date || '').slice(0, 4), list: [] }); groups.get(key).list.push(p); }
  shown = [...groups.values()].flatMap((g) => g.list);
  let room = view.all ? Infinity : firstPhotos(), html = '';
  for (const g of groups.values()) {
    if (room <= 0) break;
    html += `<section class="page${g.a ? ' trip' : ''}"><div class="group"><h3>${g.a ? esc(g.a.name) : g.y || '그 밖의 사진'}${g.a?.period ? `<small>${esc(g.a.period)}</small>` : ''}</h3>${more(g.a?.url, '앨범 전체 보기')}</div><ul class="grid">${g.list.slice(0, room).map(card).join('')}</ul></section>`;
    room -= g.list.length;
  }
  return html + (!view.all && shown.length > firstPhotos() ? `<button type="button" class="wide" id="all-photos">사진 ${shown.length - firstPhotos()}장 더 보기</button>` : '');
}
function card(p) {
  const label = esc(p.title || '사진'), n = shown.indexOf(p), info = [dayText(p.date), p.place].filter(Boolean).join(', ');
  const open = p.url ? `<a class="pic" href="${link(p.url)}" ${out} aria-label="${label}, 게시물 열기">${pic(p.img)}</a><button type="button" class="zoom" data-zoom="${n}" aria-label="${label}, 크게 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg></button>` : `<button type="button" class="pic" data-zoom="${n}" aria-label="${label}, 크게 보기">${pic(p.img)}</button>`;
  return `<li${p.big ? ' class="big"' : p.wide ? ' class="broad"' : ''}><div class="box">${p.big || p.wide ? open.replace('data-photo', 'data-full data-photo') : open}</div><b>${label}${newTag(p.added)}</b>${info ? `<small>${esc(info)}</small>` : ''}${p.url2 ? `<a class="second" href="${link(p.url2)}" ${out}>${esc(p.title2 || '관련 게시물')}</a>` : ''}</li>`;
}
function zoom(at, shown) {
  const img = el('img', { alt: '' }), title = el('b'), info = el('span'), go = el('a', { target: '_blank', rel: 'noopener noreferrer' }, '게시물 보기');
  let turn = 0;
  const show = async (n) => {
    at = (n + shown.length) % shown.length;
    const p = shown[at], my = ++turn;
    title.textContent = p.title || '';
    info.textContent = `${[dayText(p.date), p.place].filter(Boolean).join(', ')}  ${at + 1} / ${shown.length}`;
    go.hidden = !p.url;
    go.href = p.url || '#';
    img.alt = p.title || '사진';
    img.removeAttribute('src');
    if (p.src) { // 밴드 사진
      img.onerror = async () => { img.onerror = null; try { const u = await bandPic(p.k); if (my === turn) img.src = u; } catch { if (my === turn) toast('사진을 받지 못했습니다.'); } };
      img.src = p.src;
      return;
    }
    img.onerror = null;
    for (const kind of ['smalls', 'photos']) try { const u = await photoUrl(kind, p.img); if (my === turn) img.src = u; } catch { /* 받지 못한 크기는 건너뜁니다 */ }
    if (my === turn && shown.length > 1) photoUrl('smalls', shown[(at + 1) % shown.length].img).catch(() => {});
  };
  const d = el('dialog', { class: 'viewer', 'aria-label': '사진 크게 보기' }, el('div', { class: 'stage' }, img),
    el('div', { class: 'viewer-bar' }, el('p', {}, title, info), go, el('button', { type: 'button', onclick: () => show(at - 1) }, '이전'), el('button', { type: 'button', onclick: () => show(at + 1) }, '다음'), el('button', { type: 'button', onclick: () => d.close() }, '닫기')));
  let x = null;
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
  d.addEventListener('touchstart', (e) => { x = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  d.addEventListener('touchend', (e) => { const by = x === null ? 0 : e.changedTouches[0].clientX - x; if (Math.abs(by) > 60) show(at + (by < 0 ? 1 : -1)); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  show(at);
}

// 도장을 누르면: 사진만 있으면 바로 크게 보고, 글로 남긴 기록이 있으면 사진과 함께 모아 보입니다
function visit(s) {
  const pics = s.items.filter((x) => x.img || x.src), notes = s.items.filter((x) => !x.img && !x.src);
  if (!notes.length) return zoom(0, pics);
  const d = dialog(s.name, pics.length ? el('ul', { class: 'film' }, pics.map((p, i) => el('li', {}, el('button', { type: 'button', class: 'pic', 'aria-label': `${p.title || '사진'}, 크게 보기`, onclick: () => zoom(i, pics) }, p.src ? el('img', { src: sized(p.src), alt: '', loading: 'lazy' }) : el('img', { 'data-photo': p.img, alt: '' })), el('b', {}, p.title || ''), p.date && el('small', {}, dayText(p.date))))) : '',
    el('ul', { class: 'notes' }, notes.map((n) => el('li', {}, el('time', {}, dayText(n.date)), n.url ? el('a', { href: link(n.url), target: '_blank', rel: 'noopener noreferrer' }, n.title) : el('span', {}, n.title)))), el('div', { class: 'm-actions' }, el('button', { type: 'button', class: 'm-main', onclick: () => d.close() }, '닫기')));
  d.classList.add('visit');
  watchPhotos(d);
}

// ---------- 기록 ----------
function records() {
  if (!data.records.length) return '';
  const kinds = [...new Set(data.records.map((r) => r.kind).filter(Boolean))];
  const list = [...data.records].sort(newest).filter((r) => !view.kind || r.kind === view.kind), years = [...new Set(list.map((r) => (r.date || '').slice(0, 4)))];
  return chips('kind', [['', '전체'], ...kinds.map((k) => [k, k])], view.kind) + `<div class="years">${(view.years ? years : years.slice(0, FIRST_YEARS)).map((y) => `<div><h3>${y || '그 밖의 기록'}</h3><ul>${list.filter((r) => (r.date || '').slice(0, 4) === y).map((r) => {
    const [, m, d] = (r.date || '').split('-').map(Number), in_ = `<time>${m ? `${m}. ${d ? `${d}.` : ''}` : ''}</time><b>${esc(r.title)}${newTag(r.added)}</b>${r.kind ? `<span>${esc(r.kind)}</span>` : ''}`;
    return `<li>${r.url ? `<a href="${link(r.url)}" ${out}>${in_}</a>` : `<div>${in_}</div>`}</li>`;
  }).join('')}</ul></div>`).join('')}</div>${!view.years && years.length > FIRST_YEARS ? '<button type="button" class="wide" id="all-years">이전 기록 더 보기</button>' : ''}`;
}

// ---------- 그리기 ----------
const make = { schedule, notices, albums, photos, records, pages, map };
const nameOf = (s) => partName(GROUP, data, s.id);
function draw(next) {
  if (next) { ({ data, me, rsvp, preview, fee, ledger, people } = next); if (next.band || !band) band = next.band; if (!packJobs) pack = next.pack; data = visible(data); }
  fee ||= FEE_GROUPS.includes(GROUP);
  ledger ||= Boolean(GROUPS.find((g) => g.id === GROUP)?.ledger); // 연결하기 전에도 가계부 버튼이 나옵니다
  const parts = data.sections.filter((s) => !s.hidden && s.id !== 'links').map((s) => [s, make[s.id]()]).filter(([, html]) => html);
  dress(data.cover);
  if (data.cover.title) document.title = data.cover.title;
  // 상단 메뉴를 정한 모임은 그대로 한 줄에 놓고, 나머지 바로가기는 맨 아래에 모읍니다
  const links = data.sections.find((s) => s.id === 'links') || { id: 'links' }, menu = menuOf(GROUP, data)?.map((k) => menuItem(k, parts)).filter(Boolean);
  if (menu) {
    $('#menu').hidden = YOUNG; $('#go').hidden = !YOUNG;
    $(YOUNG ? '#go' : '#menu').innerHTML = menu.map(anchor).join('');
  } else {
    $('#menu').innerHTML = parts.map(([s]) => `<a href="#${s.id}">${esc(nameOf(s))}</a>`).join('');
    drawGo(links);
  }
  $('main').innerHTML = cover() + parts.map(([s, html]) => `<section class="part ${s.id}" id="${s.id}"><div class="wrap"><h2>${esc(nameOf(s))}</h2><div class="body">${html}</div></div></section>`).join('');
  for (const box of ['.brand', '#foot', '.cover h1']) $(box).replaceChildren(...named(data.cover.title || document.title));
  document.querySelectorAll('.cover [data-pos]').forEach((img) => { img.style.objectPosition = posCss(img.dataset.pos); });
  const rest = menu && !links.hidden ? papers(menu) : [];
  if (rest.length) {
    $('main').insertAdjacentHTML('beforeend', `<section class="papers" id="papers"><div class="wrap"><h2>${esc(nameOf(links))}</h2><ul>${rest.map((l) => `<li><a href="${link(l.url)}" ${out}>${esc(l.name)}</a></li>`).join('')}</ul></div></section>`);
  }
  watchPhotos();
  if (band && !preview && !asked) { asked = true; bandNew().then((got) => { if (got) { band = got; if ($('#photos .body') || $('#albums .body')) { for (const id of ['albums', 'photos', 'map']) if ($(`#${id} .body`)) redraw(id); } else draw(); } }); }
}
let asked = false; // 밴드의 새 사진은 들어올 때 한 번만 확인합니다
const redraw = (id) => { $(`#${id} .body`).innerHTML = make[id](); watchPhotos(); };
const redrawPhotos = () => { $('#photo-list').innerHTML = photoList(); watchPhotos(); };

$('main').addEventListener('keydown', (e) => { const g = e.target.closest?.('g[data-stamp]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); visit(stamps[+g.dataset.stamp]); } });
$('main').addEventListener('click', async (e) => {
  const b = e.target.closest('button,g[data-stamp]');
  if (!b) return;
  if (b.dataset.stamp) return visit(stamps[+b.dataset.stamp]);
  if (b.id === 'all-stamps') { view.stamps = true; return redraw('map'); }
  if (b.dataset.unpack) { const id = b.dataset.unpack, x = pack.list.find((y) => y.id === id); packDo({ del: id }, (p) => { p.list = p.list.filter((y) => y.id !== id); }); return toast(`${x.item} 지웠습니다.`, '되돌리기', () => packAdd([x])); }
  if (b.dataset.kit) { const s = nextTrip(), to = atlas.findPlaces(`${s.name} ${s.place || ''}`), old = b.dataset.kit; return packAdd(old === 'base' ? atlas.kit(to.some((p) => p.land !== '한국')).map((item) => ({ item })) : packFor(old)); }
  if (b.dataset.zoom) return zoom(+b.dataset.zoom, shown);
  if (b.dataset.book) return openBook(books[+b.dataset.book]);
  if (b.dataset.film) return zoom(+b.dataset.film, bandShown);
  if (b.dataset.ics) return calendarFile(data.schedule.find((s) => s.id === b.dataset.ics));
  if (b.id === 'all-photos') { view.all = true; return redrawPhotos(); }
  if (b.id === 'all-years') { view.years = true; return redraw('records'); }
  const chip = b.closest('[data-chips]');
  if (chip) {
    if (chip.dataset.chips === 'atlas') { view.atlas = b.dataset.value; redraw('map'); return $('#map [aria-pressed=true]')?.focus(); }
    if (chip.dataset.chips === 'kind') { view.kind = b.dataset.value; redraw('records'); return $(`#records [aria-pressed=true]`)?.focus(); }
    view.filter = b.dataset.value;
    chip.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    return redrawPhotos();
  }
  if (b.dataset.nudge) {
    const s = data.schedule.find((x) => x.id === b.dataset.nudge), text = nudge(data.cover.title || document.title, s, silent(s, rsvp, people), location.href.split('#')[0]);
    try { await navigator.clipboard.writeText(text); toast('알림 글을 복사했습니다. 단체방에 붙여 넣으세요.'); } catch { prompt('아래 글을 복사해 주세요.', text); }
    return;
  }
  if (b.dataset.answer) {
    const answer = b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.answer; // 한 번 더 누르면 취소
    document.querySelectorAll('[data-answer]').forEach((x) => { x.disabled = true; });
    try { rsvp = (await sendRsvp(b.dataset.event, answer)).rsvp; toast(answer === 'yes' ? '참석으로 알렸습니다.' : answer ? '불참으로 알렸습니다.' : '답을 취소했습니다.'); } catch (err) { toast(err.message); }
    redraw('schedule');
  }
});
let typing;
$('main').addEventListener('input', (e) => { if (e.target.id === 'word') { clearTimeout(typing); typing = setTimeout(() => { view.word = e.target.value; redrawPhotos(); }, 150); } });

if (MENU && known()) await needAtlas();
enter(draw);

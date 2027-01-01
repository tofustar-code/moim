// 회원 화면. 모든 모임이 이 파일 하나를 함께 쓰고, 내용은 관리자 화면에서 고칩니다.
import { $, dress, el, esc, link, toast } from './common.js?v=23';
import { named } from './named.js?v=23';
import { GROUPS, SECTIONS } from './groups.js?v=23';
import { WHICH, enter, photoUrl, sendRsvp, watchPhotos } from './member.js?v=23';
import { FEE_GROUPS, asDate, asking, dayText, isFull, isPast, lastDay, late, newest, nudge, silent, today, posCss, sortLinks } from './model.js?v=23';

const out = 'target="_blank" rel="noopener noreferrer"', DAY = 864e5, FIRST_PHOTOS = 12, FIRST_YEARS = 4;
const pic = (id, alt = '', full = false, pos = '') => `<img ${pos ? `data-pos="${esc(pos)}"` : ''} data-photo="${esc(id)}" ${full ? `data-full="${full}"` : ''} alt="${esc(alt)}" decoding="async">`;
const more = (u, label) => (u ? `<a class="more" href="${link(u)}" ${out}>${label}</a>` : '');
// 넣은 지 7일이 안 된 글, 바로가기, 사진, 기록에 붙는 new. 예전에 넣은 공지는 적힌 날짜로 봅니다
const newTag = (day) => { const n = isFull(day) ? Math.round((today() - asDate(day)) / DAY) : -1; return n >= 0 && n < 7 ? ' <em class="tag new">new</em>' : ''; };
let data, me, rsvp, preview, fee, ledger, people; // people: 총무에게만 오는 회원 명단
const view = { filter: '', word: '', all: false, kind: '', years: false }; // 골라 보기 상태

// ---------- 표지 ----------
function since(s) {
  if (!isFull(s)) return '';
  const from = asDate(s), now = today();
  const years = now.getFullYear() - from.getFullYear() - (now < new Date(now.getFullYear(), from.getMonth(), from.getDate()) ? 1 : 0);
  return `<p class="since">${from.getFullYear()}년 ${from.getMonth() + 1}월 ${from.getDate()}일부터 ${years > 0 ? `${years}년, ` : ''}${(Math.round((now - from) / DAY) + 1).toLocaleString('ko-KR')}일째</p>`;
}
function cover() {
  const c = data.cover, imgs = [[c.img, c.pos], [c.img2, c.pos2], [c.img3, c.pos3]].filter(([id]) => id);
  return `<section class="cover${imgs.length ? '' : ' plain'}"><div class="wrap"><div><h1></h1>${c.text ? `<p>${esc(c.text)}</p>` : ''}${since(c.since)}</div>
    ${imgs.length ? `<figure class="n${imgs.length}">${imgs.map(([id, pos], i) => pic(id, i ? '' : c.alt, 'cover', pos)).join('')}${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ''}</figure>` : ''}</div></section>`;
}

// ---------- 다음 모임 ----------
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
  if (!data.schedule.length) return '';
  const next = list.find((s) => !s.cancelled && isFull(s.start)), rest = list.filter((s) => s !== next), ask = asking(data.schedule);
  const left = next && Math.round((asDate(next.start) - today()) / DAY);
  const main = next ? `<div class="next${next.img ? ' has-pic' : ''}"><div>
      <p class="dday">${left > 0 ? `${left}일 남았습니다` : left === 0 ? '오늘입니다' : '지금 진행 중입니다'}</p>
      <h3>${esc(next.name)}</h3><p class="when">${span(next)}${next.place ? `<br>${esc(next.place)}` : ''}</p>${next.note ? `<p class="text">${esc(next.note)}</p>` : ''}
      <p class="acts">${more(next.url, '공지 보기')}<button type="button" class="more" data-ics="${esc(next.id)}">내 달력에 넣기</button></p>${answers(next)}</div>
      ${next.img ? pic(next.img, `${next.name} 안내 그림`, true) : ''}</div>` : '<p class="text">새 일정이 정해지면 알려 드리겠습니다.</p>';
  return main + (rest.length ? `<ul class="later">${rest.map((s) => `<li${s.cancelled ? ' class="off"' : ''}><b>${esc(s.name)}</b><span>${s.cancelled ? '취소' : span(s) || '날짜 미정'}</span>${s.note ? `<p>${esc(s.note)}</p>` : ''}${ask.includes(s) ? answers(s) : ''}</li>`).join('')}</ul>` : '');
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
  const list = section.hidden ? [] : linkList(), a = (l) => `<a href="${l.own || link(l.url)}" ${l.own ? '' : out}><b>${esc(l.name)}${newTag(l.added)}</b>${l.note && list.length > 2 ? `<span>${esc(l.note)}</span>` : ''}</a>`;
  $('#go').hidden = !list.length;
  $('#go').innerHTML = list.length > 2 ? `<details><summary>${esc(nameOf(section))}${list.map((l) => newTag(l.added)).find(Boolean) || ''}</summary><ul>${list.map((l) => `<li>${a(l)}</li>`).join('')}</ul></details>` : list.map(a).join('');
}
const closeGo = (back) => { const d = $('#go details[open]'); if (d) { d.open = false; if (back) $('summary', d).focus(); } };
document.addEventListener('click', (e) => { if (!e.target.closest('#go summary')) closeGo(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeGo(true); });

// ---------- 사진 ----------
let shown = []; // 지금 목록에 있는 사진. 크게 보기에서 앞뒤로 넘길 때 씁니다
const chips = (name, list, on) => (list.length > 2 ? `<div class="chips" data-chips="${name}" role="group" aria-label="골라 보기">${list.map(([v, t]) => `<button type="button" data-value="${esc(v)}" aria-pressed="${v === on}">${esc(t)}</button>`).join('')}</div>` : '');
function photos() {
  if (!data.photos.length) return '';
  const kinds = [...new Set(data.photos.map((p) => p.kind).filter(Boolean))], tools = chips('filter', [['', '전체'], ...kinds.map((k) => [`k:${k}`, k]), ...data.albums.map((a) => [`a:${a.id}`, a.name])], view.filter);
  return `<div class="tools">${tools}${data.photos.length > 8 ? `<input type="search" id="word" placeholder="제목, 장소, 연도" aria-label="사진 검색" value="${esc(view.word)}">` : ''}</div><div id="photo-list">${photoList()}</div>`;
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
  let room = view.all ? Infinity : FIRST_PHOTOS, html = '';
  for (const g of groups.values()) {
    if (room <= 0) break;
    html += `<div class="group"><h3>${g.a ? esc(g.a.name) : g.y || '그 밖의 사진'}${g.a?.period ? `<small>${esc(g.a.period)}</small>` : ''}</h3>${more(g.a?.url, '앨범 전체 보기')}</div><ul class="grid">${g.list.slice(0, room).map(card).join('')}</ul>`;
    room -= g.list.length;
  }
  return html + (!view.all && shown.length > FIRST_PHOTOS ? `<button type="button" class="wide" id="all-photos">사진 ${shown.length - FIRST_PHOTOS}장 더 보기</button>` : '');
}
function card(p) {
  const label = esc(p.title || '사진'), n = shown.indexOf(p), info = [dayText(p.date), p.place].filter(Boolean).join(', ');
  const open = p.url ? `<a class="pic" href="${link(p.url)}" ${out} aria-label="${label}, 게시물 열기">${pic(p.img)}</a><button type="button" class="zoom" data-zoom="${n}" aria-label="${label}, 크게 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg></button>` : `<button type="button" class="pic" data-zoom="${n}" aria-label="${label}, 크게 보기">${pic(p.img)}</button>`;
  return `<li${p.big ? ' class="big"' : p.wide ? ' class="broad"' : ''}><div class="box">${p.big || p.wide ? open.replace('data-photo', 'data-full data-photo') : open}</div><b>${label}${newTag(p.added)}</b>${info ? `<small>${esc(info)}</small>` : ''}${p.url2 ? `<a class="second" href="${link(p.url2)}" ${out}>${esc(p.title2 || '관련 게시물')}</a>` : ''}</li>`;
}
function zoom(at) {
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
const make = { schedule, notices, photos, records, pages };
const nameOf = (s) => s.title || SECTIONS[s.id];
function draw(next) {
  if (next) ({ data, me, rsvp, preview, fee, ledger, people } = next);
  const group = document.documentElement.dataset.group;
  fee ||= FEE_GROUPS.includes(group);
  ledger ||= Boolean(GROUPS.find((g) => g.id === group)?.ledger); // 연결하기 전에도 가계부 버튼이 나옵니다
  const parts = data.sections.filter((s) => !s.hidden && s.id !== 'links').map((s) => [s, make[s.id]()]).filter(([, html]) => html);
  dress(data.cover);
  if (data.cover.title) document.title = data.cover.title;
  $('#menu').innerHTML = parts.map(([s]) => `<a href="#${s.id}">${esc(nameOf(s))}</a>`).join('');
  drawGo(data.sections.find((s) => s.id === 'links') || { id: 'links' });
  $('main').innerHTML = cover() + parts.map(([s, html]) => `<section class="part ${s.id}" id="${s.id}"><div class="wrap"><h2>${esc(nameOf(s))}</h2><div class="body">${html}</div></div></section>`).join('');
  for (const box of ['.brand', '#foot', '.cover h1']) $(box).replaceChildren(...named(data.cover.title || document.title));
  document.querySelectorAll('.cover [data-pos]').forEach((img) => { img.style.objectPosition = posCss(img.dataset.pos); });
  watchPhotos();
}
const redraw = (id) => { $(`#${id} .body`).innerHTML = make[id](); watchPhotos(); };
const redrawPhotos = () => { $('#photo-list').innerHTML = photoList(); watchPhotos(); };

$('main').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.zoom) return zoom(+b.dataset.zoom);
  if (b.dataset.ics) return calendarFile(data.schedule.find((s) => s.id === b.dataset.ics));
  if (b.id === 'all-photos') { view.all = true; return redrawPhotos(); }
  if (b.id === 'all-years') { view.years = true; return redraw('records'); }
  const chip = b.closest('[data-chips]');
  if (chip) {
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

enter(draw);

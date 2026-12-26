import { esc, link } from '../static/common.js';
import { enter, watchPhotos } from '../static/member.js';

const { SCHEDULE, NOTICE_POST, PHOTOS, LINKS, COVER, BAND } = await enter();

const $ = id => document.getElementById(id);

$('links').innerHTML = LINKS.map(l => `<a style="--c:${esc(l.color)}" target="_blank" rel="noopener noreferrer" href="${link(l.url)}">${esc(l.name)}</a>`).join('');
$('cover').dataset.photo = COVER.img;
$('cover').dataset.full = '';
$('cover').alt = COVER.alt;
$('cover-text').textContent = COVER.text;

const week = [...'일월화수목금토'];
const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const text = d => `${d.getMonth() + 1}월 ${d.getDate()}일(${week[d.getDay()]})`;

const passed = today.getMonth() > 1 || (today.getMonth() === 1 && today.getDate() >= 20);
$('notice').href = BAND;
$('years').textContent = `${today.getFullYear() - 2005 - (passed ? 0 : 1)}년`;

const next = SCHEDULE.filter(s => s.date && !s.cancelled && day(s.date) >= today).sort((a, b) => day(a.date) - day(b.date))[0];
if (next) {
  const left = Math.round((day(next.date) - today) / 864e5);
  $('when').textContent = text(day(next.date));
  $('what').textContent = `${next.name}, ${left ? `${left}일 남았습니다` : '오늘입니다'}`;
  $('notice').href = `${BAND}/post/${NOTICE_POST}`;
} else {
  $('when').textContent = '준비 중';
  $('what').textContent = '새 일정이 정해지면 알려드리겠습니다.';
}
$('list').innerHTML = SCHEDULE.map(s => {
  const state = s.cancelled ? '취소' : day(s.date) < today ? '지난 모임' : text(day(s.date));
  return `<li class="${s.cancelled ? 'off' : ''}"><div><b>${esc(s.name)}</b><span>${state}</span></div><p>${esc(s.note)}</p></li>`;
}).join('');

// 다음 모임이 있는 달의 달력
const shown = next ? day(next.date) : today, y = shown.getFullYear(), m = shown.getMonth();
const cells = [...Array(new Date(y, m, 1).getDay()).fill(''), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)];
while (cells.length % 7) cells.push('');
const ring = '<svg viewBox="0 0 58 52" fill="none" stroke="#c9352b" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M40 6C22-1 4 9 4 27s18 23 32 20 21-17 17-28S34 3 21 7"/></svg>';
let rows = '';
for (let i = 0; i < cells.length; i += 7)
  rows += `<tr>${cells.slice(i, i + 7).map(n => next && n === shown.getDate() ? `<td class="on">${n}${ring}</td>` : `<td>${n}</td>`).join('')}</tr>`;
$('cal').innerHTML = `<h3>${y}년 ${m + 1}월</h3><table><tr>${week.map(w => `<th scope="col">${w}</th>`).join('')}</tr>${rows}</table>`;

const tilt = [-1.6, 1.2, -.7, 1.8, -1.1, .8], tape = ['#efcf7dd9', '#e9a898d9', '#a5cdd2d9', '#b7cf97d9'];
let n = 0;
$('years-list').innerHTML = [...new Set(PHOTOS.map(p => p.year))].map(yr => {
  const set = PHOTOS.filter(p => p.year === yr);
  return `<h2 class="year">${yr}</h2><div class="photos">${set.map(p => {
    const i = n++;
    return `<a class="print ${p.wide ? 'wide' : ''} ${set.length === 1 ? 'solo' : ''}" style="--r:${tilt[i % 6]}deg;--t:${i % 2 ? 4 : -4}deg;--tape:${tape[i % 4]}" target="_blank" rel="noopener" href="${link(`${BAND}/post/${p.post}`)}">
     <div class="pic"><img data-photo="${esc(p.img)}" ${p.wide || set.length === 1 ? 'data-full' : ''} alt=""></div><h3>${esc(p.title)}</h3><small>${p.year}년 ${p.month}월</small></a>`;
  }).join('')}</div>`;
}).join('');
watchPhotos();

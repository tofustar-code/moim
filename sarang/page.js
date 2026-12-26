import { esc, link } from '../static/common.js';
import { enter, watchPhotos } from '../static/member.js';

const { NEXT, TRIPS, MEETS, LOG, LINKS, COVER } = await enter();

const $ = id => document.getElementById(id);

$('links').innerHTML = LINKS.map(l => `<a target="_blank" rel="noopener noreferrer" href="${link(l.url)}">${esc(l.name)}</a>`).join('');
$('pile').innerHTML = COVER.map((p, i) => `<img class="print ${'abc'[i]}" data-photo="${esc(p.img)}" data-full alt="${esc(p.alt)}">`).join('');

const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const week = d => '일월화수목금토'[d.getDay()];
const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

const from = day(NEXT.start), to = day(NEXT.end);
if (to >= today) {
  const left = Math.round((from - today) / 864e5);
  const text = d => `${d.getMonth() + 1}월 ${d.getDate()}일(${week(d)})`;
  $('name').textContent = NEXT.name;
  $('where').textContent = NEXT.place;
  $('when').textContent = `${from.getFullYear()}년 ${text(from)}${to > from ? ` ~ ${text(to)}` : ''}`;
  $('dday').textContent = left > 0 ? `${left}일 남았습니다` : left === 0 ? '오늘 출발합니다' : '지금 여행 중입니다';
  $('go').href = NEXT.url;
  $('poster').dataset.photo = NEXT.img;
  $('poster').dataset.full = '';
  $('poster').alt = `${NEXT.name} 안내 그림, ${NEXT.place}`;
} else $('next').classList.add('none');

$('photos').innerHTML = [...TRIPS, ...MEETS].sort((a, b) => (b.year || 0) - (a.year || 0)).map(p =>
 `<a class="print ${p.big ? 'big' : ''}" target="_blank" rel="noopener" href="${link(p.url)}">
  <div class="pic"><img data-photo="${esc(p.img)}" ${p.big ? 'data-full' : ''} alt=""></div>
  <h3>${esc(p.title)}</h3><small>${esc([p.year, p.place].filter(Boolean).join(' '))}</small></a>`).join('');

const kinds = ['전체', '겨울', '여름', '소식'], FIRST = 4;  // 처음에 보여 줄 연도 수
let kind = '전체', open = false;
const show = () => {
  $('tabs').innerHTML = kinds.map(k => `<button type="button" id="tab-${k}" aria-pressed="${k === kind}">${k}</button>`).join('');
  const rows = LOG.filter(r => kind === '전체' || r[1] === kind);
  const years = [...new Set(rows.map(r => r[0].slice(0, 4)))];
  $('more').hidden = open || years.length <= FIRST;
  $('years').innerHTML = (open ? years : years.slice(0, FIRST)).map(y => `<div class="yr"><h3>${y}</h3><ul>${rows.filter(r => r[0].startsWith(y)).map(([date, k, title, url]) => {
    const d = day(date);
    return `<li><a target="_blank" rel="noopener" href="${link(url)}"><time datetime="${date}">${d.getMonth() + 1}. ${d.getDate()}. (${week(d)})</time><i class="${k}">${k}</i><b>${esc(title)}</b></a></li>`;
  }).join('')}</ul></div>`).join('');
};
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) { kind = b.textContent; show(); $('tab-' + kind).focus(); }
});
$('more').addEventListener('click', () => {
  const seen = document.querySelectorAll('.yr').length;
  open = true; show();
  document.querySelectorAll('.yr')[seen].querySelector('a').focus({ preventScroll: true });
});
show();
watchPhotos();

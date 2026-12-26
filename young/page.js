import { esc, link } from '../static/common.js';
import { enter, watchPhotos } from '../static/member.js';

const { GROUPS, LINKS, COVER, BAND, CAFE } = await enter();

const out = 'target="_blank" rel="noopener noreferrer"', $ = id => document.getElementById(id);

$('menu').innerHTML = '<a href="#album">사진</a>' + GROUPS.filter(g => g.photos.length && g !== GROUPS[0]).map(g => `<a href="#${esc(g.id)}">${esc(g.trip ? '여행' : g.name)}</a>`).join('');
$('links').innerHTML = LINKS.map(l => `<li><a href="${link(l.url)}" ${out}><b>${esc(l.name)}</b><span>${esc(l.note)}</span></a></li>`).join('');
$('foot').innerHTML = `<a href="${link(BAND)}" ${out}>밴드</a><a href="${link(CAFE)}" ${out}>카페</a>`;
$('cover').dataset.photo = COVER.img;
$('cover').dataset.full = '';
$('cover').alt = COVER.alt;

const card = p => `<article class="card${p.big ? ' big' : ''}" data-area="${esc(p.area)}" data-text="${esc((p.date + p.title + (p.more ? p.more.title : '') + p.area).replace(/\s/g, '').toLowerCase())}">
  <a class="pic" href="${link(p.link)}" ${out} tabindex="-1" aria-hidden="true"><img data-photo="${esc(p.img)}" ${p.big ? 'data-full' : ''} alt=""></a>
  <div class="cap"><time>${esc(p.date)}</time><a href="${link(p.link)}" ${out}>${esc(p.title)}</a>${p.more ? ` <a href="${link(p.more.link)}" ${out}>${esc(p.more.title)}</a>` : ''}</div>
</article>`;

document.getElementById('groups').innerHTML = GROUPS.map(g => {
  const cards = g.photos.map(card);
  if (g.trip) cards.splice(1, 0, `<div class="intro"><h2>${esc(g.name)}</h2><p>${esc(g.period)}</p><a class="go" href="${link(g.album)}" ${out}>여행 앨범 전체 보기</a></div>`);
  const head = g.trip ? '' : `<div class="head"><h2>${esc(g.name)}</h2><span>사진 ${g.photos.length}장</span></div>`;
  return `<section class="band group${g.trip ? ' trip' : ''}" id="${esc(g.id)}"><div class="wrap">${head}<div class="grid">${cards.join('')}</div></div></section>`;
}).join('');

const now = new Date();
const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2003, 1, 8)) / 864e5) + 1;
document.getElementById('days').textContent = `함께한 지 ${days.toLocaleString('ko-KR')}일째`;

const q = document.getElementById('q'), btns = [...document.querySelectorAll('[data-area][aria-pressed]')];
let area = '';
const apply = () => {
  const word = q.value.replace(/\s/g, '').toLowerCase(), on = !!(word || area);
  let n = 0;
  document.body.classList.toggle('filtered', on);
  document.querySelectorAll('.group').forEach(g => {
    let k = 0;
    g.querySelectorAll('.card').forEach(c => {
      const ok = (!area || c.dataset.area === area) && c.dataset.text.includes(word);
      c.hidden = !ok; if (ok) k++;
    });
    const intro = g.querySelector('.intro'), cnt = g.querySelector('.head span');
    if (intro) intro.hidden = on;
    if (cnt) cnt.textContent = `사진 ${k}장`;
    g.hidden = !k; n += k;
  });
  document.getElementById('none').hidden = n > 0;
  document.getElementById('count').textContent = on ? `사진 ${n}장을 찾았습니다.` : '사진을 누르면 해당 게시물로 이동합니다.';
};
btns.forEach(b => b.addEventListener('click', () => { area = b.dataset.area; btns.forEach(x => x.setAttribute('aria-pressed', x === b)); apply(); }));
q.addEventListener('input', apply);
// 메뉴로 이동할 때는 검색을 풀어 모든 묶음이 보이게 합니다.
document.querySelectorAll('nav a').forEach(a => a.addEventListener('click', () => { q.value = ''; btns[0].click(); }));
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
watchPhotos();

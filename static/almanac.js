// 모임 연감: 한 해의 일정, 사진, 회비 결산을 책처럼 엮어 PDF로 저장합니다. 서버에는 아무것도 저장하지 않습니다.
import { el, toast } from './common.js?v=26';
import { api, pictures, working } from './admin.js?v=26';
import { load } from './editor.js?v=26';
import { dayText, posCss } from './model.js?v=26';
import { byKind, clean, ledger } from './fee-model.js?v=26';
import { pool } from './upload.js?v=26';

const MAIN = { gosamo: '#234b43', sarang: '#8c3a2e', eagle: '#3a4a5e', romantic: '#9a4a32', young: '#26292e', korean: '#5b3a66', flower: '#ad2f5b' }; // page.css의 모임 색과 같습니다
const yearOf = (s) => +String(s || '').slice(0, 4) || 0, monthOf = (s) => +String(s || '').slice(5, 7) || 0, won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const byDate = (a, b) => (a.date || a.start || '').localeCompare(b.date || b.start || '');

export async function almanacTab(g) {
  let [{ data: d }, fee] = await Promise.all([load(g), g.fee ? api('fee', { group: g.id }).then((r) => (r.at > 0 ? clean(r.data) : null)) : null]);
  d = { ...d };
  for (const k of ['photos', 'records', 'notices', 'schedule']) d[k] = d[k].filter((x) => !x.hidden); // 하나씩 숨긴 것은 연감에도 넣지 않습니다
  const now = new Date().getFullYear(), had = new Set([...d.photos, ...d.records, ...d.notices].map((x) => yearOf(x.date)).concat(d.schedule.map((s) => yearOf(s.start)), fee ? [...Object.keys(fee.dues), ...fee.entries.filter((e) => !e.plan).map((e) => e.date)].map(yearOf) : []).filter((y) => y > 1900 && y <= now));
  const years = [...had].sort((a, b) => b - a), box = el('div', { class: 'book-box' }), say = el('p', { role: 'status', class: 'hint' });
  if (!years.length) return el('section', { class: 'panel' }, el('h2', {}, '연감'), el('p', {}, '날짜가 적힌 사진, 일정, 기록이 있으면 한 해를 한 권으로 엮을 수 있습니다. 내용 편집에서 먼저 넣어 주세요.'));
  const pick = el('select', { onchange: () => draw() }, years.map((y) => el('option', { value: y }, `${y}년`)));
  const check = (label, on = true) => { const i = el('input', { type: 'checkbox', onchange: () => draw() }); i.checked = on; return [i, el('label', { class: 'm-check' }, i, el('span', {}, label))]; };
  const [useNotes, notesBox] = check('공지 제목 넣기'), [useFee, feeBox] = check('회비 결산 넣기');
  const dull = d.photos.filter((p) => p.img && !yearOf(p.date)).length;
  const skipped = new Set(); // 연감에서 뺀 사진. 표지에도 쓰지 않습니다.
  let turn = 0;
  // 사진을 모두 받은 뒤에 인쇄 창을 엽니다. 뺀 사진은 받지 않습니다.
  const out = el('button', { type: 'button', class: 'main', onclick: async () => {
    const my = turn, imgs = [...box.querySelectorAll('figure:not(.skip) img[data-id], .b-cover img[data-id]')];
    let n = 0, lost = 0;
    out.disabled = pick.disabled = true;
    try {
      await working(() => pool(imgs, async (img) => {
        if (!img.dataset.big) try { img.src = await pictures.url('photos', img.dataset.id); await img.decode(); img.dataset.big = '1'; } catch { lost++; }
        say.textContent = `사진을 준비하는 중입니다. ${++n} / ${imgs.length}`;
      }));
      if (my !== turn) return;
      say.textContent = lost ? `사진 ${lost}장을 받지 못했습니다. 다시 누르면 이어서 받습니다.` : '인쇄 창에서 대상을 "PDF로 저장"으로 고르세요.';
      if (lost && !confirm(`사진 ${lost}장을 크게 받지 못했습니다. 그대로 만들까요?`)) return;
      const title = document.title;
      document.title = `${g.name} ${pick.value}년 연감`; // PDF 파일 이름이 됩니다
      print();
      document.title = title;
    } catch (err) { toast(err.message); } finally { out.disabled = pick.disabled = false; }
  } }, 'PDF로 저장');

  function draw() {
    turn++;
    say.textContent = '';
    const y = +pick.value, photos = d.photos.filter((p) => p.img && yearOf(p.date) === y).sort(byDate), plans = d.schedule.filter((s) => yearOf(s.start) === y && !s.cancelled).sort(byDate), records = d.records.filter((r) => yearOf(r.date) === y), notices = useNotes.checked ? d.notices.filter((n) => yearOf(n.date) === y) : [];
    const months = new Map(), add = (m, node) => { if (!months.has(m)) months.set(m, []); months.get(m).push(node); };
    const rows = [...plans.map((s) => ({ at: s.start, kind: '일정', title: s.name, more: [dayText(s.start) + (s.end && s.end !== s.start ? ` ~ ${dayText(s.end)}` : ''), s.place].filter(Boolean).join(', ') })), ...records.map((r) => ({ at: r.date, kind: r.kind || '기록', title: r.title, more: dayText(r.date) })), ...notices.map((n) => ({ at: n.date, kind: '공지', title: n.title, more: dayText(n.date) }))].sort((a, b) => a.at.localeCompare(b.at));
    for (const r of rows) add(monthOf(r.at), el('li', {}, el('b', {}, r.title), el('small', {}, [r.kind, r.more].filter(Boolean).join(' · '))));
    const left = photos.filter((p) => !skipped.has(p.img)), cover = left.find((p) => p.big || p.wide) || left[0], first = cover?.img || d.cover.img;
    const image = (id, alt) => { const img = el('img', { alt, 'data-id': id }); pictures.url('smalls', id).then((u) => { if (!img.src) img.src = u; }).catch(() => {}); return img; };
    const coverImg = first && image(first, '');
    if (coverImg && !cover) coverImg.style.objectPosition = posCss(d.cover.pos);
    const book = fee && useFee.checked ? ledger(fee, y) : null, money = book && (book.in.length || book.out.length || book.carry);
    const table = (title, list, total) => el('table', {}, el('caption', {}, title), el('tbody', {}, list.map(([k, v]) => el('tr', {}, el('td', {}, k || '기타'), el('td', {}, won(v))))), el('tfoot', {}, el('tr', {}, el('td', {}, '합계'), el('td', {}, won(total)))));
    const count = [rows.length && ['일정과 기록', `${rows.length}건`], left.length && ['사진', `${left.length}장`], money && ['한 해 지출', won(book.spent)]].filter(Boolean);
    const node = el('article', { class: 'book' },
      el('section', { class: `b-cover${first ? '' : ' bare'}` }, coverImg, el('div', {}, el('p', {}, `${y}년 연감`), el('h2', {}, d.cover.title || g.name), d.cover.text && el('p', {}, d.cover.text))),
      el('section', { class: 'b-part' }, el('h3', {}, `${y}년을 돌아보며`), count.length > 0 && el('dl', { class: 'b-count' }, count.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
        months.size ? el('div', { class: 'b-months' }, [...months].sort((a, b) => a[0] - b[0]).map(([m, list]) => el('section', {}, el('h4', {}, m ? `${m}월` : '그 밖'), el('ul', {}, list)))) : null),
      photos.length > 0 && el('section', { class: `b-part${left.length ? '' : ' empty'}` }, el('h3', {}, '사진으로 보는 한 해'), el('div', { class: 'b-photos' }, photos.map((p) => { const f = el('figure', { tabindex: 0, role: 'button', class: skipped.has(p.img) ? 'skip' : '', 'data-photo': p.img, 'aria-pressed': String(skipped.has(p.img)), 'aria-label': `${p.title || '사진'} 빼기` }, image(p.img, p.title || ''), el('figcaption', {}, p.title && el('b', {}, p.title), el('small', {}, [dayText(p.date), p.place].filter(Boolean).join(', ')))); const flip = () => { if (out.disabled) return; const top = scrollY; if (!skipped.delete(p.img)) skipped.add(p.img); draw(); scrollTo(0, top); [...box.querySelectorAll('figure')].find((x) => x.dataset.photo === p.img)?.focus({ preventScroll: true }); }; f.addEventListener('click', flip); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } }); return f; }))),
      money && el('section', { class: 'b-part' }, el('h3', {}, '회비 결산'), el('dl', { class: 'b-count' }, [['지난해에서 이월', book.carry], ['수입', book.income], ['지출', book.spent], ['남은 돈', book.left]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, won(v))))), el('div', { class: 'b-tables' }, table('수입', byKind(book.in), book.income), table('지출', byKind(book.out), book.spent))));
    const color = d.cover.color || MAIN[g.id] || '#234b43';
    if (/^#[0-9a-f]{6}$/i.test(color)) node.style.setProperty('--main', color);
    box.replaceChildren(node);
  }
  draw();
  return [el('section', { class: 'panel book-set' }, el('h2', {}, '연감'), el('p', {}, '한 해의 일정, 사진, 회비 결산을 한 권으로 엮습니다. 아래 미리보기에서 사진을 누르면 빠지고, 다시 누르면 들어갑니다. 회원별 회비는 넣지 않습니다.'),
    el('div', { class: 'row' }, el('label', { class: 'm-field' }, el('span', {}, '연도'), pick), notesBox, fee && feeBox, out), dull > 0 && el('p', { class: 'hint' }, `날짜가 없는 사진 ${dull}장은 나오지 않습니다. 내용 편집에서 날짜를 적으면 들어갑니다.`), say), box];
}

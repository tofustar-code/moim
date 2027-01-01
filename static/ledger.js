// 가계부 화면. 관리자가 가계부에서 고른 것만 서버가 보내므로, 받은 것만 그립니다. 고칠 수는 없습니다.
import { $, el, toast } from './common.js?v=26';
import { enterLedger } from './member.js?v=26';

const KIND = { in: '수입', out: '지출', save: '저축·투자' }, KEYS = ['in', 'out', 'save'], DEBT = { borrow: '빌린 돈', lend: '빌려준 돈', keep: '맡겨둔 돈' };
const PLACE = { 예금: 0, 적금: 0, 청약: 0, 주식: 1, ISA: 1, 연금저축: 1, IRP: 1, 퇴직연금: 1 }, PART = ['예금', '투자', '기타'];
const n = (v) => Math.round(v).toLocaleString('ko-KR'), w = (v) => `${n(v)}원`, add = (l) => l.reduce((a, b) => a + b, 0), day = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}. ${m}. ${d}.`; };
const part = (id, title, ...body) => ({ id, title, node: el('section', { class: 'part', id }, el('div', { class: 'wrap' }, el('h2', {}, title), body)) });
const cell = (v) => el('td', {}, v ? n(v) : '-');
let data, read, who = '', all = false, busy = false, moved = false;

function flow() {
  if (!data.sum && !data.months) return null;
  const s = data.sum;
  const top = s && el('dl', { class: 'sums' }, [['수입', s[0]], ['지출', s[1], '−'], ['저축·투자', s[2], '−'], ['남은 돈', s[0] - s[1] - s[2], '=']].map(([k, v, sign]) => el('div', { 'data-sign': sign }, el('dt', {}, k), el('dd', {}, w(v)))));
  const table = data.months && el('div', { class: 'sheet scroll' }, el('table', { class: 'grid-t money-t' }, el('thead', {}, el('tr', {}, ['', ...KEYS.map((k) => KIND[k])].map((t) => el('th', { scope: 'col' }, t)))), el('tbody', {}, data.months.map((r, i) => (r.some(Boolean) ? el('tr', {}, el('th', { scope: 'row' }, `${i + 1}월`), r.map(cell)) : null))),
    el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '합계'), KEYS.map((_, i) => cell(add(data.months.map((r) => r[i]))))))));
  return part('flow', `${data.year}년 흐름`, top, table);
}
function items() {
  if (!data.cats) return null;
  const groups = KEYS.map((k) => [k, data.cats.filter((c) => c.kind === k).map((c) => ({ ...c, sum: add(c.m) })).filter((c) => c.sum).sort((a, b) => b.sum - a.sum)]).filter(([, l]) => l.length);
  const bar = (v, top) => { const i = el('i'); i.style.width = `${Math.max(0, v / top * 100)}%`; return i; };
  return part('items', `${data.year}년 항목`, data.sum && groups.some(([k, l]) => Math.round(add(l.map((c) => c.sum))) !== Math.round(data.sum[KEYS.indexOf(k)])) && el('p', { class: 'soft' }, '보여 주기로 한 항목만 모아서, 위 합계와 다를 수 있습니다.'), groups.length ? el('div', { class: 'two' }, groups.map(([k, l]) => el('div', {}, el('div', { class: 'side-h' }, el('h3', {}, KIND[k]), el('strong', {}, w(add(l.map((c) => c.sum))))), el('ul', { class: 'bars' }, l.map((c) => el('li', {}, el('span', {}, c.name), el('b', {}, w(c.sum)), bar(c.sum, Math.max(1, l[0].sum)))))))) : el('p', { class: 'soft' }, '아직 적은 내역이 없습니다.'));
}
function list() {
  if (!data.list) return null;
  const l = all ? data.list : data.list.slice(0, 40);
  return part('list', `${data.year}년 내역`, l.length ? el('ul', { class: 'lines' }, l.map(([d, k, name, person, memo, v]) => el('li', {}, el('div', { class: 'line' }, el('time', {}, `${+d.slice(5, 7)}. ${+d.slice(8)}.`), el('div', {}, el('b', {}, memo || name), el('small', {}, [KIND[k], name, person].filter(Boolean).join(', '))), el('strong', {}, w(v)))))) : el('p', { class: 'soft' }, '아직 적은 내역이 없습니다.'),
    !all && data.list.length > l.length && el('button', { type: 'button', class: 'wide', onclick: () => { all = true; paint(); } }, `${data.list.length - l.length}건 더 보기`), all && data.count > data.list.length && el('p', { class: 'soft' }, `최근 ${data.list.length}건만 보입니다. 모두 ${data.count}건입니다.`));
}
function assets() {
  if (!data.assets) return null;
  const t = data.assets.find((a) => a.who === who) || data.assets[0], rows = t.rows.map((r) => ({ p: PLACE[r[0]] ?? 2, name: r[1], base: r[2], gain: r[3] })), base = add(rows.map((r) => r.base)), gain = add(rows.map((r) => r.gain));
  const tone = (v) => (v > 0 ? 'gain' : v < 0 ? 'loss' : null);
  return part('assets', '저축·예금·주식', data.assets.length > 1 && el('div', { class: 'chips', role: 'group', 'aria-label': '누구' }, data.assets.map((a) => el('button', { type: 'button', 'aria-pressed': String(a === t), onclick: () => { who = a.who; paint(); } }, a.who))),
    el('div', { class: 'sheet scroll' }, el('table', { class: 'grid-t money-t' }, el('thead', {}, el('tr', {}, [`${t.who} 투자`, '원금', '현재수익'].map((x) => el('th', { scope: 'col' }, x)))),
      PART.map((name, i) => { const l = rows.filter((r) => r.p === i); return l.length ? el('tbody', {}, el('tr', { class: 'kind' }, el('th', { scope: 'rowgroup', colspan: 3 }, name)), l.map((r) => el('tr', {}, el('th', { scope: 'row' }, r.name), cell(r.base), el('td', { class: tone(r.gain) }, r.gain ? n(r.gain) : '-')))) : null; }),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '합계'), cell(base), el('td', { class: tone(gain) }, gain ? n(gain) : '-'))))),
    el('p', { class: 'soft' }, `원금과 수익을 더하면 ${w(base + gain)}입니다.${t.day ? ` ${day(t.day)} 금액입니다.` : ''}`));
}
// 가계부에서 고른 종류만 옵니다. 여러 종류면 종류마다 나누어 합계를 적습니다. 예전 가계부 서버는 고른 종류를 알려 주지 않습니다
const owed = () => (data.debts ? Object.keys(DEBT).filter((k) => (data.kinds || Object.keys(DEBT)).includes(k)) : []);
function debts() {
  const kinds = owed();
  if (!kinds.length) return null;
  const line = (d) => el('li', {}, el('span', {}, d.name, el('small', {}, ` ${[d.end && `${day(d.end)}까지`, !d.count && '자산 합계에 넣지 않음'].filter(Boolean).join(', ')}`)), el('b', {}, w(d.left)));
  const one = (k) => { const l = data.debts.filter((d) => d.kind === k); return [el('div', { class: 'side-h' }, el('h3', {}, DEBT[k]), el('strong', {}, w(add(l.map((d) => d.left))))), l.length ? el('ul', { class: 'mini' }, l.map(line)) : el('p', { class: 'soft' }, '없습니다.')]; };
  return part('debts', kinds.length > 1 ? kinds.map((k) => DEBT[k]).join(', ') : DEBT[kinds[0]], el('div', { class: kinds.length > 1 ? 'two' : null }, kinds.map((k) => el('div', {}, one(k)))));
}
async function go(year, select) {
  if (busy) return;
  busy = moved = true; select.disabled = true;
  try { data = await read(year); all = false; } catch (e) { toast(e.message); }
  busy = false;
  paint();
}
function paint() {
  const parts = [flow(), items(), assets(), debts(), list()].filter(Boolean), main = data.total ?? data.cash;
  const kinds = owed(), years = data.years?.length > 1 && el('select', { onchange: (e) => go(+e.target.value, e.target) }, data.years.map((y) => el('option', { value: y, selected: y === data.year }, `${y}년`)));
  $('#menu').replaceChildren(el('a', { href: './' }, '모임'), ...(parts.length > 1 ? parts.map((p) => el('a', { href: `#${p.id}` }, { flow: '흐름', items: '항목', assets: '자산', debts: DEBT[kinds[0]], list: '내역' }[p.id])) : []));
  $('main').replaceChildren(el('section', { class: 'cover fee-top' }, el('div', { class: 'wrap' }, el('div', {}, el('h1', {}, '가계부'), main != null && [el('p', {}, data.total != null ? '우리 집 자산' : '남은 현금'), el('p', { class: 'money' }, w(main))], data.total != null && data.cash != null && el('p', {}, `남은 현금 ${w(data.cash)}`)),
    years ? el('div', { class: 'pick' }, el('label', {}, el('span', {}, '보는 해'), years)) : '')), ...(parts.length ? parts.map((p) => p.node) : main != null ? [] : [part('none', '보여 드릴 내용이 없습니다', el('p', {}, '관리자가 보일 항목을 고르면 여기에 나옵니다.')).node]));
}
enterLedger((first, reader) => { if (moved) return; // 그사이 다른 해를 골랐으면 보던 것을 바꾸지 않습니다
  data = first; read = reader; paint(); });

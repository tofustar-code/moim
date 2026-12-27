// 회비 화면. 고사모와 사랑나라가 함께 쓰고, 모임에 따라 정산 방식이 다릅니다.
import { $, dialog, dress, el, toast } from './common.js?v=19';
import { WHICH, enterFee } from './member.js?v=19';
import { dayText, toDay } from './model.js?v=19';
import { KINDS, SHOW, SHOW_FIRST, SUBS, addMonth, audit, balance, balanceAt, byKind, calc, clean, dayNow, duesIn, duesToFix, eventSum, feeAt, feeFrom, goneIn, guessKind, guessSub, heads, isOn, ledger, monthNow, newId, owed, paidIn, setDue, won, yearly, years } from './fee-model.js?v=19';
import { average, stale } from './rates.js?v=19';

const GROUP = document.documentElement.dataset.group, TRIP = GROUP === 'sarang'; // 사랑나라는 모든 정산이 여행입니다
let NAME = document.title.replace(' 회비', '');
const isTrip = (ev) => Boolean(ev) && (TRIP || Boolean(ev.trip));
const CUR = [['USD', '달러'], ['VND', '베트남 동'], ['JPY', '일본 엔'], ['CNY', '중국 위안'], ['EUR', '유로'], ['THB', '태국 바트'], ['TWD', '대만 달러'], ['PHP', '필리핀 페소'], ['SGD', '싱가포르 달러'], ['MYR', '말레이시아 링깃'], ['IDR', '인도네시아 루피아'], ['HKD', '홍콩 달러'], ['LAK', '라오스 킵'], ['KHR', '캄보디아 리엘'], ['MNT', '몽골 투그릭'], ['TRY', '튀르키예 리라'], ['GBP', '영국 파운드'], ['CHF', '스위스 프랑'], ['CZK', '체코 코루나'], ['AUD', '호주 달러'], ['NZD', '뉴질랜드 달러'], ['CAD', '캐나다 달러']];
// 여행지마다 쓰는 돈. 달러는 어느 나라든 함께 넣습니다.
const PLACES = [['국내', ''], ['태국', 'THB'], ['베트남', 'VND'], ['일본', 'JPY'], ['중국', 'CNY'], ['대만', 'TWD'], ['필리핀', 'PHP'], ['싱가포르', 'SGD'], ['말레이시아', 'MYR'], ['인도네시아', 'IDR'], ['홍콩', 'HKD'], ['라오스', 'LAK'], ['캄보디아', 'KHR'], ['몽골', 'MNT'], ['미국', 'USD'], ['유럽(유로)', 'EUR'], ['튀르키예', 'TRY'], ['영국', 'GBP'], ['스위스', 'CHF'], ['체코', 'CZK'], ['호주', 'AUD'], ['뉴질랜드', 'NZD'], ['캐나다', 'CAD']];
const rateText = (r) => { const unit = r.rate < 10 ? 100 : 1; return `${unit} ${curName(r.code)} = ${(r.rate * unit).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`; };
const rateFrom = (r) => (!r.auto ? '직접 적음' : r.auto.early ? `여행 전이라 ${full(r.auto.to)} 환율` : `${full(r.auto.from)}${r.auto.to === r.auto.from ? '' : ` ~ ${full(r.auto.to)}`} 평균`);
const curName = (c) => CUR.find(([k]) => k === c)?.[1] || c;
const n = (v) => Math.round(v).toLocaleString('ko-KR'), w = (v) => `${n(v)}원`, man = (v) => String(Math.round(v / 100) / 100);
const day = (s) => { const [y, m, d] = String(s || '').split('-').map(Number); return d ? `${m}. ${d}.` : m ? `${m}월` : y ? `${y}년` : ''; };
const full = (s) => dayText(s).replace(/\(.\)$/, '');
const btn = (label, onclick, props = {}) => el('button', { type: 'button', class: 'more', onclick, ...props }, label);

let sees = false, keep = null; // sees: 총무와 관리자. keep: 회원 화면을 미리 보는 동안 치워 둔 총무 자료
const has = (k) => sees || (d.show || SHOW_FIRST).includes(k), shows = (t) => (t === 'home' ? true : t === 'show' ? sees : has(t));
let d = null, io, at = 0, can = false, me = { name: '' }, tab = 'home', year = new Date().getFullYear();
const TABS = [['home', '총괄'], ['dues', '회비'], ['book', '수입·지출'], ['trips', '여행'], ...(TRIP ? [] : [['events', '모임 정산']]), ['info', '회비 안내'], ['show', '회원 공개']];

// ---------- 저장 ----------
// 고치면 화면은 바로 바뀌고, 잠시 모았다가 한 번에 저장합니다. 다른 사람이 먼저 고쳤으면 새 자료에 다시 적용합니다.
const queue = [], status = el('p', { class: 'save', role: 'status' });
let timer = 0, sending = false, what = '', safe = false; // safe: 지우기 전 회비를 서버에 꼭 남깁니다
function act(message, fn) {
  fn(d);
  queue.push(fn);
  what = message;
  paint();
  say('저장하는 중…');
  clearTimeout(timer);
  timer = setTimeout(flush, 1200);
}
function say(text, retry) { status.replaceChildren(text, retry ? btn('다시 저장', () => { say('저장하는 중…'); flush(); }) : ''); status.classList.toggle('bad', Boolean(retry)); }
async function flush() {
  if (sending || !queue.length) return;
  sending = true;
  let again = false;
  try {
    for (let turn = 0; queue.length && turn < 4; turn++) {
      const count = queue.length;
      try {
        ({ at } = await io.save({ data: d, base: at, what, keep: safe }));
        safe = false;
        queue.splice(0, count);
      } catch (e) {
        if (e.status === 401) { await io.login(); continue; }
        if (e.status !== 409 && e.status !== 0) throw e;
        const fresh = await io.read(); // 결과를 모를 때도 새로 받아 견준 뒤 다시 적용합니다
        d = clean(fresh.data);
        at = fresh.at;
        queue.forEach((fn) => fn(d));
        paint();
      }
    }
    io.keep({ data: d, at, can, me });
    again = queue.length > 0;
    say(again ? '저장하는 중…' : '저장했습니다.');
  } catch (e) { say(e.message, true); }
  sending = false;
  if (again) timer = setTimeout(flush, 300);
}
addEventListener('beforeunload', (e) => { if (queue.length) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && queue.length) { clearTimeout(timer); flush(); } });

// ---------- 입력 창 ----------
const field = (label, input, hint) => el('label', { class: 'm-field' }, el('span', {}, label), input, hint && el('small', {}, hint));
const text = (name, value, props = {}) => { const i = el('input', { name, maxlength: 200, autocomplete: 'off', ...props }); i.value = value ?? ''; return i; };
const pick = (name, list, value, props = {}) => { const s = el('select', { name, ...props }, list.map(([v, t]) => el('option', { value: v }, t))); s.value = value ?? ''; if (s.selectedIndex < 0) s.selectedIndex = 0; return s; };
const check = (name, label, on) => el('label', { class: 'm-check' }, el('input', { type: 'checkbox', name, checked: Boolean(on) }), el('span', {}, label));
function dayInput(name, value, label) {
  const i = text(name, full(value), { placeholder: '2026. 10. 9.' }), cal = el('input', { type: 'date', tabindex: -1, 'aria-label': `${label} 달력에서 고르기`, onchange: () => { if (cal.value) { i.value = full(cal.value); i.dispatchEvent(new Event('input', { bubbles: true })); } } });
  if (/^\d{4}-\d\d-\d\d$/.test(value || '')) cal.value = value;
  return el('div', { class: 'day' }, i, cal);
}
function readDay(v, label, need) {
  if (!v.trim()) { if (need) throw new Error(`${label}: 날짜를 적어 주세요.`); return ''; }
  const s = toDay(v);
  if (!s || s.length < 7) throw new Error(`${label}: 2026. 10. 9. 또는 2026. 10.처럼 적어 주세요.`);
  return s;
}
function readMoney(v, label, zero) {
  const x = calc(v);
  if (Number.isNaN(x) || (!zero && !x)) throw new Error(`${label}: 숫자로 적어 주세요. 42000*8 같은 계산도 됩니다.`);
  return Math.round(x * 100) / 100;
}
function ask(title, content, save, extra, label = '저장') {
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true });
  let dirty = false;
  const form = el('form', { oninput: () => { dirty = true; }, onsubmit: (e) => {
    e.preventDefault();
    error.hidden = true;
    try { save(form.elements); box.close(); } catch (err) { error.textContent = err.message; error.hidden = false; error.scrollIntoView({ block: 'nearest' }); }
  } }, content, error, el('div', { class: 'm-actions' }, extra && el('button', { type: 'button', class: 'bad', onclick: () => { if (extra[1]() !== false) box.close(); } }, extra[0]), el('button', { type: 'button', onclick: () => leave() }, '취소'), el('button', { class: 'm-main' }, label)));
  const box = dialog(title, form), leave = () => { if (!dirty || confirm('저장하지 않은 내용이 사라집니다. 닫을까요?')) box.close(); };
  box.classList.add('big');
  box.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  return box;
}
// 줄을 더하고 빼는 표. cols: [이름, 제목, 종류, 너비]
function table(cols, list, empty) {
  const body = el('tbody'), rows = [];
  const add = (x) => {
    const cells = cols.map(([k, label, type, more]) => { const i = type === 'check' ? el('input', { type: 'checkbox', 'aria-label': label, checked: Boolean(x[k]) }) : type === 'pick' ? pick('', more, x[k], { 'aria-label': label }) : text('', x[k], { 'aria-label': label, placeholder: more || null }); return i; });
    const row = { x, cells, tr: el('tr', {}, cells.map((c) => el('td', {}, c)), el('td', {}, el('button', { type: 'button', 'aria-label': '줄 빼기', onclick: () => { rows.splice(rows.indexOf(row), 1); row.tr.remove(); body.dispatchEvent(new Event('input', { bubbles: true })); } }, '빼기'))) };
    rows.push(row);
    body.append(row.tr);
  };
  list.forEach(add);
  return {
    node: el('div', { class: 'rows' }, el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, cols.map((c) => el('th', {}, c[1])), el('th', {}, ''))), body)), el('button', { type: 'button', onclick: () => { add(empty()); $('input', rows.at(-1).tr).focus(); } }, '줄 추가')),
    set: (next) => { rows.length = 0; body.replaceChildren(); next.forEach(add); },
    read: () => rows.map(({ x, cells }) => ({ ...x, ...Object.fromEntries(cols.map(([k, , type], i) => [k, type === 'check' ? cells[i].checked : cells[i].value.trim()])) })),
  };
}

// ---------- 총괄 ----------
function hero() {
  const now = balance(d), late = new Date();
  return el('section', { class: 'cover fee-top' }, el('div', { class: 'wrap' },
    el('div', {}, el('h1', {}, `${NAME} 회비`), has('sum') ? [el('p', {}, `${late.getFullYear()}. ${late.getMonth() + 1}. ${late.getDate()}. 장부 잔액`), el('p', { class: 'money' }, w(now))] : ''),
    el('div', { class: 'pick' }, el('label', {}, el('span', {}, '보는 해'), pick('year', years(d).map((y) => [y, `${y}년`]), year, { onchange: (e) => { year = +e.target.value; paint(); } })), can ? status : '')));
}
const lastMonth = () => addMonth(monthNow(), -1);
const lateList = () => d.members.filter((m) => isOn(d, m, monthNow()) || owed(d, m, lastMonth()) > 0).map((m) => [m, owed(d, m, lastMonth())]);
const same = (a, b) => a.replace(/\s|\(.*?\)/g, '') === b.replace(/\s|\(.*?\)/g, '');
const mine = () => (me.id ? d.members.find((m) => same(m.name, me.name)) : null);
function dueWord(v) { return v > 0 ? `${w(v)} 밀림` : v < 0 ? `${w(-v)} 미리 냄` : '밀린 회비 없음'; }
// 총괄과 수입·지출이 같은 숫자를 보이도록 한곳에서 그립니다. 수입에는 이월을 넣지 않습니다.
function sums(b) {
  const now = year === new Date().getFullYear(), later = now ? balance(d) - b.left : 0;
  return [el('dl', { class: 'sums' }, [['지난해에서 이월', b.carry], ['수입', b.income, '+'], ['지출', b.spent, '−'], [now ? '지금 잔액' : '남은 돈', b.left, '=']].map(([k, v, sign]) => el('div', { 'data-sign': sign }, el('dt', {}, k), el('dd', {}, w(v))))),
    el('p', { class: 'soft' }, `이월과 수입을 더하면 ${w(b.carry + b.income)}입니다.`, later ? ` 내년 날짜로 적은 ${w(Math.abs(later))}${later > 0 ? '이 더 있어' : '을 빼고 있어'} 맨 위 장부 잔액과 다릅니다.` : '')];
}
function checks() {
  const list = can ? audit(d) : [];
  return list.length ? el('div', { class: 'plans' }, el('h3', {}, `장부에서 확인할 것 ${list.length}건`), el('ul', { class: 'mini' }, list.map((x) => el('li', {}, el('span', {}, x.text), x.id ? btn('고치기', () => edit(x.id)) : '')))) : '';
}
function home() {
  const b = ledger(d, year), my = mine(), late = lateList().filter(([, v]) => v > 0);
  const out = [el('div', { class: 'head' }, el('h2', {}, `${year}년 총괄`), has('sum') ? el('div', { class: 'acts' }, btn('결산 글 복사', copyText), btn('인쇄', () => print())) : ''),
    has('sum') ? sums(b) : '', checks()].flat();
  const cards = [];
  if (my && has('mine')) cards.push(el('div', { class: 'card' }, el('h3', {}, '내 회비'), el('p', { class: 'big-n' }, w(Array.from({ length: 12 }, (_, i) => paidIn(d, my.id, `${year}-${String(i + 1).padStart(2, '0')}`)).reduce((x, y) => x + y, 0))), el('p', {}, `${year}년에 낸 회비. ${dueWord(owed(d, my, lastMonth()))}.`)));
  if (has('bank') && (d.bank || can)) {
    const gap = d.bank && sees ? d.bank.amount - balanceAt(d, d.bank.date) : 0;
    cards.push(el('div', { class: 'card' }, el('h3', {}, '통장과 맞춰 보기'), d.bank ? [el('p', { class: 'big-n' }, w(d.bank.amount)), el('p', {}, `${full(d.bank.date)} 통장 잔액. `, gap ? el('b', { class: 'warn-t' }, `그날 장부보다 ${w(Math.abs(gap))} ${gap > 0 ? '많습니다' : '적습니다'}.`) : sees ? '그날 장부와 같습니다.' : '')] : el('p', {}, '통장 잔액을 적으면 장부와 맞는지 알려 드립니다.'), can ? btn('통장 잔액 적기', bankForm) : ''));
  }
  if (b.plans.length && has('plans')) {
    const sum = b.plans.reduce((x, p) => x + (p.type === 'in' ? -p.won : p.won), 0), rest = balance(d) - sum;
    cards.push(el('div', { class: 'card' }, el('h3', {}, '앞으로 나갈 돈'), el('p', { class: 'big-n' }, w(sum)), el('ul', { class: 'mini' }, b.plans.map((p) => planRow(p))), !has('sum') ? '' : el('p', {}, rest >= 0 ? `모두 내고 나면 ${w(rest)}이 남습니다.` : el('b', { class: 'warn-t' }, `지금 잔액으로는 ${w(-rest)}이 모자랍니다.`))));
  }
  if (has('late')) cards.push(el('div', { class: 'card' }, el('h3', {}, '밀린 회비'), late.length ? el('ul', { class: 'mini' }, late.map(([m, v]) => el('li', {}, el('span', {}, m.name), el('b', {}, w(v))))) : el('p', {}, '밀린 회비가 없습니다.'), el('p', { class: 'soft' }, `${+lastMonth().slice(5)}월까지 낼 회비 기준입니다.`)));
  out.push(cards.length ? el('div', { class: 'cards' }, cards) : '', has('kinds') ? el('div', { class: 'two' }, bars('수입', b.in), bars('지출', b.out)) : '', has('sum') ? byYear() : '');
  if (!sees && !cards.length && !has('sum')) out.push(el('p', { class: 'soft' }, TABS.some(([t]) => t !== 'home' && shows(t)) ? '위의 메뉴에서 볼 항목을 고르세요.' : '총무가 아직 공개한 항목이 없습니다.'));
  return out;
}
// 예전 시트와 견주기 쉽도록 해마다의 합계와 시작부터의 합계를 함께 보여 줍니다.
function byYear() {
  const { list, total, plan } = yearly(d), row = (name, r) => el('tr', {}, el('th', { scope: 'row' }, name), [r.carry, r.dues, r.other, r.income, r.carry + r.income, r.spent, r.left].map((v) => el('td', {}, n(v))));
  return el('div', { class: 'by-year' }, el('h3', {}, '해마다의 합계'), el('div', { class: 'scroll sheet' }, el('table', { class: 'grid-t' }, el('thead', {}, el('tr', {}, ['해', '이월', '회비', '그 밖 수입', '수입', '이월과 수입', '지출', '잔액'].map((t) => el('th', { scope: 'col' }, t)))), el('tbody', {}, list.map((r) => row(`${r.year}년`, r))), el('tfoot', {}, row('전체', total)))),
    el('p', { class: 'soft' }, `단위는 원입니다. 전체의 이월은 장부를 시작할 때의 금액입니다.${plan && has('plans') ? ` 아직 내지 않은 예정 금액 ${w(plan)}은 지출에 넣지 않았습니다. 넣으면 지출은 모두 ${w(total.spent + plan)}입니다.` : ''}`));
}
function planRow(p) {
  const over = p.date < dayNow();
  return el('li', {}, el('span', {}, `${full(p.date)} ${p.title}`, over ? el('em', {}, ' 예정일이 지났습니다') : ''), el('b', {}, w(p.won)), can ? btn(p.type === 'in' ? '받았음' : '냈음', () => { if (confirm(`'${p.title}' ${w(p.won)}을 장부에 넣을까요?`)) act(`${p.title} 처리`, (x) => { const e = x.entries.find((y) => y.id === p.id); if (e) e.plan = false; }); }) : '');
}
function bars(title, list) {
  const kinds = byKind(list), top = Math.max(1, ...kinds.map(([, v]) => v));
  return el('div', {}, el('h3', {}, `${title} 분류`), kinds.length ? el('ul', { class: 'bars' }, kinds.map(([k, v]) => { const bar = el('i'); bar.style.width = `${Math.max(1, v / top * 100)}%`; return el('li', {}, el('span', {}, k), el('b', {}, w(v)), bar); })) : el('p', { class: 'soft' }, '아직 없습니다.'));
}
function copyText() {
  const b = ledger(d, year), t = new Date(), kinds = (l) => (has('kinds') ? byKind(l).map(([k, v]) => `\n- ${k}: ${w(v)}`).join('') : '');
  const s = `[${NAME}] ${year}년 회비 ${year < t.getFullYear() ? '결산' : `현황(${t.getMonth() + 1}. ${t.getDate()}. 현재)`}\n이월: ${w(b.carry)}\n수입: ${w(b.income)}${kinds(b.in)}\n지출: ${w(b.spent)}${kinds(b.out)}\n잔액: ${w(b.left)}`;
  copy(s);
}
async function copy(s) {
  try { await navigator.clipboard.writeText(s); toast('복사했습니다. 밴드나 카카오톡에 붙여 넣으세요.'); } catch { prompt('아래 글을 복사해 주세요.', s); }
}
function bankForm() {
  ask('통장 잔액 적기', [field('날짜', dayInput('date', dayNow(), '날짜')), field('통장 잔액', text('amount', '', { inputmode: 'numeric', required: true }), '은행 앱에 보이는 금액을 그대로 적으세요.')], (f) => {
    const bank = { date: readDay(f.date.value, '날짜', true), amount: readMoney(f.amount.value, '통장 잔액', true) };
    act('통장 잔액', (x) => { x.bank = bank; });
  });
}

// ---------- 회비 ----------
function dues() {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`), now = monthNow();
  const list = d.members.filter((m) => months.some((t) => isOn(d, m, t) || paidIn(d, m.id, t))), total = months.reduce((s, t) => s + duesIn(d, t), 0);
  const cell = (m, t) => {
    const v = paidIn(d, m.id, t), on = isOn(d, m, t), name = `${m.name} ${+t.slice(5)}월`;
    if (!can) return el('td', { class: v ? 'paid' : '' }, v ? man(v) : '');
    return el('td', { class: v ? 'paid' : '' }, el('button', { type: 'button', 'data-cell': `${m.id}/${t}`, 'aria-label': `${name} ${v ? w(v) : '안 냄'}`, disabled: !on && !v, onclick: () => (v ? dueForm(m, t) : feeAt(d, t) ? put(m, t, feeAt(d, t)) : toast('회비 안내 > 회비와 계좌 고치기에서 한 달 회비를 먼저 적어 주세요.')) }, v ? man(v) : on && t < now ? '·' : ''));
  };
  return [el('div', { class: 'head' }, el('h2', {}, `${year}년 회비 납부`), can ? el('div', { class: 'acts' }, btn('한꺼번에 넣기', bulk, { class: 'more main' }), btn('금액 한꺼번에 고치기', bulkFix)) : ''),
    el('p', { class: 'soft' }, `한 달 회비는 ${w(feeAt(d, now))}입니다. 표의 숫자는 만 원 단위이고, 돈을 낸 달에 적습니다.${can ? ' 빈칸을 누르면 한 달 치가 들어가고, 적힌 칸을 누르면 금액을 고칩니다.' : ''}`),
    el('div', { class: 'scroll sheet' }, el('table', { class: 'grid-t' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, '회원'), months.map((t) => el('th', { scope: 'col', class: t === now ? 'now' : '' }, `${+t.slice(5)}월`)), el('th', { scope: 'col' }, '계'), has('late') ? el('th', { scope: 'col' }, '밀린 회비') : '')),
      el('tbody', {}, list.map((m) => { const o = owed(d, m, lastMonth()), mineRow = mine() === m; return el('tr', { class: mineRow ? 'mine' : '' }, el('th', { scope: 'row' }, m.name), months.map((t) => cell(m, t)), el('td', {}, man(months.reduce((s, t) => s + paidIn(d, m.id, t), 0))), has('late') ? el('td', { class: o > 0 ? 'late' : 'soft' }, o > 0 ? man(o) : o < 0 ? `+${man(-o)}` : '없음') : ''); })),
      months.some((t) => goneIn(d, t)) ? el('tbody', {}, el('tr', {}, el('th', { scope: 'row' }, '지운 회원'), months.map((t) => el('td', {}, goneIn(d, t) ? man(goneIn(d, t)) : '')), el('td', {}, man(months.reduce((s, t) => s + goneIn(d, t), 0))), has('late') ? el('td') : '')) : '',
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '계'), months.map((t) => el('td', {}, duesIn(d, t) ? man(duesIn(d, t)) : '')), el('td', {}, man(total)), has('late') ? el('td') : '')))),
    !has('late') ? '' : el('p', { class: 'soft' }, `밀린 회비는 ${d.start.replace('-', '년 ').replace(/ 0?/, ' ')}월부터 지난달까지 낼 돈에서 낸 돈을 모두 뺀 것입니다. +는 미리 낸 돈입니다.`)];
}
const put = (m, t, amount) => { act(`${m.name} ${+t.slice(5)}월 회비`, (x) => setDue(x, m.id, t, amount)); $(`[data-cell="${m.id}/${t}"]`)?.focus({ preventScroll: true }); };
function dueForm(m, t) {
  ask(`${m.name}, ${+t.slice(0, 4)}년 ${+t.slice(5)}월에 낸 회비`, field('금액', text('amount', n(paidIn(d, m.id, t)), { inputmode: 'numeric', required: true }), '여러 달 치를 한 번에 냈으면 합친 금액을 적으세요. 예: 50000*3'), (f) => put(m, t, readMoney(f.amount.value, '금액', true)), ['지우기', () => put(m, t, 0)]);
}
function bulk() {
  const now = monthNow(), list = Array.from({ length: 26 }, (_, i) => addMonth(now, 1 - i)).filter((t) => t >= d.start), box = el('div', { class: 'people' }), sum = el('p', { class: 'big-n' });
  const month = pick('month', list.map((t) => [t, `${+t.slice(0, 4)}년 ${+t.slice(5)}월`]), now), amount = text('amount', '', { inputmode: 'numeric', required: true });
  const count = () => { const k = box.querySelectorAll('input:checked').length, v = calc(amount.value) || 0; sum.textContent = `${k}명, 모두 ${w(k * v)}`; };
  // 그달까지 낼 돈이 남은 회원만 미리 골라 둡니다.
  const fill = () => {
    const t = month.value;
    amount.value = n(feeAt(d, t));
    box.replaceChildren(...d.members.filter((m) => isOn(d, m, t)).map((m) => { const v = paidIn(d, m.id, t); return el('label', { class: 'm-check' }, el('input', { type: 'checkbox', value: m.id, checked: !v && owed(d, m, t) > 0 }), el('span', {}, m.name, v ? el('small', {}, `이미 ${w(v)} 적음`) : owed(d, m, t) <= 0 ? el('small', {}, '미리 냄') : '')); }));
    count();
  };
  month.addEventListener('change', fill);
  fill();
  const w_ = ask('회비 한꺼번에 넣기', [field('돈을 낸 달', month), field('한 사람 금액', amount), box, sum], () => {
    const t = month.value, v = readMoney(amount.value, '금액'), ids = [...box.querySelectorAll('input:checked')].map((i) => i.value), next = ids.map((id) => [id, paidIn(d, id, t) + v]);
    if (!ids.length) throw new Error('회원을 골라 주세요.');
    year = +t.slice(0, 4);
    act(`${+t.slice(5)}월 회비 ${ids.length}명`, (x) => next.forEach(([id, a]) => setDue(x, id, t, a)));
  });
  w_.addEventListener('input', count);
}

// 이미 적은 회비의 금액을 여러 회원, 여러 달에 걸쳐 한 번에 바꿉니다.
function bulkFix() {
  const now = monthNow(), last = addMonth(now, 12), months = [], label = (t) => `${+t.slice(0, 4)}년 ${+t.slice(5)}월`;
  for (let t = [d.start, ...Object.keys(d.dues)].sort()[0]; t <= last; t = addMonth(t, 1)) months.push([t, label(t)]);
  const inYear = months.map(([t]) => t).filter((t) => +t.slice(0, 4) === year), first = inYear[0] || months[0][0], end = inYear.filter((t) => t <= now).pop() || first;
  const from = pick('from', months, first), to = pick('to', months, end), was = el('select', { name: 'was' }), amount = text('amount', n(feeAt(d, now)), { inputmode: 'numeric', required: true });
  const base = check('base', '', false), sum = el('p', { class: 'big-n', role: 'status' }), more = el('p', { class: 'soft' });
  const people = el('div', { class: 'people' }, d.members.map((m) => el('label', { class: 'm-check' }, el('input', { type: 'checkbox', value: m.id, checked: true }), el('span', {}, m.name))));
  const ids = () => [...people.querySelectorAll('input:checked')].map((i) => i.value), every = btn('모두 고르기', () => { const on = ids().length < d.members.length; people.querySelectorAll('input').forEach((i) => { i.checked = on; }); choices(); });
  const cells = () => duesToFix(d, ids(), from.value, to.value, was.value);
  // 고른 기간에 실제로 적힌 금액만 보기로 보여 줍니다. 여러 달 치를 한 번에 낸 칸이 함께 바뀌지 않게 합니다.
  function choices() {
    const before = was.value, count = new Map(), had = was.options.length;
    duesToFix(d, ids(), from.value, to.value, 'all').forEach((c) => count.set(c.was, (count.get(c.was) || 0) + 1));
    const top = [...count].sort((a, b) => b[1] - a[1]), blank = duesToFix(d, ids(), from.value, to.value, '').length;
    was.replaceChildren(...top.map(([v, k]) => el('option', { value: String(v) }, `${w(v)} 적힌 칸만 (${k}칸)`)), ...(top.length > 1 ? [el('option', { value: 'all' }, '적힌 칸 모두')] : []), el('option', { value: '' }, `빈칸에 넣기 (${blank}칸)`), el('option', { value: 'none' }, '적은 회비는 그대로 두기'));
    was.value = had ? before : top.length ? String(top[0][0]) : 'none';
    if (was.selectedIndex < 0) was.value = top.length ? String(top[0][0]) : 'none';
    show();
  }
  function show() {
    const list = cells(), v = calc(amount.value), old = list.reduce((s, c) => s + c.was, 0), late = d.fees.filter((f) => f.from > from.value).length;
    every.textContent = ids().length < d.members.length ? '모두 고르기' : '모두 빼기';
    base.querySelector('span').textContent = `${label(from.value)}부터 한 달 회비도 이 금액으로 바꾸기`;
    sum.textContent = Number.isNaN(v) ? '금액을 숫자로 적어 주세요.' : `${list.length}칸, ${w(old)}에서 ${w(list.length * v)}으로`;
    more.textContent = [base.querySelector('input').checked && late ? `${label(from.value)} 뒤로 적어 둔 회비 변경 ${late}건은 지워집니다.` : '', v === 0 && list.length ? '0원으로 바꾸면 그 칸의 회비가 지워집니다.' : ''].filter(Boolean).join(' ');
  }
  const box = ask('회비 금액 한꺼번에 고치기', [el('div', { class: 'entry' }, field('첫 달', from), field('마지막 달', to)), field('바꿀 칸', was), field('새 금액', amount, '한 칸에 들어갈 금액입니다.'), base, el('div', { class: 'head' }, el('b', {}, '회원'), every), people, sum, more], () => {
    if (from.value > to.value) throw new Error('마지막 달을 첫 달과 같거나 뒤로 골라 주세요.');
    const v = readMoney(amount.value, '새 금액', true), fee = base.querySelector('input').checked, start = from.value, list = cells().filter((c) => c.was !== Math.round(v)), oldFees = d.fees.map((f) => ({ ...f }));
    if (v < 0) throw new Error('새 금액: 0보다 작을 수 없습니다.');
    if (!list.length && !fee) throw new Error('바뀔 칸이 없습니다. 기간, 바꿀 칸, 회원을 확인해 주세요.');
    safe = true;
    act(`회비 금액 ${list.length}칸 한꺼번에 고침`, (x) => { list.forEach((c) => { if (paidIn(x, c.id, c.month) === c.was) setDue(x, c.id, c.month, v); }); if (fee) feeFrom(x, start, Math.round(v)); });
    toast(list.length ? `회비 ${list.length}칸을 고쳤습니다.` : '한 달 회비를 바꿨습니다.', '되돌리기', () => { safe = true; act('회비 금액 되돌림', (x) => { list.forEach((c) => { if (paidIn(x, c.id, c.month) === Math.round(v)) setDue(x, c.id, c.month, c.was); }); if (fee) x.fees = oldFees; }); });
  }, null, '고치기');
  box.addEventListener('change', (e) => { if (e.target !== was && e.target !== amount && !base.contains(e.target)) choices(); else show(); });
  box.addEventListener('input', show);
  choices();
}

// ---------- 수입과 지출 ----------
const eventsNew = () => [...d.events].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
// trip: 여행 탭에서 그 여행의 지출만 적을 때
function entryFields(e, trip) {
  const box = el('div', { class: 'entry' }), type = el('div', { class: 'chips', role: 'group', 'aria-label': '수입과 지출' }), preview = el('small', { 'aria-live': 'polite' });
  let kindSet = Boolean(e.id), now = e.type;
  const kind = el('select', { name: 'kind', onchange: () => { kindSet = true; } }), title = text('title', e.title, { required: true, placeholder: trip ? '예: 방콕 항공권' : '예: 송년모임 저녁' }), amount = text('amount', e.amount ? String(e.amount) : '', { required: true, inputmode: 'text', placeholder: '42000*8도 됩니다' });
  const event = pick('event', [['', '없음'], ...eventsNew().map((v) => [v.id, v.name])], e.event), curBtns = el('div', { class: 'chips' }), curBox = el('div', { class: 'cur', role: 'group', 'aria-label': '돈 종류' }, el('span', {}, '돈 종류'), curBtns);
  let cur = e.cur || '', subSet = Boolean(e.sub);
  const sub = pick('sub', SUBS.map((s) => [s, s]), e.sub || guessSub(e.title), { onchange: () => { subSet = true; } }), subBox = field('여행 분류', sub), evNow = () => d.events.find((v) => v.id === event.value);
  const guess = () => (isTrip(evNow()) ? (now === 'out' ? '여행과 번개' : '참가비') : guessKind(now, title.value));
  const kinds = () => { const old = kind.value; kind.replaceChildren(...KINDS[now].map((k) => el('option', { value: k }, k))); kind.value = kindSet && KINDS[now].includes(old || e.kind) ? old || e.kind : guess(); };
  const money = () => {
    const rates = evNow()?.rates || [];
    if (!rates.some((r) => r.code === cur)) cur = '';
    curBox.hidden = !rates.length;
    subBox.hidden = now !== 'out' || !isTrip(evNow());
    curBtns.replaceChildren(...[['', '원'], ...rates.map((r) => [r.code, curName(r.code)])].map(([code, label]) => el('button', { type: 'button', 'data-cur': code, 'aria-pressed': String(code === cur), onclick: () => { cur = code; curBtns.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cur === cur))); show(); } }, label)));
  };
  const show = () => { const v = calc(amount.value), r = evNow()?.rates.find((x) => x.code === cur); preview.textContent = r ? `${Number.isNaN(v) ? '' : `${n(v)} ${curName(cur)} = ${w(v * r.rate)}. `}${rateText(r)}` : Number.isNaN(v) ? '' : w(v); };
  const flip = (t) => { now = t; type.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === t))); kindSet = false; kinds(); subBox.hidden = now !== 'out' || !isTrip(evNow()); };
  type.append(...[['out', '지출'], ['in', '수입']].map(([t, label]) => el('button', { type: 'button', 'data-t': t, onclick: () => flip(t) }, label)));
  title.addEventListener('input', () => { if (!kindSet) kinds(); if (!subSet) sub.value = guessSub(title.value); });
  event.addEventListener('change', () => { money(); show(); if (!kindSet) kinds(); });
  box.addEventListener('input', show);
  const set = kindSet;
  flip(e.type);
  if (set) { kindSet = true; kind.value = KINDS[now].includes(e.kind) ? e.kind : guessKind(now, e.title); }
  money();
  show();
  box.append(type, field('날짜', dayInput('date', e.date, '날짜')), el('label', { class: 'm-field wide-f' }, el('span', {}, '내역'), title), el('label', { class: 'm-field' }, el('span', {}, '금액'), amount, preview), curBox, trip ? '' : field('분류', kind), subBox, trip ? '' : field(TRIP ? '여행' : '여행과 모임', event), check('plan', '아직 내지 않은 예정 금액', e.plan));
  return { box, title, amount, reset: () => { title.value = amount.value = ''; kindSet = subSet = false; kinds(); show(); $('[name=plan]', box).checked = false; title.focus(); }, refresh: () => { const v = trip ? trip.id : event.value; event.replaceChildren(el('option', { value: '' }, '없음'), ...eventsNew().map((x) => el('option', { value: x.id }, x.name))); event.value = v; if (event.selectedIndex < 0) event.value = ''; money(); show(); }, read: (f) => {
    const amountV = readMoney(f.amount.value, '금액'), out = { id: e.id || newId(), type: now, date: readDay(f.date.value, '날짜', true), title: f.title.value.trim(), kind: kind.value, amount: amountV };
    if (!out.title) throw new Error('내역을 적어 주세요.');
    if (event.value) out.event = event.value;
    if (cur) out.cur = cur;
    if (now === 'out' && isTrip(evNow())) out.sub = sub.value;
    if (f.plan.checked) out.plan = true;
    return out;
  } };
}
// 위쪽 입력 칸은 한 번만 만들어, 화면을 다시 그려도 날짜와 고른 것이 남습니다.
let quick = null;
function quickForm() {
  if (!quick) {
    const f = entryFields({ type: 'out', date: dayNow() }), error = el('p', { class: 'm-error', role: 'alert', hidden: true });
    const form = el('form', { class: 'quick', onsubmit: (ev) => {
      ev.preventDefault();
      error.hidden = true;
      try {
        const e = f.read(form.elements);
        if (!e.plan) year = +e.date.slice(0, 4);
        act(e.title, (x) => { if (!x.entries.some((y) => y.id === e.id)) x.entries.push(e); });
        f.reset();
      } catch (err) { error.textContent = err.message; error.hidden = false; }
    } }, f.box, error, el('button', { class: 'more main' }, '장부에 넣기'));
    quick = { form, f };
  }
  quick.f.refresh();
  return quick.form;
}
function edit(id) {
  const e = d.entries.find((x) => x.id === id);
  if (!e) return;
  const f = entryFields(e), memo = text('memo', e.memo), back = pick('back', [['', '아님'], ...d.members.map((m) => [m.id, m.name])], e.back);
  ask('내역 고치기', [f.box, field('메모', memo), e.type === 'out' ? field('잘못 들어와 돌려준 회비', back, '회원을 고르면 그 회원의 낸 회비에서 뺍니다.') : ''], (els) => { const next = f.read(els); if (next.type === 'out' && back.value) next.back = back.value; if (memo.value.trim()) next.memo = memo.value.trim(); act(`${next.title} 고침`, (x) => { x.entries = x.entries.map((y) => (y.id === id ? next : y)); }); }, ['삭제', () => {
    act(`${e.title} 삭제`, (x) => { x.entries = x.entries.filter((y) => y.id !== id); });
    toast('삭제했습니다.', '되돌리기', () => act(`${e.title} 되돌림`, (x) => { if (!x.entries.some((y) => y.id === id)) x.entries.push(e); }));
  }]);
}
const abroad = (e) => (e.cur ? `${n(e.amount)} ${curName(e.cur)}` : '');
function line(e) {
  const in_ = [el('time', {}, day(e.date)), el('span', {}, el('b', {}, e.title, e.count && has('dues') ? ` (${e.count}명)` : ''), el('small', {}, [e.kind, abroad(e), e.memo].filter(Boolean).join(', '))), el('strong', {}, n(e.won))];
  return el('li', {}, can && !e.dues ? el('button', { type: 'button', class: 'line', 'aria-label': `${e.title} 고치기`, onclick: () => edit(e.id) }, in_) : e.dues && can ? el('button', { type: 'button', class: 'line', onclick: () => go('dues') }, in_) : el('div', { class: 'line' }, in_));
}
// 같은 여행이나 모임의 지출은 한 줄로 접어 둡니다.
function lines(list) {
  const seen = new Set(), out = [];
  for (const e of list) {
    if (!e.event) { out.push(line(e)); continue; }
    if (seen.has(e.event)) continue;
    seen.add(e.event);
    const same_ = list.filter((x) => x.event === e.event), ev = d.events.find((x) => x.id === e.event);
    if (same_.length < 2 || !ev) { out.push(...same_.map(line)); continue; }
    out.push(el('li', {}, el('details', {}, el('summary', { class: 'line' }, el('time', {}, day(e.date)), el('span', {}, el('b', {}, ev.name), el('small', {}, `${same_.length}건 펼치기`)), el('strong', {}, n(same_.reduce((s, x) => s + x.won, 0)))), el('ul', { class: 'lines' }, same_.map(line)))));
  }
  return out;
}
function book() {
  const b = ledger(d, year), side = (title, list, total) => el('div', {}, el('div', { class: 'side-h' }, el('h3', {}, title), el('strong', {}, w(total))), el('ul', { class: 'lines' }, lines(list)), list.length ? '' : el('p', { class: 'soft' }, '아직 없습니다.'));
  return [can ? [el('h2', {}, '장부에 넣기'), quickForm()] : '', el('div', { class: 'head' }, el('h2', {}, `${year}년 수입과 지출`)), has('sum') ? sums(b) : '', checks(),
    b.plans.length && has('plans') ? el('div', { class: 'plans' }, el('h3', {}, '예정'), el('ul', { class: 'mini' }, b.plans.map((p) => { const li = planRow(p); if (can) li.append(btn('고치기', () => edit(p.id))); return li; }))) : '',
    el('div', { class: 'two' }, side('수입', b.in, b.income), side('지출', b.out, b.spent))].flat();
}

// ---------- 여행과 모임 정산 ----------
function trips() {
  const list = eventsNew().filter(isTrip);
  return [el('div', { class: 'head' }, el('h2', {}, '여행 경비'), can ? el('div', { class: 'acts' }, btn('여행 추가', () => eventForm(null, true), { class: 'more main' })) : ''),
    el('p', { class: 'soft' }, `여기에 적은 지출은 ${NAME} 장부에 바로 더해집니다.${can ? ' 달러나 현지 돈으로 적으면 여행일 평균 환율로 바꿔 넣습니다.' : ''}`),
    list.length ? list.map(eventCard) : el('p', {}, '아직 여행이 없습니다.')].flat();
}
function events() {
  const list = eventsNew().filter((ev) => !isTrip(ev));
  return [el('div', { class: 'head' }, el('h2', {}, '모임 정산'), can ? el('div', { class: 'acts' }, btn('모임 추가', () => eventForm(null, false), { class: 'more main' })) : ''),
    el('p', { class: 'soft' }, '수입·지출에 적을 때 모임 이름을 고르면 이곳에 모여 1인 비용까지 나옵니다.'),
    list.length ? list.map(eventCard) : el('p', {}, '아직 모임 정산이 없습니다.')].flat();
}
// 여행마다 입력 칸을 하나씩 두어, 화면을 다시 그려도 적던 것이 남습니다.
const tripForms = new Map();
function tripForm(ev) {
  if (!tripForms.has(ev.id)) {
    const today = dayNow(), last = ev.end || ev.start, f = entryFields({ type: 'out', event: ev.id, date: today > last ? last : today }, ev), error = el('p', { class: 'm-error', role: 'alert', hidden: true });
    const form = el('form', { class: 'quick', 'aria-label': `${ev.name} 적기`, onsubmit: (e_) => {
      e_.preventDefault();
      error.hidden = true;
      try { const e = f.read(form.elements); act(`${ev.name}: ${e.title}`, (x) => { if (!x.entries.some((y) => y.id === e.id)) x.entries.push(e); }); f.reset(); }
      catch (err) { error.textContent = err.message; error.hidden = false; }
    } }, f.box, error, el('button', { class: 'more main' }, '경비 넣기'));
    tripForms.set(ev.id, { form, f });
  }
  const t = tripForms.get(ev.id);
  t.f.refresh();
  return t.form;
}
function eventCard(ev, i) {
  const trip = isTrip(ev), s = eventSum(d, ev), facts = [['쓴 돈', w(s.spent)], s.plan && ['낼 돈', w(s.plan)], s.income && ['참가비 수입', w(s.income)], s.income && ['회비에서 쓴 돈', w(s.fund)], s.people && ['참석', `${s.people}명`], s.people && ['1인 비용', w(s.each)]].filter(Boolean);
  const showMate = (p) => [p.self && '본인', p.mate && '동반', +p.kids && `자녀 ${p.kids}명`].filter(Boolean).join(', ') || '불참', out = s.all.filter((e) => e.type === 'out' && !e.plan);
  return el('details', { class: 'post', open: i === 0 }, el('summary', {}, el('b', {}, ev.name), el('time', {}, [full(ev.start), ev.end && ev.end !== ev.start && full(ev.end)].filter(Boolean).join(' ~ '))),
    el('div', { class: 'ev' }, el('dl', { class: 'facts' }, facts.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
      can ? el('div', { class: 'acts' }, btn(`${trip ? '여행' : '모임'} 수정`, () => eventForm(ev)), btn(`${trip ? '여행' : '모임'} 삭제`, () => removeEvent(ev), { class: 'more warn-t' })) : '',
      ev.rates.length ? el('p', { class: 'soft' }, `환율: ${ev.rates.map(rateText).join(', ')} (${[...new Set(ev.rates.map(rateFrom))].join(', ')})`) : '',
      can && trip ? tripForm(ev) : '',
      trip && out.some((e) => e.sub) ? bars('경비', out.map((e) => ({ ...e, kind: e.sub || '기타' }))) : '',
      can && s.all.length ? el('p', { class: 'soft' }, '아래 내역을 누르면 고치거나 삭제할 수 있습니다.') : '',
      s.all.length ? el('ul', { class: 'lines' }, s.all.map((e) => line({ ...e, kind: [e.plan && '예정', e.type === 'in' && '수입', e.sub].filter(Boolean).join(', ') }))) : el('p', { class: 'soft' }, '아직 적은 금액이 없습니다.'),
      ev.people.length || ev.rooms.length ? el('div', { class: 'two' }, ev.people.length ? el('div', {}, el('h3', {}, `참가자 ${heads(ev)}명`), el('ul', { class: 'mini' }, ev.people.map((p) => el('li', {}, el('span', {}, p.name), el('small', {}, [showMate(p), p.note].filter(Boolean).join(', ')))))) : '', ev.rooms.length ? el('div', {}, el('h3', {}, `숙소 ${ev.rooms.length}실`), el('ul', { class: 'mini' }, ev.rooms.map((r) => el('li', {}, el('span', {}, r.name), el('small', {}, r.who))))) : '') : '',
      ev.note ? el('p', { class: 'text' }, ev.note) : '',
      el('div', { class: 'acts' }, can && !trip ? btn('금액 적기', () => { go('book'); const s_ = $('[name=event]', quick.form); s_.value = ev.id; s_.dispatchEvent(new Event('change')); quick.f.title.focus(); }, { class: 'more main' }) : '', trip ? btn('정산 글 복사', () => copyTrip(ev)) : '')));
}
function copyTrip(ev) {
  const s = eventSum(d, ev), kinds = byKind(s.all.filter((e) => e.type === 'out' && !e.plan).map((e) => ({ ...e, kind: e.sub || '기타' })));
  copy([`[${NAME}] ${ev.name}`, [full(ev.start), ev.end && ev.end !== ev.start && full(ev.end)].filter(Boolean).join(' ~ '), `쓴 돈: ${w(s.spent)}`, ...kinds.map(([k, v]) => `- ${k}: ${w(v)}`), s.plan && `낼 돈: ${w(s.plan)}`, s.income && `참가비 수입: ${w(s.income)}`, s.people && `1인 비용(${s.people}명): ${w(s.each)}`, ev.rates.length && `환율: ${ev.rates.map(rateText).join(', ')}`].filter(Boolean).join('\n'));
}
function eventForm(ev, trip = isTrip(ev)) {
  const now = ev || { rates: [], people: trip ? d.members.filter((m) => isOn(d, m, monthNow())).map((m) => ({ name: m.name, self: true })) : [], rooms: [] }, note = el('textarea', { name: 'note', rows: 3, maxlength: 2000 }), one = trip ? '여행' : '모임';
  note.value = now.note || '';
  const rates = table([['code', '돈 종류', 'pick', CUR], ['rate', '1단위가 몇 원', 'text', '예: 1468.36']], now.rates, () => ({ code: 'USD', rate: '' }));
  const people = table([['name', '이름', 'text'], ['self', '본인', 'check'], ['mate', '동반', 'check'], ['kids', '자녀', 'text', '0'], ['note', '비고', 'text']], now.people, () => ({ name: '', self: true })), rooms = table([['name', '방', 'text'], ['who', '묵는 사람', 'text']], now.rooms, () => ({ name: '', who: '' }));
  const name = text('name', now.name, { required: true, placeholder: trip ? '예: 2026 태국 여행 경비' : '예: 서울 뮤지컬 번개' }), start = dayInput('start', now.start, '시작하는 날'), end = dayInput('end', now.end, '마지막 날');
  const place = pick('place', [['', '고르기'], ...PLACES.map(([p]) => [p, p])], now.place), rateSay = el('p', { class: 'soft', role: 'status' }, now.rates.length ? [...new Set(now.rates.map(rateFrom))].join(', ') : '해외여행이면 나라와 날짜를 고르세요. 환율을 저절로 받아 옵니다.');
  let named = Boolean(now.name), loading = 0;
  // 적힌 숫자를 바꾸지 않은 줄만 자동 환율로 봅니다.
  const readRates = () => rates.read().filter((r) => r.rate !== '').map((r) => ({ code: r.code, rate: readMoneyFine(r.rate), ...(r.auto && r.was === `${r.code}/${r.rate}` && { auto: r.auto }) }));
  const mark = (list) => list.map((r) => ({ ...r, was: `${r.code}/${r.rate}` }));
  rates.set(mark(now.rates));
  const dayOf = (box) => { const s = toDay($('input', box).value); return s && s.length === 10 ? s : ''; };
  async function load(force) {
    const local = PLACES.find(([p]) => p === place.value)?.[1], from = dayOf(start), turn = ++loading, old = rates.read();
    if (!force && old.some((r) => r.rate !== '' && !(r.auto && r.was === `${r.code}/${r.rate}`))) { loading = 0; return; } // 직접 적은 환율은 덮어쓰지 않습니다
    const codes = [...new Set([...(local ? ['USD', local] : []), ...old.map((r) => r.code).filter((c) => force || d.entries.some((e) => ev && e.event === ev.id && e.cur === c))])];
    if (!codes.length) { rates.set([]); loading = 0; rateSay.textContent = place.value ? '국내 여행은 원으로만 적습니다.' : ''; return; }
    if (!from) { loading = 0; rateSay.textContent = '시작하는 날을 적으면 환율을 받아 옵니다.'; return; }
    rateSay.textContent = '환율을 받고 있습니다…';
    try {
      const list = await average(codes, from, dayOf(end) || from, dayNow());
      if (turn !== loading) return;
      rates.set(mark(list));
      rateSay.textContent = `${rateFrom(list[0])}입니다.${list[0].auto.early ? ' 여행이 시작되면 여행일 평균으로 저절로 바뀝니다.' : ''}`;
    } catch (err) { if (turn === loading) rateSay.textContent = err.message; }
    if (turn === loading) loading = 0;
  }
  const rename = () => { if (!named && place.value) name.value = `${(dayOf(start) || dayNow()).slice(0, 4)} ${place.value.replace(/\(.*/, '')} 여행 경비`; };
  name.addEventListener('input', () => { named = Boolean(name.value); });
  if (trip) {
    place.addEventListener('change', () => { rename(); load(); });
    for (const box of [start, end]) box.addEventListener('change', () => { rename(); load(); });
  }
  const place_ = trip ? field('여행지', place) : '', name_ = field(`${one} 이름`, name), days = [field('시작하는 날', start), field('마지막 날', end, '하루면 비워 두세요.')];
  ask(ev ? `${one} 수정` : `${one} 추가`, [place_, days, name_,
    trip ? [el('h3', {}, '환율'), rateSay, rates.node, el('button', { type: 'button', onclick: () => load(true) }, '여행일 평균 환율 다시 받기'), el('h3', {}, '참가자'), people.node, el('h3', {}, '숙소'), rooms.node] : field('참석 인원', text('count', now.count || '', { inputmode: 'numeric' }), '적으면 1인 비용이 나옵니다.'),
    ev && !TRIP ? check('trip', '여행 탭에서 관리하기 (환율, 참가자, 숙소)', trip) : '', field('메모', note)], (f) => {
    if (loading) throw new Error('환율을 받고 있습니다. 잠시 뒤에 다시 저장해 주세요.');
    const next = { ...now, id: ev?.id || newId(), name: f.name.value.trim(), start: readDay(f.start.value, '시작하는 날', true), end: readDay(f.end.value, '마지막 날'), note: note.value.trim() };
    if (next.end && next.end < next.start) throw new Error('마지막 날이 시작하는 날보다 빠릅니다.');
    if (trip) {
      next.place = place.value;
      next.rates = readRates();
      if (new Set(next.rates.map((r) => r.code)).size < next.rates.length) throw new Error('같은 돈의 환율이 두 번 있습니다. 한 줄을 빼 주세요.');
      const used = d.entries.find((e) => e.event === next.id && e.cur && !next.rates.some((r) => r.code === e.cur));
      if (used) throw new Error(`${curName(used.cur)}(으)로 적은 금액이 있어 환율을 뺄 수 없습니다.`);
      if (PLACES.find(([p]) => p === place.value)?.[1] && !next.rates.length) throw new Error('환율이 비어 있습니다. 다시 받거나 직접 적어 주세요.');
      next.people = people.read().filter((p) => p.name).map((p) => ({ ...p, kids: +p.kids || 0 }));
      next.rooms = rooms.read().filter((r) => r.name || r.who);
      if (next.people.length) delete next.count;
    } else { const c = f.count.value.trim(); if (c && !/^\d{1,3}$/.test(c)) throw new Error('참석 인원은 숫자로 적어 주세요.'); next.count = +c || 0; }
    if (!TRIP) next.trip = ev ? f.trip.checked : trip;
    act(`${next.name} 정산`, (x) => { if (x.events.some((y) => y.id === next.id)) x.events = x.events.map((y) => (y.id === next.id ? next : y)); else x.events.push(next); });
    if (!TRIP && next.trip !== trip) go(next.trip ? 'trips' : 'events');
    if (!ev) for (const x of document.querySelectorAll('main details.post')) if ($('summary > b', x).textContent === next.name) x.open = true; // 바로 적을 수 있게 펼칩니다
  });
}
// 적은 금액이 있으면 장부에 남길지 함께 지울지 고릅니다.
function removeEvent(ev) {
  const one = isTrip(ev) ? '여행' : '모임', own = structuredClone(d.entries.filter((e) => e.event === ev.id)), old = structuredClone(ev);
  const remove = (all) => {
    safe = true;
    act(`${ev.name} 삭제`, (x) => {
      const now = x.events.find((y) => y.id === ev.id);
      if (!now) return;
      if (all) x.entries = x.entries.filter((e) => e.event !== ev.id);
      else x.entries.forEach((e) => {
        if (e.event !== ev.id) return;
        // 환율이 여행과 함께 없어지니 원으로 바꾸고, 원래 금액은 메모에 남깁니다
        if (e.cur) { const was = abroad(e); e.amount = won(x, e); delete e.cur; e.memo = [e.memo, was].filter(Boolean).join(', '); }
        delete e.event;
        delete e.sub;
      });
      x.events = x.events.filter((y) => y.id !== ev.id);
    });
    tripForms.delete(ev.id);
    toast(`'${ev.name}' ${one}을 삭제했습니다.`, '되돌리기', () => act(`${ev.name} 되돌림`, (x) => {
      if (x.events.some((y) => y.id === ev.id)) return;
      x.events.push(structuredClone(old));
      x.entries = [...x.entries.filter((e) => !own.some((o) => o.id === e.id)), ...structuredClone(own)];
    }));
  };
  if (!own.length) { if (confirm(`'${ev.name}' ${one}을 삭제할까요?`)) remove(true); return; }
  ask(`${one} 삭제`, [el('p', {}, `'${ev.name}'에 적은 금액이 ${own.length}건 있습니다.`),
    field('적은 금액', pick('how', [['keep', '장부에 그대로 두기 (잔액 그대로)'], ['all', '함께 삭제하기 (잔액이 바뀜)']], 'keep'), '외화로 적은 금액을 남기면 지금 환율의 원화로 바뀝니다.')], (els) => remove(els.how.value === 'all'), null, '삭제');
}
// 여행이 시작됐거나 날이 지났으면 평균 환율을 다시 냅니다. 직접 적은 환율은 그대로 둡니다.
let checkedRates = false;
async function freshRates() {
  if (checkedRates || !can) return;
  checkedRates = true;
  for (const ev of d.events.filter((v) => isTrip(v) && stale(v, dayNow()))) {
    try {
      const list = await average(ev.rates.filter((r) => r.auto).map((r) => r.code), ev.start, ev.end || ev.start, dayNow());
      if (!list.some((r) => { const o = ev.rates.find((x) => x.code === r.code); return o.rate !== r.rate || o.auto.to !== r.auto.to || o.auto.early !== r.auto.early; })) continue;
      act(`${ev.name} 환율`, (x) => { const v = x.events.find((y) => y.id === ev.id); if (v) v.rates = v.rates.map((r) => (r.auto ? list.find((y) => y.code === r.code) || r : r)); });
      toast(`'${ev.name}' 환율을 여행일 평균으로 맞췄습니다.`);
    } catch { /* 받지 못하면 전에 받은 환율을 그대로 씁니다 */ }
  }
}
const readMoneyFine = (v) => { const x = calc(v); if (!(x > 0)) throw new Error('환율은 숫자로 적어 주세요. 예: 1468.36'); return x; };

// ---------- 회비 안내 ----------
function info() {
  const fee = [...d.fees].sort((a, b) => b.from.localeCompare(a.from));
  return [el('div', { class: 'head' }, el('h2', {}, '회비 안내'), can ? el('div', { class: 'acts' }, btn('회비와 계좌 고치기', infoForm), btn('회원 고치기', memberForm), btn('기준 고치기', ruleForm)) : ''),
    el('dl', { class: 'facts' }, [['한 달 회비', w(feeAt(d, monthNow()))], ['계좌', d.account || '적지 않음'], has('dues') && ['회원', `${d.members.filter((m) => isOn(d, m, monthNow())).length}명`], ['장부 시작', `${+d.start.slice(0, 4)}년 ${+d.start.slice(5)}월${has('sum') ? `, ${w(d.opening)}` : ''}`]].filter(Boolean).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
    fee.length > 1 ? el('p', { class: 'soft' }, `회비 변경: ${fee.map((f) => `${f.from.replace('-', '. ')}.부터 ${w(f.amount)}`).join(', ')}`) : '',
    el('h3', {}, '경조금과 지출 기준'), d.rules.length ? el('ul', { class: 'mini rules' }, d.rules.map((r) => el('li', {}, el('span', {}, r.name), el('b', {}, r.text)))) : el('p', { class: 'soft' }, '아직 적은 기준이 없습니다.')];
}
function infoForm() {
  const fees = table([['from', '적용하는 달', 'text', '2026. 1.'], ['amount', '한 달 회비', 'text', '50000']], d.fees.map((f) => ({ from: f.from.replace('-', '. ') + '.', amount: n(f.amount) })), () => ({ from: '', amount: '' }));
  ask('회비와 계좌 고치기', [field('계좌', text('account', d.account)), el('h3', {}, '한 달 회비'), fees.node, field('장부를 시작한 달', text('start', d.start.replace('-', '. ') + '.', { required: true })), field('시작할 때 있던 돈', text('opening', n(d.opening), { required: true }))], (f) => {
    const list = fees.read().filter((x) => x.from || x.amount).map((x) => ({ from: readDay(x.from, '적용하는 달', true).slice(0, 7), amount: readMoney(x.amount, '한 달 회비', true) })), start = readDay(f.start.value, '장부를 시작한 달', true).slice(0, 7), opening = readMoney(f.opening.value, '시작할 때 있던 돈', true), account = f.account.value.trim();
    if (!list.length) throw new Error('한 달 회비를 적어 주세요.');
    act('회비 안내', (x) => Object.assign(x, { fees: list, start, opening, account }));
  });
}
function memberForm() {
  const month = (s) => (s ? s.replace('-', '. ') + '.' : ''), list = table([['name', '이름', 'text'], ['from', '회비 시작 달', 'text', '처음부터'], ['until', '마지막 달', 'text', '계속']], d.members.map((m) => ({ ...m, from: month(m.from), until: month(m.until) })), () => ({ id: newId(), name: '', from: month(monthNow()), until: '' }));
  ask('회원 고치기', [el('p', {}, '그만둔 회원은 빼지 말고 마지막 달을 적으세요. 낸 회비가 그대로 남습니다.'), list.node], () => {
    const next = list.read().filter((m) => m.name).map((m) => ({ ...m, from: readDay(m.from, '회비 시작 달').slice(0, 7), until: readDay(m.until, '마지막 달').slice(0, 7) }));
    const lost = d.members.find((m) => !next.some((x) => x.id === m.id) && Object.values(d.dues).some((r) => r[m.id]));
    if (lost) throw new Error(`${lost.name} 님은 낸 회비가 있어 뺄 수 없습니다. 마지막 달을 적어 주세요.`);
    act('회원', (x) => { x.members = next; });
  });
}
function ruleForm() {
  const list = table([['name', '항목', 'text', '예: 경조사'], ['text', '기준', 'text', '예: 500,000원']], d.rules, () => ({ name: '', text: '' }));
  ask('기준 고치기', list.node, () => { const next = list.read().filter((r) => r.name || r.text); act('지출 기준', (x) => { x.rules = next; }); });
}

// ---------- 회원 공개 ----------
// 총무가 고른 항목만 서버가 회원에게 보냅니다.
function show() {
  const now = d.show || SHOW_FIRST, list = SHOW.filter(([k]) => !(TRIP && k === 'events'));
  const set = (k, on) => act('회원 공개 항목', (x) => { const s = new Set(x.show || SHOW_FIRST); if (on) s.add(k); else s.delete(k); x.show = SHOW.map(([v]) => v).filter((v) => s.has(v)); });
  return [el('div', { class: 'head' }, el('h2', {}, '회원 공개'), el('div', { class: 'acts' }, btn('회원 화면 미리보기', () => peek(), { class: 'more main' }))),
    el('p', { class: 'soft' }, `고른 항목만 일반 회원에게 보입니다. 고르지 않은 항목은 회원의 기기로 보내지 않습니다. 누르면 바로 저장됩니다.`),
    d.show ? '' : el('p', { class: 'plans' }, '아직 고르지 않아 합계와 잔액, 내 회비, 회비 안내만 보입니다.'),
    el('div', { class: 'show-list' }, list.map(([k, name, about, need]) => {
      const box = el('input', { type: 'checkbox', checked: now.includes(k) && (!need || now.includes(need)), disabled: !can || (need && !now.includes(need)), 'data-show': k, onchange: () => { const on = box.checked; set(k, on); $(`[data-show=${k}]`)?.focus({ preventScroll: true }); } });
      return el('label', { class: 'm-check' }, box, el('span', {}, name, el('small', {}, about)));
    }))];
}
// 서버에서 그 회원이 받는 자료를 그대로 받아 보여 줍니다.
async function peek(name) {
  if (sending || queue.length) { clearTimeout(timer); await flush(); }
  if (sending || queue.length) { toast('저장이 끝난 뒤에 다시 눌러 주세요.'); return; }
  const base = keep || { d, can, me, sees }, who = name || base.d.members.find((m) => same(m.name, base.me.name))?.name || base.d.members[0]?.name || '';
  try {
    const r = await io.peek(who);
    if (!r.data?.limited) throw new Error('구글 서버 코드가 예전 것입니다. 새 버전으로 배포해 주세요.');
    keep = base;
    d = clean(r.data);
    [can, sees, me] = [false, false, { ...r.me, name: who }];
    if (!name) tab = 'home';
    if (!shows(tab)) tab = 'home';
    paint();
    if (!name) scrollTo(0, 0);
  } catch (e) { toast(e.message); }
}
function back() { ({ d, can, me, sees } = keep); keep = null; go('show'); }
function peekBar() {
  if (!keep) return '';
  return el('div', { class: 'peek' }, el('div', { class: 'wrap' }, el('b', {}, '회원 화면 미리보기'), el('label', {}, el('span', {}, '회원'), pick('who', keep.d.members.map((m) => [m.name, m.name]), me.name, { onchange: (e) => peek(e.target.value) })), btn('총무 화면으로', back)));
}

// ---------- 그리기 ----------
const make = { home, dues, book, trips, events, info, show };
function go(t) { tab = t; paint(); scrollTo(0, 0); }
function paint() {
  const spot = $('.sheet')?.scrollLeft || 0, opened = new Set([...document.querySelectorAll('main details[open] > summary > b')].map((b) => b.textContent)), was = $('main').dataset.tab === tab;
  if (!years(d).includes(year)) year = years(d)[0];
  if (!shows(tab)) tab = 'home';
  $('#menu').replaceChildren(...TABS.filter(([t]) => shows(t)).map(([t, label]) => el('button', { type: 'button', 'aria-current': t === tab && 'page', onclick: () => go(t) }, label)));
  $('main').replaceChildren(peekBar(), hero(), el('section', { class: `part fee-${tab}` }, el('div', { class: 'wrap' }, make[tab]())));
  $('main').dataset.tab = tab;
  if (was && (tab === 'events' || tab === 'trips') && opened.size) document.querySelectorAll('main details.post').forEach((x) => { x.open = opened.has($('summary > b', x).textContent); });
  const s = $('.sheet');
  if (s) s.scrollLeft = was ? spot : year === new Date().getFullYear() && s.scrollWidth > s.clientWidth ? Math.max(0, ($('.now', s)?.offsetLeft || 0) - 180) : 0;
}
// 추가한 모임은 화면 파일을 함께 쓰므로 이름, 색, 주소를 여기서 맞춥니다.
function wear(look) {
  NAME = look.name;
  document.title = `${NAME} 회비`;
  dress(look);
  $('.brand').textContent = NAME;
  $('#back').textContent = `${NAME} 화면으로`;
  document.querySelectorAll('.brand, #back').forEach((a) => { a.href = `./${WHICH}${io.admin ? '#preview' : ''}`; });
}
enterFee((fee, tools) => {
  if (queue.length) return; // 고치던 것이 있으면 저장할 때 새 자료와 맞춥니다
  ({ at, can, me } = fee);
  io = tools;
  if (fee.look) wear(fee.look);
  keep = null;
  d = clean(fee.data);
  can = sees = Boolean(can || io.admin); // 관리자는 총무와 권한이 같습니다
  paint();
  freshRates();
});

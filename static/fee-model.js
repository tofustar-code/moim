// 회비 셈. 적은 것은 납부, 수입, 지출뿐이고 이월, 합계, 잔액, 밀린 회비는 모두 여기서 셉니다.
const pad = (n) => String(n).padStart(2, '0');
const sum = (list) => list.reduce((a, b) => a + b, 0);

export const KINDS = { in: ['이자', '캐시백', '찬조금', '참가비', '예금', '기타 수입'], out: ['정기모임', '여행과 번개', '경조사', '축하와 선물', '기타 지출'] };
// 내역을 보고 분류를 미리 고릅니다. 화면에서 바꿀 수 있습니다.
export function guessKind(type, title) {
  const t = String(title || ''), rules = type === 'in'
    ? [[/이자/, '이자'], [/캐시백/, '캐시백'], [/찬조|후원/, '찬조금'], [/참가비|동반|예약금|잔금/, '참가비'], [/예금|만기/, '예금']]
    : [[/자혼|축의|조의|부의|경조|조화|근조|시모상|부친상|모친상|장례|결혼/, '경조사'], [/축하|영전|승진|졸업|출간|선물|화분|화환|도서/, '축하와 선물'], [/여행|번개|투어|항공|호텔|숙박|뮤지컬|열차|KTX/, '여행과 번개'], [/모임|식사|카페|커피/, '정기모임']];
  return (rules.find(([r]) => r.test(t)) || [0, type === 'in' ? '기타 수입' : '기타 지출'])[1];
}

// 회원에게 보일 항목. 이름은 서버(Code.gs)의 FEE_SHOW와 같아야 합니다.
export const SHOW = [
  ['sum', '합계와 잔액', '장부 잔액과 해마다의 이월, 수입, 지출, 잔액'], ['kinds', '수입과 지출 분류', '이자, 경조사처럼 분류한 금액. 합계와 잔액을 보일 때만', 'sum'],
  ['plans', '앞으로 나갈 돈', '예정으로 적은 금액'], ['bank', '통장 잔액', '총무가 적은 통장 잔액과 날짜'],
  ['mine', '내 회비', '회원 자신이 낸 회비와 밀린 회비. 다른 회원의 것은 보이지 않습니다'], ['dues', '회원별 납부표', '모든 회원이 달마다 낸 회비'], ['late', '밀린 회비', '모든 회원의 밀린 금액. 납부표를 보일 때만', 'dues'],
  ['book', '수입·지출 내역', '한 줄씩 적은 날짜, 내역, 금액, 메모'], ['trips', '여행', '여행 경비, 환율, 참가자, 숙소'], ['events', '모임 정산', '모임별로 쓴 돈과 1인 비용'], ['info', '회비 안내', '한 달 회비, 계좌, 경조금 기준'],
];
export const SHOW_FIRST = ['sum', 'mine', 'info']; // 총무가 아직 고르지 않았을 때

// 여행 경비의 분류
export const SUBS = ['항공', '숙소', '교통', '식비', '관광', '쇼핑과 선물', '기타'];
export function guessSub(title) {
  const t = String(title || ''), rules = [[/항공|비행|공항세/, '항공'], [/호텔|숙소|숙박|리조트|펜션|콘도/, '숙소'], [/택시|버스|지하철|기차|열차|KTX|렌트|그랩|주유|주차|통행|배편|페리|기사/i, '교통'], [/식사|아침|점심|저녁|조식|중식|석식|식당|카페|커피|맥주|술|간식|과일|물값|회식/, '식비'], [/입장|투어|마사지|체험|관람|공연|가이드|크루즈/, '관광'], [/선물|기념|쇼핑|면세/, '쇼핑과 선물']];
  return (rules.find(([r]) => r.test(t)) || [0, '기타'])[1];
}

// ---------- 달 ----------
export const monthNow = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const dayNow = (d = new Date()) => `${monthNow(d)}-${pad(d.getDate())}`;
export const addMonth = (m, by) => { const [y, n] = m.split('-').map(Number), t = y * 12 + n - 1 + by; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };

// ---------- 자료 ----------
export const newId = () => 'f' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
export function blank(names = [], now = new Date()) {
  const start = monthNow(now); // 회비 금액은 정해지면 '회비 안내'에서 적습니다. 그 전에는 밀린 회비를 세지 않습니다
  return clean({ v: 1, start, opening: 0, fees: [{ from: start, amount: 0 }], members: names.map((name) => ({ id: newId(), name })) });
}
// 빠진 칸을 채워 어느 화면에서나 같은 모양으로 씁니다.
export function clean(d) {
  const o = { ...d, v: 1, start: d.start || monthNow(), opening: +d.opening || 0, dues: d.dues || {}, account: d.account || '' };
  for (const k of ['fees', 'members', 'entries', 'events', 'rules']) o[k] = Array.isArray(d[k]) ? d[k] : [];
  for (const e of o.events) for (const k of ['rates', 'people', 'rooms']) e[k] ||= [];
  return o;
}
// "42000*8+500"처럼 적은 식도 셉니다. 잘못된 식이면 NaN
export function calc(text) {
  const s = String(text ?? '').replace(/[,\s원]/g, '').replace(/[×xX]/g, '*').replace(/÷/g, '/');
  if (!s || !/^[\d.+\-*/()]+$/.test(s)) return NaN;
  let i = 0;
  const factor = () => {
    if (s[i] === '-') { i++; return -factor(); }
    if (s[i] === '(') { i++; const v = add(); if (s[i++] !== ')') return NaN; return v; }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    return +m[0];
  };
  const mul = () => { let v = factor(); while (s[i] === '*' || s[i] === '/') { const op = s[i++], b = factor(); v = op === '*' ? v * b : v / b; } return v; };
  const add = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') { const op = s[i++], b = mul(); v = op === '+' ? v + b : v - b; } return v; };
  const v = add();
  return i === s.length && Number.isFinite(v) ? v : NaN;
}

// ---------- 회비 ----------
export const feeAt = (d, month) => [...d.fees].sort((a, b) => a.from.localeCompare(b.from)).filter((f) => f.from <= month).pop()?.amount || 0;
export const paidIn = (d, id, month) => +(d.dues[month]?.[id]) || 0;
export const duesIn = (d, month) => sum(Object.values(d.dues[month] || {}).map(Number));
export function setDue(d, id, month, amount) {
  const row = (d.dues[month] ||= {});
  if (Math.round(amount)) row[id] = Math.round(amount); else delete row[id];
  if (!Object.keys(row).length) delete d.dues[month];
}
export const isOn = (d, m, month) => month >= (m.from || d.start) && (!m.until || month <= m.until);
// 여러 회원, 여러 달의 회비를 한꺼번에 고칠 칸을 고릅니다. was: 'all' 적힌 칸 모두, '' 빈칸, 숫자면 그 금액이 적힌 칸만
export function duesToFix(d, ids, from, to, was) {
  const out = [];
  for (let t = from; t <= to; t = addMonth(t, 1)) for (const m of d.members) {
    if (!ids.includes(m.id)) continue;
    const v = paidIn(d, m.id, t);
    if (was === 'all' ? v : was === '' ? !v && isOn(d, m, t) : v === +was) out.push({ id: m.id, month: t, was: v });
  }
  return out;
}
// from 달부터 한 달 회비를 바꿉니다. 그 뒤로 적어 둔 변경은 지우고, 앞의 금액은 그대로 둡니다.
export function feeFrom(d, from, amount) {
  d.fees = [...d.fees.filter((f) => f.from < from), ...(feeAt({ fees: d.fees.filter((f) => f.from < from) }, from) === amount ? [] : [{ from, amount }])];
  if (!d.fees.length) d.fees = [{ from, amount }];
}
// through 달까지 내야 할 돈에서 낸 돈을 뺍니다. 0보다 작으면 미리 낸 돈입니다.
export function owed(d, m, through) {
  let need = 0;
  for (let t = d.start; t <= through; t = addMonth(t, 1)) if (isOn(d, m, t)) need += feeAt(d, t);
  // 잘못 들어와 돌려준 회비(back)는 낸 돈에서 뺍니다
  return need - sum(Object.values(d.dues).map((row) => +row[m.id] || 0)) + sum(d.entries.filter((e) => e.type === 'out' && !e.plan && e.back === m.id).map((e) => won(d, e)));
}

// ---------- 수입과 지출 ----------
export function won(d, e) {
  if (!e.cur) return Math.round(+e.amount || 0); // 화면에 보이는 숫자끼리 더해도 합계와 같도록 1원 단위로 맞춥니다
  // 한 줄씩 반올림하면 합계가 몇 원 달라지므로, 같은 여행의 외화를 차례로 더해 가며 나눕니다. 줄을 모두 더하면 합계와 같습니다.
  const rates = d.events.find((v) => v.id === e.event)?.rates || [], raw = (x) => x.amount * (rates.find((r) => r.code === x.cur)?.rate || 0);
  let before = 0;
  for (const x of d.entries) {
    if (x.id === e.id) break;
    if (x.cur && x.event === e.event && x.type === e.type && Boolean(x.plan) === Boolean(e.plan)) before += raw(x);
  }
  return raw(e) ? Math.round(before + raw(e)) - Math.round(before) : 0;
}
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');
// 한 해의 장부. 달마다 낸 회비는 한 줄로 묶어 수입에 넣습니다.
export function ledger(d, year) {
  const y = String(year), before = { in: 0, out: 0 }, list = { in: [], out: [] }, plans = [];
  for (const [month, row] of Object.entries(d.dues)) {
    const amount = duesIn(d, month);
    if (month.slice(0, 4) < y) before.in += amount;
    else if (month.slice(0, 4) === y) list.in.push({ id: `d${month}`, date: month, title: `${+month.slice(5)}월 회비`, count: Object.keys(row).length, kind: '회비', won: amount, dues: true });
  }
  for (const e of d.entries) {
    const v = { ...e, won: won(d, e) };
    if (e.plan) plans.push(v);
    else if (e.date.slice(0, 4) < y) before[e.type] += v.won;
    else if (e.date.slice(0, 4) === y) list[e.type].push(v);
  }
  const carry = d.opening + before.in - before.out, income = sum(list.in.map((e) => e.won)), spent = sum(list.out.map((e) => e.won));
  return { carry, in: list.in.sort(byDate), out: list.out.sort(byDate), plans: plans.sort(byDate), income, spent, left: carry + income - spent };
}
export const balance = (d) => ledger(d, 9999).carry;
// 명단에서 지운 회원이 낸 회비도 합계에는 들어 있으므로 표에 따로 보여 줍니다.
export const goneIn = (d, month) => sum(Object.entries(d.dues[month] || {}).filter(([id]) => !d.members.some((m) => m.id === id)).map(([, v]) => +v || 0));
// 'N월 회비'라고 수입에 적은 내역이면 그 달을 돌려줍니다. 회비 표에도 적으면 두 번 더해집니다.
const dueMonth = (e) => { const m = e.type === 'in' && !e.plan && /(?:^|\D)(1[0-2]|[1-9])월\s*(?:분\s*)?회비/.exec(e.title || ''); return m ? `${String(e.date).slice(0, 4)}-${pad(m[1])}` : ''; };
// 합계가 틀어질 수 있는 내역을 찾습니다. id가 있으면 그 내역을 고치면 됩니다.
export function audit(d) {
  const out = [], seen = new Map();
  for (const e of d.entries) {
    const t = dueMonth(e), small = e.type === 'in' && ['이자', '캐시백'].includes(e.kind), key = [small ? String(e.date).slice(0, 7) : e.date, e.type, small ? e.kind : (e.title || '').replace(/\s/g, ''), e.amount, e.cur || '', e.event || ''].join('|');
    if (t) out.push({ id: e.id, text: duesIn(d, t) ? `'${e.title}' 내역이 회비 표와 수입에 모두 들어 있습니다. 같은 돈이면 이 내역을 삭제하세요.` : `'${e.title}' 내역을 회원별로 나누지 않아 밀린 회비로 보입니다. 회비 표에 적은 뒤 이 내역을 삭제하세요.` });
    if (e.cur && !won(d, e)) out.push({ id: e.id, text: `'${e.title}' 내역의 환율이 없어 0원으로 셉니다.` });
    if (!/^\d{4}-\d\d/.test(e.date || '')) out.push({ id: e.id, text: `'${e.title}' 내역의 날짜가 없어 이월에 들어갑니다.` });
    else if (!e.plan && e.date.slice(0, 7) < d.start) out.push({ id: e.id, text: `'${e.title}' 내역은 장부를 시작하기 전의 날짜입니다. 처음 금액과 겹치지 않는지 확인하세요.` });
    if (seen.has(key)) out.push({ id: e.id, text: `${String(e.date).replace(/-0?/g, '. ')}. '${e.title}' ${e.amount.toLocaleString('ko-KR')} 내역이 두 번 있습니다. 같은 돈이면 하나를 삭제하세요.` });
    seen.set(key, 1);
  }
  const gone = sum(Object.keys(d.dues).map((t) => goneIn(d, t)));
  if (gone) out.push({ text: `명단에서 지운 회원이 낸 회비 ${gone.toLocaleString('ko-KR')}원이 합계에 들어 있습니다.` });
  return out;
}
// 해마다의 이월, 수입, 지출, 잔액과 시작부터의 합계
export function yearly(d) {
  const list = years(d).reverse().map((y) => { const b = ledger(d, y), dues = sum(b.in.filter((e) => e.dues).map((e) => e.won)); return { year: y, carry: b.carry, dues, other: b.income - dues, income: b.income, spent: b.spent, left: b.left }; });
  const all = (k) => sum(list.map((r) => r[k]));
  return { list, total: { carry: list[0].carry, dues: all('dues'), other: all('other'), income: all('income'), spent: all('spent'), left: list.at(-1).left }, plan: sum(d.entries.filter((e) => e.plan).map((e) => (e.type === 'out' ? won(d, e) : 0))) };
}
// 지금 장부(d)를 시트에서 옮긴 자료(ref)와 한 줄씩 견줍니다. on은 고치는 것이 맞아 보이는 것, fix는 고치는 방법입니다.
export function compare(d, ref) {
  const out = [], flat = (s) => String(s || '').replace(/\s|\(.*?\)/g, ''), mon = (e) => String(e.date || '').slice(0, 7), money = (v) => `${Math.round(v).toLocaleString('ko-KR')}원`, ym = (t) => `${+t.slice(0, 4)}년 ${+t.slice(5, 7)}월`;
  const add = (kind, text, on, fix) => out.push({ kind, text, on, fix });
  const say = (e) => `${ym(mon(e))} ${e.title}, ${e.type === 'in' ? '수입' : '지출'} ${e.cur ? `${e.amount.toLocaleString('ko-KR')} ${e.cur}` : money(e.amount)}${e.plan ? '(예정)' : ''}`;
  if (d.opening !== ref.opening || d.start !== ref.start) add('다름', `장부를 시작할 때의 금액: 장부 ${ym(d.start)} ${money(d.opening)}, 파일 ${ym(ref.start)} ${money(ref.opening)}`, true, (x) => { x.opening = ref.opening; x.start = ref.start; });
  // 회비
  const mates = new Map(ref.members.map((r) => [r.id, d.members.find((m) => flat(m.name) === flat(r.name)) || r]));
  for (const [id, m] of mates) if (!d.members.some((x) => x.id === m.id)) { if (d.members.some((x) => x.id === id)) throw new Error('회원 명단이 서로 달라 견줄 수 없습니다. 회비 안내에서 회원 이름을 확인해 주세요.'); add('빠짐', `회원 ${m.name}`, true, (x) => { if (!x.members.some((y) => y.id === id)) x.members.push({ ...m }); }); }
  const want = {};
  for (const [t, row] of Object.entries(ref.dues)) for (const [id, v] of Object.entries(row)) if (+v) (want[t] ||= {})[mates.get(id)?.id || id] = +v;
  const nameOf = (id) => d.members.find((m) => m.id === id)?.name || ref.members.find((m) => m.id === id)?.name || '지운 회원';
  for (const t of [...new Set([...Object.keys(d.dues), ...Object.keys(want)])].sort()) for (const id of new Set([...Object.keys(d.dues[t] || {}), ...Object.keys(want[t] || {})])) {
    const a = paidIn(d, id, t), b = want[t]?.[id] || 0, fix = (x) => setDue(x, id, t, b);
    if (a !== b) add(!a ? '빠짐' : !b ? '장부에만' : '다름', `${ym(t)} 회비 ${nameOf(id)}: ${!a ? money(b) : !b ? money(a) : `장부 ${money(a)}, 파일 ${money(b)}`}`, !a, fix);
  }
  // 수입과 지출. 꼭 같은 것부터 짝을 짓습니다.
  const left = [...d.entries], rest = [...ref.entries], same = (a, b) => a.type === b.type && mon(a) === mon(b) && +a.amount === +b.amount && (a.cur || '') === (b.cur || '') && Boolean(a.plan) === Boolean(b.plan);
  const pair = (test, then) => { for (const r of [...rest]) { const i = left.findIndex((e) => test(e, r)); if (i >= 0) { then(left[i], r); left.splice(i, 1); rest.splice(rest.indexOf(r), 1); } } };
  const matched = (e, r) => {
    if (r.back && !e.back) add('다름', `${say(e)}: 돌려준 회비로 표시(밀린 회비 계산에만 쓰입니다)`, true, (x) => { const y = x.entries.find((z) => z.id === e.id); if (y) y.back = mates.get(r.back)?.id || r.back; });
    const ra = e.cur && d.events.find((v) => v.id === e.event)?.rates.find((z) => z.code === e.cur)?.rate || 0, rb = r.cur && ref.events.find((v) => v.id === r.event)?.rates.find((z) => z.code === r.cur)?.rate || 0;
    if (ra !== rb) add('다름', `${say(e)}의 환율: 장부 ${ra}, 파일 ${rb}`, !ra, (x) => { const z = x.events.find((v) => v.id === e.event)?.rates; if (!z) return; const k = z.find((c) => c.code === e.cur); if (k) k.rate = rb; else z.push({ code: e.cur, rate: rb }); });
  };
  pair((e, r) => e.id === r.id && same(e, r), matched);
  pair((e, r) => same(e, r) && flat(e.title) === flat(r.title), matched);
  pair(same, matched);
  pair((e, r) => e.type === r.type && (e.id === r.id || (flat(e.title) === flat(r.title) && mon(e) === mon(r))), (e, r) => add('다름', `장부 ${say(e)} / 파일 ${say(r)}`, false, (x) => { const y = x.entries.find((z) => z.id === e.id); if (y) { y.amount = r.amount; y.date = r.date; for (const k of ['cur', 'plan']) if (r[k]) y[k] = r[k]; else delete y[k]; } }));
  for (const r of rest) add('빠짐', say(r), true, (x) => { if (r.event && !x.events.some((v) => v.id === r.event)) x.events.push(structuredClone(ref.events.find((v) => v.id === r.event))); x.entries.push({ ...r, id: x.entries.some((e) => e.id === r.id) ? newId() : r.id }); });
  for (const e of left) {
    const t = dueMonth(e), twice = ref.entries.some((r) => same(e, r) && (r.kind === e.kind || flat(r.title) === flat(e.title))) || Boolean(t && want[t]);
    add(twice ? '두 번' : '장부에만', `${say(e)}${twice ? `. ${t ? '회비 표에도' : '같은 내역이 또'} 있습니다` : ''}`, twice, (x) => { x.entries = x.entries.filter((y) => y.id !== e.id); });
  }
  return out;
}
// 빠진 기록을 지금 장부에 더합니다. 이미 있는 것은 건너뛰므로 여러 번 넣어도 두 번 더해지지 않습니다.
export function addMissing(old, more) {
  const d = structuredClone(old), flat = (s) => String(s || '').replace(/\s/g, ''), filled = new Set();
  let dues = 0, added = 0, skipped = 0;
  for (const [month, row] of Object.entries(more.dues || {})) for (const [name, amount] of Object.entries(row)) {
    const m = d.members.find((x) => flat(x.name) === flat(name));
    if (!m) throw new Error('회원 명단이 달라 넣을 수 없습니다. 회비 안내에서 회원 이름을 확인해 주세요.');
    if (!paidIn(d, m.id, month)) { setDue(d, m.id, month, amount); dues++; } else skipped++;
    filled.add(month);
  }
  const twice = d.entries.filter((e) => filled.has(dueMonth(e)));
  d.entries = d.entries.filter((e) => !twice.includes(e));
  for (const e of more.entries || []) {
    if (d.entries.some((x) => x.type === e.type && x.kind === e.kind && +x.amount === e.amount && String(x.date).slice(0, 7) === e.date.slice(0, 7))) skipped++;
    else { d.entries.push({ id: newId(), ...e }); added++; }
  }
  return { data: d, dues, added, skipped, dropped: twice.length };
}
// 그날까지의 장부 잔액. 통장과 맞춰 볼 때 씁니다.
export function balanceAt(d, day) {
  const dues = sum(Object.keys(d.dues).filter((m) => m <= day).map((m) => duesIn(d, m)));
  return d.opening + dues + sum(d.entries.filter((e) => !e.plan && e.date <= day).map((e) => (e.type === 'in' ? 1 : -1) * won(d, e)));
}
export function byKind(list) {
  const map = new Map();
  for (const e of list) map.set(e.kind, (map.get(e.kind) || 0) + e.won);
  return [...map].sort((a, b) => b[1] - a[1]);
}
export function years(d, now = new Date()) {
  const all = [d.start, ...Object.keys(d.dues), ...d.entries.filter((e) => !e.plan).map((e) => e.date), monthNow(now)].map((s) => +s.slice(0, 4)).filter(Boolean), from = Math.min(...all), to = Math.max(...all);
  return Array.from({ length: to - from + 1 }, (_, i) => to - i);
}

// ---------- 정산 ----------
export const heads = (ev) => +ev.count || sum(ev.people.map((p) => (p.self ? 1 : 0) + (p.mate ? 1 : 0) + (+p.kids || 0)));
export function eventSum(d, ev) {
  const all = d.entries.filter((e) => e.event === ev.id).map((e) => ({ ...e, won: won(d, e) })).sort(byDate), pick = (type, plan) => all.filter((e) => e.type === type && Boolean(e.plan) === plan);
  const spent = sum(pick('out', false).map((e) => e.won)), plan = sum(pick('out', true).map((e) => e.won)), income = sum(pick('in', false).map((e) => e.won)), people = heads(ev);
  return { all, spent, plan, income, fund: spent - income, people, each: people ? Math.round((spent + plan) / people) : 0 };
}

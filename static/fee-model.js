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
  const start = `${now.getFullYear()}-01`;
  return clean({ v: 1, start, opening: 0, fees: [{ from: start, amount: 50000 }], members: names.map((name) => ({ id: newId(), name })) });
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
  if (amount) row[id] = amount; else delete row[id];
  if (!Object.keys(row).length) delete d.dues[month];
}
export const isOn = (d, m, month) => month >= (m.from || d.start) && (!m.until || month <= m.until);
// through 달까지 내야 할 돈에서 낸 돈을 뺍니다. 0보다 작으면 미리 낸 돈입니다.
export function owed(d, m, through) {
  let need = 0;
  for (let t = d.start; t <= through; t = addMonth(t, 1)) if (isOn(d, m, t)) need += feeAt(d, t);
  return need - sum(Object.values(d.dues).map((row) => +row[m.id] || 0));
}

// ---------- 수입과 지출 ----------
export function won(d, e) {
  if (!e.cur) return +e.amount || 0;
  const rate = d.events.find((v) => v.id === e.event)?.rates.find((r) => r.code === e.cur)?.rate || 0;
  return Math.round(e.amount * rate);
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

// 여행일 기준 평균 환율. 공개된 환율 자료(하루에 하나씩)를 받아 평균을 냅니다. 보내는 것은 날짜뿐입니다.
const DAY = 864e5, MAX = 14; // 긴 여행은 14일을 고르게 뽑아 평균을 냅니다
const stamp = (t) => new Date(t).toISOString().slice(0, 10);
const cache = new Map();
function dayRates(day) {
  if (!cache.has(day)) cache.set(day, (async () => {
    const res = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${day}/v1/currencies/krw.min.json`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(day);
    return (await res.json()).krw;
  })().catch(() => { cache.delete(day); return null; }));
  return cache.get(day);
}
// 여행 전이면 가장 최근 환율(early), 여행 중이면 오늘까지, 끝났으면 여행일 전체의 평균입니다.
export async function average(codes, start, end, today) {
  const from = Date.parse(start), now = Date.parse(today), to = Math.min(Date.parse(end || start), now), early = from > now, days = [];
  if (early) days.push(today);
  else { const all = Math.round((to - from) / DAY) + 1, n = Math.min(all, MAX); for (let i = 0; i < n; i++) days.push(stamp(from + (n > 1 ? Math.round(i * (all - 1) / (n - 1)) : 0) * DAY)); }
  let got = (await Promise.all(days.map(async (day) => [day, await dayRates(day)]))).filter(([, r]) => r);
  // 오늘 자료가 아직 나오지 않았으면 하루 이틀 앞의 것을 씁니다
  for (let back = 1; !got.length && back <= 3 && now - Date.parse(days.at(-1)) < 3 * DAY; back++) { const day = stamp(Date.parse(days.at(-1)) - back * DAY), r = await dayRates(day); if (r) got = [[day, r]]; }
  if (!got.length) throw new Error('환율을 받지 못했습니다. 직접 적거나 잠시 뒤에 다시 불러와 주세요.');
  const last = got.at(-1)[0];
  return codes.map((code) => {
    const list = got.map(([, r]) => 1 / r[code.toLowerCase()]).filter((v) => v > 0 && Number.isFinite(v));
    if (!list.length) throw new Error('이 화폐의 환율은 자료에 없습니다. 직접 적어 주세요.');
    return { code, rate: +(list.reduce((a, b) => a + b, 0) / list.length).toPrecision(6), auto: { from: got[0][0], to: last, n: list.length, early } };
  });
}
// 여행이 시작됐거나 날이 지나 평균을 다시 내야 하는지
export function stale(ev, today) {
  const end = (ev.end || ev.start) < today ? ev.end || ev.start : today;
  return ev.rates.some((r) => r.auto && ev.start <= today && (r.auto.early || r.auto.to < end));
}

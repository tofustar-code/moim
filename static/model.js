// 모임 자료의 모양을 한 가지로 맞추고 날짜를 읽습니다. 회원 화면과 관리자 화면이 함께 씁니다.
import { GROUPS, SECTIONS } from './groups.js?v=27';

const pad = (n) => String(n).padStart(2, '0');
// '2026. 10. 9.', '2026-10', '2026' → '2026-10-09', '2026-10', '2026'. 읽을 수 없으면 빈 글자
export function toDay(text) {
  const n = String(text ?? '').split('~')[0].match(/\d+/g) || [];
  if (n.length === 1 && n[0].length === 8) n.splice(0, 1, n[0].slice(0, 4), n[0].slice(4, 6), n[0].slice(6));
  const [y, m, d] = n.map(Number);
  if (!(y > 1900 && y < 2200)) return '';
  if (n.length < 2) return String(y);
  if (m < 1 || m > 12) return '';
  if (n.length < 3) return `${y}-${pad(m)}`;
  return new Date(y, m - 1, d).getDate() === d && d > 0 ? `${y}-${pad(m)}-${pad(d)}` : '';
}
export const isFull = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
export const asDate = (s) => { const [y, m = 1, d = 1] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
export function dayText(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return !m ? `${y}년` : !d ? `${y}년 ${m}월` : `${y}. ${m}. ${d}.(${'일월화수목금토'[asDate(s).getDay()]})`;
}
// 표지에서 보일 부분. '가로 세로'를 백분율로 저장합니다. 예: '50 20'. 없거나 잘못됐으면 가운데
export const posOf = (v) => { const n = String(v || '').split(' ').map(Number); return n.length === 2 && n.every((x) => x >= 0 && x <= 100) ? n : [50, 50]; };
export const posCss = (v) => posOf(v).map((x) => `${x}%`).join(' ');
// ---------- 일정과 참석 답 ----------
export const lastDay = (s) => asDate(s.end || s.start);
export const isPast = (s) => (isFull(s.start) ? lastDay(s) < today() : s.start ? new Date(asDate(s.start).getFullYear(), s.start.length > 4 ? asDate(s.start).getMonth() + 1 : 12, 1) <= today() : false);
// 답을 받는 모임: 날짜가 정해진 가장 가까운 모임과 답 마감일을 적은 모임
export function asking(list) {
  const open = list.filter((s) => !s.cancelled && !isPast(s)).sort((a, b) => (a.start || '9').localeCompare(b.start || '9')), next = open.find((s) => isFull(s.start));
  return open.filter((s) => s === next || isFull(s.due));
}
// 아직 답하지 않은 회원과, 마감일이 지난 뒤에 답하거나 바꾼 회원
export const silent = (s, rsvp, people) => people.filter((p) => !rsvp.some((r) => r.e === s.id && r.u === p.id));
export const late = (s, rsvp) => (isFull(s.due) ? rsvp.filter((r) => r.e === s.id && r.at >= asDate(s.due).getTime() + 864e5) : []);
export const nudge = (title, s, people, url) => [`[${title}] '${s.name}' 참석 여부를 알려 주세요.`, [dayText(s.start), s.place].filter(Boolean).join(', '), isFull(s.due) && `답 마감: ${dayText(s.due)}`, `아직 답하지 않으신 분: ${people.map((p) => p.name).join(', ')}`, url].filter(Boolean).join('\n');
export const dayKey = (d = today()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const newId = () => 'i' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
export const newest = (a, b) => (b.date || '').localeCompare(a.date || '');

const LISTS = ['links', 'notices', 'schedule', 'photos', 'albums', 'records', 'pages'];
// 회비를 쓰는 모임의 바로가기는 이 순서로 놓고, 다른 버튼은 관리자가 정한 순서대로 뒤에 둡니다.
export const FEE_GROUPS = GROUPS.filter((g) => g.fee).map((g) => g.id); // 회비 자료를 넣기 전에도 회비 버튼이 나옵니다
const LINK_ORDER = ['밴드', '카페', '회비', '연락처'];
const place = (l) => (LINK_ORDER.indexOf(l.name.trim()) + 1) || 99;
export const sortLinks = (list) => [...list].sort((a, b) => place(a) - place(b));
// 처음에 data.js로 올린 자료도 새 모양으로 바꿉니다. 서버에는 관리자 화면에서 저장할 때 새 모양으로 남습니다.
export function normalize(group, data, images = {}) {
  let d = data?.v === 2 ? structuredClone(data) : data ? { v: 2, ...OLD[group]?.(data, (n) => images[n] || '') } : { v: 2 };
  d.cover = { ...d.cover };
  if (group === 'young') d.cover.title = d.cover.title?.replace(/富\s*(?:Ⅱ|II)$/, '富'); // 예전 이름으로 저장된 자료도 새 이름으로 보입니다
  for (const k of LISTS) d[k] = (Array.isArray(d[k]) ? d[k] : []).map((x, i) => ({ ...x, id: x.id || `${k[0]}${i}` }));
  if (!d.tidy && (group === 'gosamo' || group === 'sarang')) d.links = d.links.filter((l) => l.name !== '일지'); // 예전 구글 문서 '일지' 버튼은 뺍니다. 나중에 새로 넣은 것은 그대로 둡니다
  d.links = d.links.map((l) => (l.name === '회비' && /잔액/.test(l.note || '') ? { ...l, note: '' } : l));
  if (FEE_GROUPS.includes(group)) d.links = sortLinks(d.links);
  const had = Array.isArray(d.sections) ? d.sections.filter((s) => SECTIONS[s.id]) : [];
  const order = Object.keys(SECTIONS), map = had.some((s) => s.id === 'map');
  d.sections = [...had, ...order.filter((id) => id !== 'map' && id !== 'albums' && !had.some((s) => s.id === id)).map((id) => ({ id }))];
  // 다녀온 곳은 사진 바로 위에 둡니다. 추가한 모임에서는 숨겨 두고, 관리자가 '보이기'를 누르면 나옵니다
  const photos = d.sections.findIndex((s) => s.id === 'photos'), ours = GROUPS.some((g) => g.id === group);
  if (!map) d.sections.splice(photos, 0, { id: 'map', ...(!ours || d.sections[photos].hidden ? { hidden: true } : {}) });
  // 모임 앨범은 사진 바로 위에 둡니다. 이 영역이 없던 때에 사진을 숨겼으면 앨범도 숨긴 채 시작합니다
  if (!had.some((s) => s.id === 'albums')) { const i = d.sections.findIndex((s) => s.id === 'photos'); d.sections.splice(i, 0, { id: 'albums', ...(d.sections[i].hidden ? { hidden: true } : {}) }); }
  // 처음 한 번만 새 순서(다음 모임, 공지, 다녀온 곳, 사진, 기록)로 맞춥니다. 그 뒤에는 관리자가 정한 순서를 따릅니다
  if (!(d.tidy >= 2) && ours && group !== 'young') d.sections.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  d.tidy = 2;
  d.opt = { ...d.opt }; // 앨범 설정: band(밴드 사진), memory(이맘때 사진), first(처음에 보일 사진 수, 0은 모두)
  if (Array.isArray(d.menu)) d.menu = d.menu.filter((k) => typeof k === 'string' || (k?.id && k.name)); else delete d.menu;
  return d;
}
// ---------- 관리자가 정하는 화면 ----------
// 숨긴 것, 숨긴 앨범의 사진, 아직 올릴 때가 아니거나 내릴 때가 지난 공지를 뺀 내용. 회원 화면은 이것만 그립니다.
// 화면에서만 빼는 것이라 비밀로 할 내용은 삭제해야 합니다.
export const early = (x) => isFull(x.from) && x.from > dayKey(), over = (x) => isFull(x.until) && x.until < dayKey();
export function visible(d) {
  const shut = new Set(d.albums.filter((a) => a.hidden).map((a) => a.id)), next = { ...d, autoAlbums: !d.albums.length }; // autoAlbums: 만든 앨범이 없어 사진을 연도별 앨범으로 묶습니다
  for (const k of LISTS) next[k] = d[k].filter((x) => !x.hidden && !early(x) && !over(x));
  next.photos = next.photos.filter((p) => !shut.has(p.album));
  return next;
}
// 영역의 이름. 관리자가 바꾼 이름이 먼저입니다. 상단 메뉴를 정한 모임의 바로가기는 화면 맨 아래에 모입니다
export const partName = (group, d, id) => d.sections.find((s) => s.id === id)?.title || (group === 'young' && { photos: '여행 사진', schedule: '다음 여행' }[id]) || (id === 'links' && menuOf(group, d) ? '함께 쓰는 문서' : SECTIONS[id]);
// 상단 메뉴. 글자는 영역이나 연결의 이름표, { id, name, url, plain }은 직접 만든 메뉴입니다. null이면 영역과 바로가기를 저절로 보입니다
export function menuOf(group, d) {
  if (d.menu) return d.menu;
  const menu = GROUPS.find((g) => g.id === group)?.menu;
  return menu ? menu.map((k) => (k.name ? { id: `m-${k.name}`, name: k.name, url: d.links.find((l) => l.name.trim() === k.name)?.url || k.url } : k)) : null;
}
// ---------- 밴드와 카페, 주소록 ----------
const BAND_SITE = /^https?:\/\/([\w-]+\.)*band\.us\//i, CAFE_SITE = /^https?:\/\/([\w-]+\.)*cafe\.(daum|naver)\.(net|com)\//i;
const often = (list) => { const n = {}; list.forEach((x) => { n[x] = (n[x] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
const posts = (d, test) => [...d.photos, ...d.records, ...d.schedule].flatMap((x) => [x.url, x.url2]).map((u) => test.exec(u || '')).filter(Boolean);
const byName = (d, words) => d.links.find((l) => words.includes(l.name.trim()));
// 바로가기에 넣은 주소를 쓰고, 넣지 않았으면 사진과 기록에 적힌 글 주소에서 밴드와 카페의 첫 화면을 알아냅니다
export function bandLink(d) {
  const l = byName(d, ['밴드']) || d.links.find((x) => BAND_SITE.test(x.url || '')) || d.links.find((x) => /밴드/.test(x.name)), no = !l && often(posts(d, /band\.us\/(?:#!\/)?band\/(\d+)/i).map((m) => m[1]));
  return l || (no ? { name: '밴드', url: `https://band.us/band/${no}` } : null);
}
export function cafeLink(d) {
  const l = byName(d, ['카페']) || d.links.find((x) => CAFE_SITE.test(x.url || '')) || d.links.find((x) => /카페/.test(x.name)), home = !l && often(posts(d, /cafe\.(daum\.net|naver\.com)\/([a-z0-9][\w-]*)/i).map((m) => `${m[1].toLowerCase()}/${m[2]}`));
  return l || (home ? { name: '카페', url: `https://cafe.${home}` } : null);
}
export const addressLink = (d) => byName(d, ['주소록', '연락처']) || d.links.find((l) => /주소록|연락처/.test(l.name)) || null;
const links = (list) => (list || []).map((l) => ({ name: l.name, note: l.note || '', url: l.url }));
const OLD = {
  gosamo: (o, img) => ({
    cover: { title: '고사모', since: '2005-02-20', text: '', img: img(o.COVER.img), alt: o.COVER.alt, caption: o.COVER.text },
    links: links(o.LINKS),
    schedule: o.SCHEDULE.map((s) => ({ id: `s${s.date || s.month}`, name: s.name, start: s.date || s.month || '', note: s.note, cancelled: !!s.cancelled, url: s.cancelled ? '' : `${o.BAND}/post/${o.NOTICE_POST}` })),
    photos: o.PHOTOS.map((p) => ({ date: `${p.year}-${pad(p.month)}`, title: p.title, img: img(p.img), url: `${o.BAND}/post/${p.post}`, wide: !!p.wide })),
  }),
  sarang: (o, img) => ({
    cover: { title: '사랑나라', text: '겨울에도 여름에도, 함께 떠납니다.', ...Object.fromEntries((o.COVER || []).slice(0, 3).map((c, i) => [['img', 'img2', 'img3'][i], img(c.img)])), alt: o.COVER?.[0]?.alt || '' },
    links: links(o.LINKS),
    schedule: [{ id: `s${o.NEXT.start}`, name: o.NEXT.name, place: o.NEXT.place, start: o.NEXT.start, end: o.NEXT.end === o.NEXT.start ? '' : o.NEXT.end, img: img(o.NEXT.img), url: o.NEXT.url }],
    photos: [...o.TRIPS.map((p) => [p, '여행']), ...o.MEETS.map((p) => [p, '모임'])].map(([p, kind]) => ({ date: p.year ? String(p.year) : '', title: p.title, place: p.place, kind, img: img(p.img), url: p.url, big: !!p.big })),
    records: o.LOG.map(([date, kind, title, url]) => ({ date, kind, title, url })),
  }),
  young: (o, img) => ({
    cover: { title: 'Young & 富', since: '2003-02-08', text: '', img: img(o.COVER.img), alt: o.COVER.alt },
    links: [...links(o.LINKS), ...[['밴드', o.BAND], ['카페', o.CAFE]].filter(([, u]) => u && !(o.LINKS || []).some((l) => l.url === u)).map(([name, url]) => ({ name, note: '', url }))],
    albums: o.GROUPS.filter((g) => g.trip).map((g) => ({ id: g.id, name: g.name, period: g.period, url: g.album })),
    photos: o.GROUPS.flatMap((g) => g.photos.map((p) => ({ date: toDay(p.date), title: p.title, kind: p.area, img: img(p.img), url: p.link, big: !!p.big, album: g.trip ? g.id : '', title2: p.more?.title || '', url2: p.more?.link || '' }))),
  }),
};

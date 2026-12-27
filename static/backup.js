// 백업과 복원: 이전 내용, 사진까지 담은 백업 파일, 처음 자료 폴더
import { $, el, toast } from './common.js?v=20';
import { api, route, setState, when, working } from './admin.js?v=20';
import { load } from './editor.js?v=20';
import { normalize } from './model.js?v=20';
import { clean } from './fee-model.js?v=20';
import { pool, readData, uploadPhotos, usedImages } from './upload.js?v=20';

// 글, 사진, 회비를 파일 하나로 내려받습니다. 받지 못한 사진 수를 돌려줍니다.
export async function saveBackup(g, data, tell) {
  const ids = [...usedImages(data)], photos = {};
  for (let i = 0; i < ids.length; i += 2) {
    tell(`${g.name} 사진을 담는 중입니다. ${i} / ${ids.length}`);
    const part = ids.slice(i, i + 2), [big, small] = await Promise.all([api('photos', { ids: part }), api('smalls', { ids: part })]);
    for (const id of part) if (big.photos[id]) photos[id] = [big.photos[id], small.photos[id] || ''];
  }
  const fee = g.fee ? (await api('fee', { group: g.id })).data : null;
  const t = new Date(), day = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ moim: g.id, data, photos, ...(fee ? { fee } : {}) })], { type: 'application/json' })), download: `${g.name}-백업-${day}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  const count = Object.keys(photos).length, lost = ids.length - count;
  // 사진이 모두 담겼을 때만 백업한 날로 적습니다
  if (!lost) try { setState((await api('backed', { group: g.id })).state); } catch { /* 날짜를 적지 못해도 파일은 받았습니다 */ }
  return { count, lost };
}
export async function backupTab(g) {
  const [now, { versions }] = await Promise.all([load(g), api('versions', { group: g.id })]);
  const say = el('p', { role: 'status', class: 'hint' }), has = now.at > 0;
  const run = (fn) => async (e) => {
    const buttons = document.querySelectorAll('.tab button');
    buttons.forEach((b) => { b.disabled = true; });
    try { await working(() => fn(e)); } catch (err) { say.textContent = err.message; } finally { buttons.forEach((b) => { b.disabled = false; }); }
  };
  const done = (state, message) => { setState(state); route(); toast(message); };
  const replace = () => !has || confirm(`${g.name}의 지금 내용을 모두 바꿀까요? 지금 내용은 '이전 내용'에 남습니다.`);

  const download = run(async () => {
    const { count, lost } = await saveBackup(g, now.data, (t) => { say.textContent = t; });
    say.textContent = `백업 파일을 내려받았습니다. 사진 ${count}장이 들어 있습니다.${lost ? ` ${lost}장은 받지 못했습니다. 다시 내려받아 주세요.` : ''}`;
  });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: run(async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    let b;
    try { b = JSON.parse(await f.text()); } catch { b = null; }
    e.target.value = '';
    if (b?.data?.v !== 2 || !b.photos) throw new Error('모임 백업 파일이 아닙니다.');
    if (b.moim !== g.id) throw new Error(`${g.name}의 백업 파일이 아닙니다.`);
    if (!replace()) return;
    const ids = Object.keys(b.photos), have = new Set();
    for (let i = 0; i < ids.length; i += 200) (await api('have', { ids: ids.slice(i, i + 200) })).ids.forEach((id) => have.add(id));
    const todo = ids.filter((id) => !have.has(id));
    let count = 0;
    await pool(todo, async (id) => { await api('photo', { id, data: b.photos[id][0], small: b.photos[id][1] }); say.textContent = `사진을 되살리는 중입니다. ${++count} / ${todo.length}`; });
    const { state } = await api('publish', { group: g.id, data: normalize(g.id, b.data), base: now.at, what: '백업 파일로 복원' });
    if (g.fee && b.fee?.v === 1 && confirm('백업 파일에 있는 회비 자료로도 바꿀까요? 지금 회비는 이전 회비에 남습니다.')) await api('fee/save', { group: g.id, data: clean(b.fee), base: (await api('fee', { group: g.id })).at, keep: true, what: '백업 파일로 복원' });
    done(state, '백업 파일의 내용으로 되살렸습니다.');
  }) });
  const folder = el('input', { type: 'file', webkitdirectory: true, multiple: true, hidden: true, onchange: run(async (e) => {
    const files = [...e.target.files], inFolder = (f) => f.webkitRelativePath.split('/').slice(1).join('/').normalize('NFC').replace(/^참고 자료\/처음 넣은 자료\//, '');
    e.target.value = '';
    if (!files.length) return;
    if (files[0].webkitRelativePath.split('/')[0].normalize('NFC') !== g.folder) throw new Error(`'${g.folder}' 폴더를 골라 주세요.`);
    const source = files.find((f) => inFolder(f) === 'data.js');
    if (!source) throw new Error('고른 폴더에 data.js가 없습니다.');
    const raw = await readData(await source.text()), data = raw.DATA || raw;
    if (!replace()) return;
    const byName = new Map(files.filter((f) => inFolder(f).startsWith('images/')).map((f) => [inFolder(f).slice(7), f]));
    const names = [...usedImages(data)], picked = names.map((n) => byName.get(n) || byName.get(`${n}.jpg`)), missing = names.filter((_, i) => !picked[i]);
    if (missing.length) throw new Error(`images 폴더에 없는 사진이 있습니다: ${missing.join(', ')}`);
    const { ids } = await uploadPhotos(api, picked, (t) => { say.textContent = t; }), images = Object.fromEntries(names.map((n, i) => [n, ids[i]]));
    const swap = (v) => { if (Array.isArray(v)) v.forEach(swap); else if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (/^img\d?$/.test(k) && images[v[k]]) v[k] = images[v[k]]; else swap(v[k]); } return v; };
    done((await api('publish', { group: g.id, data: normalize(g.id, data.v === 2 ? swap(data) : data, images), base: now.at, what: '폴더에서 가져오기' })).state, '폴더의 내용을 올렸습니다.');
  }) });
  const back = (v) => run(async () => {
    if (!confirm(`${when(v.at)}에 저장한 내용으로 되돌릴까요? 지금 내용도 이전 내용에 남습니다.`)) return;
    done((await api('restore', { group: g.id, id: v.id, base: now.at })).state, '되돌렸습니다.');
  });
  return [
    el('section', { class: 'panel' }, el('h2', {}, '백업 파일'), el('p', {}, '글과 사진을 파일 하나에 담습니다. 한 달에 한 번, 크게 고친 뒤에도 내려받아 두세요. 개인 사진이 있으니 GitHub에 올리지 마세요.'),
      el('div', { class: 'row' }, has && el('button', { type: 'button', class: 'main', onclick: download }, '백업 내려받기'), el('button', { type: 'button', onclick: () => file.click() }, '백업 파일로 복원'), file), say),
    el('section', { class: 'panel' }, el('h2', {}, '이전 내용'), el('p', {}, '저장할 때마다 바로 앞의 내용을 남깁니다. 최근 20번까지 되돌릴 수 있습니다.'),
      versions.length ? el('ul', { class: 'items' }, versions.map((v) => el('li', {}, el('div', { class: 'what' }, `${when(v.at)}에 저장한 내용`), el('button', { type: 'button', onclick: back(v) }, '되돌리기')))) : el('p', { class: 'hint' }, '아직 없습니다.')),
    g.folder && el('section', { class: 'panel' }, el('h2', {}, '폴더에서 가져오기'), el('p', {}, `처음 자료를 넣을 때만 씁니다. PC의 6. 모임 > 1. 모임별 자료 > ${g.folder} 폴더를 통째로 고르면 지금 내용이 폴더의 내용으로 바뀝니다.`), el('button', { type: 'button', onclick: () => folder.click() }, '폴더 고르기'), folder)].filter(Boolean);
}

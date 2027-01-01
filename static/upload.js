// 사진 올리기와 data.js 폴더 읽기
import { el } from './common.js?v=27';

// 새로 그려서 올리므로 용량이 줄고, 촬영 위치 같은 사진 속 정보는 빠집니다.
let webp = null;
function shrink(img, side, quality, max) {
  const canvas = document.createElement('canvas');
  if (webp === null) { canvas.width = canvas.height = 1; webp = canvas.toDataURL('image/webp').startsWith('data:image/webp'); }
  for (; ; side *= 0.85, quality = Math.max(0.6, quality - 0.05)) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
    const c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL(webp ? 'image/webp' : 'image/jpeg', quality);
    if (data.length <= max || side < 100) return data;
  }
}
// 표지는 더 크게 올리므로, 같은 사진을 전에 올렸더라도 다른 번호를 씁니다.
export async function photoId(file, cover = false) {
  const hash = await crypto.subtle.digest('SHA-1', await (cover ? new Blob([file, 'cover']) : file).arrayBuffer());
  return 'p' + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// 한 번에 세 개씩 처리합니다. 하나라도 실패하면 새로 시작하지 않고 멈춥니다.
export async function pool(list, fn) {
  let next = 0, bad = false;
  await Promise.all([0, 1, 2].map(async () => { while (!bad && next < list.length) try { await fn(list[next++]); } catch (e) { bad = true; throw e; } }));
}
// 이미 올린 사진은 건너뛰고, 파일마다 사진 번호를 돌려줍니다.
export async function uploadPhotos(api, files, say = () => {}, cover = false) {
  const ids = [];
  for (const f of files) ids.push(await photoId(f, cover));
  const all = [...new Set(ids)], have = new Set();
  for (let i = 0; i < all.length; i += 200) (await api('have', { ids: all.slice(i, i + 200) })).ids.forEach((id) => have.add(id));
  const todo = all.filter((id) => !have.has(id));
  let done = 0;
  const tell = () => say(`사진을 올리는 중입니다. ${done} / ${todo.length}`);
  if (todo.length) tell();
  await pool(todo, async (id) => {
    const file = files[ids.indexOf(id)];
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`열 수 없는 사진입니다: ${file.name}. JPG나 PNG로 바꿔 주세요.`); }
    const body = { id, data: cover ? shrink(img, 2400, 0.86, 880000) : shrink(img, 1600, 0.82, 880000), small: shrink(img, 640, 0.72, 88000) };
    img.close();
    await api('photo', body);
    done++;
    tell();
  });
  return { ids, added: todo.length };
}

// data.js는 격리된 틀(reader.html)에서 읽어 값만 받습니다.
export function readData(text) {
  return new Promise((done, fail) => {
    const frame = el('iframe', { src: 'reader.html', sandbox: 'allow-scripts', hidden: true });
    const end = (fn, v) => { clearTimeout(timer); removeEventListener('message', hear); frame.remove(); fn(v); };
    const hear = (e) => { if (e.source !== frame.contentWindow) return; if (e.data.error) end(fail, new Error(`data.js에 잘못 쓴 곳이 있습니다. (${e.data.error})`)); else end(done, JSON.parse(e.data.json)); };
    const timer = setTimeout(() => end(fail, new Error('data.js를 읽지 못했습니다.')), 10000);
    addEventListener('message', hear);
    frame.addEventListener('load', () => frame.contentWindow.postMessage(text, '*'));
    document.body.append(frame);
  });
}
export function usedImages(v, out = new Set()) {
  if (Array.isArray(v)) v.forEach((x) => usedImages(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/^img\d?$/.test(k) && typeof x === 'string') { if (x) out.add(x); } else usedImages(x, out); }
  return out;
}

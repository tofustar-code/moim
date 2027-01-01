// 사진 불러오기. 화면에 가까워진 사진만, 작은 것부터 묶어서 받습니다.
function toUrl(blob) { return URL.createObjectURL(blob); }
function toBlob(data) {
  const cut = data.indexOf(','), bin = atob(data.slice(cut + 1)), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: data.slice(5, data.indexOf(';')) });
}
export function photoLoader(api, openBox = async () => null) {
  const got = new Map();
  // 거의 동시에 필요한 사진을 묶어 받고, 한 번에 세 묶음까지만 보냅니다.
  function queue(kind, size) {
    const waiting = [];
    let running = 0, timer = 0;
    const pump = () => {
      timer = 0;
      while (running < 3 && waiting.length) {
        const jobs = waiting.splice(0, size);
        running++;
        api(kind, { ids: jobs.map((j) => j.id) })
          .then(({ photos }) => jobs.forEach((j) => (photos[j.id] ? j.done(toBlob(photos[j.id])) : j.fail(new Error('사진 없음')))))
          .catch((e) => jobs.forEach((j) => j.fail(e))).finally(() => { running--; pump(); });
      }
    };
    return (id) => new Promise((done, fail) => { waiting.push({ id, done, fail }); timer ||= setTimeout(pump, 30); });
  }
  const from = { photos: queue('photos', 2), smalls: queue('smalls', 12) };
  const boxKey = (kind, id) => new URL(`${kind}/${id}`, location.href.split(/[?#]/)[0]).href;
  function url(kind, id) {
    const key = `${kind}/${id}`;
    if (!got.has(key)) got.set(key, (async () => {
      const box = await openBox(), saved = await box?.match(boxKey(kind, id));
      if (saved) return toUrl(await saved.blob());
      const blob = await from[kind](id);
      box?.put(boxKey(kind, id), new Response(blob)).catch(() => {});
      return toUrl(blob);
    })().catch((e) => { got.delete(key); throw e; }));
    return got.get(key);
  }
  async function load(img) {
    const id = img.dataset.photo, show = async (kind) => { try { img.src = await url(kind, id); return true; } catch { return false; } };
    if (!id) return;
    const ok = await show('smalls'), wide = img.clientWidth * Math.min(2, devicePixelRatio || 1) > 660;
    if (!ok || img.dataset.full === 'cover' || ('full' in img.dataset && wide)) await show('photos'); // 표지는 늘, 나머지는 크게 보일 때만 원본으로 바꿉니다
  }
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); load(e.target); }
  }, { rootMargin: '300px' });
  return {
    url,
    watch(root = document) { root.querySelectorAll('img[data-photo]:not([src])').forEach((img) => seen.observe(img)); },
    // 아직 보지 않은 작은 사진도 한가할 때 기기에 받아 둡니다. 자동 접속 기기에서만 합니다.
    async warm(ids) {
      const box = await openBox();
      if (!box) return;
      const have = new Set((await box.keys()).map((r) => r.url)), todo = ids.filter((id) => !have.has(boxKey('smalls', id)));
      for (let i = 0; i < todo.length; i += 12) {
        const { photos } = await api('smalls', { ids: todo.slice(i, i + 12) });
        for (const [id, data] of Object.entries(photos)) await box.put(boxKey('smalls', id), new Response(toBlob(data)));
      }
    },
    async dropOld(ids) { // 내린 사진은 기기에서도 지웁니다
      const box = await openBox(), keep = new Set(ids.flatMap((id) => [boxKey('photos', id), boxKey('smalls', id)]));
      for (const r of (await box?.keys()) || []) if (!keep.has(r.url)) box.delete(r);
    },
  };
}

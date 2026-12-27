// 관리자 화면의 회비 탭: 회비 화면 열기, 총무 지정, 자료 넣기와 백업. 장부는 회비 화면(fee.html)에서 고칩니다.
import { dialog, el, toast } from './common.js?v=18';
import { api, route, when, working } from './admin.js?v=18';
import { SHOW, SHOW_FIRST, addMissing, balance, blank, clean, compare, dayNow, yearly } from './fee-model.js?v=18';

export async function feeTab(g, info) {
  const [now, { versions }] = await Promise.all([api('fee', { group: g.id }), api('fee/versions', { group: g.id })]);
  // 빈 장부로 시작하기로 한 모임은 회원이 있으면 바로 만듭니다. 회원 이름이 장부에 함께 들어갑니다.
  if (g.blank && !(now.at > 0) && info.users.length) {
    await api('fee/save', { group: g.id, data: blank(info.users.map((u) => u.name)), base: 0, keep: true, what: '빈 장부로 시작' });
    toast('빈 장부를 만들었습니다.');
    return feeTab(g, info);
  }
  const say = el('p', { role: 'status', class: 'hint' }), has = now.at > 0;
  const run = (fn) => async (e) => {
    const buttons = document.querySelectorAll('.tab button');
    buttons.forEach((b) => { b.disabled = true; });
    try { await working(() => fn(e)); } catch (err) { say.textContent = err.message; toast(err.message); } finally { buttons.forEach((b) => { b.disabled = false; }); }
  };
  const save = async (data, what, message) => { await api('fee/save', { group: g.id, data: clean(data), base: now.at, keep: true, what }); route(); toast(message); };
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: run(async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    let b;
    try { b = JSON.parse(await f.text()); } catch { b = null; }
    e.target.value = '';
    if (b?.moim === g.id && b.more && has) { // 빠진 기록만 더하는 파일. 지금 적어 둔 것은 그대로 둡니다
      const old = clean(now.data), r = addMissing(old, b.more), money = (v) => `${v.toLocaleString('ko-KR')}원`;
      if (!r.dues && !r.added && !r.dropped) throw new Error('빠진 기록이 없습니다. 이미 모두 들어 있습니다.');
      if (!confirm(`${g.name} 장부에 빠진 기록을 더할까요?\n\n회비 ${r.dues}칸, 수입과 지출 ${r.added}건을 더하고, 겹치는 내역 ${r.dropped}건을 뺍니다.\n잔액: ${money(balance(old))} → ${money(balance(r.data))}\n\n지금 자료는 '이전 회비'에 남습니다.`)) return;
      await save(r.data, '빠진 기록 더하기', '빠진 기록을 더했습니다.');
      return;
    }
    if (b?.fee?.v !== 1) throw new Error('회비 파일이 아닙니다.');
    if (b.moim !== g.id) throw new Error(`${g.name}의 회비 파일이 아닙니다.`);
    if (has) { check(clean(b.fee)); return; }
    await save(b.fee, '파일에서 가져오기', '회비 자료를 넣었습니다.');
  }) });
  // 지금 장부를 파일과 한 줄씩 견주어 보여 주고, 고른 것만 고칩니다.
  const check = (ref) => {
    const old = clean(now.data), items = compare(old, ref), box = el('ul', { class: 'items diff' }), totals = el('div', { class: 'scroll' }), result = el('p', { role: 'status' }), error = el('p', { class: 'm-error', role: 'alert', hidden: true });
    const goal = yearly(ref).total, won = (v) => v.toLocaleString('ko-KR'), picks = items.map((x) => el('input', { type: 'checkbox', checked: x.on, onchange: () => draw() }));
    const fixed = () => { const d = structuredClone(old); items.forEach((x, i) => { if (picks[i].checked) x.fix(d); }); return clean(d); };
    const draw = () => {
      const next = yearly(fixed()).total, line = (name, t) => el('tr', {}, [name, won(t.carry + t.income), won(t.spent), won(t.left)].map((v) => el('td', {}, v)));
      totals.replaceChildren(el('table', { class: 'pins totals' }, el('tr', {}, ['시작부터 모두', '이월과 수입', '지출', '잔액'].map((v) => el('th', {}, v))), line('지금 장부', yearly(old).total), items.length ? line('고친 뒤', next) : null, line('파일(예전 시트)', goal)));
      const same = ['left', 'spent', 'income', 'carry'].every((k) => next[k] === goal[k]);
      result.textContent = !items.length ? '한 줄도 다르지 않습니다.' : same ? '고르신 대로 고치면 파일과 합계가 같습니다.' : `고친 뒤에도 잔액이 파일과 ${won(Math.abs(next.left - goal.left))}원 다릅니다. 시트를 옮긴 뒤에 새로 적은 내역이 있으면 다른 것이 맞습니다.`;
      go.disabled = !picks.some((p) => p.checked);
    };
    const go = el('button', { type: 'button', class: 'm-main', onclick: async () => {
      go.disabled = true;
      error.hidden = true;
      try { await working(() => save(fixed(), '파일과 맞추기', '고른 것을 고쳤습니다.')); box_.close(); } catch (err) { error.textContent = err.message; error.hidden = false; go.disabled = false; }
    } }, '고른 것 고치기');
    box.append(...items.map((x, i) => el('li', {}, el('label', { class: 'm-check' }, picks[i], el('span', {}, el('b', {}, x.kind), x.text)))));
    const box_ = dialog(`${g.name} 장부와 파일 견주기`, totals, result, items.length ? el('p', { class: 'hint' }, `다른 것 ${items.length}건입니다. 두 번 적은 것은 빼고 빠진 것은 더하도록 골라 두었습니다. '장부에만'은 옮긴 뒤에 새로 적은 것일 수 있으니, 지워도 되는 것만 고르세요. 고치기 전의 장부는 '이전 회비'에 남습니다.`) : '', box, error, el('div', { class: 'm-actions' }, el('button', { type: 'button', onclick: () => box_.close() }, '닫기'), items.length ? go : ''));
    box_.classList.add('big');
    draw();
  };
  const download = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ moim: g.id, fee: now.data })], { type: 'application/json' })), download: `${g.name}-회비-백업-${dayNow()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const boxes = info.users.map((u) => el('label', { class: 'm-check' }, el('input', { type: 'checkbox', value: u.id, checked: (now.managers || []).includes(u.id) }), el('span', {}, u.name)));
  return [
    el('section', { class: 'panel' }, el('h2', {}, '회비 장부'), el('p', {}, has ? `지금 잔액은 ${balance(clean(now.data)).toLocaleString('ko-KR')}원입니다. ${when(now.at)}에 고쳤습니다.` : '아직 회비 자료가 없습니다. 준비된 회비 파일을 넣거나 빈 장부로 시작하세요.' + (g.blank ? ' 회원을 먼저 등록하고 다시 열면 회원 이름이 든 빈 장부가 저절로 만들어집니다.' : '')),
      el('div', { class: 'row' }, has ? el('button', { type: 'button', class: 'main', onclick: () => window.open(`${g.id}/fee.html#admin`) }, '회비 화면 열기') : el('button', { type: 'button', class: 'main', onclick: () => file.click() }, '회비 파일 넣기'),
        !has && el('button', { type: 'button', onclick: run(() => save(blank(info.users.map((u) => u.name)), '빈 장부로 시작', '빈 장부를 만들었습니다.')) }, '빈 장부로 시작')), say),
    has && el('section', { class: 'panel' }, el('h2', {}, '총무'), el('p', {}, '회비를 적고 고치는 것은 총무와 관리자만 할 수 있습니다. 총무는 자기 PIN으로 회원 페이지에 들어와 적습니다.'), boxes.length ? [el('div', { class: 'names' }, boxes), el('button', { type: 'button', onclick: run(async () => { await api('fee/managers', { group: g.id, ids: boxes.map((b) => b.querySelector('input')).filter((i) => i.checked).map((i) => i.value) }); route(); toast('총무를 정했습니다.'); }) }, '총무 저장')] : el('p', { class: 'hint' }, '회원을 먼저 등록해 주세요.')),
    has && el('section', { class: 'panel' }, el('h2', {}, '회원 공개'), el('p', {}, `지금 회원에게 보이는 항목: ${SHOW.filter(([k, , , need]) => k !== (g.id === 'sarang' ? 'events' : '') && (now.data.show || SHOW_FIRST).includes(k) && (!need || (now.data.show || SHOW_FIRST).includes(need))).map(([, name]) => name).join(', ') || '없음'}. ${now.data.show ? '' : '총무가 아직 고르지 않아 기본 항목만 보입니다. '}회비 화면의 '회원 공개'에서 고릅니다. 총무와 관리자 모두 바꿀 수 있습니다.`)),
    has && el('section', { class: 'panel' }, el('h2', {}, '회비 백업'), el('p', {}, '이름과 금액이 들어 있으니 GitHub에 올리지 마세요. 글과 사진 백업에도 회비가 함께 들어갑니다. 회비 파일과 견주면 다른 줄을 찾아 고른 것만 고칩니다.'), el('div', { class: 'row' }, el('button', { type: 'button', onclick: download }, '회비 내려받기'), el('button', { type: 'button', onclick: () => file.click() }, '회비 파일과 견주기'))),
    has && el('section', { class: 'panel' }, el('h2', {}, '이전 회비'), el('p', {}, '고치기 전의 회비입니다. 잇달아 고칠 때는 10분에 한 번 남깁니다.'), versions.length ? el('ul', { class: 'items' }, versions.map((v) => el('li', {}, el('div', { class: 'what' }, `${when(v.at)}의 회비`), el('button', { type: 'button', onclick: run(async () => {
      if (!confirm(`${when(v.at)}의 회비로 되돌릴까요? 지금 회비도 이전 회비에 남습니다.`)) return;
      await api('fee/restore', { group: g.id, id: v.id });
      route();
      toast('되돌렸습니다.');
    }) }, '되돌리기')))) : el('p', { class: 'hint' }, '아직 없습니다.')), file].filter(Boolean);
}

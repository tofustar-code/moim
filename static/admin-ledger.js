// 관리자 화면의 가계부 탭: 내 가계부와 연결하고, 회원에게 보이는 화면을 확인합니다. 보일 항목은 가계부에서 고릅니다.
import { el, toast } from './common.js?v=27';
import { api, route, working } from './admin.js?v=27';

const HOME = 'https://tofustar-code.github.io/gagyebu/#more';
export async function ledgerTab(g, info, ready, setState) {
  if (!ready) return el('p', { class: 'warn' }, '구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 setup을 한 번 실행한 뒤 새 버전으로 배포해 주세요.');
  const error = el('p', { class: 'm-error', role: 'alert', hidden: true });
  const send = async (code, message) => {
    const buttons = document.querySelectorAll('.tab button');
    buttons.forEach((b) => { b.disabled = true; });
    error.hidden = true;
    try { setState((await working(() => api('ledger/link', { group: g.id, code }))).state); route(); toast(message); } catch (err) { error.textContent = err.message; error.hidden = false; buttons.forEach((b) => { b.disabled = false; }); }
  };
  const open = el('a', { class: 'btn', href: HOME, target: '_blank', rel: 'noopener noreferrer' }, '가계부 설정 열기');
  if (!info.ledger) {
    const input = el('input', { name: 'code', autocomplete: 'off', required: true, maxlength: 400 });
    return el('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); send(input.value, '가계부를 연결했습니다.'); } }, el('h2', {}, '가계부 연결'),
      el('p', {}, '가계부의 설정 > 모임에 보여 주기에서 보일 항목을 고르고 연결 코드를 복사해 아래에 붙여 넣으세요. 연결하면 회원 화면에 가계부 탭이 생깁니다.'),
      el('label', { class: 'm-field' }, el('span', {}, '연결 코드'), input), error, el('div', { class: 'row' }, el('button', { class: 'main' }, '연결'), open));
  }
  const now = el('p', { role: 'status' }, '지금 보이는 항목을 확인하는 중입니다…');
  api('ledger', { group: g.id }).then(({ data }) => {
    const names = [data.sum && '한 해 합계', data.months && '달마다 흐름', data.cash != null && '남은 현금', data.total != null && '자산 합계', ...(data.assets || []).map((a) => `${a.who} 자산 표`), ...(data.debts ? [['borrow', '빌린 돈'], ['lend', '빌려준 돈'], ['keep', '맡겨둔 돈']].filter(([k]) => !data.kinds || data.kinds.includes(k)).map(([, name]) => name) : []), data.cats && `항목 ${data.cats.length}개(${data.cats.map((c) => c.name).join(', ')})`, data.list && '고른 항목의 내역'].filter(Boolean);
    now.textContent = names.length ? `지금 회원에게 보이는 것: ${names.join(', ')}` : '아직 고른 항목이 없어 회원에게는 아무것도 보이지 않습니다. 가계부에서 골라 주세요.';
  }, (err) => { now.textContent = err.message; });
  return el('section', { class: 'panel' }, el('h2', {}, '가계부'), el('p', {}, '내 가계부와 연결되어 있습니다. 보일 항목은 가계부의 설정 > 모임에 보여 주기에서 바꿉니다. 바꾸면 회원 화면에는 길어도 3분 안에 나옵니다.'), now, error,
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'main', onclick: () => window.open(`${g.id}/gagyebu.html#admin`) }, '회원에게 보이는 화면'), open, el('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('가계부 연결을 끊을까요? 회원 화면에서 가계부 탭이 사라집니다.')) send('', '연결을 끊었습니다.'); } }, '연결 끊기')));
}

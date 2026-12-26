import { el } from './common.js?v=10';

// 모임 이름을 넣습니다. '富'는 도장 모양으로 보이고, 앞의 &와 떨어지지 않게 합니다.
export const named = (name) => String(name ?? '').replace(/&\s+(?=富)/g, '&\u00a0').split(/(富)/).filter(Boolean).map((t) => (t === '富' ? el('span', { class: 'seal' }, t) : t));

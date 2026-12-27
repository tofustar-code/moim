import { el } from './common.js?v=16';

// 모임 이름을 넣습니다. '富'는 도장 모양으로 보이고, 앞의 &와 떨어지지 않게 합니다. '꽃보다서여'는 큰 제목에서 손글씨 로고로 보입니다(page.css).
export const named = (name) => String(name ?? '').replace(/&\s+(?=富)/g, '&\u00a0').split(/(富|꽃보다\s?서여)/).filter(Boolean).map((t) => (t === '富' ? el('span', { class: 'seal' }, t) : /^꽃보다/.test(t) ? el('span', { class: 'logo' }, t) : t));

// Falcon v2 — أيقونات SVG مضمّنة. مفيش اعتماد على خط إيموجي، فمش بتظهر مربعات فاضية.
const S = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const ICONS = {
  falcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6 21.4 10l-4.6 1L12 7.4 7.2 11 2.6 10 12 2.6Z"/><path d="M12 10.2 20 16.2l-5 .7L12 14.2l-3 2.7-5-.7 8-6Z" opacity=".72"/></svg>`,
  dashboard: S('<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>'),
  phone: S('<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/>'),
  calendar: S('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  logs: S('<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M6.5 9.5l2.5 2.5-2.5 2.5M12 15h5"/>'),
  gear: S('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 7.5l2 1.2M17.5 15.3l2 1.2M4.5 16.5l2-1.2M17.5 8.7l2-1.2"/>'),
  users: S('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.9-4.6 5.5-4.6S14 16 14.6 19"/><path d="M16 6.2a3 3 0 0 1 0 5.6M17.5 19c-.2-1.6-.7-2.9-1.6-3.9"/>'),
  message: S('<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 3.5V16H4A1.5 1.5 0 0 1 2.5 15V7A1.5 1.5 0 0 1 4 5.5Z"/>'),
  command: S('<path d="M8 3.5 5 20.5M15 3.5l-3 17M3.5 8.5h17M2.5 15.5h17"/>'),
  clock: S('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.4 2"/>'),
  cpu: S('<rect x="6" y="6" width="12" height="12" rx="2.4"/><path d="M9.5 2.5v3M14.5 2.5v3M9.5 18.5v3M14.5 18.5v3M2.5 9.5h3M2.5 14.5h3M18.5 9.5h3M18.5 14.5h3"/>'),
  shield: S('<path d="M12 2.8 20 6v6c0 4.4-3.2 7.7-8 9.2-4.8-1.5-8-4.8-8-9.2V6Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  copy: S('<rect x="9" y="9" width="12" height="12" rx="2.2"/><path d="M15 6.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1.5"/>'),
  refresh: S('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 3.5V9h-5.4"/>'),
  trash: S('<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 13a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L18.5 7"/>'),
  lock: S('<rect x="4.5" y="10" width="15" height="10.5" rx="2.4"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>'),
  globe: S('<circle cx="12" cy="12" r="8.6"/><path d="M3.6 9.5h16.8M3.6 14.5h16.8M12 3.4c2.3 2.4 3.4 5.3 3.4 8.6s-1.1 6.2-3.4 8.6c-2.3-2.4-3.4-5.3-3.4-8.6S9.7 5.8 12 3.4Z"/>'),
  bot: S('<rect x="4" y="7.5" width="16" height="11" rx="3"/><path d="M12 4v3.5M8.5 12.5v1.5M15.5 12.5v1.5"/>'),
  group: S('<circle cx="8" cy="8.5" r="2.8"/><circle cx="16.5" cy="9.5" r="2.2"/><path d="M3 18.5c.5-2.6 2.5-4 5-4s4.5 1.4 5 4M14.5 14.6c2 .1 3.6 1.4 4 3.9"/>'),
  hourglass: S('<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5.5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5.5-4 8.5s4 4.5 4 8.5"/>'),
  spark: S('<path d="M12 3v4M12 17v4M4.6 7.5l3 1.7M16.4 14.8l3 1.7M4.6 16.5l3-1.7M16.4 9.2l3-1.7"/><circle cx="12" cy="12" r="2.6"/>'),
};

export function icon(name, cls = 'ico') {
  const body = ICONS[name];
  if (!body) return '';
  return `<span class="${cls}" aria-hidden="true">${body}</span>`;
}

/** يحوّل كل عنصر فيه data-icon لـ SVG مضمّن. */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    const body = ICONS[el.dataset.icon];
    if (!body || el.dataset.hydrated) continue;
    el.innerHTML = body;
    el.dataset.hydrated = '1';
  }
}

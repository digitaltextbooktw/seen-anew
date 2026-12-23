import { eyeIcon } from './data/eyes.js';

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const ICON = {
  back: svg('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  next: svg('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  enter: svg('<path d="M20 5v8H6"/><path d="M10 9l-4 4 4 4"/>'),
  close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>'),
  stop: svg('<rect x="7" y="7" width="10" height="10" fill="currentColor"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  undo: svg('<path d="M4 9h10a5 5 0 0 1 0 10H8"/><path d="M8 5L4 9l4 4"/>'),
  redo: svg('<path d="M20 9H10a5 5 0 0 0 0 10h6"/><path d="M16 5l4 4-4 4"/>'),
  pose: svg('<circle cx="12" cy="5" r="2"/><path d="M12 7v7"/><path d="M6 10l6-1 6 1"/><path d="M8 21l4-7 4 7"/>'),
  hold: svg('<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V5a1.5 1.5 0 0 1 3 0v6"/><path d="M14 11V7a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7 6 6 0 0 1-5-2.6L3.5 15a1.5 1.5 0 0 1 2.5-1.7L8 15.5"/>'),
  sticker: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>'),
  trash: svg('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
  shuffle: svg('<path d="M3 7h4l10 10h4"/><path d="M3 17h4l3-3"/><path d="M14 10l3-3h4"/><path d="M18.5 4.5L21 7l-2.5 2.5"/><path d="M18.5 14.5L21 17l-2.5 2.5"/>'),
  eye: svg('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  rotate: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>', 'width="14" height="14"'),
  again: svg('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>'),
  download: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12,16L7,11L8.4,9.55l2.6,2.6V4h2v8.15l2.6-2.6L17,11l-5,5ZM6,20q-0.82,0-1.41-0.59T4,18V15H6v3H18V15h2v3q0,0.82-0.59,1.41T18,20H6Z"/></svg>',
};

const ringEyes = (inner) => `<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><circle cx="11" cy="12" r="8" fill="#fff" stroke="#1a1a1a" stroke-width="1.5"/><circle cx="29" cy="12" r="8" fill="#fff" stroke="#1a1a1a" stroke-width="1.5"/>${inner}</svg>`;

export const STICKER_ICON = {
  happy: eyeIcon('happy'),
  angry: ringEyes('<circle cx="12" cy="14" r="3.2" fill="#1a1a1a"/><circle cx="28" cy="14" r="3.2" fill="#1a1a1a"/><path d="M2 3l17 7M38 3l-17 7" fill="none" stroke="#1a1a1a" stroke-width="5"/>'),
  sad: ringEyes('<circle cx="10" cy="14" r="3.2" fill="#1a1a1a"/><circle cx="30" cy="14" r="3.2" fill="#1a1a1a"/><path d="M2 10l17-7M38 10l-17-7" fill="none" stroke="#1a1a1a" stroke-width="5"/>'),
  eyes: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><circle cx="11" cy="12" r="8" fill="#fff" stroke="#1a1a1a" stroke-width="1.5"/><circle cx="29" cy="12" r="8" fill="#fff" stroke="#1a1a1a" stroke-width="1.5"/><circle cx="12.5" cy="12" r="3.6" fill="#1a1a1a"/><circle cx="30.5" cy="12" r="3.6" fill="#1a1a1a"/></svg>',
  sleepy: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><path d="M4 11c3 5 11 5 14 0M22 11c3 5 11 5 14 0" fill="none" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round"/></svg>',
  mouth: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><path d="M8 7h24a12 12 0 0 1-24 0z" fill="#b8323a"/></svg>',
  brows: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><path d="M5 9l12 5M35 9l-12 5" fill="none" stroke="#1a1a1a" stroke-width="3.2" stroke-linecap="round"/></svg>',
  blush: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><ellipse cx="10" cy="12" rx="7" ry="4.5" fill="#f29bb4"/><ellipse cx="30" cy="12" rx="7" ry="4.5" fill="#f29bb4"/></svg>',
};

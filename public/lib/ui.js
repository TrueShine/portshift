const paths = {
  truck: '<path d="M2 17V5h12v12M2 17h2m5 0h6M14 9h5l3 4v4h-2M17 9v4h5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  camera: '<path d="M4 6h4l2-3h4l2 3h4q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  yard: '<path d="M12 2 2 7.6 12 13l10-5.4zM2 12l10 5.6L22 12M2 16.5 12 22l10-5.5"/>',
  play: '<path d="M5 4.6Q5 1.9 7.4 3.2L21 11q1.8 1 0 2L7.4 20.8Q5 22.1 5 19.4Z" fill="currentColor" stroke="none"/>',
  left: '<path d="m15.5 5-7 7 7 7"/>',
  right: '<path d="m8.5 5 7 7-7 7"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  back: '<path d="M21 12H4m7-7-7 7 7 7"/>',
  down: '<path d="M12 3v14m-6-6 6 6 6-6M3 21h18"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" stroke="none"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  rotate: '<path d="M21 10a9 9 0 1 0-3 9M21 4v6h-6"/>',
  undo: '<path d="M4 10h11a6 6 0 1 1 0 12h-4M10 4l-6 6 6 6" transform="translate(0 -1)"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3.1 3.1 0 1 1 4.9 2.4Q12 12.5 12 13.5M12 17h.01"/>',
  settings: '<path d="M10 2h4l.55 2.45 2.6 1.5 2.4-.72 2 3.5-1.85 1.72v3.1l1.85 1.73-2 3.5-2.4-.73-2.6 1.5L14 22h-4l-.55-2.45-2.6-1.5-2.4.73-2-3.5 1.85-1.73v-3.1L2.45 8.73l2-3.5 2.4.72 2.6-1.5z"/><circle cx="12" cy="12" r="3.4"/>',
  home: '<path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9"/>',
  trophy: '<path d="M7 3h10v5c0 5-2.4 7-5 7S7 13 7 8ZM7 5H2q0 7 5.7 7M17 5h5q0 7-5.7 7M12 15v5m-5 1h10"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  anchor: '<circle cx="12" cy="5" r="3"/><path d="M12 8v13M8 10h8M2 14l3-1 1 3M22 14l-3-1-1 3M4 14q1 6 8 7 7-1 8-7"/>',
  globe: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/>',
  pack: '<path d="m12 2 9 4.8v10L12 22l-9-5.2v-10zM3.5 7 12 12l8.5-5M12 12v9.5M7.4 4.6 16 9.5V13"/>',
  crane: '<rect x="2" y="12" width="20" height="9" rx="1.3"/><path d="M12 2v3m-9 7 9-7 9 7M7 15v3m5-3v3m5-3v3"/>',
  star: '<path d="m12 1 3.3 6.8 7.45 1.1-5.4 5.3 1.3 7.5L12 18l-6.65 3.7 1.3-7.5-5.4-5.3L8.7 7.8Z" fill="currentColor" stroke-width="1.2"/>',
  sound: '<path d="M3 9v6h4l5 5V4L7 9zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute: '<path d="M3 9v6h4l5 5V4L7 9zM16 9l6 6m0-6-6 6"/>',
  music: '<path d="M9 17V6l12-3v12M9 10l12-3"/><ellipse cx="6" cy="18" rx="3.2" ry="2.7"/><ellipse cx="18" cy="15.5" rx="3.2" ry="2.7"/>',
  fullscreen: '<path d="M3 9V3h6M3 15v6h6M21 9V3h-6m6 12v6h-6"/>',
  hint: '<path d="M8 16v-1a7 7 0 1 1 8 0v1M9 19h6m-5 3h4M12 15v-4m-2-2 2 2 2-2"/>',
  time: '<circle cx="12" cy="13.5" r="8.5"/><path d="M10 2h4m-2 7v5l3 2M18 7l2-2"/>',
  heart: '<path d="M12 21C1 13 2 10 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 2 1 5-10 13Z" fill="currentColor"/>',
  grid: '<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>',
};

export function icon(name, cls = '') {
  return `<svg aria-hidden="true" class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2">${paths[name]}</svg>`;
}

export function round(action, label, glyph = action) {
  return `<button class="round" data-act="${action}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`;
}

export function stars(count) {
  return `<span class="stars" role="img" aria-label="별 ${count}개">${[1, 2, 3].map(n => icon('star', n <= count ? 'lit' : '')).join('')}</span>`;
}

export const clockText = sec => [Math.floor(sec / 60), Math.floor(sec % 60)]
  .map(n => String(n).padStart(2, '0')).join(':');

let lastMessage;
export function toast(text, duration = 1900) {
  const box = document.querySelector('#message');
  box.textContent = text;
  clearTimeout(lastMessage);
  box.classList.toggle('shown', !!text);
  lastMessage = setTimeout(() => box.classList.remove('shown'), duration);
}

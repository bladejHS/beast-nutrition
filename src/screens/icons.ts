/* One hand for every icon: 24 × 24, a 1.6 line, round ends. */
const PATHS = {
  // the tabs
  home: '<path d="M4 10.6 12 4l8 6.6V19a1.4 1.4 0 0 1-1.4 1.4H15v-5.6H9v5.6H5.4A1.4 1.4 0 0 1 4 19z"/>',
  cloche: '<path d="M3 18.5h18M4.6 15.4a7.4 7.4 0 0 1 14.8 0zM12 8V6.2"/><circle cx="12" cy="5" r="1.1"/>',
  pill: '<rect x="3.4" y="8.4" width="17.2" height="7.2" rx="3.6" transform="rotate(-42 12 12)"/><path d="m9.4 9.4 5.3 5.9"/>',
  chart: '<path d="M4 4v14.6A1.4 1.4 0 0 0 5.4 20H20"/><path d="m7.5 14.5 3.6-4.3 3 2.6L19 6.8"/>',
  sliders: '<path d="M4 7.5h8.2M17.8 7.5H20M4 16.5h2.2M11.8 16.5H20"/><circle cx="15" cy="7.5" r="2.7"/><circle cx="9" cy="16.5" r="2.7"/>',
  // what the buttons do
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  minus: '<path d="M5.5 12h13"/>',
  check: '<path d="m5.5 12.6 4.4 4.4 8.6-9.4"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  down: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
  swap: '<path d="M7 4.5 3.8 7.7 7 10.9M4.2 7.7h12M17 13.1l3.2 3.2-3.2 3.2M19.8 16.3h-12"/>',
  scan: '<path d="M4 8.4V6.2A2.2 2.2 0 0 1 6.2 4h2.2M15.6 4h2.2A2.2 2.2 0 0 1 20 6.2v2.2M20 15.6v2.2a2.2 2.2 0 0 1-2.2 2.2h-2.2M8.4 20H6.2A2.2 2.2 0 0 1 4 17.8v-2.2M7.6 9v6M10.4 9v6M13.6 9v6M16.4 9v6"/>',
  label: '<path d="M7 3.8h7.6L18.5 8v10.7a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5V5.3A1.5 1.5 0 0 1 7 3.8z"/><path d="M8.7 10.6h6.6M8.7 13.6h6.6M8.7 16.6h3.8"/>',
  torch: '<path d="M8 3.8h8v3.4l-1.8 3v8.6a1.4 1.4 0 0 1-1.4 1.4h-1.6a1.4 1.4 0 0 1-1.4-1.4v-8.6L8 7.2zM8 7.2h8M12 13v2.4"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="m4.5 16.5 4.3-4.3a1.4 1.4 0 0 1 2 0l5.4 5.4M13.6 14.8l1.6-1.6a1.4 1.4 0 0 1 2 0l2.5 2.5"/><circle cx="15.6" cy="9.2" r="1.2"/>',
  camera: '<path d="M4 8.8A1.8 1.8 0 0 1 5.8 7h2l1.4-2.2h5.6L16.2 7h2A1.8 1.8 0 0 1 20 8.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 17.2z"/><circle cx="12" cy="12.8" r="3.3"/>',
  search: '<circle cx="11" cy="11" r="6.3"/><path d="m15.7 15.7 4.3 4.3"/>',
  edit: '<path d="M5 19l.9-3.7L15.8 5.4a1.9 1.9 0 0 1 2.7 2.7L8.7 18z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5"/>',
  share: '<path d="M12 14.5V4M8.2 7.5 12 3.8l3.8 3.7M5 13v5.2A1.8 1.8 0 0 0 6.8 20h10.4a1.8 1.8 0 0 0 1.8-1.8V13"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  play: '<path d="M8.5 5.8v12.4L18.2 12z"/>',
  bin: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 11v5M13.8 11v5"/>',
  // what they are about
  plate: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
  dish: '<path d="M7 3.5v6.2a2.2 2.2 0 0 0 2.2 2.2v8.6M5 3.5v4.2M9.2 3.5v4.2M17 20.5V3.5c-2.3 1.3-3.2 4-3.2 7 0 1.7 1 2.9 3.2 3"/>',
  drop: '<path d="M12 3.6c3 3.9 5.9 7 5.9 10.5a5.9 5.9 0 0 1-11.8 0c0-3.5 2.9-6.6 5.9-10.5z"/><path d="M9.3 14.7a2.8 2.8 0 0 0 2.5 2.6"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8.2 10.2a5.4 5.4 0 0 1 7.6 0M12 12.7l1.7-2.6"/>',
  dumbbell: '<rect x="5.2" y="7.4" width="3.4" height="9.2" rx="1.3"/><rect x="15.4" y="7.4" width="3.4" height="9.2" rx="1.3"/><path d="M8.6 12h6.8M2.8 10.3v3.4M21.2 10.3v3.4"/>',
  fish: '<path d="M3.6 7.6C4.6 9 5.1 10.5 5.1 12s-.5 3-1.5 4.4c2.3-.1 4.1-.9 5.5-2.2 1.5 1.5 3.4 2.3 5.4 2.3 2.7 0 4.8-1.6 6-4.5-1.2-2.9-3.3-4.5-6-4.5-2 0-3.9.8-5.4 2.3-1.4-1.3-3.2-2.1-5.5-2.2z"/><path d="M16.4 11v.1"/>',
  moon: '<path d="M19.3 14.3A7.9 7.9 0 0 1 9.7 4.7a7.9 7.9 0 1 0 9.6 9.6z"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  bread: '<path d="M7.2 11.5a3 3 0 0 1 .3-6h9a3 3 0 0 1 .3 6v6.3a1.2 1.2 0 0 1-1.2 1.2H8.4a1.2 1.2 0 0 1-1.2-1.2z"/>',
  report: '<path d="M4.5 20V13M9.5 20V8M14.5 20v-9M19.5 20V4.5"/>',
  leaf: '<path d="M5 19c0-8 4.5-13 14-14 .5 9-4 14.5-11 14.5M5 19c2-4.5 5-7.5 9-9.5"/>',
  book: '<path d="M12 6.7C9.9 5.1 7.3 4.5 4 4.6v13.4c3.3-.1 5.9.5 8 2.1 2.1-1.6 4.7-2.2 8-2.1V4.6c-3.3-.1-5.9.5-8 2.1zM12 6.7v13.4"/>',
  spark: '<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2z"/>',
  vial: '<path d="M9 3.5h6M10 3.5v5L6 17a2.4 2.4 0 0 0 2.2 3.5h7.6A2.4 2.4 0 0 0 18 17l-4-8.5v-5M7.8 14h8.4"/>',
} as const;

export type IconName = keyof typeof PATHS;
export const ic = (name: IconName): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;

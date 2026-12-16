const paths = {
  sound: '<path d="M3 9v6h4l5 4V5L7 9H3zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9H3zm13 0 6 6m0-6-6 6"/>',
  pause: '<path d="M8 6v12M16 6v12" stroke-width="4.5"/>',
  trophy:
    '<path d="M6 4h12v5a6 6 0 0 1-12 0V4Zm0 2H2q0 7 5 7m11-7h4q0 7-5 7M12 15v5M8 21h8"/>',
  book: '<path d="M12 6C9 4 6 4 2 5v14q6-1.8 10 1 4-2.8 10-1V5q-5-1.6-10 1v14M5 9l4 .3m-4 3 3 .2m7-3.1 4-.4m-4 3.4 4-.4"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><path d="m16.6 7.4-2.9 6.3-6.3 2.9 2.9-6.3zM12 1v3m0 16v3M1 12h3m16 0h3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  hp: '<path fill="currentColor" stroke="none" d="M12 21C-9 8 7-2 12 6 17-2 33 8 12 21Z"/>',
  food: '<path d="M12 8C9 4 2 6 3 13s6 10 9 7c3 3 8 0 9-7S15 4 12 8Zm0-3q0-4 6-4-1 5-6 4" fill="currentColor" stroke="none"/>',
  energy:
    '<path d="M14 1 3 14h7l-1 9 12-14h-8z" stroke-width="1" fill="currentColor"/>',
  star: '<path d="M12 1c1.8 8 3 9.2 11 11-8 1.8-9.2 3-11 11C10.2 15 9 13.8 1 12 9 10.2 10.2 9 12 1Z" fill="currentColor" stroke="none"/>',
  shield:
    '<path d="M12 2 3 6q0 12 9 16 9-4 9-16L12 2Z"/><path d="m8 12 3 3 5-6"/>',
  dash: '<path fill="currentColor" stroke="none" d="M1 13 14 2h7L10 11l6 .3L3 22h-2l8-9Zm10 7 9-8-3-2 6-5v7z"/><path d="m3 8 5-4M1 18l3-2" stroke-width="1.35"/>',
  pull: '<path d="M21 10c-3-9-17-6-16 3q1 5 7 4c6-1 5-8 1-8q-4-.3-3 4M3 6C-2 21 18 26 20 14" /><circle cx="13" cy="12" r="1" fill="currentColor"/>',
  wave: '<path d="M18 7a8 8 0 1 0 1 9l-8-4 7-5Zm1 4 3 1M3 5l2 2M4 19l2-2M13 2v2m-1 16v2"/><circle cx="11" cy="8" r=".9" fill="currentColor"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M6 4v16l14-8Z" fill="currentColor"/>',
  medal: '<path d="M8 12 5 21l7-2 7 2-3-9"/><circle cx="12" cy="8" r="6"/>',
};
export const icon = (n) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  paths[n] +
  "</svg>";

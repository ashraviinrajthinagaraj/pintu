// Turn arrows drawn like the ones on road signs: a heavy shaft and a solid head.
const svg = (inner, attrs = '') =>
  `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="9" stroke-linejoin="round" aria-hidden="true" width="100%" height="100%" ${attrs}>${inner}</svg>`;

const head = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;

const SHAPES = {
  straight: `<path d="M32 60V22"/>${head('M32 4 52 26H12Z')}`,
  right: `<path d="M18 60V36q0-12 12-12h10"/>${head('M60 24 38 4v40Z')}`,
  slight: `<path d="M22 60V40L38 24"/>${head('M54 8 26 13 49 36Z')}`,
  sharp: `<path d="M16 60V24q0-13 10-5l14 14"/>${head('M56 50 51 21 26 46Z')}`,
  uturn: `<path d="M14 60V26a15 15 0 0 1 30 0v12"/>${head('M44 60 25 36h38Z')}`,
  fork: `<path d="M28 60V40L40 26"/><path d="M28 40 14 24" opacity=".45"/>${head('M54 10 29 16 48 34Z')}`,
  merge: `<path d="M34 60V24"/><path d="M12 60c0-14 8-16 22-24" opacity=".45"/>${head('M34 4 53 26H15Z')}`,
  ferry: `<path d="M20 38V24h24v14"/>${head('M6 38h52l-9 18H15Z')}`,
};

export const doorSvg = (attrs = '') =>
  `<svg viewBox="0 0 34 42" aria-hidden="true" width="100%" height="100%" ${attrs}><path d="M3 41V17a14 14 0 0 1 28 0v24Z" fill="none" stroke="currentColor" stroke-width="4"/><path d="M8.5 41V17.5a8.5 8.5 0 0 1 17 0V41Z" fill="currentColor"/><circle cx="21" cy="26" r="1.9" fill="var(--knob, #00794A)"/></svg>`;

const mirror = (inner) => `<g transform="translate(64 0) scale(-1 1)">${inner}</g>`;

const BY_TYPE = {
  1: ['straight'], 2: ['straight'], 3: ['straight'], 7: ['straight'], 8: ['straight'], 17: ['straight'], 22: ['straight'],
  9: ['slight'], 18: ['slight'], 20: ['slight'],
  16: ['slight', true], 19: ['slight', true], 21: ['slight', true],
  10: ['right'], 15: ['right', true],
  11: ['sharp'], 14: ['sharp', true],
  12: ['uturn'], 13: ['uturn', true],
  23: ['fork'], 24: ['fork', true],
  25: ['merge'], 37: ['merge'], 38: ['merge', true],
  28: ['ferry'], 29: ['ferry'],
};

function roundabout(count) {
  const n = count >= 1 && count <= 9 ? `<text x="32" y="33.5" text-anchor="middle" font-size="19" font-weight="800" fill="currentColor" stroke="none" font-family="Barlow Semi Condensed, Arial, sans-serif">${count}</text>` : '';
  return `<circle cx="32" cy="27" r="19" stroke-width="7"/><path d="M32 60V47"/>${n}`;
}

export function turnIcon(m) {
  if ([4, 5, 6].includes(m.type)) return doorSvg('style="--knob:var(--plate,#00794A)"');
  if (m.type === 26 || m.type === 27) return svg(roundabout(m.type === 26 ? m.roundabout_exit_count : 0));
  const [shape, flip] = BY_TYPE[m.type] || ['straight'];
  return svg(flip ? mirror(SHAPES[shape]) : SHAPES[shape]);
}

const LANES = {
  straight: ['straight'], uturn: ['uturn'],
  slightRight: ['slight'], right: ['right'], sharpRight: ['sharp'], mergeRight: ['merge'],
  slightLeft: ['slight', true], left: ['right', true], sharpLeft: ['sharp', true], mergeLeft: ['merge', true],
};

// One lane's arrow, with anything else the lane allows drawn faintly behind it.
export function laneIcon(direction, others = []) {
  const draw = (name) => {
    const [shape, flip] = LANES[name] || LANES.straight;
    return flip ? mirror(SHAPES[shape]) : SHAPES[shape];
  };
  const faint = others.map((name) => `<g opacity=".3">${draw(name)}</g>`).join('');
  return svg(faint + draw(direction));
}

const line = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const UI = {
  back: line('<path d="M15 5l-7 7 7 7"/>').replace('<svg', '<svg class="icon-back"'),
  close: line('<path d="M6 6l12 12M18 6 6 18"/>'),
  settings: line('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/>'),
  locate: line('<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  recenter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19.5 21 12 16.8 4.5 21Z" fill="currentColor"/></svg>',
  sound: line('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>'),
  soundOff: line('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>'),
  fuel: line('<path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3.5 21h13M8 8h4"/><path d="M15 12h1.5a2 2 0 0 1 2 2v2.5a1.5 1.5 0 0 0 3 0V9l-3-3"/>'),
  ev: line('<path d="M13 2.5 5.5 13.5H11L10 21.5 18.5 10H12.5Z" fill="currentColor" stroke-width="1.6"/>'),
  // A booth with its striped barrier arm across the road.
  toll: line('<path d="M3 21V7.5h6V21M1.8 21h8.4"/><path d="M4.8 10h2.4v2.6H4.8Z"/><path d="M9 11h12.2v3.2H9"/><path d="M12 11h3v3.2h-3ZM18 11h3v3.2h-3Z" fill="currentColor" stroke-width="1.2"/>'),
  cone: line('<path d="M9.6 4h4.8l4.4 15.5H5.2Z"/><path d="M7.9 13.5h8.2M8.9 9.2h6.2M3 19.5h18"/>'),
  closed: line('<circle cx="12" cy="12" r="8.6"/><path d="M7.2 12h9.6" stroke-width="3.2"/>'),
  waves: line('<path d="M3 8.5c3-2.2 6 2.2 9 0s6-2.2 9 0M3 13c3-2.2 6 2.2 9 0s6-2.2 9 0M3 17.5c3-2.2 6 2.2 9 0s6-2.2 9 0"/>'),
  hazard: line('<path d="M12 3.8 21.2 19.5H2.8Z"/><path d="M12 9.5v4.6M12 16.8v.2"/>'),
  // Two cars meeting at an angle, with a spark between them.
  crash: line('<path d="M3 15.5v-2.6l1.6-3.7h5.2"/><path d="M3 15.5v2.2h2v-1.2h4.3"/><path d="M21 15.5v-2.6l-1.6-3.7h-5.2"/><path d="M21 15.5v2.2h-2v-1.2h-4.3"/><path d="M12 4v3.2M9.6 5.2l1.2 2M14.4 5.2l-1.2 2"/>'),
  trafficLight: line('<rect x="8" y="2.8" width="8" height="18.4" rx="3"/><circle cx="12" cy="7.3" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="16.7" r="1.5"/>'),
  coffee: line('<path d="M4.5 10h12v4.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z"/><path d="M16.5 11.5h1.3a2.3 2.3 0 0 1 0 4.6h-1.6M3 21.5h15"/><path d="M8 3.5c-.9 1 .9 2 0 3.3M12 3.5c-.9 1 .9 2 0 3.3"/>'),
  rest: line('<path d="M4 18V9m16 9v-5a3 3 0 0 0-3-3H4M4 15h16"/><circle cx="8.5" cy="6.5" r="1.6"/>'),
  surau: line('<path d="M5 21v-8a7 7 0 0 1 14 0v8Z"/><path d="M3 21h18M12 6V2.5"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>'),
  food: line('<path d="M7 3v7a2.5 2.5 0 0 0 2.5 2.5V21M4.5 3v6.5M9.5 3v6.5M17 21v-7h-2.5V8c0-3 1.5-5 4-5v18"/>'),
  car: line('<path d="M4 16v-3l2-5.5A2 2 0 0 1 8 6h8a2 2 0 0 1 2 1.5l2 5.5v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM4.5 12.5h15"/><circle cx="7.5" cy="15" r=".6" fill="currentColor"/><circle cx="16.5" cy="15" r=".6" fill="currentColor"/><path d="M6 17v2M18 17v2"/>'),
  chevron: line('<path d="M9 5l7 7-7 7"/>'),
  walk: line('<circle cx="13" cy="4.2" r="1.9"/><path d="m9.5 22 2.2-6.5L9 12.6l1.4-5.1 3.1.5 2.2 3.4 3.3 1"/><path d="M10.4 7.5 6.5 9.6 5.4 13M13.2 15.2 15.5 22"/>'),
  rain: line('<path d="M6.5 15.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 17.6 8a3.8 3.8 0 0 1-.1 7.5"/><path d="m9 17-1.5 4M13 17l-1.5 4M17 17l-1.5 4"/>'),
  storm: line('<path d="M6.5 15a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 17.6 7.5a3.8 3.8 0 0 1-.1 7.5"/><path d="m12.5 12-2.5 4.5h4L11.5 21"/>'),
  store: line('<path d="M4 9.5 5.5 4h13L20 9.5M5 9.5V20h14V9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M10 20v-5h4v5"/>'),
  paste: line('<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5V3h5v1.5M9.5 10.5h5M9.5 14.5h5"/>'),
  swap: line('<path d="M8 20V5M8 5 4 9M8 5l4 4M16 4v15M16 19l-4-4M16 19l4-4"/>'),
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4ZM13.5 4.5h4v15h-4Z" fill="currentColor"/></svg>',
  skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5v15l10-7.5Z" fill="currentColor"/><path d="M16 4.5h3.2v15H16Z" fill="currentColor"/></svg>',
  list: line('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/>'),
  camera: line('<path d="M3.5 8.5h10.5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H3.5Z"/><path d="M16 11.5 21 9v7l-5-2.5M6 16.5 5 21M10 16.5l1 4.5"/><circle cx="8.5" cy="12.5" r="1.8"/>'),
  home: line('<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>'),
  work: line('<rect x="3.5" y="7.5" width="17" height="12.5" rx="2"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 13h17"/>'),
  parking: line('<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M9.5 17V7.5h3.2a2.9 2.9 0 0 1 0 5.8H9.5"/>'),
  star: line('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/>'),
  bed: line('<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="2"/>'),
  clock: line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.5l3.5 2"/>'),
  calendar: line('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>'),
  driveThru: line('<path d="M3 15.5l1.6-4.4A2 2 0 0 1 6.5 9.8h6.6a2 2 0 0 1 1.9 1.3l1.5 4.4"/><path d="M2.5 15.5h15v3.2h-15z"/><circle cx="6" cy="18.7" r="1.4"/><circle cx="14" cy="18.7" r="1.4"/><path d="M18.5 4.5h3v8h-3z"/><path d="M20 12.5v8"/>'),
  bendLeft: line('<path d="M15 21v-6.5a6 6 0 0 0-6-6H5"/><path d="M8.5 5 5 8.5 8.5 12"/>'),
  bendRight: line('<path d="M9 21v-6.5a6 6 0 0 1 6-6h4"/><path d="M15.5 5 19 8.5 15.5 12"/>'),
  toilet: line('<circle cx="8" cy="5" r="1.8"/><circle cx="16" cy="5" r="1.8"/><path d="M8 8.5v12M5.5 9h5l.5 6H5ZM16 8.5l-3 7h6l-3-7ZM16 15.5V21M12 3v18"/>'),
  playground: line('<path d="M4 21V8l4-4 4 4v13M4 13h8M14 21l3-11h3M17 10l3 11"/><circle cx="19" cy="6" r="1.6"/>'),
  sunset: line('<path d="M3 18h18M5.5 18a6.5 6.5 0 0 1 13 0M12 4v4M5 8.5l2 2M19 8.5l-2 2M2.5 13h2.5M19 13h2.5M8 21.5h8"/>'),
  plateGame: line('<rect x="2.5" y="7" width="19" height="10" rx="2"/><path d="M6.5 14.5v-5h2a1.5 1.5 0 0 1 0 3h-2M12.5 9.5v5M15.5 9.5h3l-3 5h3"/>'),
  pack: line('<path d="M7 8a5 5 0 0 1 10 0v12H7Z"/><path d="M9.5 8V6.5a2.5 2.5 0 0 1 5 0V8M7 13h10M10.5 13v2.5h3V13"/>'),
  lorry: line('<path d="M2.5 6.5h11v10h-11ZM13.5 10h4l3 3.5v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>'),
  dropOff: line('<path d="M14 3.5h5.5v17H14"/><path d="M3.5 12h11M10.5 8l4 4-4 4"/>'),
  sms: line('<path d="M4 5h16v11H10l-5 4v-4H4Z"/><path d="M8 9.5h8M8 12.5h5"/>'),
  mapFix: line('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20Z"/><path d="M9 4v13.5M15 6.5V12"/><path d="m14.5 19.5 1-3 4.5-4.5 2 2-4.5 4.5Z"/>'),
  wrench: line('<path d="M15 4a4.5 4.5 0 0 0-4.3 5.8L4 16.5 7.5 20l6.7-6.7A4.5 4.5 0 0 0 20 9l-2.7 2.7-3-3L17 6a4.5 4.5 0 0 0-2-2Z"/>'),
  market: line('<path d="M3.5 9.5 5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.1 2.1 0 0 0 4.25 0 2.1 2.1 0 0 0 4.25 0 2.1 2.1 0 0 0 4.25 0 2.1 2.1 0 0 0 4.25 0"/><path d="M5 12v8h14v-8M10 20v-4.5h4V20"/>'),
  ideas: line('<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>'),
  tree: line('<path d="M12 21v-6"/><path d="M12 15c-4.5 0-7-2.2-7-5.3C5 6.3 8 3.5 12 3.5s7 2.8 7 6.2c0 3.1-2.5 5.3-7 5.3Z"/>'),
  unlit: line('<path d="M12 3v2.5M8 5.5h8l-1.5 5h-5Z"/><path d="M12 10.5V21M4 4l16 16"/>'),
  narrow: line('<path d="M6 3v5l3.5 4v9M18 3v5l-3.5 4v9"/>'),
  mosque: line('<path d="M5 21v-8.5h14V21M7.5 12.5a4.5 4.5 0 0 1 9 0M12 4.5V8M3.5 21h17M10 21v-3.5a2 2 0 0 1 4 0V21"/>'),
  avoid: line('<circle cx="12" cy="12" r="8.5"/><path d="M7.5 12h9"/>'),
  fog: line('<path d="M7 9.5a5 5 0 0 1 10 0"/><path d="M3 13h18M5 16.5h14M3 20h18"/>'),
  heat: line('<path d="M10 4.5a2 2 0 0 1 4 0v9.3a4 4 0 1 1-4 0z"/><path d="M12 9.5v6.5"/><path d="M17.5 5.5h3M17.5 9h3"/>'),
  note: line('<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8.5 12h7M8.5 15.5h5"/>'),
  phone: line('<path d="M7 3.5h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4 1.5v3A2 2 0 0 1 18.4 19 15.5 15.5 0 0 1 5 5.6 2 2 0 0 1 7 3.5z"/>'),
  sun: line('<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
  pin: line('<path d="M12 21.5s7.5-6.7 7.5-12a7.5 7.5 0 1 0-15 0c0 5.3 7.5 12 7.5 12Z"/><circle cx="12" cy="9.5" r="2.6"/>'),
  // A police cap, seen from the front.
  police: line('<path d="M3.5 9.5 12 5l8.5 4.5-2 3.5h-13Z"/><path d="M5.5 13c0 3.6 2.9 6 6.5 6s6.5-2.4 6.5-6"/><path d="M12 7.4v2.4" stroke-width="2.6"/>'),
  satellite: line('<path d="m13.5 6.5 4 4"/><path d="m6.2 9.2 3.3-3.3a1 1 0 0 1 1.4 0l2.2 2.2a1 1 0 0 1 0 1.4L9.8 12.8a1 1 0 0 1-1.4 0L6.2 10.6a1 1 0 0 1 0-1.4Z"/><path d="m12 11 3 3"/><path d="m13.6 15.4 2.8-2.8a1 1 0 0 1 1.4 0l2.2 2.2a1 1 0 0 1 0 1.4l-2.8 2.8a1 1 0 0 1-1.4 0l-2.2-2.2a1 1 0 0 1 0-1.4Z"/><path d="M4 14a6 6 0 0 0 6 6"/><path d="M4 18a2 2 0 0 0 2 2"/>'),
  external: line('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  share: line('<circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.7 10.8 6.6-4M8.7 13.2l6.6 4"/>'),
  people: line('<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.6 0 4.5 1.8 4.5 4.5"/>'),
  bell: line('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  mic: line('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
  sparkle: line('<path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5ZM18.5 15.5c.3 1.6 1.1 2.4 2.7 2.7-1.6.3-2.4 1.1-2.7 2.7-.3-1.6-1.1-2.4-2.7-2.7 1.6-.3 2.4-1.1 2.7-2.7Z"/>'),
  battery: line('<rect x="3" y="7.5" width="16" height="9" rx="2"/><path d="M21.5 10.5v3"/><path d="M6 10.5h5v3H6Z" fill="currentColor" stroke-width="1.4"/>'),
  month: line('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M7.5 17v-3M12 17v-4.5M16.5 17v-2"/>'),
  // A traffic light with its lamps lit, so it isn't mistaken for the jam report.
  signal: line('<rect x="7.5" y="2.5" width="9" height="19" rx="3.2"/><circle cx="12" cy="7" r="1.9" fill="#E53935" stroke="none"/><circle cx="12" cy="12" r="1.9" fill="#FBC02D" stroke="none"/><circle cx="12" cy="17" r="1.9" fill="#43A047" stroke="none"/>'),
  bump: line('<path d="M2.5 18.5h19"/><path d="M5 18.5c2-6 12-6 14 0"/><path d="M9.5 14.2l1-1.6M13.5 14.2l-1-1.6"/>'),
  // An elephant side on, as on the warning signs: back, ear, trunk, legs.
  // A bus from the front, for buses and trains on the map.
  bus: line('<rect x="5" y="3" width="14" height="15" rx="2.5"/><path d="M5 11h14M5 7h14"/><circle cx="8.5" cy="14.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14.5" r="0.9" fill="currentColor" stroke="none"/><path d="M7.5 18v2.5M16.5 18v2.5"/>'),
  // A train from the front, a boat and a plane: what a trip by public transport is on.
  train: line('<rect x="6" y="3" width="12" height="14" rx="3.5"/><path d="M6 10h12"/><circle cx="9" cy="13.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="15" cy="13.5" r="0.9" fill="currentColor" stroke="none"/><path d="m8.5 17-2 4M15.5 17l2 4M7.5 20h9"/>'),
  boat: line('<path d="M4 15h16l-2.5 5h-11Z"/><path d="M7 15V9h10v6M12 9V4"/>'),
  plane: line('<path d="M12 3c.9 0 1.5.8 1.5 2v4.5l7 4v2l-7-2V18l2.2 1.6V21L12 20l-3.7 1v-1.4l2.2-1.6v-4.5l-7 2v-2l7-4V5c0-1.2.6-2 1.5-2Z"/>'),
  // A car seat seen from the side, for the reminder to look in the back.
  backSeat: line('<path d="M7 3.5c1.4 0 2.3.9 2.5 2.3l1.3 8.2h6.2c1.2 0 2 .9 2 2v1.5H8.2c-1.1 0-2-.8-2.2-1.9L4.8 6.3C4.5 4.8 5.5 3.5 7 3.5Z"/><path d="M8 20.5h10M10.5 17.5v3"/>'),
  // A leaf, for the route that uses least fuel.
  leaf: line('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19c3-4 6-7 10-9"/>'),
  // A motorbike and a bicycle from the side, and a hill, for the ways of travelling.
  moto: line('<circle cx="5.5" cy="16" r="3"/><circle cx="18.5" cy="16" r="3"/><path d="M5.5 16 9 11h5l2.5 5h2M14 11l1.6-4H18M8 9h4"/>'),
  bike: line('<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16 9.5 9h6l3 7M9.5 9l2.5 7 3.5-7M8 6.5h3M15.5 9l-1-3h2"/>'),
  descent: line('<path d="M3 6.5 19 16.5"/><path d="M13 18h7v-6.5"/><path d="M3 20h8"/>'),
  mountain: line('<path d="m3 19 6.5-11 4 6.5 2-3L21 19Z"/><path d="m7.6 11.2 1.9 1.3 1.9-1.4"/>'),
  // Back the way you came: a path turning round to where it began.
  turnBack: line('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  // A school: two children walking, as on the road sign.
  school: line('<circle cx="8" cy="4.5" r="1.8"/><circle cx="16" cy="6.5" r="1.6"/><path d="m5.5 21 1.5-6-2-1.5L6.5 9h3l2 4"/><path d="m10 21-1.5-6"/><path d="m13 21 1.8-5.5-1.3-2 1.5-3.5h2.5l1.5 4"/><path d="m18.5 21-1-4.5"/>'),
  // A wheelchair, side on.
  wheelchair: line('<circle cx="10" cy="3.8" r="1.8"/><path d="M10 7v6h6l2.5 6"/><path d="M10 10h5"/><path d="M7.5 11a5.5 5.5 0 1 0 7.3 7.6"/>'),
  // A street lamp.
  lamp: line('<path d="M8 21h6M11 21V7a3 3 0 0 1 3-3h3"/><path d="M15.5 7.5h4l-.8-3.5h-2.4Z"/><path d="M17.5 9.5v1.5"/>'),
  // Kept on the phone: an arrow down into a tray.
  download: line('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/>'),
  // The end of a hike: a flag planted.
  flag: line('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  // Darkness coming: the moon.
  // A low sun through haze.
  haze: line('<path d="M7.5 11a4.5 4.5 0 0 1 9 0"/><path d="M3 14h18M5 17.5h14M8 21h8M12 3v2M5.6 5.6l1.4 1.4M18.4 5.6 17 7"/>'),
  moon: line('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'),
  // Fetch again, and throw away: for saved maps.
  refresh: line('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15"/>'),
  trash: line('<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13M10 10.5v6M14 10.5v6"/>'),
  // A paw: animals that cross the road (deer, camels, cattle, kangaroos).
  paw: line('<ellipse cx="12" cy="16" rx="4.2" ry="3.6"/><circle cx="6" cy="10.5" r="1.8"/><circle cx="9.6" cy="6.6" r="1.8"/><circle cx="14.4" cy="6.6" r="1.8"/><circle cx="18" cy="10.5" r="1.8"/>'),
  elephant: line('<path d="M3.5 19.5v-7C3.5 8.6 6.4 6 10.5 6h3.2c3.7 0 6.3 2.6 6.3 6.4v4.4c0 1.4.6 2.2 1.8 2.2"/><path d="M12.6 7.2c-1.6 1.5-1.8 4.4.4 5.8"/><path d="M7.5 15v4.5M16.5 15.5v4"/><circle cx="17.3" cy="10" r="1" fill="currentColor" stroke="none"/>'),
  // The crossed boards that stand at a level crossing.
  railCross: line('<path d="M4.5 5.5l15 13M19.5 5.5l-15 13"/><path d="M12 12v9.5"/>'),
  // A card held to a reader.
  card: line('<rect x="2.5" y="6" width="15" height="10.5" rx="2"/><path d="M2.5 10h15M20 8.5c1.2 1.6 1.2 4.4 0 6M22 6.5c2 2.8 2 7.6 0 10.4"/>'),
  hospital: line('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 7.5v9M7.5 12h9" stroke-width="3"/>'),
  route: line('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 17V12a4 4 0 0 1 4-4h6M8 19h6a4 4 0 0 0 4-4V7"/>'),
  // Food (js/food.js).
  dice: line('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>'),
  bookmark: line('<path d="M7 3.5h10v17l-5-3.6-5 3.6Z"/>'),
  gem: line('<path d="M7 4h10l4 5-9 11L3 9Z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>'),
  stamp: line('<circle cx="12" cy="8" r="4"/><path d="M10 12l-1 4h6l-1-4M5 20h14M6 16.5h12"/>'),
  trophy: line('<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8.5 20h7M9.5 17h5"/>'),
  flame: line('<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-3.6 3-5.5 3.5-9 2 1.5 3 3.5 3 5 1-1 1.5-2.5 1.5-3.5 2.5 2 5 4.5 5 7.5 0 3.4-2.5 6-6.5 6Z"/>'),
  check: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
};

export const CATEGORY_ICONS = { hospital: UI.hospital, sights: UI.star, hotel: UI.bed, parking: UI.parking, fuel: UI.fuel, ev: UI.ev, rest: UI.rest, surau: UI.surau, food: UI.food, drivethru: UI.driveThru, night: UI.moon, market: UI.market, ideas: UI.ideas, toilets: UI.toilet, playground: UI.playground, sunset: UI.sunset, bikes: UI.bike, dropoff: UI.dropOff };

export const puckSvg = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="pk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9D2FF"/><stop offset="1" stop-color="#2B7BF0"/></linearGradient></defs><circle class="puck-halo" cx="32" cy="32" r="30" fill="#4A9BFF" fill-opacity=".2"/><path d="M32 8 50 52 32 42 14 52Z" fill="url(#pk)" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/></svg>`;

export const destPinSvg = `<svg viewBox="0 0 38 48" aria-hidden="true" width="38" height="48"><path d="M3 47V19a16 16 0 0 1 32 0v28Z" fill="#00794A"/><path d="M6.5 44V19a12.5 12.5 0 0 1 25 0v25Z" fill="none" stroke="#fff" stroke-width="2"/><path d="M11 44V20a8 8 0 0 1 16 0v24Z" fill="#fff"/><circle cx="23.2" cy="30" r="1.8" fill="#00794A"/></svg>`;

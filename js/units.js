// Selection types. `every` runs weekly, `extra` joins in the build and peak phases.
// `focus` describes what this app trains more of. It is not an official requirement.
// `land` and the three colours drive the scenery and theme.

export const UNITS = {
  shayetet: {
    name: 'שייטת 13', focus: 'גם ל-669. שתי שחיות בשבוע, דיונות וריצות נפח',
    every: 'swim', extra: 'swim', land: 'sea',
    main: '#0b5470', deep: '#063345', soft: '#7cc7e0', ground: '#d9c08a',
  },
  matkal: {
    name: 'מטכ"ל', focus: 'גם לשלדג ול-669. סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'mesa',
    main: '#5d3a45', deep: '#2f1c26', soft: '#e3b0a4', ground: '#b9714d',
  },
  tzanhanim: {
    name: 'צנחנים', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'hills',
    main: '#7a2936', deep: '#3d121b', soft: '#f0a9a4', ground: '#a9654c',
  },
  yahatiot: {
    name: 'יחטיות', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'green',
    main: '#40592f', deep: '#1f2f17', soft: '#bcd394', ground: '#6f8a45',
  },
  sayarot: {
    name: 'יום סיירות', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'dunes',
    main: '#3a4f5c', deep: '#1c2b34', soft: '#b3cbd8', ground: '#c49a5c',
  },
};

// Not a selection: a separate training track for afterwards, or instead. Its rules are in ultra.js.
export const ULTRA = {
  name: 'אולטרה מרתון', focus: '50 עד 160 ק"מ. תוכנית ריצה נפרדת, לא אימוני גיבוש', race: true, land: 'peaks',
  main: '#4b3f78', deep: '#211a40', soft: '#c8bcf5', ground: '#84799c',
};
export const isUltra = inp => inp?.unit === 'ultra';
// What can be chosen today, as opposed to types that only old plans still use.
export const isOffered = id => id === 'ultra' || Object.hasOwn(UNITS, id);

// Earlier versions offered units that have no selection of their own. Plans made with them must keep
// working exactly as they were: never delete an id here, or that person's plan disappears.
const RENAMED = { shaldag: 'matkal', golani: 'sayarot' }; // same training
const RETIRED = {
  u669: {
    name: 'שייטת או מטכ"ל', focus: 'שחייה שבועית, סחיבות ודיונות',
    every: 'swim', extra: 'carry', land: 'peaks',
    main: '#1f5a5c', deep: '#0c3033', soft: '#8fd0c8', ground: '#7d8f8a',
  },
};

// The id to keep for a saved one, or null when it was never valid.
export function unitId(id) {
  if (id === 'ultra') return id;
  const now = Object.hasOwn(RENAMED, id) ? RENAMED[id] : id;
  return Object.hasOwn(UNITS, now) || Object.hasOwn(RETIRED, now) ? now : null;
}
export const unitOf = inp => {
  if (isUltra(inp)) return { ...ULTRA, name: `אולטרה ${inp.dist || 50} ק"מ` };
  const id = unitId(inp?.unit);
  return UNITS[id] || RETIRED[id] || UNITS.shayetet;
};

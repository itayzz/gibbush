// Selection types. `every` runs weekly, `extra` joins in the build and peak phases.
// `focus` describes what this app trains more of. It is not an official requirement.
// `land` and the three colours drive the scenery and theme.

export const UNITS = {
  shayetet: {
    name: 'שייטת 13', focus: 'שתי שחיות בשבוע, דיונות וריצות נפח',
    every: 'swim', extra: 'swim', land: 'sea',
    main: '#0b5470', deep: '#063345', soft: '#7cc7e0', ground: '#d9c08a',
  },
  matkal: {
    name: 'סיירת מטכ"ל', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'mesa',
    main: '#5d3a45', deep: '#2f1c26', soft: '#e3b0a4', ground: '#b9714d',
  },
  shaldag: {
    name: 'שלדג', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'clouds',
    main: '#1d5688', deep: '#0c2c4a', soft: '#94c4ec', ground: '#6f93ad',
  },
  u669: {
    name: '669', focus: 'שחייה שבועית, סחיבות ודיונות',
    every: 'swim', extra: 'carry', land: 'peaks',
    main: '#1f5a5c', deep: '#0c3033', soft: '#8fd0c8', ground: '#7d8f8a',
  },
  tzanhanim: {
    name: 'צנחנים', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'hills',
    main: '#7a2936', deep: '#3d121b', soft: '#f0a9a4', ground: '#a9654c',
  },
  golani: {
    name: 'גולני', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'green',
    main: '#40592f', deep: '#1f2f17', soft: '#bcd394', ground: '#6f8a45',
  },
  sayarot: {
    name: 'יום סיירות', focus: 'סחיבות, זחילות ודיונות',
    every: 'carry', extra: 'crawl', land: 'dunes',
    main: '#3a4f5c', deep: '#1c2b34', soft: '#b3cbd8', ground: '#c49a5c',
  },
};

export const unitOf = inp => UNITS[inp?.unit] || UNITS.shayetet;

// STARFALL CARTOGRAPHER — tuning constants, names and survey flavour.
// Every number the game balances on lives here, so a balance pass touches one file.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 7200;
export const WORLD_H = 4800;

export const SURVEY_TARGET = 12;

export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const FUEL_THRUST_DRAIN = 1.1; // per second at full thrust
export const FUEL_SCAN_DRAIN = 0.4; // per second while scanning
export const FUEL_IDLE_DRAIN = 0.05; // per second, life support
export const REFUEL_RATE = 14; // per second while docked
export const SCOOP_RATE = 9; // per second near a gas giant
export const REPAIR_RATE = 3; // hull per second while docked
export const REPAIR_ALLOY_COST = 1; // alloys per 5 hull repaired

export const SHIP_THRUST = 260; // px/s^2
export const SHIP_TURN = 3.4; // rad/s
export const SHIP_MAX_SPEED = 330;
export const SHIP_DRAG = 0.12; // velocity retained per second factor
export const SHIP_RADIUS = 14;

export const SCAN_RANGE = 190;
export const SCAN_TIME = 2.4; // seconds of steady scanning to survey a site
export const DOCK_RANGE = 170;
export const SCOOP_RANGE = 260;

export const ASTEROID_HIT_DAMAGE = 4;
export const FLARE_DAMAGE = 5; // per second inside a flare ring
export const FLARE_PERIOD = 34; // seconds between solar flares
export const FLARE_WARN = 4; // seconds of warning before a flare fires
export const FLARE_RADIUS = 380;

export const SYSTEM_NAMES = [
  'Aurora Reach',
  'Vela Drift',
  'Kestrel Deep',
  'Iona Belt',
  'Halcyon Gate',
  'Ember Spur',
];

export const PLANET_FIRST = [
  'Thes', 'Kor', 'Vey', 'On', 'Sa', 'Me', 'Pel', 'Zeph', 'Roo', 'Ta', 'I', 'Fe',
  'Cal', 'Ny', 'Ash', 'Bel', 'Dra', 'El', 'Gar', 'Hal', 'Il', 'Ja',
];
export const PLANET_SECOND = [
  'saly', 'rin', 'a', 'dar', 'ble', 'ridian', 'l', 'yr', 'k', 'los', 'ris', 'n',
  'dara', 'x', 'ford', 'th', 'ven', 'ra', 'nor', 'this', 'la', 'mir',
];

export const STATION_NAMES = ['Wayfarer Rest', 'Lantern Anchorage', 'Pale Beacon'];

export const ANOMALY_KINDS = [
  { kind: 'derelict', label: 'Derelict Ark', colour: '#e8b34b' },
  { kind: 'signal', label: 'Ancient Signal', colour: '#7fe3ff' },
  { kind: 'ruin', label: 'Sunken Ruin', colour: '#c98cff' },
  { kind: 'comet', label: 'Comet Heart', colour: '#9dffc8' },
];

export const PLANET_TYPES = [
  { type: 'rock', colours: ['#b08968', '#8d6e63', '#a1887f'], data: 10, alloys: 6 },
  { type: 'desert', colours: ['#d9a05b', '#c98a4b', '#e0b070'], data: 9, alloys: 5 },
  { type: 'ocean', colours: ['#2e7fb8', '#1f6aa0', '#4aa3d8'], data: 12, alloys: 3 },
  { type: 'ice', colours: ['#bcd8e8', '#9fc4d8', '#d6ecf5'], data: 11, alloys: 4 },
  { type: 'gas', colours: ['#d8b36a', '#c99a52', '#e8c98a'], data: 8, alloys: 2, scoop: true },
  { type: 'lava', colours: ['#c94f2e', '#a83a20', '#e0703a'], data: 13, alloys: 8 },
  { type: 'jungle', colours: ['#4f9e5f', '#3d8a4e', '#6fbf7a'], data: 14, alloys: 4 },
];

export const SURVEY_FLAVOUR = [
  'Strange mineral veins glitter under the crust.',
  'Old impact craters hold frozen volatiles.',
  'A thin atmosphere hums with charged dust.',
  'Tidal pools shimmer with microbial light.',
  'The survey drone returns with a full chart.',
  'Magnetic anomalies sketch a buried structure.',
  'Wind-carved canyons run for a hundred kilometres.',
  'A quiet sea reflects two moons at once.',
];

export const CONTROLS_TEXT =
  'WASD / Arrows — thrust & turn   ·   E — scan (hold)   ·   Click — set course   ·   Dock near a station to refuel & repair   ·   Enter — launch   ·   R — retry';

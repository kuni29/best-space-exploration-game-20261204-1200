// STARFALL CARTOGRAPHER — the sector: six star systems, their planets,
// moons, asteroid belts, stations and anomalies, all grown from one seed.
import {
  ANOMALY_KINDS, FLARE_PERIOD, PLANET_FIRST, PLANET_SECOND, PLANET_TYPES, STATION_NAMES,
  SURVEY_FLAVOUR, SYSTEM_NAMES, WORLD_H, WORLD_W,
} from './config.js';
import { makeRng } from './random.js';

const STAR_COLOURS = ['#ffd9a0', '#ffe9c4', '#ffb27a', '#cfe4ff', '#ffd2d2', '#fff3b0'];
const SYSTEM_SPOTS = [
  { x: 0.16, y: 0.22 }, { x: 0.48, y: 0.16 }, { x: 0.82, y: 0.24 },
  { x: 0.2, y: 0.72 }, { x: 0.55, y: 0.68 }, { x: 0.84, y: 0.74 },
];

function planetName(rng, used) {
  for (let tries = 0; tries < 40; tries += 1) {
    const name = rng.pick(PLANET_FIRST) + rng.pick(PLANET_SECOND);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const name = rng.pick(PLANET_FIRST) + rng.pick(PLANET_SECOND) + rng.int(2, 9);
  used.add(name);
  return name;
}

function makePlanet(rng, used, orbitRadius, index) {
  const spec = rng.pick(PLANET_TYPES);
  const radius = spec.type === 'gas' ? rng.range(32, 54) : rng.range(15, 33);
  const moons = [];
  const moonCount = spec.type === 'gas' ? rng.int(1, 2) : rng.chance(0.45) ? 1 : 0;
  for (let m = 0; m < moonCount; m += 1) {
    moons.push({
      name: `${planetName(rng, used)}-minor`,
      orbitRadius: radius + rng.range(16, 30),
      angle: rng.angle(),
      speed: rng.range(0.25, 0.6) * (rng.chance(0.5) ? 1 : -1),
      radius: rng.range(4, 7),
      colour: '#c9cfd8',
    });
  }
  return {
    name: planetName(rng, used),
    type: spec.type,
    colours: spec.colours,
    data: spec.data,
    alloys: spec.alloys,
    scoop: !!spec.scoop,
    orbitRadius,
    angle: rng.angle(),
    speed: rng.range(0.05, 0.16) * (index % 2 === 0 ? 1 : -1),
    radius,
    surveyed: false,
    scanProgress: 0,
    cityLights: false,
    flavour: rng.pick(SURVEY_FLAVOUR),
    craters: Array.from({ length: 7 }, () => ({
      a: rng.angle(), d: rng.range(0.15, 0.75), r: rng.range(0.08, 0.2),
    })),
    moons,
  };
}

function makeBelt(rng, orbitRadius) {
  const rocks = [];
  const count = rng.int(26, 38);
  for (let i = 0; i < count; i += 1) {
    rocks.push({
      angle: (i / count) * Math.PI * 2 + rng.range(-0.08, 0.08),
      orbitRadius: orbitRadius + rng.range(-46, 46),
      speed: rng.range(0.02, 0.05) * (rng.chance(0.5) ? 1 : -1),
      size: rng.range(5, 13),
      rot: rng.angle(),
      spin: rng.range(-0.4, 0.4),
      points: Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * Math.PI * 2;
        return { a, r: rng.range(0.7, 1.15) };
      }),
    });
  }
  return { orbitRadius, rocks };
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const used = new Set();
  const systems = SYSTEM_SPOTS.map((spot, si) => {
    const x = spot.x * WORLD_W + rng.range(-180, 180);
    const y = spot.y * WORLD_H + rng.range(-140, 140);
    const starColour = STAR_COLOURS[si % STAR_COLOURS.length];
    const planetCount = rng.int(2, 3);
    const planets = [];
    for (let p = 0; p < planetCount; p += 1) {
      planets.push(makePlanet(rng, used, 260 + p * 240 + rng.range(0, 80), p));
    }
    const belt = rng.chance(0.65) ? makeBelt(rng, 260 + planetCount * 240 + 130) : null;
    // A station sits well clear of its star: the dock approach must never
    // have to cross the star's burn zone to reach it.
    const stationAngle = rng.angle();
    const stationDist = rng.range(600, 750);
    const station = rng.chance(0.55)
      ? {
          name: STATION_NAMES[si % STATION_NAMES.length],
          x: x + Math.cos(stationAngle) * stationDist,
          y: y + Math.sin(stationAngle) * stationDist,
          angle: rng.angle(),
        }
      : null;
    const anomalyKind = rng.pick(ANOMALY_KINDS);
    const anomalyAngle = rng.angle();
    const anomalyDist = rng.range(480, 700);
    const anomaly = rng.chance(0.6)
      ? {
          kind: anomalyKind.kind, label: anomalyKind.label, colour: anomalyKind.colour,
          x: x + Math.cos(anomalyAngle) * anomalyDist,
          y: y + Math.sin(anomalyAngle) * anomalyDist,
          surveyed: false, scanProgress: 0, pulse: rng.range(0, Math.PI * 2),
          data: rng.int(14, 20), alloys: rng.int(2, 5),
          flavour: 'Something old is out here, waiting to be charted.',
        }
      : null;
    return {
      id: si, name: SYSTEM_NAMES[si], x, y,
      star: { colour: starColour, radius: rng.range(46, 62), flareIn: rng.range(8, 22), flareActive: 0 },
      planets, belt, station, anomaly,
    };
  });
  // Guarantee enough surveyable sites and at least two stations.
  const surveyableCount = systems.reduce((n, s) => n + s.planets.length + (s.anomaly ? 1 : 0), 0);
  if (surveyableCount < 14) {
    const extra = systems[1];
    extra.planets.push(makePlanet(rng, used, 260 + extra.planets.length * 240, extra.planets.length));
  }
  if (systems.filter((s) => s.station).length < 2) {
    systems[0].station = { name: STATION_NAMES[0], x: systems[0].x + 560, y: systems[0].y - 320, angle: 0.4 };
    systems[3].station = { name: STATION_NAMES[1], x: systems[3].x - 560, y: systems[3].y + 300, angle: 2.1 };
  }
  // City lights on exactly one world: the first jungle or ocean world, so a
  // living planet reads in the frame. No rng is spent here, so the sector
  // (names, positions, orbits) is unchanged.
  let lit = null;
  for (const sys of systems) {
    for (const p of sys.planets) {
      if (!lit && (p.type === 'jungle' || p.type === 'ocean')) lit = p;
    }
  }
  (lit || systems[0].planets[0]).cityLights = true;
  const starfield = Array.from({ length: 340 }, () => ({
    x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
    size: rng.range(0.6, 2.2), tw: rng.range(0, Math.PI * 2),
    colour: rng.pick(['#ffffff', '#cfe4ff', '#ffe9c4', '#ffd2d2']),
  }));
  const nebulae = Array.from({ length: 9 }, (_, i) => ({
    x: rng.range(400, WORLD_W - 400), y: rng.range(300, WORLD_H - 300),
    r: rng.range(420, 900),
    colour: rng.pick(['rgba(84,110,220,0.16)', 'rgba(150,80,200,0.13)', 'rgba(60,180,170,0.12)', 'rgba(220,140,90,0.10)']),
    seed: i,
  }));
  return { seed, systems, starfield, nebulae, time: 0 };
}

/** Every site the survey can chart: planets and anomalies, with live positions. */
export function surveyables(world) {
  const out = [];
  for (const sys of world.systems) {
    for (const p of sys.planets) {
      out.push({
        kind: 'planet', ref: p, system: sys, name: p.name,
        x: sys.x + Math.cos(p.angle) * p.orbitRadius,
        y: sys.y + Math.sin(p.angle) * p.orbitRadius,
        radius: p.radius, surveyed: p.surveyed, scanProgress: p.scanProgress,
        data: p.data, alloys: p.alloys, flavour: p.flavour, scoop: p.scoop,
      });
    }
    if (sys.anomaly) {
      const a = sys.anomaly;
      out.push({
        kind: 'anomaly', ref: a, system: sys, name: a.label,
        x: a.x, y: a.y, radius: 26, surveyed: a.surveyed, scanProgress: a.scanProgress,
        data: a.data, alloys: a.alloys, flavour: a.flavour, scoop: false,
      });
    }
  }
  return out;
}

export function stations(world) {
  return world.systems.filter((s) => s.station).map((s) => ({ system: s, ...s.station }));
}

export function nearestSystem(world, x, y) {
  let best = world.systems[0];
  let bestD = Infinity;
  for (const s of world.systems) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Advance orbits, moons, belts and solar-flare timers. Pure and deterministic. */
export function updateWorld(world, dt) {
  world.time += dt;
  for (const sys of world.systems) {
    for (const p of sys.planets) {
      p.angle += p.speed * dt;
      for (const m of p.moons) m.angle += m.speed * dt;
    }
    if (sys.belt) {
      for (const r of sys.belt.rocks) {
        r.angle += r.speed * dt;
        r.rot += r.spin * dt;
      }
    }
    if (sys.station) sys.station.angle += 0.12 * dt;
    if (sys.anomaly) sys.anomaly.pulse += dt * 1.6;
    const star = sys.star;
    if (star.flareActive > 0) {
      star.flareActive -= dt;
    } else {
      star.flareIn -= dt;
      if (star.flareIn <= 0) {
        star.flareActive = 3.2;
        star.flareIn = FLARE_PERIOD;
      }
    }
  }
}

/** World position of an asteroid rock, for collision and drawing. */
export function rockPosition(sys, rock) {
  return {
    x: sys.x + Math.cos(rock.angle) * rock.orbitRadius,
    y: sys.y + Math.sin(rock.angle) * rock.orbitRadius,
  };
}

// STARFALL CARTOGRAPHER — screenshot staging: each ?shot= scene plays the
// real rules forward from a fresh world, steered by a simple autopilot, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame. The autopilot flies, scans, refuels and dodges rocks
// the same way a player would, only slower and steadier.
import { FLARE_RADIUS, FUEL_MAX, HULL_MAX, SCAN_RANGE } from './config.js';
import { rockPosition, stations, surveyables } from './world.js';
import { shipSpeed } from './ship.js';

const DT = 1 / 60;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Turn toward `want` and thrust when roughly lined up. */
function steerToward(ship, tx, ty, thrustOk) {
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  const diff = angleDiff(want, ship.angle);
  const turn = Math.abs(diff) < 0.1 ? 0 : diff > 0 ? 1 : -1;
  return { thrust: thrustOk && Math.abs(diff) < 0.8, turn, scan: false, reverse: false };
}

/** Thrust against the velocity to shed speed. */
function brakeFlight(ship) {
  const brake = Math.atan2(-ship.vy, -ship.vx);
  const diff = angleDiff(brake, ship.angle);
  return { thrust: true, turn: Math.abs(diff) < 0.1 ? 0 : diff > 0 ? 1 : -1, scan: false, reverse: false };
}

/**
 * Brake to a stop without chasing the tail: turn first with no thrust (so
 * the velocity direction stays put), and only thrust once roughly lined up.
 * Thrusting while still turning can spin the ship into a limit cycle where
 * it turns at full rate forever and never sheds speed.
 */
function brakeToStop(ship) {
  const brake = Math.atan2(-ship.vy, -ship.vx);
  const diff = angleDiff(brake, ship.angle);
  if (Math.abs(diff) > 0.5) {
    return { thrust: false, turn: diff > 0 ? 1 : -1, scan: false, reverse: false };
  }
  return { thrust: true, turn: Math.abs(diff) < 0.1 ? 0 : diff > 0 ? 1 : -1, scan: false, reverse: false };
}

/**
 * Cap the approach speed by the distance left: fast in the open, gentle
 * near the target, so the ship arrives instead of slamming into it. The
 * floor stays above an outer planet's orbital speed (at most ~131 px/s) and
 * below the 160 px/s hard-landing threshold, so the staging autopilot never
 * dents the hull on arrival and the discovery log stays clean.
 */
function speedCapped(ship, dist, tx, ty) {
  const cap = Math.max(150, dist * 0.55);
  const speed = shipSpeed(ship);
  if (speed <= cap) return null;
  return brakeFlight(ship);
}

/** The nearest rock close enough to matter, if any. */
function rockAhead(game) {
  const ship = game.ship;
  let nearest = null;
  let nearestD = 220;
  for (const sys of game.world.systems) {
    if (!sys.belt) continue;
    for (const rock of sys.belt.rocks) {
      const pos = rockPosition(sys, rock);
      const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = pos;
      }
    }
  }
  return nearest;
}

/**
 * If the straight run to (tx, ty) would cross a star's danger zone, return a
 * waypoint that skirts around it instead; otherwise the target unchanged.
 */
function detourAroundStars(game, tx, ty) {
  const ship = game.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: tx, y: ty };
  for (const sys of game.world.systems) {
    const R = sys.star.radius + 190;
    let t = ((sys.x - ship.x) * dx + (sys.y - ship.y) * dy) / (len * len);
    t = Math.max(0, Math.min(1, t));
    const cx = ship.x + dx * t;
    const cy = ship.y + dy * t;
    const d = Math.hypot(sys.x - cx, sys.y - cy);
    if (d < R) {
      const nx = -dy / len;
      const ny = dx / len;
      const side = (sys.x - cx) * nx + (sys.y - cy) * ny > 0 ? -1 : 1;
      return { x: cx + nx * side * R, y: cy + ny * side * R };
    }
  }
  return { x: tx, y: ty };
}

/**
 * One autopilot decision: survey the nearest uncharted site, detour to a
 * station or gas giant when fuel runs low, brake to scan, flee from rocks.
 * `mode` 'station' flies straight to the nearest station and ignores surveys.
 */
export function autopilotFlight(game, mode) {
  const ship = game.ship;
  const speed = shipSpeed(ship);

  // Flee a rock that is right in front of the nose.
  const rock = rockAhead(game);
  if (rock) {
    const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
    return steerToward(ship, ship.x + Math.cos(away) * 300, ship.y + Math.sin(away) * 300, true);
  }

  // Never linger near a star: if the ship is flying toward one fast, turn
  // away early — the turn itself takes time, so the trigger allows for it.
  // (A ship parked to scan moves slowly, so it is left alone.)
  for (const sys of game.world.systems) {
    const dStar = Math.hypot(ship.x - sys.x, ship.y - sys.y);
    const radialV = dStar > 0
      ? (ship.vx * (ship.x - sys.x) + ship.vy * (ship.y - sys.y)) / dStar
      : 0;
    if (dStar < sys.star.radius + 420 && radialV < -40) {
      const away = Math.atan2(ship.y - sys.y, ship.x - sys.x);
      return steerToward(ship, ship.x + Math.cos(away) * 400, ship.y + Math.sin(away) * 400, true);
    }
    // A live flare reaches far: clear its radius while it burns. And when
    // one is about to fire, stay out of its reach instead of flying into it —
    // unless fuel is critical, when reaching the station matters more.
    if (sys.star.flareActive > 0 && dStar < FLARE_RADIUS + 160) {
      const away = Math.atan2(ship.y - sys.y, ship.x - sys.x);
      return steerToward(ship, ship.x + Math.cos(away) * 400, ship.y + Math.sin(away) * 400, true);
    }
    if (ship.fuel > 20 && sys.star.flareActive <= 0 && sys.star.flareIn < 6 && dStar < FLARE_RADIUS + 300) {
      const away = Math.atan2(ship.y - sys.y, ship.x - sys.x);
      return steerToward(ship, ship.x + Math.cos(away) * 400, ship.y + Math.sin(away) * 400, true);
    }
  }

  let target = null;
  let targetKind = 'survey';
  // Once a refuel stop is picked, stick with it: flipping between a station
  // and a gas giant as the nearer one changes strands the ship between them.
  if (ship.fuel > 90) game.refuelTarget = null;
  if (mode === 'station') {
    let bestD = Infinity;
    for (const st of stations(game.world)) {
      const d = Math.hypot(st.x - ship.x, st.y - ship.y);
      if (d < bestD) { bestD = d; target = { x: st.x, y: st.y, name: st.name }; targetKind = 'station'; }
    }
  }
  if (mode !== 'station' && (ship.fuel < 50 || ship.hull < 40) && !ship.docked) {
    if (!game.refuelTarget) {
      let bestD = Infinity;
      let best = null;
      for (const st of stations(game.world)) {
        const d = Math.hypot(st.x - ship.x, st.y - ship.y);
        if (d < bestD) { bestD = d; best = { kind: 'station', ref: st, system: null }; }
      }
      for (const site of surveyables(game.world)) {
        if (!site.scoop) continue;
        const d = Math.hypot(site.x - ship.x, site.y - ship.y);
        if (d < bestD) { bestD = d; best = { kind: 'giant', ref: site.ref, system: site.system }; }
      }
      game.refuelTarget = best;
    }
    const pick = game.refuelTarget;
    if (pick) {
      if (pick.kind === 'station') {
        target = { x: pick.ref.x, y: pick.ref.y, name: pick.ref.name };
        targetKind = 'station';
      } else {
        const p = pick.ref;
        target = {
          x: pick.system.x + Math.cos(p.angle) * p.orbitRadius,
          y: pick.system.y + Math.sin(p.angle) * p.orbitRadius,
          name: p.name,
        };
        targetKind = 'giant';
      }
    }
  }
  // Docked and still needing service: stay at the station until topped up.
  // (If the alloy purse is empty, repairs cannot run, so do not wait for them.)
  if (ship.docked && (ship.fuel < 95 || (ship.hull < 95 && ship.alloys >= 1))) {
    let bestD = Infinity;
    for (const st of stations(game.world)) {
      const d = Math.hypot(st.x - ship.x, st.y - ship.y);
      if (d < bestD) { bestD = d; target = { x: st.x, y: st.y, name: st.name }; targetKind = 'station'; }
    }
  }
  if (!target) {
    let bestD = Infinity;
    for (const site of surveyables(game.world)) {
      if (site.surveyed) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < bestD) { bestD = d; target = site; targetKind = 'survey'; }
    }
  }
  if (!target) return { thrust: false, turn: 0, scan: false, reverse: false };

  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  if (targetKind === 'station') {
    if (dist < 120) {
      // Parked: docking refuels and repairs on its own.
      if (speed > 25) {
        const brake = Math.atan2(-ship.vy, -ship.vx);
        return { thrust: true, turn: Math.abs(angleDiff(brake, ship.angle)) < 0.1 ? 0 : angleDiff(brake, ship.angle) > 0 ? 1 : -1, scan: false, reverse: false };
      }
      return { thrust: false, turn: 0, scan: false, reverse: false };
    }
    // Ease in like a survey approach: arrive gently at the dock.
    const cappedStation = speedCapped(ship, dist, target.x, target.y);
    if (cappedStation) return cappedStation;
    const aimStation = detourAroundStars(game, target.x, target.y);
    return steerToward(ship, aimStation.x, aimStation.y, true);
  }
  if (targetKind === 'giant') {
    if (dist < 300) return { thrust: false, turn: 0, scan: false, reverse: false };
    const aimGiant = detourAroundStars(game, target.x, target.y);
    return steerToward(ship, aimGiant.x, aimGiant.y, true);
  }
  // Survey site: fly in, then hold still and scan — on the far side of the
  // site from its star, so the approach never crosses the star's burn zone.
  const sys = target.system;
  const ax = target.x - sys.x;
  const ay = target.y - sys.y;
  const alen = Math.hypot(ax, ay) || 1;
  const hold = {
    x: target.x + (ax / alen) * (SCAN_RANGE * 0.75),
    y: target.y + (ay / alen) * (SCAN_RANGE * 0.75),
  };
  const holdDist = Math.hypot(hold.x - ship.x, hold.y - ship.y);
  const inRange = dist < SCAN_RANGE + target.radius - 10;
  if (inRange && holdDist < 70) {
    if (speed > 45) {
      const braking = brakeFlight(ship);
      braking.scan = true;
      return braking;
    }
    return { thrust: false, turn: 0, scan: true, reverse: false };
  }
  // Arrive gently: cap the speed by the distance left.
  const capped = speedCapped(ship, holdDist, hold.x, hold.y);
  if (capped) {
    capped.scan = false;
    return capped;
  }
  const aim = detourAroundStars(game, hold.x, hold.y);
  return steerToward(ship, aim.x, aim.y, true);
}

function runAutopilot(game, step, seconds, stopWhen) {
  const maxSteps = Math.ceil(seconds / DT);
  for (let i = 0; i < maxSteps; i += 1) {
    step(autopilotFlight(game), DT);
    if (game.screen === 'complete' || game.screen === 'over') break;
    if (stopWhen && stopWhen(game, i)) break;
  }
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * `step` is the real per-frame simulation from main.js.
 */
export function stageShot(name, game, step) {
  game.screen = 'play';
  if (name === 'start') {
    game.screen = 'title';
    // A slow drift past the home system: thrust in bursts, gentle turns,
    // never scanning — the title frame is a fresh sector, 0 sites charted.
    const maxSteps = Math.ceil(5 / DT);
    for (let i = 0; i < maxSteps; i += 1) {
      step({ thrust: i % 180 < 120, turn: Math.sin(i / 120) * 0.4, scan: false, reverse: false }, DT);
    }
    // Whatever the drift brushed against, the title shows a fresh sector.
    for (const site of surveyables(game.world)) {
      site.ref.surveyed = false;
      site.ref.scanProgress = 0;
    }
    game.ship.data = 0;
    game.ship.alloys = 0;
    game.ship.fuel = FUEL_MAX;
    game.ship.hull = HULL_MAX;
    game.surveyedCount = 0;
    game.log = [];
    game.message = '';
    // Frame the home star with the ship nearby, so the map reads as a place.
    const home = game.world.systems[0];
    game.camera.x = home.x + (game.ship.x - home.x) * 0.3;
    game.camera.y = home.y + (game.ship.y - home.y) * 0.3;
    return { screen: 'title' };
  }
  if (name === 'station') {
    // Chart one site first, the honest way: the log and the HUD then show
    // real survey results (DATA and ALLOYS above zero) before the refuel stop.
    runAutopilot(game, step, 200, (g) => g.surveyedCount >= 1);
    // Fly to the nearest station and sit in dock until the tanks are full.
    const maxSteps = Math.ceil(240 / DT);
    for (let i = 0; i < maxSteps; i += 1) {
      step(autopilotFlight(game, 'station'), DT);
      if (game.ship.docked && game.ship.fuel > 92 && shipSpeed(game.ship) < 60) break;
      if (game.screen !== 'play') break;
    }
    // Settle: brake to a near-stop while docked, so the frame shows the
    // ship parked at the station instead of sailing past it.
    for (let i = 0; i < 300; i += 1) {
      const s = shipSpeed(game.ship);
      if (s <= 12 && game.ship.docked) break;
      step(s > 12 ? brakeToStop(game.ship) : { thrust: false, turn: 0, scan: false, reverse: false }, DT);
    }
    game.camera.x = game.ship.x;
    game.camera.y = game.ship.y;
    return { screen: game.screen };
  }
  if (name === 'end') {
    runAutopilot(game, step, 2400);
    game.camera.x = game.ship.x;
    game.camera.y = game.ship.y;
    return { screen: game.screen };
  }
  // 'play': survey two sites, then hold mid-scan on a third, nearly stopped.
  runAutopilot(game, step, 200, (g) => g.surveyedCount >= 2 && g.scanTarget && g.scanTarget.scanProgress > 0.35 && shipSpeed(g.ship) < 90);
  game.camera.x = game.ship.x;
  game.camera.y = game.ship.y;
  return { screen: 'play' };
}

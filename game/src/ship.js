// STARFALL CARTOGRAPHER — the survey ship: thrust, drift, fuel, hull and
// the damage it takes from rocks, stars and running dry.
import {
  ASTEROID_HIT_DAMAGE, DOCK_RANGE, FLARE_DAMAGE, FLARE_RADIUS, FUEL_IDLE_DRAIN, FUEL_MAX,
  FUEL_THRUST_DRAIN, HULL_MAX, REPAIR_ALLOY_COST, REPAIR_RATE, REFUEL_RATE,
  SCOOP_RANGE, SCOOP_RATE, SHIP_DRAG, SHIP_MAX_SPEED, SHIP_RADIUS, SHIP_THRUST, SHIP_TURN,
} from './config.js';
import { rockPosition } from './world.js';

export function createShip(x, y) {
  return {
    x, y, vx: 0, vy: 0, angle: -Math.PI / 2,
    hull: HULL_MAX, fuel: FUEL_MAX, alloys: 0, data: 0,
    thrusting: false, turning: 0, docked: false, scooping: false,
    course: null, // {x, y} click-to-set-course target, world coords
    invulnerable: 0, // seconds of grace after a hit
    lastBurnAt: -10, // last logged star-burn warning (world time)
    lastFlareAt: -10, // last logged flare warning (world time)
    trail: [], // engine sparks, newest last
  };
}

function clampSpeed(ship) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
}

/**
 * One physics step. `input` is {thrust, turn, course} from keyboard or the
 * autopilot. Returns an array of event objects {type, text} for the log.
 */
export function stepShip(ship, input, world, dt) {
  const events = [];
  ship.thrusting = false;
  ship.docked = false;
  ship.scooping = false;
  if (ship.invulnerable > 0) ship.invulnerable -= dt;

  // Steering: manual turn, or turn toward a click-to-set-course target.
  let turn = input.turn || 0;
  let wantThrust = !!input.thrust;
  if (ship.course) {
    const dx = ship.course.x - ship.x;
    const dy = ship.course.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 40) {
      ship.course = null;
    } else {
      const want = Math.atan2(dy, dx);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turn = Math.abs(diff) < 0.12 ? 0 : diff > 0 ? 1 : -1;
      wantThrust = Math.abs(diff) < 0.9;
      if (dist < 160) {
        // Ease in: brake instead of thrusting when close and fast.
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 70) wantThrust = false;
      }
    }
  }
  ship.turning = turn;
  ship.angle += turn * SHIP_TURN * dt;

  if (wantThrust && ship.fuel > 0) {
    const dir = input.reverse ? -1 : 1;
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dir * dt;
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dir * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_THRUST_DRAIN * dt);
    ship.thrusting = true;
    ship.trail.push({ x: ship.x - Math.cos(ship.angle) * 16 * dir, y: ship.y - Math.sin(ship.angle) * 16 * dir, life: 0.5 });
  }
  const drag = Math.exp(-SHIP_DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  clampSpeed(ship);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.fuel = Math.max(0, ship.fuel - FUEL_IDLE_DRAIN * dt);
  for (const spark of ship.trail) spark.life -= dt;
  ship.trail = ship.trail.filter((s) => s.life > 0);

  // Asteroid belts: a hit costs hull and knocks the ship away.
  for (const sys of world.systems) {
    if (!sys.belt) continue;
    for (const rock of sys.belt.rocks) {
      const pos = rockPosition(sys, rock);
      const dx = ship.x - pos.x;
      const dy = ship.y - pos.y;
      const d = Math.hypot(dx, dy);
      if (d < rock.size + SHIP_RADIUS && ship.invulnerable <= 0) {
        ship.hull = Math.max(0, ship.hull - ASTEROID_HIT_DAMAGE);
        ship.invulnerable = 1.2;
        const push = 190 / Math.max(d, 1);
        ship.vx += dx * push;
        ship.vy += dy * push;
        events.push({ type: 'damage', text: `Hull struck by an asteroid — ${ASTEROID_HIT_DAMAGE} damage.` });
      }
    }
  }

  // Stars: flying too close burns the hull, and a flare reaches further.
  for (const sys of world.systems) {
    const d = Math.hypot(ship.x - sys.x, ship.y - sys.y);
    const star = sys.star;
    if (d < star.radius + SHIP_RADIUS + 8) {
      ship.hull = Math.max(0, ship.hull - 22 * dt);
      if (world.time - ship.lastBurnAt > 1.5) {
        ship.lastBurnAt = world.time;
        events.push({ type: 'damage', text: 'Too close to the star — hull is burning.' });
      }
    } else if (star.flareActive > 0 && d < FLARE_RADIUS) {
      ship.hull = Math.max(0, ship.hull - FLARE_DAMAGE * dt);
      if (world.time - ship.lastFlareAt > 1.5) {
        ship.lastFlareAt = world.time;
        events.push({ type: 'flare', text: 'Solar flare! Get clear of the star.' });
      }
    }
  }

  // Planets: a hard bump, not a death sentence.
  for (const sys of world.systems) {
    for (const p of sys.planets) {
      const px = sys.x + Math.cos(p.angle) * p.orbitRadius;
      const py = sys.y + Math.sin(p.angle) * p.orbitRadius;
      const dx = ship.x - px;
      const dy = ship.y - py;
      const d = Math.hypot(dx, dy);
      if (d < p.radius + SHIP_RADIUS && ship.invulnerable <= 0) {
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 160) {
          ship.hull = Math.max(0, ship.hull - 3);
          events.push({ type: 'damage', text: `Hard landing on ${p.name} — hull dented.` });
        }
        const push = (p.radius + SHIP_RADIUS - d) / Math.max(d, 1);
        ship.x += dx * push;
        ship.y += dy * push;
        ship.vx *= -0.3;
        ship.vy *= -0.3;
        ship.invulnerable = 0.6;
      }
    }
  }
  return events;
}

/** Docking and gas-giant scooping, called after stepShip each frame. */
export function stepDocking(ship, world, dt) {
  const events = [];
  for (const sys of world.systems) {
    if (!sys.station) continue;
    const d = Math.hypot(ship.x - sys.station.x, ship.y - sys.station.y);
    if (d < DOCK_RANGE) {
      ship.docked = true;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed < 90) {
        ship.vx *= Math.exp(-2 * dt);
        ship.vy *= Math.exp(-2 * dt);
        const before = ship.fuel;
        ship.fuel = Math.min(FUEL_MAX, ship.fuel + REFUEL_RATE * dt);
        if (ship.fuel > before && ship.fuel >= FUEL_MAX && before < FUEL_MAX) {
          events.push({ type: 'info', text: `Tanks full at ${sys.station.name}.` });
        }
        if (ship.hull < HULL_MAX && ship.alloys >= REPAIR_ALLOY_COST) {
          const repair = Math.min(REPAIR_RATE * dt, HULL_MAX - ship.hull);
          const cost = (repair / 5) * REPAIR_ALLOY_COST;
          if (ship.alloys >= cost) {
            ship.alloys -= cost;
            ship.hull += repair;
          }
        }
      }
    }
  }
  for (const sys of world.systems) {
    for (const p of sys.planets) {
      if (!p.scoop) continue;
      const px = sys.x + Math.cos(p.angle) * p.orbitRadius;
      const py = sys.y + Math.sin(p.angle) * p.orbitRadius;
      const d = Math.hypot(ship.x - px, ship.y - py);
      if (d < SCOOP_RANGE + p.radius) {
        ship.scooping = true;
        ship.fuel = Math.min(FUEL_MAX, ship.fuel + SCOOP_RATE * dt);
      }
    }
  }
  return events;
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

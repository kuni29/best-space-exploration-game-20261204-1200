// STARFALL CARTOGRAPHER — everything the eye sees: the star map on canvas,
// the resource bars, the discovery log and the minimap as DOM.
import {
  FLARE_RADIUS, FLARE_WARN, SCAN_RANGE, SHIP_RADIUS, VIEW_H, VIEW_W,
  WORLD_H, WORLD_W,
} from './config.js';
import { rockPosition, surveyables } from './world.js';

function worldToScreen(camera, x, y) {
  return { x: x - camera.x + VIEW_W / 2, y: y - camera.y + VIEW_H / 2 };
}

function drawStarfield(ctx, world, camera, time) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#05081a');
  bg.addColorStop(0.55, '#0a1030');
  bg.addColorStop(1, '#070b22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const neb of world.nebulae) {
    const s = worldToScreen(camera, neb.x, neb.y);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, neb.r);
    g.addColorStop(0, neb.colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - neb.r, s.y - neb.r, neb.r * 2, neb.r * 2);
  }
  for (const star of world.starfield) {
    const px = (((star.x - camera.x * 0.35) % WORLD_W) + WORLD_W) % WORLD_W;
    const py = (((star.y - camera.y * 0.35) % WORLD_H) + WORLD_H) % WORLD_H;
    const sx = (px / WORLD_W) * VIEW_W;
    const sy = (py / WORLD_H) * VIEW_H;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 1.7 + star.tw);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = star.colour;
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawStar(ctx, sys, camera, time) {
  const s = worldToScreen(camera, sys.x, sys.y);
  const star = sys.star;
  const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, star.radius * 3.2);
  glow.addColorStop(0, star.colour);
  glow.addColorStop(0.35, star.colour + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(s.x, s.y, star.radius * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(s.x - 8, s.y - 8, 2, s.x, s.y, star.radius);
  core.addColorStop(0, '#fff8e0');
  core.addColorStop(0.6, star.colour);
  core.addColorStop(1, '#c96a1e');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(s.x, s.y, star.radius, 0, Math.PI * 2);
  ctx.fill();
  // Orbit guides.
  ctx.strokeStyle = 'rgba(160,190,255,0.10)';
  ctx.lineWidth = 1;
  for (const p of sys.planets) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (star.flareActive > 0) {
    const t = 1 - star.flareActive / 3.2;
    ctx.strokeStyle = `rgba(255,120,40,${0.75 * (1 - t)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, star.radius + t * FLARE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
  } else if (star.flareIn < FLARE_WARN) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SOLAR FLARE IN ${Math.ceil(star.flareIn)}…`, s.x, s.y - star.radius - 18);
  }
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 14px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sys.name, s.x, s.y + star.radius + 22);
}

function drawPlanet(ctx, sys, p, camera, time) {
  const px = sys.x + Math.cos(p.angle) * p.orbitRadius;
  const py = sys.y + Math.sin(p.angle) * p.orbitRadius;
  const s = worldToScreen(camera, px, py);
  const lightAngle = Math.atan2(sys.y - py, sys.x - px);
  if (p.type === 'gas') {
    ctx.strokeStyle = 'rgba(216,179,106,0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, p.radius * 1.7, p.radius * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(
    s.x + Math.cos(lightAngle) * p.radius * 0.4, s.y + Math.sin(lightAngle) * p.radius * 0.4, p.radius * 0.1,
    s.x, s.y, p.radius,
  );
  g.addColorStop(0, p.colours[2]);
  g.addColorStop(0.55, p.colours[0]);
  g.addColorStop(1, p.colours[1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  // Surface detail, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
  ctx.clip();
  if (p.type === 'gas') {
    // Horizontal bands, alternating light belts and shadowed belts.
    for (let b = 0; b < 5; b += 1) {
      const by = s.y - p.radius + ((b + 0.5) / 5) * p.radius * 2;
      ctx.fillStyle = b % 2 === 0 ? 'rgba(255,240,200,0.20)' : 'rgba(60,30,10,0.16)';
      ctx.fillRect(s.x - p.radius, by - p.radius * 0.13, p.radius * 2, p.radius * 0.26);
    }
  }
  if (p.type === 'ice') {
    // Bright polar caps, top and bottom.
    ctx.fillStyle = 'rgba(240,248,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - p.radius * 0.82, p.radius * 0.52, p.radius * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + p.radius * 0.82, p.radius * 0.52, p.radius * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Surface markings and the night side.
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (const c of p.craters) {
    const cx = s.x + Math.cos(c.a) * p.radius * c.d;
    const cy = s.y + Math.sin(c.a) * p.radius * c.d;
    ctx.beginPath();
    ctx.arc(cx, cy, p.radius * c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const shade = ctx.createRadialGradient(
    s.x - Math.cos(lightAngle) * p.radius, s.y - Math.sin(lightAngle) * p.radius, p.radius * 0.2,
    s.x, s.y, p.radius * 1.15,
  );
  shade.addColorStop(0, 'rgba(0,0,10,0.55)');
  shade.addColorStop(1, 'rgba(0,0,10,0)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  if (p.cityLights) {
    // Warm city lights on the night side, at fixed crater spots.
    ctx.fillStyle = '#ffd27a';
    for (const c of p.craters) {
      if (Math.cos(c.a - lightAngle) >= 0) continue; // day side stays dark-free
      const lx = s.x + Math.cos(c.a + 0.35) * p.radius * c.d * 0.9;
      const ly = s.y + Math.sin(c.a + 0.35) * p.radius * c.d * 0.9;
      ctx.beginPath();
      ctx.arc(lx, ly, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = p.colours[2] + '88';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, p.radius + 2, 0, Math.PI * 2);
  ctx.stroke();
  for (const m of p.moons) {
    const mx = px + Math.cos(m.angle) * m.orbitRadius;
    const my = py + Math.sin(m.angle) * m.orbitRadius;
    const ms = worldToScreen(camera, mx, my);
    ctx.fillStyle = m.colour;
    ctx.beginPath();
    ctx.arc(ms.x, ms.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Name, surveyed mark and scan progress.
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '13px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.name, s.x, s.y - p.radius - 10);
  if (p.surveyed) {
    ctx.strokeStyle = '#7dff9e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7dff9e';
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.fillText('✓', s.x, s.y - p.radius - 26);
  } else if (p.scanProgress > 0) {
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius + 8, -Math.PI / 2, -Math.PI / 2 + p.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
  return s;
}

function drawBelt(ctx, sys, camera) {
  if (!sys.belt) return;
  ctx.fillStyle = '#8a8f9e';
  for (const rock of sys.belt.rocks) {
    const pos = rockPosition(sys, rock);
    const s = worldToScreen(camera, pos.x, pos.y);
    if (s.x < -20 || s.x > VIEW_W + 20 || s.y < -20 || s.y > VIEW_H + 20) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    rock.points.forEach((pt, i) => {
      const rx = Math.cos(pt.a) * rock.size * pt.r;
      const ry = Math.sin(pt.a) * rock.size * pt.r;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawStation(ctx, sys, camera) {
  if (!sys.station) return;
  const st = sys.station;
  const s = worldToScreen(camera, st.x, st.y);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(st.angle);
  ctx.strokeStyle = '#9fb4d8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-52, 0);
  ctx.lineTo(52, 0);
  ctx.moveTo(0, -52);
  ctx.lineTo(0, 52);
  ctx.stroke();
  ctx.fillStyle = '#c8d6ee';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b3a5c';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(s.x - 52, s.y, 3, 0, Math.PI * 2);
  ctx.arc(s.x + 52, s.y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '13px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${st.name} — STATION`, s.x, s.y - 62);
}

function drawAnomaly(ctx, sys, camera, time) {
  if (!sys.anomaly) return;
  const a = sys.anomaly;
  const s = worldToScreen(camera, a.x, a.y);
  const pulse = 0.6 + 0.4 * Math.sin(a.pulse);
  const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 46 * pulse + 20);
  glow.addColorStop(0, a.colour + 'aa');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 46 * pulse + 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(time * 0.4);
  ctx.strokeStyle = a.colour;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(14, 0);
  ctx.lineTo(0, 20);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '13px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(a.label, s.x, s.y - 34);
  if (a.surveyed) {
    ctx.fillStyle = '#7dff9e';
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.fillText('✓', s.x, s.y - 50);
  } else if (a.scanProgress > 0) {
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 30, -Math.PI / 2, -Math.PI / 2 + a.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawShip(ctx, game, camera, time) {
  const ship = game.ship;
  const s = worldToScreen(camera, ship.x, ship.y);
  // Course line.
  if (ship.course) {
    const t = worldToScreen(camera, ship.course.x, ship.course.y);
    ctx.strokeStyle = 'rgba(127,227,255,0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#7fe3ff';
    ctx.beginPath();
    ctx.moveTo(t.x - 8, t.y - 8);
    ctx.lineTo(t.x + 8, t.y + 8);
    ctx.moveTo(t.x + 8, t.y - 8);
    ctx.lineTo(t.x - 8, t.y + 8);
    ctx.stroke();
  }
  // Engine trail.
  for (const spark of ship.trail) {
    const sp = worldToScreen(camera, spark.x, spark.y);
    ctx.globalAlpha = Math.max(0, spark.life * 1.6);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Soft glow ring so the skiff reads at thumbnail size.
  const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 40);
  glow.addColorStop(0, 'rgba(127,227,255,0.22)');
  glow.addColorStop(0.6, 'rgba(127,227,255,0.07)');
  glow.addColorStop(1, 'rgba(127,227,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 40) * 4;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, '#ffd27a');
    flame.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey skiff, white with a teal stripe, glass canopy and
  // amber wing markings, outlined so it reads against the starfield.
  ctx.fillStyle = '#e8eef7';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-8, -11);
  ctx.lineTo(-14, -5);
  ctx.lineTo(-14, 5);
  ctx.lineTo(-8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#16324a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#2fa8a0';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-6, 4);
  ctx.closePath();
  ctx.fill();
  // Amber wing markings, one stripe across each wing near the tip.
  ctx.strokeStyle = '#ff7a3c';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, -8.8);
  ctx.lineTo(-10.5, -6.2);
  ctx.moveTo(-5, 8.8);
  ctx.lineTo(-10.5, 6.2);
  ctx.stroke();
  // Glass canopy with a bright highlight.
  ctx.fillStyle = '#a8dcff';
  ctx.beginPath();
  ctx.ellipse(7, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(9, -1.5, 2.2, 1.4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // Engine glow at the tail, lit even when not thrusting.
  ctx.fillStyle = 'rgba(255,179,71,0.9)';
  ctx.beginPath();
  ctx.arc(-15, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Scan ring while scanning.
  if (game.scanTarget) {
    const ring = (time * 90) % 60;
    ctx.strokeStyle = `rgba(127,227,255,${1 - ring / 60})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHIP_RADIUS + ring, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScanRange(ctx, game, camera) {
  if (!game.scanTarget) return;
  const site = game.scanTarget;
  const s = worldToScreen(camera, site.x, site.y);
  ctx.strokeStyle = 'rgba(127,227,255,0.35)';
  ctx.setLineDash([4, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, SCAN_RANGE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The full world frame. */
export function drawGame(ctx, game) {
  const { world, camera } = game;
  const time = world.time;
  drawStarfield(ctx, world, camera, time);
  for (const sys of world.systems) {
    drawStar(ctx, sys, camera, time);
    drawBelt(ctx, sys, camera);
    for (const p of sys.planets) drawPlanet(ctx, sys, p, camera, time);
    drawStation(ctx, sys, camera);
    drawAnomaly(ctx, sys, camera, time);
  }
  drawScanRange(ctx, game, camera);
  drawShip(ctx, game, camera, time);
}

/** The small map in the corner: systems, ship, surveyed sites. */
export function drawMinimap(canvas, game) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(5,10,28,0.85)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(160,190,255,0.35)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  const sx = (x) => (x / WORLD_W) * w;
  const sy = (y) => (y / WORLD_H) * h;
  for (const sys of game.world.systems) {
    ctx.fillStyle = sys.star.colour;
    ctx.beginPath();
    ctx.arc(sx(sys.x), sy(sys.y), 3, 0, Math.PI * 2);
    ctx.fill();
    for (const site of surveyables(game.world).filter((s) => s.system === sys)) {
      ctx.fillStyle = site.surveyed ? '#7dff9e' : '#dfe8ff';
      ctx.beginPath();
      ctx.arc(sx(site.x), sy(site.y), site.surveyed ? 2.5 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const ship = game.ship;
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Viewport rectangle.
  ctx.strokeStyle = 'rgba(127,227,255,0.5)';
  ctx.strokeRect(sx(game.camera.x - VIEW_W / 2), sy(game.camera.y - VIEW_H / 2), (VIEW_W / WORLD_W) * w, (VIEW_H / WORLD_H) * h);
}

function barClass(pct) {
  if (pct > 50) return 'good';
  if (pct > 25) return 'warn';
  return 'bad';
}

/** Refresh every DOM HUD element from the live game state. */
export function updateHud(hud, game) {
  const ship = game.ship;
  const fuelPct = Math.round((ship.fuel / 100) * 100);
  const hullPct = Math.round((ship.hull / 100) * 100);
  hud.fuelBar.style.width = `${fuelPct}%`;
  hud.fuelBar.className = `bar-fill ${barClass(fuelPct)}`;
  hud.fuelText.textContent = `${fuelPct}%`;
  hud.hullBar.style.width = `${hullPct}%`;
  hud.hullBar.className = `bar-fill ${barClass(hullPct)}`;
  hud.hullText.textContent = `${hullPct}%`;
  hud.alloys.textContent = Math.floor(ship.alloys);
  hud.data.textContent = Math.floor(ship.data);
  hud.objective.textContent = `Survey ${game.surveyedCount} / ${game.surveyTarget} sites`;
  hud.system.textContent = game.currentSystem;
  hud.speed.textContent = `${Math.round(Math.hypot(ship.vx, ship.vy) * 3.6)} km/h`;
  hud.status.textContent = ship.docked
    ? 'DOCKED — refuelling & repairs'
    : ship.scooping
      ? 'SCOOPING hydrogen from gas giant'
      : game.scanTarget
        ? `SCANNING ${game.scanTarget.name.toUpperCase()} — ${Math.round(game.scanTarget.scanProgress * 100)}%`
        : ship.fuel < 25
          ? 'LOW FUEL — find a station or gas giant'
          : 'Surveying the sector';
  hud.status.className = ship.docked || ship.scooping ? 'status ok' : ship.fuel < 25 ? 'status bad' : 'status';
  hud.log.innerHTML = '';
  const entries = game.log.slice(-6).reverse();
  for (const entry of entries) {
    const li = document.createElement('li');
    li.className = `log-${entry.kind || 'info'}`;
    li.textContent = entry.text;
    hud.log.appendChild(li);
  }
  if (game.message) {
    hud.toast.textContent = game.message;
    hud.toast.style.opacity = '1';
  } else {
    hud.toast.style.opacity = '0';
  }
}

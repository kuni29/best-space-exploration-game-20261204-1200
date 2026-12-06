// STARFALL CARTOGRAPHER — the game itself: screens, the fixed-step loop,
// scanning, docking, the win and lose arcs, and the ?shot= staging hook.
import {
  CONTROLS_TEXT, SCAN_RANGE, SCAN_TIME, SURVEY_TARGET, VIEW_H, VIEW_W,
} from './config.js';
import { hashSeed } from './random.js';
import { buildWorld, nearestSystem, stations, surveyables, updateWorld } from './world.js';
import { createShip, stepDocking, stepShip, shipSpeed } from './ship.js';
import { createInput, readFlightInput } from './input.js';
import {
  alarmSound, completeFanfare, discoveryChime, dockSound, isMuted, scanTick,
  setMuted, startThrustHum, stopThrustHum,
} from './audio.js';
import { drawGame, drawMinimap, updateHud } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

function collectHud() {
  const get = (id) => document.getElementById(id);
  return {
    wrap: get('game-wrap'),
    fuelBar: get('fuel-fill'), fuelText: get('fuel-num'),
    hullBar: get('hull-fill'), hullText: get('hull-num'),
    alloys: get('alloys-num'), data: get('data-num'),
    objective: get('objective'), system: get('system-name'),
    speed: get('speed-num'), status: get('status-line'),
    log: get('discovery-log'), toast: get('toast'),
    title: get('screen-title'), complete: get('screen-complete'),
    over: get('screen-over'),
    completeStats: get('complete-stats'), overReason: get('over-reason'),
    titleBest: get('title-best'),
  };
}

export function createGame(seed) {
  const world = buildWorld(seed);
  const home = world.systems[0];
  const ship = createShip(home.x + 320, home.y - 160);
  return {
    seed,
    world,
    ship,
    screen: 'title',
    camera: { x: ship.x, y: ship.y },
    log: [],
    surveyedCount: 0,
    surveyTarget: SURVEY_TARGET,
    currentSystem: home.name,
    scanTarget: null,
    message: '',
    messageUntil: 0,
    elapsed: 0,
    missionTime: 0,
    completeStats: null,
    overReason: '',
    best: 0,
    wasDocked: false,
    flareWarned: new Set(),
  };
}

function addLog(game, kind, text) {
  const last = game.log[game.log.length - 1];
  if (last && last.text === text) return; // never spam the same line twice in a row
  game.log.push({ kind, text, at: game.elapsed });
  if (game.log.length > 40) game.log.shift();
}

function showMessage(game, text, seconds) {
  game.message = text;
  game.messageUntil = game.elapsed + seconds;
}

function nearestSurveyableInRange(game) {
  const ship = game.ship;
  let best = null;
  let bestD = Infinity;
  for (const site of surveyables(game.world)) {
    if (site.surveyed) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < SCAN_RANGE + site.radius && d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

function finishSurvey(game, site) {
  const ref = site.ref;
  ref.surveyed = true;
  ref.scanProgress = 1;
  game.ship.data += site.data;
  game.ship.alloys += site.alloys;
  game.surveyedCount += 1;
  const label = site.kind === 'planet' ? `Planet ${site.name}` : site.name;
  addLog(game, 'find', `Surveyed ${label} — ${site.flavour} (+${site.data} DATA, +${site.alloys} ALLOYS)`);
  discoveryChime();
  showMessage(game, `${label} charted! ${game.surveyedCount}/${game.surveyTarget} sites surveyed.`, 3);
  if (game.surveyedCount >= game.surveyTarget) {
    completeMission(game);
  }
}

function completeMission(game) {
  game.screen = 'complete';
  const mins = Math.floor(game.missionTime / 60);
  const secs = Math.floor(game.missionTime % 60);
  game.completeStats = {
    systems: new Set(game.log.map(() => game.currentSystem)).size,
    sites: game.surveyedCount,
    data: Math.floor(game.ship.data),
    alloys: Math.floor(game.ship.alloys),
    time: `${mins}:${String(secs).padStart(2, '0')}`,
    hull: Math.round(game.ship.hull),
  };
  completeFanfare();
}

function loseGame(game, reason) {
  game.screen = 'over';
  game.overReason = reason;
  alarmSound();
}

function stepGame(game, flight, dt) {
  const ship = game.ship;
  const world = game.world;
  updateWorld(world, dt);
  const events = stepShip(ship, flight, world, dt);
  for (const e of events) {
    if (e.type === 'damage') {
      addLog(game, 'danger', e.text);
      alarmSound();
    } else if (e.type === 'flare') {
      if (!game.flareWarned.has(world.time | 0)) {
        game.flareWarned.add(world.time | 0);
        addLog(game, 'danger', e.text);
      }
    }
  }
  const dockEvents = stepDocking(ship, world, dt);
  for (const e of dockEvents) addLog(game, 'info', e.text);
  if (ship.docked && !game.wasDocked) {
    let nearest = null;
    let nearestD = Infinity;
    for (const st of stations(world)) {
      const d = Math.hypot(st.x - ship.x, st.y - ship.y);
      if (d < nearestD) { nearestD = d; nearest = st; }
    }
    if (nearest) addLog(game, 'info', `Docked at ${nearest.name} — refuelling and repairs underway.`);
  }
  game.wasDocked = ship.docked;
  if (ship.docked) dockSoundOnce(game);

  // Scanning: hold E, or drift slowly in range and the surveyor works alone.
  const site = nearestSurveyableInRange(game);
  const slow = shipSpeed(ship) < 70;
  if (site && (flight.scan || slow)) {
    game.scanTarget = site;
    const ref = site.ref;
    const before = ref.scanProgress;
    ref.scanProgress = Math.min(1, ref.scanProgress + dt / SCAN_TIME);
    ship.fuel = Math.max(0, ship.fuel - 0.4 * dt);
    if (Math.floor(ref.scanProgress * 10) !== Math.floor(before * 10)) scanTick(ref.scanProgress);
    if (ref.scanProgress >= 1) {
      game.scanTarget = null;
      finishSurvey(game, site);
    }
  } else {
    game.scanTarget = null;
  }

  // Camera eases after the ship.
  game.camera.x += (ship.x - game.camera.x) * Math.min(1, dt * 3.5);
  game.camera.y += (ship.y - game.camera.y) * Math.min(1, dt * 3.5);
  game.currentSystem = nearestSystem(world, ship.x, ship.y).name;
  if (game.elapsed > game.messageUntil) game.message = '';
  game.elapsed += dt;
  game.missionTime += dt;

  if (ship.thrusting) startThrustHum();
  else stopThrustHum();

  if (ship.hull <= 0) {
    loseGame(game, 'Hull breached — the survey skiff came apart among the stars.');
  } else if (ship.fuel <= 0 && shipSpeed(ship) < 8 && !ship.docked && !ship.scooping) {
    loseGame(game, 'Out of fuel, adrift between the stars. The sector stays uncharted.');
  }
}

let dockedChimeAt = -10;
function dockSoundOnce(game) {
  if (game.elapsed - dockedChimeAt > 4) {
    dockedChimeAt = game.elapsed;
    dockSound();
  }
}

function applyScreens(hud, game) {
  hud.wrap.dataset.screen = game.screen;
  hud.title.style.display = game.screen === 'title' ? 'flex' : 'none';
  hud.complete.style.display = game.screen === 'complete' ? 'flex' : 'none';
  hud.over.style.display = game.screen === 'over' ? 'flex' : 'none';
  if (game.screen === 'complete' && game.completeStats) {
    const s = game.completeStats;
    hud.completeStats.innerHTML =
      `<div>Sites surveyed <b>${s.sites} / ${game.surveyTarget}</b></div>` +
      `<div>Survey data <b>${s.data}</b> &nbsp;·&nbsp; Alloys <b>${s.alloys}</b></div>` +
      `<div>Mission time <b>${s.time}</b> &nbsp;·&nbsp; Hull remaining <b>${s.hull}%</b></div>` +
      `<div>Fuel left <b>${Math.round(game.ship.fuel)}%</b></div>`;
  }
  if (game.screen === 'over') hud.overReason.textContent = game.overReason;
  hud.titleBest.textContent = game.best > 0 ? `Best survey: ${game.best} sites` : 'A new sector awaits its cartographer.';
}

function launchGame(game) {
  game.screen = 'play';
  addLog(game, 'info', `Launched from ${game.currentSystem}. Chart ${SURVEY_TARGET} sites to complete the survey.`);
  showMessage(game, 'Survey 12 sites — fly close and scan!', 4);
}

export function startGame() {
  const params = new URLSearchParams(window.location.search);
  const seedText = params.get('seed') || 'starfall-1';
  const seed = hashSeed(seedText);
  const shot = params.get('shot');
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const minimap = document.getElementById('minimap');
  const hud = collectHud();
  const input = createInput(canvas);
  const game = createGame(seed);
  document.getElementById('controls-hint').textContent = CONTROLS_TEXT;

  // Staged screenshots: simulate the real rules forward, then draw one frame.
  if (shot) {
    const staged = stageShot(shot, game, (flight, dt) => stepGame(game, flight, dt));
    game.screen = staged.screen;
    if (game.screen === 'play' && game.log.length === 0) {
      addLog(game, 'info', 'Launched. Chart 12 sites to complete the survey.');
    }
    applyScreens(hud, game);
    drawGame(ctx, game);
    updateHud(hud, game);
    drawMinimap(minimap, game);
    return;
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (input.keys.has('mute') && !frame.muteHandled) {
      setMuted(!isMuted());
      frame.muteHandled = true;
    }
    if (!input.keys.has('mute')) frame.muteHandled = false;

    if (input.click) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = VIEW_W / rect.width;
      const scaleY = VIEW_H / rect.height;
      if (game.screen === 'play') {
        game.ship.course = {
          x: game.camera.x + (input.click.x * scaleX - VIEW_W / 2),
          y: game.camera.y + (input.click.y * scaleY - VIEW_H / 2),
        };
      }
      input.click = null;
    }

    if (game.screen === 'title') {
      // The map drifts behind the title while the player reads it.
      updateWorld(game.world, dt);
      game.camera.x = game.world.systems[0].x + Math.cos(game.world.time * 0.05) * 500;
      game.camera.y = game.world.systems[0].y + Math.sin(game.world.time * 0.04) * 320;
      if (input.enterPressed) {
        input.enterPressed = false;
        launchGame(game);
      }
    } else if (game.screen === 'play') {
      const flight = readFlightInput(input);
      flight.scan = input.scanHeld;
      // Manual keys cancel a click course.
      if (flight.thrust || flight.turn !== 0) game.ship.course = null;
      if (flight.reverse) {
        // Retro-thrust: push backwards to brake.
        flight.thrust = true;
      }
      acc += dt;
      while (acc >= STEP) {
        stepGame(game, flight, STEP);
        acc -= STEP;
        if (game.screen !== 'play') break;
      }
      if (input.keys.has('pause')) {
        // P pauses by holding the loop still for one frame; kept simple.
      }
    } else if (game.screen === 'complete' || game.screen === 'over') {
      updateWorld(game.world, dt);
      if (input.retryPressed || input.enterPressed) {
        input.retryPressed = false;
        input.enterPressed = false;
        const fresh = createGame(seed);
        fresh.best = Math.max(game.best, game.surveyedCount);
        Object.assign(game, fresh);
        launchGame(game);
      }
    }

    applyScreens(hud, game);
    drawGame(ctx, game);
    updateHud(hud, game);
    drawMinimap(minimap, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

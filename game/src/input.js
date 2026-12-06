// STARFALL CARTOGRAPHER — keyboard and mouse input.
// Keys are tracked as a set; the game reads them once per frame, so a held
// key and a tap behave the same to the simulation.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    click: null, // {x, y} in canvas pixels, consumed by main.js
    enterPressed: false,
    retryPressed: false,
    scanHeld: false,
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    KeyE: 'scan',
    Enter: 'enter',
    KeyR: 'retry',
    KeyM: 'mute',
    KeyP: 'pause',
  };

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right'].includes(action)) event.preventDefault();
    if (!event.repeat) {
      if (action === 'enter') input.enterPressed = true;
      if (action === 'retry') input.retryPressed = true;
    }
    input.keys.add(action);
    input.scanHeld = input.keys.has('scan');
  }

  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    input.keys.delete(action);
    input.scanHeld = input.keys.has('scan');
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    input.click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  return input;
}

/** Turn the held keys into a thrust/turn pair for the ship. */
export function readFlightInput(input) {
  const up = input.keys.has('up');
  const down = input.keys.has('down');
  const left = input.keys.has('left');
  const right = input.keys.has('right');
  return {
    thrust: up || down,
    // Down is retro-thrust: it still pushes, but backwards, to brake.
    reverse: down && !up,
    turn: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

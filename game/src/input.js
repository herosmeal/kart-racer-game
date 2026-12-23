// Keyboard and mouse input. Held keys drive the kart; single presses are
// queued as edges for menus, pause and item use. Holding the mouse on the
// track also steers: the kart turns toward the pointer and accelerates,
// for players who prefer one hand on the mouse.

const DRIVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

export function createInput(canvas, view) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: view.width / 2, y: view.height / 2, down: false, clicked: null };

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * view.width,
      y: ((event.clientY - rect.top) / rect.height) * view.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (DRIVE_KEYS.includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointermove', (event) => {
    const p = toView(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toView(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = { x: p.x, y: p.y };
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  const anyHeld = (...codes) => codes.some((code) => held.has(code));

  return {
    mouse,
    // One frame of driving input for the player kart.
    driveInput() {
      let steer = 0;
      if (anyHeld('ArrowLeft', 'KeyA')) steer -= 1;
      if (anyHeld('ArrowRight', 'KeyD')) steer += 1;
      let throttle = anyHeld('ArrowUp', 'KeyW');
      const brake = anyHeld('ArrowDown', 'KeyS');
      if (mouse.down && steer === 0) {
        // Pointer steering: turn toward the side of the screen held.
        const offset = (mouse.x - view.width / 2) / (view.width / 2);
        steer = Math.max(-1, Math.min(1, offset * 1.7));
        throttle = true;
      }
      return {
        steer,
        throttle,
        brake,
        drift: anyHeld('ShiftLeft', 'ShiftRight', 'Space'),
        useItem: pressed.has('KeyE') || pressed.has('KeyF') || pressed.has('ControlLeft'),
      };
    },
    wasPressed(code) {
      return pressed.has(code);
    },
    // Clear edge queues at the end of each frame.
    endFrame() {
      pressed.clear();
      mouse.clicked = null;
    },
  };
}

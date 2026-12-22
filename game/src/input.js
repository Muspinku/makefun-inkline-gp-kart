// Keyboard and mouse input: arrows/WASD drive, SPACE drifts, SHIFT/E paints
// ink, F/ENTER fires the item, P pauses. Holding the mouse steers the kart
// toward the cursor; clicking works the title and podium buttons.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    throttle: 0, brake: 0, steer: 0, drift: false, paint: false, useItem: false,
    pausePressed: false, confirmPressed: false,
    mouseDown: false, mouseX: 0, mouseY: 0, clicked: null,
  };
  const down = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
      if (event.code === 'Enter' || event.code === 'Space') input.confirmPressed = true;
      if (event.code === 'KeyF' || event.code === 'Enter') input.useItem = true;
    }
    keys.add(event.code);
  };
  const up = (event) => keys.delete(event.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener('pointerdown', (event) => {
    const point = toCanvas(event);
    input.mouseDown = true;
    input.mouseX = point.x;
    input.mouseY = point.y;
    input.clicked = point;
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toCanvas(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });

  input.poll = (playerScreenAngle) => {
    input.throttle = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
    input.brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
    input.steer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
      - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    input.drift = keys.has('Space');
    input.paint = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE');
    if (input.mouseDown && playerScreenAngle !== undefined) {
      const dx = input.mouseX - 640;
      const dy = input.mouseY - 430;
      if (Math.hypot(dx, dy) > 60) {
        let turn = Math.atan2(dy, dx) - playerScreenAngle;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        input.steer = Math.max(-1, Math.min(1, turn * 2));
        input.throttle = 1;
      }
    }
    return input;
  };
  input.consumeFlags = () => {
    const flags = { pause: input.pausePressed, confirm: input.confirmPressed, clicked: input.clicked, useItem: input.useItem };
    input.pausePressed = false;
    input.confirmPressed = false;
    input.clicked = null;
    input.useItem = false;
    return flags;
  };
  return input;
}

export function pointInButton(point, button) {
  return point && point.x >= button.x && point.x <= button.x + button.w
    && point.y >= button.y && point.y <= button.y + button.h;
}

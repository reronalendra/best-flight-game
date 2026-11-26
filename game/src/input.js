// Keyboard and mouse, read once a frame. Nothing here knows about the
// flight model: it only reports what the pilot is asking for.
export const ACTION_PAUSE = 'pause';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_CAMERA = 'camera';

const KEY_ACTIONS = {
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  KeyC: ACTION_CAMERA,
};

export function createInput(target) {
  const keys = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let lastMouseMove = 0;

  function onKeyDown(event) {
    // Prevent the default first: a held arrow or Space key repeats, and
    // the repeat return below must not let the page scroll under the game.
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) pressed.add(action);
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouseActive = true;
    lastMouseMove = performance.now();
  }
  function onMouseLeave() {
    mouseActive = false;
  }
  function onBlur() {
    // Clear both held keys and one-shot presses: a key pressed just
    // before the window loses focus must not fire when focus returns
    // (e.g. R pressed on the pause screen restarting on resume).
    keys.clear();
    pressed.clear();
    mouseActive = false;
  }

  target.ownerDocument.addEventListener('keydown', onKeyDown);
  target.ownerDocument.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousemove', onMouseMove);
  target.addEventListener('mouseleave', onMouseLeave);
  window.addEventListener('blur', onBlur);

  // -1..1 each: pitch up is positive, roll right is positive.
  function steer() {
    let pitch = 0;
    let roll = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('ArrowRight')) roll += 1;
    // Mouse steering fades in only while the pointer is moving over the
    // game, and fades out linearly over 1.2 s after it stops — no hard
    // cutoff that would snap the controls back.
    if (mouseActive) {
      const age = performance.now() - lastMouseMove;
      const fade = Math.max(0, Math.min(1, 1 - age / 1200));
      pitch += -mouseY * 0.7 * fade;
      roll += mouseX * 0.8 * fade;
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
    };
  }

  function throttleDelta() {
    let delta = 0;
    if (keys.has('KeyW') || keys.has('Equal')) delta += 1;
    if (keys.has('KeyS') || keys.has('Minus')) delta -= 1;
    return delta;
  }

  // Airbrake: hold either Shift while flying to bleed speed fast.
  function brake() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  function consume(action) {
    if (!pressed.has(action)) return false;
    pressed.delete(action);
    return true;
  }

  // Drop every one-shot press: called on each screen change, so a key
  // tapped on the old screen (P on the title screen, R while flying)
  // cannot fire on the new one the instant it appears.
  function clearPressed() {
    pressed.clear();
  }

  function destroy() {
    target.ownerDocument.removeEventListener('keydown', onKeyDown);
    target.ownerDocument.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('mousemove', onMouseMove);
    target.removeEventListener('mouseleave', onMouseLeave);
    window.removeEventListener('blur', onBlur);
  }

  return { steer, throttleDelta, brake, consume, clearPressed, destroy };
}

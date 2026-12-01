export function bindTouchControls(root, { enabled, onAction }) {
  const stick = root.querySelector('[data-stick]');
  const buttons = [...root.querySelectorAll('[data-action]')];
  const active = new Map();
  let stickPointer = null;
  let movement = { x: 0, y: 0 };

  function move(event) {
    if (event.pointerId !== stickPointer) return;
    const box = stick.getBoundingClientRect();
    const radius = Math.min(box.width, box.height) / 2;
    if (!radius) return;
    const x = (event.clientX - box.left - box.width / 2) / radius;
    const y = (event.clientY - box.top - box.height / 2) / radius;
    const distance = Math.hypot(x, y);
    const deadZone = 0.18;
    const strength = Math.max(0, Math.min(1, (distance - deadZone) / (1 - deadZone)));
    movement = distance ? { x: x / distance * strength, y: y / distance * strength } : { x: 0, y: 0 };
    stick.style.setProperty('--stick-x', movement.x * radius * 0.54 + 'px');
    stick.style.setProperty('--stick-y', movement.y * radius * 0.54 + 'px');
  }

  function release(pointerId) {
    const element = active.get(pointerId);
    if (!element) return;
    active.delete(pointerId);
    if (pointerId === stickPointer) {
      stickPointer = null;
      movement = { x: 0, y: 0 };
      stick.style.removeProperty('--stick-x');
      stick.style.removeProperty('--stick-y');
    }
    if (![...active.values()].includes(element)) delete element.dataset.held;
    if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
  }

  for (const element of (stick ? [stick, ...buttons] : buttons)) {
    element.addEventListener('pointerdown', event => {
      if (!enabled() || event.button !== 0 || (element === stick && stickPointer !== null)) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      active.set(event.pointerId, element);
      element.dataset.held = '';
      if (element === stick) {
        stickPointer = event.pointerId;
        move(event);
      } else {
        onAction?.(element.dataset.action);
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, event => release(event.pointerId));
    }
  }

  stick?.addEventListener('pointermove', move);
  for (const button of buttons) {
    button.addEventListener('click', event => {
      if (event.detail === 0 && enabled()) onAction?.(button.dataset.action);
    });
  }

  return {
    get movement() { return movement; },
    isHeld(action) {
      return buttons.some(button => button.dataset.action === action && Object.hasOwn(button.dataset, 'held'));
    },
    reset() { for (const pointerId of active.keys()) release(pointerId); }
  };
}
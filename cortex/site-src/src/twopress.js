/* Two presses, not a dialog.
 *
 * A WebView blocks confirm() and alert(). The press does nothing, nothing is said, and on a destructive
 * control that is the worst shape of failure: a person presses Erase, sees no change, and believes it
 * happened - or presses it three more times to be sure. So a destructive control arms itself on the first
 * press, says on its own face what the second press will do and to which object, and disarms on a timeout,
 * on a press anywhere else, or on Escape.
 *
 * Nothing about the control's shape changes: only its label, while it is armed, and what the second press
 * does. The armed state is also written to data-armed, so anything reading the DOM can see it.
 */
const armed = new WeakMap();

export function twoPress(btn, label, run, ms = 6000) {
  if (!btn) return;
  const a = armed.get(btn);
  if (a) { a.disarm(); run(); return; }
  const was = btn.textContent;
  btn.textContent = label;
  btn.setAttribute('data-armed', '1');
  const disarm = () => {
    const b = armed.get(btn);
    if (!b) return;
    clearTimeout(b.timer);
    armed.delete(btn);
    btn.textContent = b.was;
    btn.removeAttribute('data-armed');
  };
  const timer = setTimeout(disarm, ms);
  armed.set(btn, { was, timer, disarm });
  // A press anywhere else cancels, so the armed state cannot be left behind while the person does
  // something else and comes back to a control that still says "press again".
  setTimeout(() => {
    const outside = (e) => { if (!btn.contains(e.target)) { disarm(); document.removeEventListener('pointerdown', outside, true); } };
    document.addEventListener('pointerdown', outside, true);
    const esc = (e) => { if (e.key === 'Escape') { disarm(); document.removeEventListener('keydown', esc, true); } };
    document.addEventListener('keydown', esc, true);
  }, 0);
}

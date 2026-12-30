// The result page: buttons, Escape, and confetti on a pass.
export {};
declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const host = acquireVsCodeApi();
const closeButton = document.querySelector<HTMLButtonElement>('#close')!;
const opened = performance.now();
const TYPING_TIME = 600;

for (const button of document.querySelectorAll('button')) button.addEventListener('click', () => host.postMessage({ type: 'close', action: button.dataset.action }));
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') host.postMessage({ type: 'close' });
  // The page can open while the learner is typing. Those keys must not press a button.
  else if ((event.key === 'Enter' || event.key === ' ') && performance.now() - opened < TYPING_TIME) event.preventDefault();
});
window.addEventListener('focus', () => { if (document.activeElement === document.body) closeButton.focus(); });
closeButton.focus();
const still = document.body.classList.contains('vscode-reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches; // the editor's setting, or the system's
if (document.querySelector('.pass') && !still) confetti();
host.postMessage({ type: 'ready' });

function confetti() {
  const canvas = document.body.appendChild(document.createElement('canvas'));
  const pen = canvas.getContext('2d')!;
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  pen.scale(devicePixelRatio, devicePixelRatio);
  const theme = getComputedStyle(document.documentElement);
  const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'].map((name) => theme.getPropertyValue(`--vscode-charts-${name}`).trim() || theme.color);
  const lift = Math.sqrt(innerHeight / 500);
  const pieces = Array.from({ length: 200 }, (_, i) => ({
    x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * 0.45, right: (Math.random() - 0.5) * innerWidth / 55, down: (-Math.random() * 17 - 4) * lift,
    size: 6 + Math.random() * 7, angle: Math.random() * 3, spin: (Math.random() - 0.5) * 0.3, color: colors[i % colors.length],
  }));
  let last = performance.now();
  const paint = (now: number) => {
    const time = Math.min(3, Math.max(0, now - last) / 16.7);
    last = now;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    for (const piece of pieces) {
      piece.down += 0.35 * time;
      piece.x += piece.right * time;
      piece.y += piece.down * time;
      piece.angle += piece.spin * time;
      pen.save();
      pen.translate(piece.x, piece.y);
      pen.rotate(piece.angle);
      pen.fillStyle = piece.color;
      pen.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      pen.restore();
    }
    if (pieces.some((piece) => piece.y < innerHeight + 20)) requestAnimationFrame(paint); else canvas.remove();
  };
  requestAnimationFrame(paint);
}

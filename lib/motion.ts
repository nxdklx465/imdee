// All velocities are in units/second. Substeps keep the springs stable on slow
// displays, while the browser's own clock determines how often we draw.
export function simulate(seconds: number, step: (dt: number) => void) {
  const time = Math.min(Math.max(0, seconds), 0.05);
  const count = Math.ceil(time * 240);
  for (let i = 0; i < count; i++) step(time / count);
}

export const clamp = (n: number, limit: number) =>
  Math.max(-limit, Math.min(limit, n));

export class Spring {
  value = 0;
  velocity = 0;
  constructor(
    private stiffness: number,
    private damping: number,
  ) {}

  step(target: number, dt: number) {
    const force =
      (target - this.value) * this.stiffness - this.velocity * this.damping;
    this.velocity += force * dt;
    this.value += this.velocity * dt;
  }

  reset() {
    this.value = this.velocity = 0;
  }
  get settled() {
    return Math.abs(this.value) < 0.01 && Math.abs(this.velocity) < 0.1;
  }
}

// Sample a projectile once, then let the browser animate only transform and opacity.
export function flyToFavorites(button: HTMLButtonElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches || !button.animate) return;
  const icon = button.querySelector("svg");
  const target = document.querySelector('nav a[href="/favorites"] svg');
  if (!icon || !target) return;
  const from = icon.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const x = from.left + from.width / 2,
    y = from.top + from.height / 2;
  const dx = to.left + to.width / 2 - x,
    dy = to.top + to.height / 2 - y;
  if (dy < 30) return;
  const gravity = 4800;
  const lift = Math.min(62, Math.max(0, y - 18));
  const up = Math.sqrt((2 * lift) / gravity);
  const duration = up + Math.sqrt((2 * (dy + lift)) / gravity);
  const frames = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32,
      seconds = t * duration;
    const top = y + gravity * seconds * (seconds / 2 - up);
    const scale = 0.72 + 0.52 * Math.sin(Math.PI * t);
    return {
      transform: `translate3d(${x + dx * t - 11}px,${top - 11}px,0) scale(${scale}) rotate(${22 * Math.sin(t * Math.PI * 2)}deg)`,
      opacity: Math.min(1, (1 - t) * 7),
    };
  });
  const heart = icon.cloneNode(true) as SVGSVGElement;
  heart.setAttribute("class", "flying-heart");
  heart.setAttribute("aria-hidden", "true");
  heart.setAttribute("fill", "currentColor");
  heart.setAttribute("stroke", "white");
  document.body.appendChild(heart);
  const animation = heart.animate(frames, {
    duration: duration * 1000,
    fill: "both",
  });
  const cancel = () => animation.cancel();
  reduced.addEventListener("change", cancel);
  const cleanup = () => {
    heart.remove();
    reduced.removeEventListener("change", cancel);
  };
  animation.finished.then(() => {
    cleanup();
    if (target.isConnected && !reduced.matches) {
      target.animate(
        [
          { transform: "scale(.8)" },
          { transform: "scale(1.3)" },
          { transform: "scale(1)" },
        ],
        { duration: 260, easing: "ease-out" },
      );
    }
  }, cleanup);
  return animation;
}

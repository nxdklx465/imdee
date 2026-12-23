import { clamp, simulate, Spring } from "./motion";
export function attachMascot(button: HTMLButtonElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const part = (name: string) => button.querySelector<SVGElement>("." + name)!;
  const body = part("mascot"),
    shadow = part("bag-shadow");
  const bread = part("bread"),
    leaves = part("leaves");
  const left = part("arm-left"),
    right = part("arm-right");
  const stars = part("twinkle");
  const x = new Spring(245, 19),
    lean = new Spring(260, 17);
  const squash = new Spring(650, 21),
    wave = new Spring(210, 13);
  const food = new Spring(180, 12);
  const springs = [x, lean, squash, wave, food];
  let height = 0,
    speed = 0,
    target = 0,
    pointer = -1;
  let start = 0,
    last = 0,
    lastTime = 0,
    throwSpeed = 0;
  let frame = 0,
    previous = 0,
    idle = 0,
    visible = false;
  const active = () => visible && !document.hidden && !reduced.matches;

  function step(dt: number) {
    if (height > 0 || speed > 0) {
      speed -= 1020 * dt;
      height += speed * dt;
      if (height <= 0) {
        height = 0;
        // Inelastic contact. The bag compresses, its contents settle a beat later.
        squash.velocity += -speed * 1.35;
        food.velocity += speed * 0.75;
        wave.velocity += speed * 1.25;
        speed = speed < -70 ? -speed * 0.27 : 0;
      }
    }
    x.step(target, dt);
    lean.step(clamp(x.value * 0.34 - x.velocity * 0.04, 7), dt);
    squash.step(pointer >= 0 ? 12 : 0, dt);
    food.step(lean.value * 1.5 - squash.value * 0.6, dt);
    wave.step(pointer >= 0 ? 20 : height * 1.2, dt);
  }

  function paint() {
    const width = 1 + squash.value / 100;
    const side = clamp(x.value, 16);
    body.style.transform = `translate(${side}px,${-height}px) rotate(${lean.value}deg) scale(${width},${1 / width})`;
    shadow.style.transform = `translateX(${side}px) scale(${1 - height * 0.017})`;
    shadow.style.opacity = String(0.32 - height * 0.009);
    bread.style.transform = `rotate(${food.value}deg)`;
    leaves.style.transform = `rotate(${-food.value * 0.8}deg)`;
    left.style.transform = `rotate(${wave.value}deg)`;
    right.style.transform = `rotate(${-wave.value * 1.15}deg)`;
    stars.style.transform = `scale(${1 + height * 0.006})`;
  }

  function tick(now: number) {
    frame = 0;
    if (!active()) return;
    simulate(Math.max(0.001, (now - previous) / 1000), step);
    previous = now;
    paint();
    const moving =
      pointer < 0
        ? springs.some((s) => !s.settled)
        : springs.some((s) => Math.abs(s.velocity) > 0.1);
    if (height || speed || moving) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame || !active()) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function jump(power: number) {
    if (!active() || pointer >= 0) return;
    // Bound repeated taps by the available headroom in the SVG viewBox.
    speed = Math.sqrt(Math.max(0, power ** 2 - 2040 * height));
    squash.velocity -= 125;
    wave.velocity += 220;
    food.velocity += 115;
    clearTimeout(idle);
    idle = window.setTimeout(() => jump(114), 5600);
    wake();
  }
  function down(event: PointerEvent) {
    if (!active() || !event.isPrimary || event.button !== 0 || pointer >= 0)
      return;
    pointer = event.pointerId;
    button.setPointerCapture(pointer);
    clearTimeout(idle);
    start = last = event.clientX;
    lastTime = event.timeStamp;
    throwSpeed = 0;
    target = 0;
    wake();
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const elapsed = Math.max(5, event.timeStamp - lastTime);
    throwSpeed = clamp((350 * (event.clientX - last)) / elapsed, 145);
    lastTime = event.timeStamp;
    last = event.clientX;
    target = 13 * Math.tanh((last - start) / 33);
    wake();
  }
  function release(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    pointer = -1;
    target = 0;
    if (event.type === "pointerup") {
      if (event.timeStamp - lastTime < 90) x.velocity = throwSpeed;
      jump(178 + Math.min(18, Math.abs(last - start) * 0.45));
    } else {
      // Vertical swipes belong to the page. Ease back without a jump.
      idle = window.setTimeout(() => jump(114), 5600);
      wake();
    }
  }
  function keyboard(event: MouseEvent) {
    if (event.detail === 0) jump(178);
  }
  function reset() {
    clearTimeout(idle);
    cancelAnimationFrame(frame);
    frame = height = speed = target = 0;
    pointer = -1;
    springs.forEach((s) => s.reset());
    paint();
    if (active()) idle = window.setTimeout(() => jump(138), 500);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    reset();
  });
  observer.observe(button);
  const controller = new AbortController();
  const options = { signal: controller.signal };
  button.addEventListener("pointerdown", down, options);
  button.addEventListener("pointermove", move, options);
  button.addEventListener("pointerup", release, options);
  button.addEventListener("pointercancel", release, options);
  button.addEventListener("lostpointercapture", release, options);
  button.addEventListener("click", keyboard, options);
  reduced.addEventListener("change", reset, options);
  document.addEventListener("visibilitychange", reset, options);
  return () => {
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(idle);
  };
}
export function attachSheet(handle: HTMLButtonElement) {
  const sheet = handle.closest("dialog")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const spring = new Spring(430, 33);
  let frame = 0,
    pointer = -1,
    start = 0,
    last = 0,
    lastTime = 0;
  let height = 0,
    target = 0,
    previous = 0,
    travel = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = target = 0;
    pointer = -1;
    spring.reset();
    sheet.style.removeProperty("translate");
    sheet.style.removeProperty("--shade");
  }
  function paint() {
    sheet.style.translate = "0 " + spring.value + "px";
    sheet.style.setProperty(
      "--shade",
      String(1 - Math.max(0, spring.value) / height),
    );
  }
  function tick(now: number) {
    if (!sheet.open) return reset();
    simulate((now - previous) / 1000, (dt) => spring.step(target, dt));
    previous = now;
    if (target > 0 && spring.value >= height - 1) {
      sheet.close();
      return reset();
    }
    if (spring.settled) return reset();
    paint();
    frame = requestAnimationFrame(tick);
  }
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || pointer >= 0 || target > 0)
      return;
    cancelAnimationFrame(frame);
    pointer = event.pointerId;
    handle.setPointerCapture(pointer);
    height = sheet.offsetHeight;
    last = spring.value;
    start = event.clientY - last;
    lastTime = event.timeStamp;
    travel = spring.velocity = 0;
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const offset = event.clientY - start;
    // Resist upward travel at the top stop.
    spring.value =
      offset >= 0 ? Math.min(height, offset) : -12 * Math.tanh(-offset / 60);
    const delta = spring.value - last;
    const speed = (1000 * delta) / Math.max(5, event.timeStamp - lastTime);
    spring.velocity = clamp(0.35 * spring.velocity + 0.65 * speed, 1800);
    travel += Math.abs(delta);
    last = spring.value;
    lastTime = event.timeStamp;
    if (!reduced.matches) paint();
  }
  function release(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    pointer = -1;
    if (event.timeStamp - lastTime > 85) spring.velocity = 0;
    const dismiss =
      event.type === "pointerup" &&
      (spring.value > height * 0.32 ||
        (spring.value > 30 && spring.velocity > 720));
    if (reduced.matches) {
      if (dismiss) sheet.close();
      return reset();
    }
    target = dismiss ? height + 10 : 0;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function click(event: MouseEvent) {
    if (event.detail === 0 || travel < 5) sheet.close();
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  handle.addEventListener("pointerdown", down, options);
  handle.addEventListener("pointermove", move, options);
  handle.addEventListener("pointerup", release, options);
  handle.addEventListener("pointercancel", release, options);
  handle.addEventListener("lostpointercapture", release, options);
  handle.addEventListener("click", click, options);
  sheet.addEventListener("close", reset, options);
  reduced.addEventListener("change", reset, options);
  return () => {
    controller.abort();
    reset();
  };
}

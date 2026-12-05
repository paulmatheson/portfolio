const GAP = 16;
const REACH = 108;
const MAX_PUSH = 8;
const MAX_SCALE = 2.6;
const REST_RADIUS = 0.55;

export function initHeroDots() {
  const field = document.querySelector(".hero div:first-of-type");
  if (!field) return;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  canvas.className = "hero-dots";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  field.prepend(canvas);

  const desktop = window.matchMedia("(min-width: 768px)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let dots = [];
  let pointer = null;
  let frame = 0;
  let active = false;
  let laidOutWidth = 0;
  let laidOutHeight = 0;

  function dotColor() {
    return document.documentElement.getAttribute("data-theme") === "dark"
      ? "rgba(255, 255, 255, 0.72)"
      : "rgba(0, 0, 0, 0.72)";
  }

  function layout() {
    const rect = field.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width < 2 || height < 2 || width > 1600 || height > 1200) return;
    if (width === laidOutWidth && height === laidOutHeight) return;
    laidOutWidth = width;
    laidOutHeight = height;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    dots = [];
    for (let y = 1; y < rect.height + GAP; y += GAP) {
      for (let x = 1; x < rect.width + GAP; x += GAP) {
        dots.push({ x, y, ox: x, oy: y, scale: 1 });
      }
    }
  }

  function draw() {
    const rect = field.getBoundingClientRect();
    context.clearRect(0, 0, rect.width, rect.height);
    context.fillStyle = dotColor();
    for (const dot of dots) {
      context.beginPath();
      context.arc(dot.x, dot.y, REST_RADIUS * dot.scale, 0, Math.PI * 2);
      context.fill();
    }
  }

  function tick() {
    frame = 0;
    let moving = false;

    for (const dot of dots) {
      let targetX = dot.ox;
      let targetY = dot.oy;
      let targetScale = 1;

      if (pointer && !reduce.matches) {
        const dx = dot.ox - pointer.x;
        const dy = dot.oy - pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < REACH) {
          const influence = 1 - distance / REACH;
          const falloff = influence * influence;
          targetX += (dx / distance) * falloff * MAX_PUSH;
          targetY += (dy / distance) * falloff * MAX_PUSH;
          targetScale += falloff * (MAX_SCALE - 1);
        }
      }

      dot.x += (targetX - dot.x) * 0.18;
      dot.y += (targetY - dot.y) * 0.18;
      dot.scale += (targetScale - dot.scale) * 0.18;

      if (
        Math.abs(targetX - dot.x) > 0.04 ||
        Math.abs(targetY - dot.y) > 0.04 ||
        Math.abs(targetScale - dot.scale) > 0.01
      ) {
        moving = true;
      }
    }

    draw();
    if (moving) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function onMove(event) {
    const rect = field.getBoundingClientRect();
    pointer = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
    wake();
  }

  function onLeave() {
    pointer = null;
    wake();
  }

  function start() {
    if (!desktop.matches) {
      stop();
      return;
    }
    if (!active) {
      active = true;
      field.classList.add("hero-dots-live");
      if (!reduce.matches) {
        field.addEventListener("pointermove", onMove);
        field.addEventListener("pointerleave", onLeave);
      }
    }
    layout();
    draw();
  }

  function stop() {
    if (!active) return;
    active = false;
    pointer = null;
    cancelAnimationFrame(frame);
    frame = 0;
    field.classList.remove("hero-dots-live");
    field.removeEventListener("pointermove", onMove);
    field.removeEventListener("pointerleave", onLeave);
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  new ResizeObserver(start).observe(field);
  desktop.addEventListener("change", start);
  new MutationObserver(() => {
    if (active) draw();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  start();
}

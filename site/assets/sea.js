// トップの海を描く。両岸のあいだの「門」を、小さな舟が渡る。
const canvas = document.getElementById("sea");
const context = canvas.getContext("2d");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const WAVE_COLORS = ["#dbe7f3", "#c4d9e9", "#9fc0da", "#7aa3c6", "#5b86ab", "#365f87", "#1c4064", "#0c2a4a"];
const BOAT_LAYER = 3;

let width = 0;
let height = 0;
let frame = 0;
let visible = true;

function smoothstep(from, to, value) {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

// layer が大きいほど手前の波。手前ほど大きく、速く揺れる。
function waveY(layer, x, time) {
  const depth = layer / (WAVE_COLORS.length - 1);
  const horizon = height * 0.56;
  const base = horizon + (height - horizon) * 0.86 * depth ** 1.25;
  const amplitude = 1.5 + 13 * depth;
  const length = 150 + 330 * depth;
  const phase = layer * 1.9 + time * (0.25 + 0.3 * depth);
  return (
    base +
    amplitude * Math.sin((x / length) * 2 * Math.PI + phase) +
    amplitude * 0.45 * Math.sin((x / length) * 4.6 * Math.PI - phase * 0.7)
  );
}

function fillBelow(yAt, color) {
  context.beginPath();
  context.moveTo(0, height);
  for (let x = 0; x <= width + 6; x += 6) {
    context.lineTo(x, yAt(x));
  }
  context.lineTo(width + 6, height);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function drawShores() {
  const horizon = height * 0.575;
  const shores = [
    { color: "#edf3f9", left: 0.44, right: 0.7, rise: 0.25, seed: 0 },
    { color: "#dfe9f4", left: 0.31, right: 0.83, rise: 0.16, seed: 2.2 },
  ];
  for (const { color, left, right, rise, seed } of shores) {
    fillBelow((x) => {
      const u = x / width;
      const land = Math.max(1 - smoothstep(0, left, u), smoothstep(right, 1.08, u));
      const ridge = 0.86 + 0.1 * Math.sin(u * 17 + seed) + 0.04 * Math.sin(u * 43 + seed);
      return horizon - height * rise * land * ridge;
    }, color);
  }
}

function drawBoat(time) {
  const x = width * (width < 720 ? 0.36 : 0.5) + Math.sin(time * 0.12) * width * 0.03;
  const y = waveY(BOAT_LAYER, x, time);
  const slope = (waveY(BOAT_LAYER, x + 14, time) - waveY(BOAT_LAYER, x - 14, time)) / 28;
  const size = Math.min(Math.max(width / 1280, 0.72), 1.15);

  context.save();
  context.translate(x, y + 3);
  context.rotate(Math.atan(slope));
  context.scale(size, size);
  context.fillStyle = "#0c2a4a";
  // 舟
  context.beginPath();
  context.moveTo(-46, -15);
  context.quadraticCurveTo(-4, 1, 50, -19);
  context.quadraticCurveTo(38, 7, 10, 9);
  context.lineTo(-20, 9);
  context.quadraticCurveTo(-38, 4, -46, -15);
  context.fill();
  // 舟人
  context.beginPath();
  context.moveTo(-15, -5);
  context.quadraticCurveTo(-14, -22, -4, -24);
  context.quadraticCurveTo(7, -22, 9, -5);
  context.fill();
  // 笠
  context.beginPath();
  context.moveTo(-17, -23);
  context.quadraticCurveTo(-6, -29, -3, -34);
  context.quadraticCurveTo(1, -29, 11, -24);
  context.quadraticCurveTo(-3, -20, -17, -23);
  context.fill();
  context.restore();
}

function draw(time) {
  context.clearRect(0, 0, width, height);
  drawShores();
  WAVE_COLORS.forEach((color, layer) => {
    if (layer === BOAT_LAYER) {
      drawBoat(time);
    }
    fillBelow((x) => waveY(layer, x, time), color);
  });
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw(performance.now() / 1000);
}

function animate(now) {
  draw(now / 1000);
  frame = requestAnimationFrame(animate);
}

// 画面に見えていて、動きを減らす設定でないときだけ動かす。
function updateAnimation() {
  cancelAnimationFrame(frame);
  if (visible && !reducedMotion.matches) {
    frame = requestAnimationFrame(animate);
  }
}

new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  updateAnimation();
}).observe(canvas);
reducedMotion.addEventListener("change", updateAnimation);

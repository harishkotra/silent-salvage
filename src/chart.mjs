// Draw a contour survey of the seafloor using marching squares.
export function survey(canvas) {
  const w = 1200,
    h = 450,
    step = 8,
    ctx = canvas.getContext("2d");
  canvas.width = w;
  canvas.height = h;
  function depth(x, y) {
    return (
      Math.sin(x / 140 + y / 98) +
      Math.cos(y / 69 - x / 211) +
      0.38 * Math.sin(x / 53 + y / 74) +
      0.2 * Math.cos(x / 94 - y / 37)
    );
  }
  for (let level = -2.5; level < 2.5; level += 0.13) {
    ctx.beginPath();
    ctx.strokeStyle = "rgba(138,199,195,.22)";
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const corners = [
          [x, y],
          [x + step, y],
          [x + step, y + step],
          [x, y + step],
        ];
        const cut = [];
        for (let j = 0; j < 4; j++) {
          const [a, b] = corners[j],
            [c, d] = corners[(j + 1) % 4],
            v = depth(a, b),
            z = depth(c, d);
          if (v < level !== z < level) {
            const t = (level - v) / (z - v);
            cut.push([a + (c - a) * t, b + (d - b) * t]);
          }
        }
        for (let j = 1; j < cut.length; j += 2) {
          ctx.moveTo(...cut[j - 1]);
          ctx.lineTo(...cut[j]);
        }
      }
    ctx.stroke();
  }
}
export function drawWreck(canvas, i) {
  const ctx = canvas.getContext("2d");
  canvas.width = 260;
  canvas.height = 100;
  ctx.translate(130, 50);
  ctx.rotate([-0.18, 0.1, -0.12][i]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#f0d6a4";
  ctx.fillStyle = "#31515a";
  const sizes = [75, 95, 107],
    s = sizes[i];
  ctx.beginPath();
  ctx.moveTo(-s, -10);
  ctx.quadraticCurveTo(-s - 9, 0, -s, 12);
  ctx.quadraticCurveTo(0, 24, s, 1);
  ctx.quadraticCurveTo(s * 0.75, -15, -s, -10);
  ctx.fill();
  ctx.stroke();
  for (let j = -s + 10; j < s - 9; j += 9) {
    ctx.beginPath();
    ctx.moveTo(j, -8);
    ctx.lineTo(j, 9);
    ctx.stroke();
  }
  ctx.fillStyle = "#163b46";
  ctx.fillRect(-s / 2, -12, s * 0.55, 24);
  ctx.strokeRect(-s / 2, -12, s * 0.55, 24);
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, 4);
  ctx.lineTo(-s * 0.3, -34);
  ctx.lineTo(s * 0.45, 4);
  ctx.stroke();
  if (i > 0) {
    ctx.fillRect(s * 0.22, -7, 13, 14);
    ctx.strokeRect(s * 0.22, -7, 13, 14);
  }
}

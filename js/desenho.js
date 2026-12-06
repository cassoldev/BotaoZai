// Desenho no canvas: botões, bola, goleiro, mesa e a cena da partida.
import { W, H, R, FR, TW, TH, CW, CH, OX, OY, GX0, GX1, POST, GR, GHW, PULL, gkY } from './fisica.js';
import { lum } from './times.js';
import { canAct, canGk } from './regras.js';

export function drawButton(c, x, y, r, L, label, gk, flip) {
  const a = gk ? L.c2 : L.c1, b = gk ? L.c1 : L.c2;
  c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + r * .12, y + r * .2, r, r * .97, 0, 0, 7); c.fill(); c.restore();
  c.beginPath();
  if (L.rim === 'serr') {
    const n = 28;
    for (let i = 0; i < n * 2; i++) { const t = i * Math.PI / n, rr = i % 2 ? r * .92 : r; c.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
    c.closePath();
  } else c.arc(x, y, r, 0, 7);
  c.fillStyle = b; c.fill();
  const f = r * .8;
  c.save(); c.beginPath(); c.arc(x, y, f, 0, 7); c.clip();
  c.fillStyle = a; c.fillRect(x - f, y - f, f * 2, f * 2); c.fillStyle = b; c.strokeStyle = b;
  switch (L.pat) {
    case 'listras': for (let k = -f; k < f; k += f * .7) c.fillRect(x + k, y - f, f * .35, f * 2); break;
    case 'metade': c.fillRect(x, y - f, f, f * 2); break;
    case 'faixa': c.fillRect(x - f, y - f * .3, f * 2, f * .6); break;
    case 'anel': c.lineWidth = f * .26; c.beginPath(); c.arc(x, y, f * .62, 0, 7); c.stroke(); break;
    case 'pontos': for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(x + Math.cos(i * .785) * f * .64, y + Math.sin(i * .785) * f * .64, f * .14, 0, 7); c.fill(); } break;
  }
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = Math.max(1, r * .04); c.beginPath(); c.arc(x, y, f, 0, 7); c.stroke();
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  if (label) {
    c.font = 'bold ' + Math.round(r * .78) + 'px Figtree,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const dark = lum(a) > .55; c.lineJoin = 'round'; c.lineWidth = r * .16;
    c.strokeStyle = dark ? '#fff' : '#111'; c.fillStyle = dark ? '#111' : '#fff';
    c.save(); c.translate(x, y); c.rotate(flip ? Math.PI : 0); c.strokeText(label, 0, r * .04); c.fillText(label, 0, r * .04); c.restore();
  }
}
export function drawBall(c, x, y, r) {
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(x + r * .2, y + r * .3, r, 0, 7); c.fill();
  c.fillStyle = '#fbfaf4'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = '#222'; c.beginPath();
  for (let i = 0; i < 5; i++) { const t = i * 1.2566 - 1.5708; c.lineTo(x + Math.cos(t) * r * .42, y + Math.sin(t) * r * .42); }
  c.fill();
  const g = c.createRadialGradient(x - r * .3, y - r * .35, 1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}
export function drawGK(c, x, y, L, flip, sel) {
  const w = GHW + GR;
  c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.roundRect(x - w + 3, y - GR + 5, w * 2, GR * 2, GR); c.fill(); c.restore();
  c.beginPath(); c.roundRect(x - w, y - GR, w * 2, GR * 2, GR); c.fillStyle = L.c2; c.fill();
  c.lineWidth = 5; c.strokeStyle = L.c1; c.stroke();
  const g = c.createLinearGradient(0, y - GR, 0, y + GR); g.addColorStop(0, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(0,0,0,.2)');
  c.fillStyle = g; c.beginPath(); c.roundRect(x - w, y - GR, w * 2, GR * 2, GR); c.fill();
  if (sel) { c.strokeStyle = 'rgba(245,197,24,.95)'; c.lineWidth = 4; c.beginPath(); c.roundRect(x - w - 6, y - GR - 6, w * 2 + 12, GR * 2 + 12, GR + 6); c.stroke(); }
  c.save(); c.translate(x, y); c.rotate(flip ? Math.PI : 0);
  c.font = 'bold 18px Figtree,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = 4; const dark = lum(L.c2) > .55; c.strokeStyle = dark ? '#fff' : '#111'; c.fillStyle = dark ? '#111' : '#fff';
  c.strokeText('1', 0, 1); c.fillText('1', 0, 1); c.restore();
}

function pitch(c) {
  c.fillStyle = '#141416'; c.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#2f6f45' : '#37794e'; c.fillRect(FR, FR + i * TH / 10, TW, TH / 10); }
  c.strokeStyle = '#3a3a40'; c.lineWidth = 14; c.strokeRect(FR - 1, FR - 1, TW + 2, TH + 2);
  c.translate(OX, OY);
  c.fillStyle = '#1d2b21'; // gols
  for (const y0 of [-R + 6, H]) c.fillRect(GX0, y0, GX1 - GX0, R - 6);
  c.strokeStyle = 'rgba(243,239,226,.3)'; c.lineWidth = 1;
  for (const y0 of [-R + 6, H]) {
    for (let x = GX0; x <= GX1; x += 10) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 + R - 6); c.stroke(); }
    for (let y = y0; y <= y0 + R - 6; y += 10) { c.beginPath(); c.moveTo(GX0, y); c.lineTo(GX1, y); c.stroke(); }
  }
  c.strokeStyle = 'rgba(243,239,226,.85)'; c.lineWidth = 3;
  c.strokeRect(0, 0, W, H);
  c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
  c.beginPath(); c.arc(W / 2, H / 2, 90, 0, 7); c.stroke();
  for (const [y, s] of [[0, 1], [H, -1]]) {
    c.strokeRect(W / 2 - 200, s > 0 ? 0 : H - 140, 400, 140); c.strokeRect(W / 2 - 120, s > 0 ? 0 : H - 60, 240, 60);
    c.fillStyle = 'rgba(243,239,226,.85)'; c.beginPath(); c.arc(W / 2, y + s * 80, 4, 0, 7); c.fill();
    for (const px of [GX0, GX1]) { c.fillStyle = '#f3efe2'; c.beginPath(); c.arc(px, y, POST, 0, 7); c.fill(); }
  }
}

// Desenha a partida inteira, com zoom (G.z, G.px, G.py) e giro de 180° para o convidado.
export function draw(ctx, G, cv) {
  const k = cv.width / CW;
  ctx.setTransform(k * G.z, 0, 0, k * G.z, k * G.px, k * G.py);
  if (G.flip) { ctx.translate(CW, CH); ctx.rotate(Math.PI); }
  pitch(ctx);
  const gsel = canGk(G);
  for (let t = 0; t < 2; t++) drawGK(ctx, G.gk[t].x, gkY(t), G.looks[t], G.flip, gsel && t === 1 - G.turn);
  const sel = canAct(G);
  G.bodies.forEach((b, i) => {
    if (!i) return;
    if (sel && b.t === G.turn && (G.lock === null || G.lock === i)) { ctx.strokeStyle = 'rgba(245,197,24,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5, 0, 7); ctx.stroke(); }
    drawButton(ctx, b.x, b.y, b.r, G.looks[b.t], String(b.n), false, G.flip);
  });
  drawBall(ctx, G.bodies[0].x, G.bodies[0].y, G.bodies[0].r);
  const d = G.drag;
  if (d) {
    const dx = d.b.x - d.x, dy = d.b.y - d.y, len = Math.hypot(dx, dy);
    if (len > 0) {
      const p = Math.min(len, PULL), ux = dx / len, uy = dy / len;
      ctx.strokeStyle = 'rgba(243,239,226,.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(d.b.x, d.b.y); ctx.lineTo(d.b.x + ux * p * 1.6, d.b.y + uy * p * 1.6); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(245,197,24,.95)'; ctx.beginPath(); ctx.moveTo(d.b.x, d.b.y); ctx.lineTo(d.b.x - ux * p, d.b.y - uy * p); ctx.stroke();
    }
  }
}

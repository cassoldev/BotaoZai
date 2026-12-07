// Desenho no canvas: botões, bola, goleiro, mesa e a cena da partida.
import { W, H, R, FR, TW, TH, CW, CH, OX, OY, GX0, GX1, POST, GKW, GKH, PULL, CIRC, AREA_W, AREA_D } from './fisica.js';
import { canAct, canCobr, canGk, podeJogar } from './regras.js';

// Vista: em tela deitada a mesa gira 90° (ataque para a direita); o convidado gira mais 180°.
export function vista(G) {
  const land = !!G.land;
  return { w: land ? CH : CW, h: land ? CW : CH, a: (G.flip ? Math.PI : 0) + (land ? Math.PI / 2 : 0) };
}
// Campo -> vista (inverso de aoCampo).
export function paraVista(G, x, y) {
  const v = vista(G), dx = x + OX - CW / 2, dy = y + OY - CH / 2, c = Math.cos(v.a), s = Math.sin(v.a);
  return { x: dx * c - dy * s + v.w / 2, y: dx * s + dy * c + v.h / 2 };
}
// Ponto da vista (já sem zoom e pan) -> coordenadas do campo.
export function aoCampo(G, vx, vy) {
  const v = vista(G), dx = vx - v.w / 2, dy = vy - v.h / 2, c = Math.cos(v.a), s = Math.sin(v.a);
  return { x: dx * c + dy * s + CW / 2 - OX, y: -dx * s + dy * c + CH / 2 - OY };
}

// Contorno da borda: círculo, serrilhada fina ou grossa, ou hexágono.
function contorno(c, x, y, r, rim) {
  c.beginPath();
  if (rim === 'serr' || rim === 'grossa') {
    const n = rim === 'serr' ? 28 : 12, fundo = rim === 'serr' ? .92 : .84;
    for (let i = 0; i < n * 2; i++) { const t = i * Math.PI / n, rr = i % 2 ? r * fundo : r; c.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
    c.closePath();
  } else if (rim === 'hex') {
    for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3 + Math.PI / 6; c.lineTo(x + Math.cos(t) * r * 1.04, y + Math.sin(t) * r * 1.04); }
    c.closePath();
  } else c.arc(x, y, r, 0, 7);
}
function estrela(c, x, y, R, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const t = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r : R; c.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
  c.closePath();
}
export function drawButton(c, x, y, r, L, gk) {
  const a = gk ? L.c2 : L.c1, b = gk ? L.c1 : L.c2;
  c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + r * .12, y + r * .2, r, r * .97, 0, 0, 7); c.fill(); c.restore();
  contorno(c, x, y, r, L.rim);
  c.fillStyle = L.c3 || b; c.fill(); // borda: 3ª cor, se o time tiver
  const f = r * .8;
  c.save(); c.beginPath(); c.arc(x, y, f, 0, 7); c.clip();
  c.fillStyle = a; c.fillRect(x - f, y - f, f * 2, f * 2); c.fillStyle = b; c.strokeStyle = b;
  switch (L.pat) {
    case 'listras': for (let k = -f; k < f; k += f * .7) c.fillRect(x + k, y - f, f * .35, f * 2); break;
    case 'metade': c.fillRect(x, y - f, f, f * 2); break;
    case 'faixa': c.fillRect(x - f, y - f * .3, f * 2, f * .6); break;
    case 'anel': c.lineWidth = f * .26; c.beginPath(); c.arc(x, y, f * .62, 0, 7); c.stroke(); break;
    case 'pontos': for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(x + Math.cos(i * .785) * f * .64, y + Math.sin(i * .785) * f * .64, f * .14, 0, 7); c.fill(); } break;
    case 'diagonal': c.save(); c.translate(x, y); c.rotate(-Math.PI / 4); c.fillRect(-f * 1.5, -f * .28, f * 3, f * .56); c.restore(); break;
    case 'xadrez': { const s = f / 2; for (let i = -2; i < 2; i++) for (let k = -2; k < 2; k++) if ((i + k) & 1) c.fillRect(x + i * s, y + k * s, s, s); break; }
    case 'cruz': c.fillRect(x - f * .2, y - f, f * .4, f * 2); c.fillRect(x - f, y - f * .2, f * 2, f * .4); break;
    case 'gomos': for (let k = 1; k < 6; k += 2) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, f * 1.5, k * Math.PI / 3, (k + 1) * Math.PI / 3); c.closePath(); c.fill(); } break;
    case 'losango': c.lineWidth = f * .22; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, y - f * .72); c.lineTo(x + f * .72, y); c.lineTo(x, y + f * .72); c.lineTo(x - f * .72, y); c.closePath(); c.stroke(); break;
  }
  if (L.miolo && L.miolo !== 'nenhum') { // marca no centro, na 3ª cor (ou na secundária)
    c.fillStyle = c.strokeStyle = L.c3 || b; c.lineJoin = 'round';
    if (L.miolo === 'ponto') { c.beginPath(); c.arc(x, y, f * .24, 0, 7); c.fill(); }
    else if (L.miolo === 'estrela') { estrela(c, x, y, f * .5, f * .21); c.fill(); }
    else { c.lineWidth = f * .12; c.beginPath(); c.arc(x, y, f * .32, 0, 7); c.stroke(); }
  }
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = Math.max(1, r * .04); c.beginPath(); c.arc(x, y, f, 0, 7); c.stroke();
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r);
  if (L.brilho === 'fosco') { g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); }
  else { g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); }
  c.fillStyle = g; contorno(c, x, y, r, L.rim); c.fill();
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
export function drawGK(c, x, y, L, sel, a = 0) {
  const w = GKW * 2, h = GKH * 2;
  c.save(); c.translate(x, y); c.rotate(a);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.roundRect(-GKW + 2, -GKH + 4, w, h, 2); c.fill();
  c.beginPath(); c.roundRect(-GKW, -GKH, w, h, 2); c.fillStyle = (L.gkc === 'c3' && !L.c3 ? L.c2 : L[L.gkc || 'c2']); c.fill();
  c.lineWidth = 3; c.strokeStyle = L.c3 || L.c1; c.stroke();
  if (sel) { c.strokeStyle = 'rgba(245,197,24,.95)'; c.lineWidth = 3; c.beginPath(); c.roundRect(-GKW - 8, -GKH - 8, w + 16, h + 16, 6); c.stroke(); }
  c.restore();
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
  c.beginPath(); c.arc(W / 2, H / 2, CIRC, 0, 7); c.stroke();
  for (const [y, s] of [[0, 1], [H, -1]]) {
    c.strokeRect(W / 2 - 200, s > 0 ? 0 : H - 140, 400, 140); c.strokeRect(W / 2 - 120, s > 0 ? 0 : H - 60, 240, 60);
    c.fillStyle = 'rgba(243,239,226,.85)'; c.beginPath(); c.arc(W / 2, y + s * 80, 4, 0, 7); c.fill();
    for (const px of [GX0, GX1]) { c.fillStyle = '#f3efe2'; c.beginPath(); c.arc(px, y, POST, 0, 7); c.fill(); }
  }
}

// Desenha a partida inteira, com zoom (G.z, G.px, G.py) e giro de 180° para o convidado.
export function draw(ctx, G, cv) {
  const v = vista(G), k = cv.width / G.SW; // a tela inteira é o canvas; G.SW é a largura dela em unidades da vista
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(k * G.z, 0, 0, k * G.z, k * (G.px + G.ox), k * (G.py + G.oy));
  ctx.translate(v.w / 2, v.h / 2); ctx.rotate(v.a); ctx.translate(-CW / 2, -CH / 2);
  pitch(ctx);
  const gsel = canGk(G);
  for (let t = 0; t < 2; t++) if (!G.gk[t].fora) drawGK(ctx, G.gk[t].x, G.gk[t].y, G.looks[t], gsel && t === 1 - G.turn, G.gk[t].a);
  if (gsel) { // pequena área do defensor: onde o goleiro pode ficar
    const t = 1 - G.turn;
    ctx.strokeStyle = 'rgba(245,197,24,.9)'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
    ctx.strokeRect(W / 2 - AREA_W / 2, t ? 0 : H - AREA_D, AREA_W, AREA_D); ctx.setLineDash([]);
  }
  if (gsel) { // pontas do goleiro: arrastar por elas gira; o meio arrasta
    const g = G.gk[1 - G.turn];
    ctx.fillStyle = '#f5c518';
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(g.x + Math.cos(g.a) * k * (GKW + 6), g.y + Math.sin(g.a) * k * (GKW + 6), 7, 0, 7); ctx.fill(); }
  }
  if (canCobr(G) && G.cob) { // órbita: por onde a peça escolhida pode girar em volta da bola
    const bl = G.bodies[0], p = G.bodies[G.cob.id];
    ctx.strokeStyle = 'rgba(243,239,226,.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(bl.x, bl.y, p.r + bl.r + 4, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  const sel = canAct(G) || canCobr(G);
  G.bodies.forEach((b, i) => {
    if (!i) return;
    if (sel && podeJogar(G, i)) { ctx.strokeStyle = 'rgba(245,197,24,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5, 0, 7); ctx.stroke(); }
    drawButton(ctx, b.x, b.y, b.r, G.looks[b.t]);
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

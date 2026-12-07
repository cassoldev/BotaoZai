// Física e geometria da mesa. Sem DOM: roda no navegador e nos testes.
// Escala: 5 px = 1 cm. Mesa 2,0 x 1,4 m com campo a 10 cm das bordas (regra de três toques).
export const W = 700, H = 1000, R = 50, FR = 10;
export const TW = W + 2 * R, TH = H + 2 * R, CW = TW + 2 * FR, CH = TH + 2 * FR, OX = FR + R, OY = FR + R;
export const GX0 = W / 2 - 100, GX1 = W / 2 + 100, POST = 6, MG = 40;
// Goleiro retangular de 14,4 x 4 cm (meio lado em px); maior que o limite de 6 x 2 cm da regra baiana, a pedido
// Círculo central de 15 cm de raio; pequena área de 48 x 12 cm onde o goleiro se posiciona
export const GKW = 36, GKH = 10;
export const TEMPO_JOGADA = 20; // segundos para jogar; estourou, a vez é revertida ao adversário
export const VMAX = 2300, BOLA_MAX = 3200, PULL = 150, HALF = 300, DT = 1 / 240;
export const FORMS = { '4-4-2': [4, 4, 2], '4-3-3': [4, 3, 3], '3-5-2': [3, 5, 2], '4-5-1': [4, 5, 1], '5-3-2': [5, 3, 2], '3-4-3': [3, 4, 3] };

// Onde o dedo pegou no goleiro: o meio arrasta (mov), as pontas giram (rot, lado = ponta pegada); fora dele, nada.
export function zonaGk(g, px, py) {
  const c = Math.cos(g.a), s = Math.sin(g.a), dx = px - g.x, dy = py - g.y;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c; // no referencial do goleiro
  if (Math.abs(ly) > GKH + 18 || Math.abs(lx) > GKW + 22) return null;
  return Math.abs(lx) < GKW * 0.4 ? { modo: 'mov' } : { modo: 'rot', lado: Math.sign(lx) };
}
export const CIRC = 75, AREA_W = 240, AREA_D = 60;
export const gkY0 = (t) => (t ? GKH + 4 : H - GKH - 4); // posição inicial: encostado na linha do gol
// Limita o goleiro (centro x,y e ângulo a) à pequena área do seu gol.
export function gkPos(t, x, y, a) {
  const ex = Math.abs(Math.cos(a)) * GKW + Math.abs(Math.sin(a)) * GKH, ey = Math.abs(Math.sin(a)) * GKW + Math.abs(Math.cos(a)) * GKH;
  const d = Math.max(ey, Math.min(AREA_D - ey, t ? y : H - y)); // distância da linha do gol
  return { x: Math.max(W / 2 - AREA_W / 2 + ex, Math.min(W / 2 + AREA_W / 2 - ex, x)), y: t ? d : H - d };
}

// ids: 0 bola, 1-10 time 0 (embaixo, ataca para cima), 11-20 time 1 (em cima)
export function formation(looks) {
  const B = [{ x: W / 2, y: H / 2, vx: 0, vy: 0, r: 7, m: 1, t: -1 }];
  const YS = [.84, .7, .57]; // defesa, meio, ataque (time de baixo)
  for (let t = 0; t < 2; t++) {
    FORMS[looks[t].form].forEach((q, row) => {
      for (let i = 0; i < q; i++) {
        const y = YS[row] * H;
        B.push({ x: (i + 1) / (q + 1) * W, y: t ? H - y : y, vx: 0, vy: 0, r: 20, m: 5, t });
      }
    });
  }
  return B;
}

// Goleiro: bloco retangular inclinável, parado, movido só pela mão. Se a peça b encosta nele, empurra b para fora
// e devolve a normal (no mundo); senão null. g.fora = goleiro tirado da mesa (cobrança de tiro de meta).
export function gkColisao(g, b, t) {
  if (g.fora) return null;
  const c = Math.cos(g.a), s = Math.sin(g.a), ddx = b.x - g.x, ddy = b.y - g.y;
  const lx = ddx * c + ddy * s, ly = -ddx * s + ddy * c; // centro da peça no referencial do goleiro
  const qx = Math.max(-GKW, Math.min(GKW, lx)), qy = Math.max(-GKH, Math.min(GKH, ly));
  let nx = lx - qx, ny = ly - qy, d = Math.hypot(nx, ny), px = qx, py = qy;
  if (d >= b.r) return null;
  if (d > 0) { nx /= d; ny /= d; }
  else { // centro dentro do bloco: sai pela face contrária ao movimento
    const vx = b.vx * c + b.vy * s, vy = -b.vx * s + b.vy * c, cand = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let best = cand[0], sc = -Infinity;
    for (const k of cand) { const v = -(vx * k[0] + vy * k[1]) || (k[1] * (t ? 1 : -1) * .001); if (v > sc) { sc = v; best = k; } }
    [nx, ny] = best; px = nx ? nx * GKW : lx; py = ny ? ny * GKH : ly;
  }
  const ox = px + nx * b.r, oy = py + ny * b.r; // novo centro, no referencial do goleiro
  b.x = g.x + ox * c - oy * s; b.y = g.y + ox * s + oy * c;
  return { x: nx * c - ny * s, y: nx * s + ny * c };
}

export function contact(G, a, b) {
  const m = G.mv; if (!m) return;
  if (a.t < 0 || b.t < 0) { G.toques = (G.toques || 0) + 1; /* para o som */ m.ballTouched = true; m.last = (a.t < 0 ? b : a).t; if (m.last !== m.team) m.perdeu = true; } // perdeu: a bola tocou em peça (ou goleiro) do adversário
  else if (a.t !== b.t && !m.ballTouched) m.foul = true;
}

// Um passo de dt segundos. Gol e bola fora não são tratados aqui: viram G.out.
export function physics(G, dt) {
  const B = G.bodies;
  for (const b of B) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const old = Math.hypot(b.vx, b.vy);
    if (old) {
      const ball = b.t < 0;
      let s = Math.max(0, old * Math.exp(-(ball ? 4.2 : 7) * dt) - (ball ? 120 : 250) * dt);
      if (s < 8) s = 0;
      b.vx *= s / old; b.vy *= s / old;
    }
    if (b.t >= 0) { // botões ficam a até MG px fora das linhas (para cobrar lateral e escanteio); a bola pode sair
      if (b.x < b.r - MG) { b.x = b.r - MG; b.vx = Math.abs(b.vx) * .5; }
      if (b.x > W + MG - b.r) { b.x = W + MG - b.r; b.vx = -Math.abs(b.vx) * .5; }
      if (b.y < b.r - MG) { b.y = b.r - MG; b.vy = Math.abs(b.vy) * .5; }
      if (b.y > H + MG - b.r) { b.y = H + MG - b.r; b.vy = -Math.abs(b.vy) * .5; }
    }
    for (const px of [GX0, GX1]) for (const py of [0, H]) { // traves
      const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), rr = b.r + POST;
      if (d < rr && d > 0) {
        const nx = dx / d, ny = dy / d; b.x = px + nx * rr; b.y = py + ny * rr;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; }
      }
    }
    for (let t = 0; t < 2; t++) { // goleiros
      const n = gkColisao(G.gk[t], b, t);
      if (!n) continue;
      const vn = b.vx * n.x + b.vy * n.y;
      if (vn < 0) { b.vx -= 1.5 * vn * n.x; b.vy -= 1.5 * vn * n.y; if (b.t < 0) contact(G, b, { t }); }
    }
  }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 === 0) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ia = 1 / a.m, ib = 1 / b.m, ov = rr - d;
    a.x -= nx * ov * ia / (ia + ib); a.y -= ny * ov * ia / (ia + ib);
    b.x += nx * ov * ib / (ia + ib); b.y += ny * ov * ib / (ia + ib);
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn < 0) {
      const e = (a.t < 0 || b.t < 0) ? .6 : .5, j2 = -(1 + e) * vn / (ia + ib);
      a.vx -= j2 * ia * nx; a.vy -= j2 * ia * ny; b.vx += j2 * ib * nx; b.vy += j2 * ib * ny;
      contact(G, a, b);
    }
  }
  const bl = B[0], sb = Math.hypot(bl.vx, bl.vy);
  if (sb > BOLA_MAX) { bl.vx *= BOLA_MAX / sb; bl.vy *= BOLA_MAX / sb; } // evita a bola atravessar o goleiro fino
  if (bl.y < -bl.r || bl.y > H + bl.r) {
    if (bl.x > GX0 && bl.x < GX1) G.out = { goal: bl.y < 0 ? 0 : 1 };
    else G.out = { end: bl.y < 0 ? 1 : 0 };
  } else if (bl.x < -bl.r || bl.x > W + bl.r) G.out = { side: 1 };
}

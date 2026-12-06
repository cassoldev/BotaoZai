// Bot: joga pelo time `G.bot` (só no anfitrião). Pensa um pouco, escolhe a peça que melhor manda a bola
// para o alvo, erra um pouco no ângulo e na força, pede chute perto do gol e posiciona o goleiro.
import { W, H, VMAX } from './fisica.js';
import { podeJogar, applyFlick, reqShot, cobrar, gkReady, setGk } from './regras.js';

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

// Chamar a cada quadro, antes de simulate. `time` só é passado nos testes (dois bots no mesmo jogo).
export function botJoga(G, dt, rand = Math.random, time = G.bot) {
  const minha = (G.phase === 'aim' || G.phase === 'cobr') && G.turn === time;
  const defendo = G.phase === 'gk' && G.turn !== time; // o adversário pediu chute: o bot posiciona o goleiro
  G.botEsp = G.botEsp || {};
  if (!minha && !defendo) { G.botEsp[time] = null; return; }
  if (G.botEsp[time] == null) G.botEsp[time] = .9 + rand() * .9; // tempo de "pensar"
  if ((G.botEsp[time] -= dt) > 0) return;
  G.botEsp[time] = null;
  if (defendo) { setGk(G, time, G.bodies[0].x); gkReady(G); return; }
  if (G.phase === 'cobr') { cobrar(G); return; }
  jogar(G, time, rand);
}

// Custo de a peça i andar do ponto (x0,y0) a (x1,y1): quem estiver no caminho atrapalha (adversário = falta).
function bloqueio(G, i, x0, y0, x1, y1) {
  const p = G.bodies[i], dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
  let custo = 0;
  G.bodies.forEach((o, j) => {
    if (j === i || j === 0) return;
    const t = limitar(((o.x - x0) * dx + (o.y - y0) * dy) / l2, 0, 1);
    if (Math.hypot(o.x - (x0 + dx * t), o.y - (y0 + dy * t)) < p.r + o.r + 3) custo += o.t === p.t ? 250 : 1500;
  });
  return custo;
}

function jogar(G, time, rand) {
  const bl = G.bodies[0], dir = time ? 1 : -1, golY = time ? H : 0; // o time 1 ataca para baixo (y cresce)
  const perto = time ? bl.y > H * .6 : bl.y < H * .4;
  if (!G.shot && !G.saida && perto && Math.abs(bl.x - W / 2) < 220 && rand() < .85) { reqShot(G); if (G.phase === 'gk') return; }
  const chute = G.shot || perto;
  const alvo = chute ? { x: W / 2 + (rand() - .5) * 90, y: golY }
    : { x: W / 2 + (rand() - .5) * 200, y: limitar(bl.y + dir * 260, 20, H - 20) };
  const L = Math.hypot(alvo.x - bl.x, alvo.y - bl.y) || 1, d = { x: (alvo.x - bl.x) / L, y: (alvo.y - bl.y) / L };
  let melhor = null;
  G.bodies.forEach((p, i) => {
    if (!podeJogar(G, i)) return;
    const P = { x: bl.x - d.x * (p.r + bl.r), y: bl.y - d.y * (p.r + bl.r) }; // onde a peça tem de estar ao tocar
    const dist = Math.hypot(P.x - p.x, P.y - p.y);
    const ux = bl.x - p.x, uy = bl.y - p.y, un = Math.hypot(ux, uy) || 1;
    const erro = Math.acos(limitar((ux * d.x + uy * d.y) / un, -1, 1)); // desvio entre ir à bola e mandar ao alvo
    const custo = dist + 500 * erro + bloqueio(G, i, p.x, p.y, erro < 1.3 && dist > 5 ? P.x : bl.x, erro < 1.3 && dist > 5 ? P.y : bl.y);
    if (!melhor || custo < melhor.custo) melhor = { i, p, P, dist, erro, custo };
  });
  if (!melhor) return;
  const { i, p, P, dist, erro } = melhor;
  // peça mal posicionada para o alvo: só toca na bola na direção dela
  let ax = erro < 1.3 && dist > 5 ? P.x - p.x : bl.x - p.x, ay = erro < 1.3 && dist > 5 ? P.y - p.y : bl.y - p.y;
  const ruido = (rand() - .5) * 2 * (chute ? 2.5 : 4.5) * Math.PI / 180, c = Math.cos(ruido), s = Math.sin(ruido);
  [ax, ay] = [ax * c - ay * s, ax * s + ay * c];
  const n = Math.hypot(ax, ay) || 1;
  const vBola = limitar(L * 3.5 + 300, 500, 3000), vImpacto = vBola / 1.33 * .9;
  const v0 = limitar((vImpacto + 7 * dist + 150) * (1 + (rand() - .5) * .16), 450, VMAX);
  applyFlick(G, i, ax / n * v0, ay / n * v0);
}

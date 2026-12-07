// Regras do jogo (três toques) e estado da partida. Sem DOM.
import { W, H, MG, HALF, DT, TEMPO_JOGADA, VMAX, CIRC, GKW, GKH, formation, physics, gkPos, gkY0, gkColisao } from './fisica.js';

export function novoJogo(looks, mode, me, mata = false) { // mata: sem empate (torneio), decide no gol de ouro
  const G = {
    mode, me, flip: mode === 'guest', looks, bodies: formation(looks), gk: [{ x: W / 2, y: gkY0(0), a: 0 }, { x: W / 2, y: gkY0(1), a: 0 }], saida: false,
    mata, ouro: false, jog: TEMPO_JOGADA, fp: null, turn: 0, cnt: {}, bloq: null, kicker: null, shot: false, score: [0, 0], time: HALF, half: 1, phase: 'aim',
    mv: null, out: null, acc: 0, timer: 0, after: null, timeUp: false, msg: { text: '', n: 0 },
  };
  saida(G, 0);
  say(G, 'Bola rolando!');
  return G;
}
export const say = (G, text) => { G.msg = { text, n: G.msg.n + 1 }; };
export function switchTurn(G, t) { G.turn = t; G.cnt = {}; G.bloq = null; G.kicker = null; G.direto = false; G.livre = false; G.cob = null; }
// Peça que pode ser jogada agora: do time da vez, com menos de 3 toques na posse,
// fora a que acabou de cobrar (a bola tem de passar por outra peça) e, na cobrança, só a escolhida.
export const podeJogar = (G, id) => {
  const b = G.bodies[id];
  return !!b && id > 0 && b.t === G.turn && (G.kicker !== null ? id === G.kicker : (G.cnt[id] || 0) < 3 && id !== G.bloq);
};
// Saída de bola: o time que saca põe duas peças dentro do círculo central; o adversário fica fora dele.
function saida(G, taker) {
  const bl = G.bodies[0], dir = taker ? -1 : 1;
  G.saida = true;
  const meus = G.bodies.filter((b, i) => i && b.t === taker).sort((a, b) => Math.hypot(a.x - bl.x, a.y - bl.y) - Math.hypot(b.x - bl.x, b.y - bl.y));
  meus[0].x = W / 2 - 38; meus[1].x = W / 2 + 38; meus[0].y = meus[1].y = H / 2 + dir * 30;
  for (const b of G.bodies) {
    if (b.t === 1 - taker) {
      const dx = b.x - bl.x, dy = b.y - bl.y, d = Math.hypot(dx, dy), need = CIRC + b.r + 4;
      if (d < need) { const u = d ? [dx / d, dy / d] : [0, -dir]; b.x = bl.x + u[0] * need; b.y = bl.y + u[1] * need; }
    }
  }
  for (let k = 0; k < 3; k++) for (const a of G.bodies) for (const b of G.bodies) { // desfaz sobreposições entre peças
    if (a === b || a === bl || b === bl) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), need = a.r + b.r + 2;
    if (d < need && !meus.includes(b)) { const u = d ? [dx / d, dy / d] : [1, 0]; b.x += u[0] * (need - d); b.y += u[1] * (need - d); }
  }
}
export function resetPositions(G, taker) {
  const F = formation(G.looks);
  G.bodies.forEach((b, i) => Object.assign(b, F[i]));
  for (let t = 0; t < 2; t++) G.gk[t] = { x: W / 2, y: gkY0(t), a: 0 };
  saida(G, taker);
}

// Ponto do campo que a câmera acompanha: a bola; com chute pedido, o goleiro de quem defende.
export const alvoCamera = (G) => (G.phase === 'gk' ? G.gk[1 - G.turn] : G.bodies[0]);
// Time que precisa agir agora (jogar, cobrar ou posicionar o goleiro); null se ninguém.
export const quemAge = (G) => (G.phase === 'aim' || G.phase === 'cobr' ? G.turn : G.phase === 'gk' ? 1 - G.turn : null);
export const canAct = (G) => G && G.phase === 'aim' && (G.mode === 'local' || G.me === G.turn);
export const canCobr = (G) => G && G.phase === 'cobr' && (G.mode === 'local' || G.me === G.turn);
export const canGk = (G) => G && G.phase === 'gk' && (G.mode === 'local' || G.me === 1 - G.turn);

/* pedir chute: o defensor posiciona o goleiro, depois o atacante chuta */
export function reqShot(G) {
  if (G.saida) { say(G, 'A bola precisa sair do círculo antes do chute'); return; }
  if (G.phase === 'aim' && !G.shot) { G.phase = 'gk'; say(G, 'Chute pedido: defensor, posicione o goleiro'); } }
// Goleiro: posição (x, y) e inclinação, sempre dentro da pequena área.
export function setGk(G, t, x, y) { const g = G.gk[t], p = gkPos(t, x, y === undefined ? g.y : y, g.a); g.x = p.x; g.y = p.y; }
// Ângulo livre (radianos). O bloco é simétrico, então vale de -90° a 90°.
export function gkAngulo(G, t, a) {
  const g = G.gk[t];
  while (a > Math.PI / 2) a -= Math.PI;
  while (a < -Math.PI / 2) a += Math.PI;
  g.a = a; const p = gkPos(t, g.x, g.y, a); g.x = p.x; g.y = p.y;
}
export function gkRot(G, t, d) {
  const g = G.gk[t]; g.a = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, g.a + d * Math.PI / 12));
  const p = gkPos(t, g.x, g.y, g.a); g.x = p.x; g.y = p.y;
}
export function gkReady(G) { if (G.phase === 'gk') { G.phase = 'aim'; G.shot = true; say(G, 'Goleiro posicionado. Chute!'); } }

export function applyFlick(G, id, vx, vy) {
  G.antes = G.bodies.map((o) => ({ x: o.x, y: o.y })); // para desfazer a jogada se for falta
  const b = G.bodies[id]; b.vx = vx; b.vy = vy;
  if (G.kicker === id) { G.bloq = G.direto ? null : id; G.kicker = null; } // tiro livre direto: não precisa de outra peça else if (id !== G.bloq) G.bloq = null;
  G.mv = { team: b.t, id, ballTouched: false, last: -1, foul: false, t: 0 };
  G.phase = 'moving'; G.acc = 0;
}
// Comandos do convidado (time 1); o anfitrião valida tudo.
export function hostCmd(G, m) {
  if (m.t === 'f') {
    const b = G.bodies[m.id];
    if (G.phase !== 'aim' || G.turn !== 1 || !podeJogar(G, m.id)) return;
    let vx = +m.vx || 0, vy = +m.vy || 0; const s = Math.hypot(vx, vy);
    if (s > VMAX) { vx *= VMAX / s; vy *= VMAX / s; }
    applyFlick(G, m.id, vx, vy);
  } else if (m.t === 'shot' && G.turn === 1) reqShot(G);
  else if (m.t === 'gk' && G.phase === 'gk' && G.turn === 0) setGk(G, 1, +m.x || W / 2, +m.y || undefined);
  else if (m.t === 'gka' && G.phase === 'gk' && G.turn === 0 && Number.isFinite(+m.a)) gkAngulo(G, 1, +m.a);
  else if (m.t === 'gkr' && G.phase === 'gk' && G.turn === 0) gkRot(G, 1, m.d > 0 ? 1 : -1);
  else if (m.t === 'cobrar' && G.turn === 1) escolherCobrador(G, m.id === undefined ? undefined : +m.id);
  else if (m.t === 'cpos' && G.turn === 1) posicionarCobrador(G, +m.ang);
  else if (m.t === 'cok' && G.turn === 1) confirmarCobranca(G);
  else if (m.t === 'ready' && G.phase === 'gk' && G.turn === 0) gkReady(G);
}

// Goleiros tirados da mesa na cobrança voltam, e quem estiver em cima deles é empurrado para fora.
function devolverGks(G) {
  for (let t = 0; t < 2; t++) {
    const g = G.gk[t]; if (!g.fora) continue;
    g.fora = false;
    for (const b of G.bodies) gkColisao(g, b, t);
  }
}
function goal(G, t) {
  devolverGks(G);
  G.out = null; G.score[t]++; G.phase = 'goal'; G.mv = null; G.shot = false;
  G.bodies.forEach((b) => { b.vx = b.vy = 0; });
  say(G, 'Gol do ' + G.looks[t].name + '!');
  if (G.ouro) { G.phase = 'end'; return; } // gol de ouro: acabou
  G.timer = 2;
  G.after = () => { resetPositions(G, 1 - t); switchTurn(G, 1 - t); G.phase = 'aim'; if (G.timeUp) endHalf(G); };
}
function handleOut(G) { // bola fora: lateral, escanteio ou tiro de meta
  devolverGks(G);
  const o = G.out, m = G.mv, bl = G.bodies[0], lt = m.last >= 0 ? m.last : m.team;
  G.out = null; G.mv = null; G.shot = false;
  G.bodies.forEach((b) => { b.vx = b.vy = 0; });
  let taker = 1 - lt;
  const pre = o.anulado ? 'Sem chute pedido, o gol não vale. ' : '';
  if (o.side) { say(G, pre + 'Lateral do ' + G.looks[taker].name); bl.x = bl.x < 0 ? 14 : W - 14; bl.y = Math.max(40, Math.min(H - 40, bl.y)); }
  else if (lt === o.end) { say(G, pre + 'Escanteio do ' + G.looks[taker].name); bl.x = bl.x < W / 2 ? 14 : W - 14; bl.y = o.end ? 14 : H - 14; }
  else { taker = o.end; G.gk[taker].fora = true; /* sai da frente de quem cobra */ say(G, pre + 'Tiro de meta do ' + G.looks[taker].name); bl.x = W / 2; bl.y = o.end ? 70 : H - 70; }
  for (const b of G.bodies) { // afasta botões que ficaram em cima da bola
    if (b === bl) continue;
    const dx = b.x - bl.x, dy = b.y - bl.y, d = Math.hypot(dx, dy), need = b.r + bl.r + 6;
    if (d < need) { const u = d ? [dx / d, dy / d] : [0, 1]; b.x += u[0] * (need - d); b.y += u[1] * (need - d); }
  }
  G.phase = 'cobr'; switchTurn(G, taker); // quem cobra escolhe a peça que vai bater
  if (G.timeUp) endHalf(G);
}
// Cobrança em dois passos: escolher a peça (e a posição em volta da bola) e confirmar. Até confirmar, dá para
// trocar de peça e girar; cada ajuste parte das posições de antes da escolha, sem empurrar peças aos poucos.
export function escolherCobrador(G, id, ang) {
  if (G.phase !== 'cobr') return;
  const bl = G.bodies[0];
  if (id === undefined) {
    let d = Infinity;
    G.bodies.forEach((b, i) => { const x = Math.hypot(b.x - bl.x, b.y - bl.y); if (i && b.t === G.turn && x < d) { d = x; id = i; } });
  }
  const b = G.bodies[id];
  if (!b || id === 0 || b.t !== G.turn) return;
  if (!G.cob) G.cob = { pos: G.bodies.map((o) => ({ x: o.x, y: o.y })), fora: G.gk.map((g) => !!g.fora) };
  G.cob.id = id;
  if (ang === undefined) { // posição inicial: do lado de fora da bola; no tiro livre, atrás dela, olhando para o gol atacado
    let ux = W / 2 - bl.x, uy = H / 2 - bl.y;
    if (G.livre) { ux = 0; uy = G.turn === 0 ? -1 : 1; }
    ang = Math.atan2(-uy, -ux);
  }
  posicionarCobrador(G, ang);
}
export function posicionarCobrador(G, ang) {
  if (G.phase !== 'cobr' || !G.cob || !Number.isFinite(ang)) return;
  const bl = G.bodies[0], b = G.bodies[G.cob.id];
  G.bodies.forEach((o, i) => { o.x = G.cob.pos[i].x; o.y = G.cob.pos[i].y; o.vx = o.vy = 0; });
  G.gk.forEach((g, t) => { g.fora = G.cob.fora[t]; });
  const d = b.r + bl.r + 4;
  b.x = Math.max(b.r - MG, Math.min(W + MG - b.r, bl.x + Math.cos(ang) * d));
  b.y = Math.max(b.r - MG, Math.min(H + MG - b.r, bl.y + Math.sin(ang) * d));
  for (const o of G.bodies) { // afasta quem ficou em cima da peça posta
    if (o === b || o === bl) continue;
    const dx = o.x - b.x, dy = o.y - b.y, dd = Math.hypot(dx, dy), need = o.r + b.r + 2;
    if (dd < need) { const u = dd ? [dx / dd, dy / dd] : [0, 1]; o.x += u[0] * (need - dd); o.y += u[1] * (need - dd); }
  }
  for (let t = 0; t < 2; t++) { // goleiro que ficou embaixo da peça posta sai da mesa até o fim da cobrança
    const g = G.gk[t]; if (g.fora) continue;
    const lx = (b.x - g.x) * Math.cos(g.a) + (b.y - g.y) * Math.sin(g.a), ly = -(b.x - g.x) * Math.sin(g.a) + (b.y - g.y) * Math.cos(g.a);
    if (Math.abs(lx) < GKW + b.r + 4 && Math.abs(ly) < GKH + b.r + 4) g.fora = true;
  }
}
export function confirmarCobranca(G) {
  if (G.phase !== 'cobr' || !G.cob) return;
  G.phase = 'aim'; G.kicker = G.cob.id; G.cob = null; // a peça escolhida é a que cobra
}
// Escolhe e confirma de uma vez (bot e tempo estourado).
export function cobrar(G, id) { escolherCobrador(G, id); confirmarCobranca(G); }
function resolveMove(G) {
  devolverGks(G);
  const m = G.mv, shot = G.shot; G.mv = null; G.shot = false; G.phase = 'aim';
  if (m.foul) { // falta: tudo volta onde estava e o adversário cobra tiro livre
    const f = 1 - m.team;
    G.bodies.forEach((o, i) => { o.x = G.antes[i].x; o.y = G.antes[i].y; o.vx = o.vy = 0; });
    switchTurn(G, f); G.phase = 'cobr'; G.livre = true;
    G.direto = f === 0 ? G.bodies[0].y < H / 2 : G.bodies[0].y > H / 2; // bola no campo de ataque de quem cobra
    say(G, 'Falta do ' + G.looks[m.team].name + '! Tiro livre ' + (G.direto ? 'direto' : 'indireto') + ' do ' + G.looks[f].name);
  }
  else if (shot) switchTurn(G, 1 - m.team); // o chute encerra a jogada
  else if (m.last === m.team && !m.perdeu) { // a posse continua, com qualquer peça que ainda possa jogar (se a bola tocou no adversário, já era)
    G.cnt = { [m.id]: (G.cnt[m.id] || 0) + 1 }; // só contam os toques seguidos da mesma peça: outra peça tocar zera a anterior
    if (!G.bodies.some((b, i) => podeJogar(G, i))) switchTurn(G, 1 - m.team);
  } else switchTurn(G, 1 - m.team);
  if (G.timeUp) endHalf(G);
}
function endHalf(G) {
  G.timeUp = false; G.phase = 'pause';
  if (G.half === 1) {
    say(G, 'Intervalo'); G.timer = 3;
    G.after = () => { G.half = 2; G.time = HALF; resetPositions(G, 1); switchTurn(G, 1); G.phase = 'aim'; };
  } else if (G.mata && G.score[0] === G.score[1]) { G.ouro = true; G.phase = 'aim'; say(G, 'Empate! Gol de ouro: quem marcar vence'); }
  else G.phase = 'end';
}

// Avança a partida dt segundos (só local e anfitrião).
// Segundos que cada fase espera pelo jogador: na vez, 20 s; para escolher a peça da cobrança ou posicionar o goleiro, 30 s.
const limiteDaFase = (p) => (p === 'aim' ? TEMPO_JOGADA : p === 'cobr' || p === 'gk' ? TEMPO_JOGADA + 10 : 0);
// Tempo estourado: na jogada a vez é revertida ao adversário (reversão); cobrança e goleiro se resolvem sozinhos.
function estourou(G) {
  if (G.phase === 'gk') { say(G, 'Tempo esgotado: goleiro fica onde está'); gkReady(G); }
  else if (G.phase === 'cobr') { say(G, 'Tempo esgotado: cobrança feita como está'); if (G.cob) confirmarCobranca(G); else cobrar(G); }
  else {
    G.drag = null; G.shot = false;
    say(G, 'Tempo esgotado! Reversão: vez do ' + G.looks[1 - G.turn].name);
    switchTurn(G, 1 - G.turn);
  }
  G.jog = limiteDaFase(G.phase);
}
export function simulate(G, dt) {
  if (G.fp !== G.phase) { G.fp = G.phase; G.jog = limiteDaFase(G.phase); } // fase nova: o relógio da jogada recomeça
  if (limiteDaFase(G.phase) && (G.jog -= dt) <= 0) estourou(G);
  if (G.phase === 'aim' || G.phase === 'moving') {
    G.time = Math.max(0, G.time - dt);
    if (G.time === 0 && !G.ouro) G.timeUp = true;
  }
  if (G.phase === 'moving') {
    G.acc += dt; G.mv.t += dt;
    for (; G.acc >= DT && G.phase === 'moving' && !G.out; G.acc -= DT) physics(G, DT);
    const bl = G.bodies[0];
    if (G.saida && Math.hypot(bl.x - W / 2, bl.y - H / 2) > CIRC + bl.r) G.saida = false;
    if (G.out && G.mv.foul) { G.out = null; G.bodies.forEach((b) => { b.vx = b.vy = 0; }); resolveMove(G); } // falta anula gol e bola fora
    else if (G.out) {
      if (G.out.goal === undefined) handleOut(G);
      else if (G.shot) goal(G, G.out.goal); // gol só vale com chute pedido e goleiro posicionado
      else { G.out = { end: G.out.goal ? 0 : 1, anulado: true }; handleOut(G); }
    }
    else if (G.phase === 'moving' && (G.bodies.every((b) => !b.vx && !b.vy) || G.mv.t > 10)) {
      G.bodies.forEach((b) => { b.vx = b.vy = 0; }); resolveMove(G);
    }
  } else if (G.phase === 'aim' && G.timeUp) endHalf(G);
  if ((G.phase === 'goal' || G.phase === 'pause') && (G.timer -= dt) <= 0) { const f = G.after; G.after = null; if (f) f(); }
}

/* rede: o anfitrião manda fotos do estado; o convidado só as aplica */
export const snapshot = (G) => ({
  t: 's', b: G.bodies.map((b) => [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10]),
  gk: G.gk.map((g) => [g.x, g.y, g.a, g.fora ? 1 : 0]), sd: G.saida, tq: G.toques || 0, o: G.ouro, cb: G.cob ? G.cob.id : null, jg: Math.round(G.jog * 10) / 10, sh: G.shot, ct: G.cnt, bq: G.bloq, kk: G.kicker, turn: G.turn, sc: G.score,
  tm: Math.round(G.time * 10) / 10, h: G.half, p: G.phase, m: G.msg,
});
export function applySnap(G, m) {
  G.tgt = m.b; G.gtgt = m.gk; G.saida = m.sd; G.toques = m.tq; G.ouro = m.o; G.cob = m.cb === null ? null : { id: m.cb }; G.jog = m.jg; G.shot = m.sh; G.cnt = m.ct; G.bloq = m.bq; G.kicker = m.kk; G.turn = m.turn;
  G.score = m.sc; G.time = m.tm; G.half = m.h; G.phase = m.p; G.msg = m.m;
  if (!G.got) { G.got = 1; G.bodies.forEach((b, i) => { b.x = m.b[i][0]; b.y = m.b[i][1]; }); m.gk.forEach((g, i) => { G.gk[i] = { x: g[0], y: g[1], a: g[2], fora: !!g[3] }; }); }
}

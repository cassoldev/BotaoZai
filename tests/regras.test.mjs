import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W, H, FORMS, formation } from '../js/fisica.js';
import { clean, fixColors, RIVAL, DEF } from '../js/times.js';
import { vista, aoCampo, paraVista } from '../js/desenho.js';
import { CW, CH, OX, OY } from '../js/fisica.js';
import { CIRC, gkPos, GKW, zonaGk, gkColisao, contact } from '../js/fisica.js';
import { quemAge, escolherCobrador, posicionarCobrador, confirmarCobranca, alvoCamera, gkAngulo, gkRot, cobrar, podeJogar, novoJogo, simulate, applyFlick, reqShot, setGk, gkReady, hostCmd, snapshot, applySnap } from '../js/regras.js';

const novo = () => { const G = novoJogo(fixColors([clean(), RIVAL]), 'local', 0); G.saida = false; return G; }; // jogo sem a trava da saída de bola
const rodar = (G) => { let n = 0; while (G.phase === 'moving' && n++ < 3000) simulate(G, 1 / 60); };
// põe o botão 9 (time 0) em (x,y), a bola em (bx,by) e dá a tacada
function jogada(G, [x, y], [bx, by], vx, vy, id = 9) {
  Object.assign(G.bodies[id], { x, y }); Object.assign(G.bodies[0], { x: bx, y: by });
  applyFlick(G, id, vx, vy); rodar(G);
}

test('toda formação tem 10 botões por time, sem sobreposição', () => {
  for (const f of Object.keys(FORMS)) {
    const B = formation([{ form: f }, { form: f }]);
    for (const t of [0, 1]) assert.equal(B.filter((b) => b.t === t).length, 10, f);
    for (let i = 1; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      assert.ok(Math.hypot(B[i].x - B[j].x, B[i].y - B[j].y) >= 40, `${f}: ${i} e ${j}`);
    }
  }
});

test('clean recusa dados inválidos vindos da rede', () => {
  const l = clean({ name: 'x'.repeat(40), c1: 'vermelho', pat: 'xx', form: '__proto__', rim: 'z' });
  assert.equal(l.name.length, 14);
  assert.equal(l.c1, DEF.c1);
  assert.equal(l.pat, DEF.pat);
  assert.equal(l.form, DEF.form);
});

test('tocar na bola mantém a posse e conta o toque da peça; outra peça pode continuar', () => {
  const G = novo();
  jogada(G, [300, 500], [340, 500], 500, 0); // toca de lado, longe dos adversários
  assert.equal(G.turn, 0); assert.equal(G.cnt[9], 1);
  assert.ok(podeJogar(G, 9) && podeJogar(G, 3), 'a mesma peça e outras seguem livres');
});

test('cada peça dá no máximo 3 toques na posse; as outras seguem livres', () => {
  const G = novo();
  G.cnt = { 9: 3 };
  assert.ok(!podeJogar(G, 9)); assert.ok(podeJogar(G, 10)); assert.ok(!podeJogar(G, 15), 'peça do adversário');
  hostCmd(Object.assign(G, { mode: 'host', turn: 1 }), { t: 'f', id: 12, vx: 0, vy: 900 });
  assert.equal(G.phase, 'moving');
});

test('não tocar na bola passa a vez', () => {
  const G = novo();
  applyFlick(G, 9, -300, 0); rodar(G);
  assert.equal(G.turn, 1); assert.deepEqual(G.cnt, {});
});

function falta(bolaY) { // peça 9 (time 0) bate na 11 (time 1) antes de tocar na bola
  const G = novo();
  Object.assign(G.bodies[9], { x: 350, y: 300 }); Object.assign(G.bodies[11], { x: 350, y: 250 });
  Object.assign(G.bodies[0], { x: 600, y: bolaY });
  const antes = G.bodies.map((b) => [b.x, b.y]);
  applyFlick(G, 9, 0, -800); rodar(G);
  return { G, antes };
}
test('falta: bater no botão adversário antes da bola desfaz a jogada e dá tiro livre ao adversário', () => {
  const { G, antes } = falta(600);
  assert.match(G.msg.text, /Falta/); assert.equal(G.turn, 1); assert.equal(G.phase, 'cobr');
  G.bodies.forEach((b, i) => { assert.deepEqual([b.x, b.y], antes[i], 'peça ' + i + ' voltou'); assert.equal(b.vx + b.vy, 0); });
});
test('falta: tiro livre direto no campo de ataque de quem cobra, indireto no outro', () => {
  const dir = falta(600).G; // time 1 ataca para baixo: bola em y > 500 = ataque dele
  assert.ok(dir.direto); assert.match(dir.msg.text, /direto/);
  cobrar(dir); const k = dir.kicker; applyFlick(dir, k, 0, 5); assert.equal(dir.bloq, null, 'direto: sem peça obrigatória');
  const ind = falta(400).G;
  assert.ok(!ind.direto); assert.match(ind.msg.text, /indireto/);
  cobrar(ind); const k2 = ind.kicker; applyFlick(ind, k2, 0, 5); assert.equal(ind.bloq, k2, 'indireto: outra peça deve tocar');
});
test('tiro livre: a peça fica atrás da bola, do lado oposto ao gol que o time ataca', () => {
  const { G } = falta(600); // cobra o time 1, que ataca para baixo (y cresce)
  const bl = G.bodies[0]; cobrar(G, 15);
  assert.ok(G.bodies[15].y < bl.y && Math.abs(G.bodies[15].x - bl.x) < 1, 'acima da bola');
});
test('falta anula o gol da mesma jogada', () => {
  const G = novo(); G.gk[1].x = 290;
  Object.assign(G.bodies[9], { x: 350, y: 300 }); Object.assign(G.bodies[11], { x: 350, y: 270 }); Object.assign(G.bodies[0], { x: 350, y: 200 });
  reqShot(G); setGk(G, 1, 290); gkReady(G);
  applyFlick(G, 9, 0, -2300); rodar(G);
  assert.deepEqual(G.score, [0, 0]); assert.match(G.msg.text, /Falta/);
});

test('pedir chute: defensor posiciona o goleiro e o chute entra', () => {
  const G = novo();
  Object.assign(G.bodies[9], { x: 350, y: 250 }); Object.assign(G.bodies[0], { x: 350, y: 200 });
  reqShot(G); assert.equal(G.phase, 'gk');
  setGk(G, 1, 100); gkReady(G); assert.equal(G.phase, 'aim'); assert.ok(G.shot);
  applyFlick(G, 9, 0, -1500); rodar(G);
  assert.deepEqual(G.score, [1, 0]); assert.equal(G.phase, 'goal');
});

test('gol sem pedir chute não vale: vira tiro de meta', () => {
  const G = novo(); G.gk[1].x = 290; // goleiro fora da linha do chute
  jogada(G, [350, 250], [350, 200], 0, -1500);
  assert.deepEqual(G.score, [0, 0]);
  assert.match(G.msg.text, /não vale/); assert.match(G.msg.text, /Tiro de meta/);
  assert.equal(G.turn, 1);
});

test('goleiro bem posicionado defende', () => {
  const G = novo();
  Object.assign(G.bodies[9], { x: 350, y: 250 }); Object.assign(G.bodies[0], { x: 350, y: 200 });
  reqShot(G); setGk(G, 1, W / 2); gkReady(G);
  applyFlick(G, 9, 0, -1500); rodar(G);
  assert.deepEqual(G.score, [0, 0]);
});

test('bola fora: lateral, escanteio e tiro de meta', () => {
  let G = novo(); // lateral: o time 0 toca por último, a bola sai pela esquerda
  jogada(G, [60, 500], [30, 500], -300, 0);
  assert.match(G.msg.text, /Lateral/); assert.equal(G.turn, 1);
  G = novo(); // fundo, fora do gol, tocada pelo atacante: tiro de meta de quem defende
  jogada(G, [100, 100], [100, 50], 0, -1500);
  assert.match(G.msg.text, /Tiro de meta/); assert.equal(G.turn, 1);
  assert.deepEqual([G.bodies[0].x, G.bodies[0].y], [W / 2, 70]);
  G = novo(); // fundo, tocada pelo defensor: escanteio do atacante
  jogada(G, [100, H - 100], [100, H - 50], 0, 1500);
  assert.match(G.msg.text, /Escanteio/); assert.equal(G.turn, 1);
});

test('o convidado só joga com o time 1 e na vez dele', () => {
  const G = novoJogo(fixColors([clean(), RIVAL]), 'host', 0);
  hostCmd(G, { t: 'f', id: 12, vx: 0, vy: 900 }); // não é a vez do time 1
  assert.equal(G.phase, 'aim');
  G.turn = 1;
  hostCmd(G, { t: 'f', id: 3, vx: 0, vy: 900 }); // botão do time 0
  assert.equal(G.phase, 'aim');
  hostCmd(G, { t: 'f', id: 12, vx: 0, vy: 99999 }); // velocidade limitada
  assert.equal(G.phase, 'moving');
  assert.ok(Math.hypot(G.bodies[12].vx, G.bodies[12].vy) <= 2300.001);
});

test('o tempo acaba: intervalo e fim de jogo', () => {
  const G = novo();
  G.time = 0.05; simulate(G, 0.1);
  assert.equal(G.phase, 'pause');
  simulate(G, 3.1); assert.equal(G.half, 2); assert.equal(G.phase, 'aim');
  G.time = 0.05; simulate(G, 0.1);
  assert.equal(G.phase, 'end');
});

test('snapshot cobre todos os corpos e goleiros', () => {
  const s = snapshot(novo());
  assert.equal(s.b.length, 21); assert.equal(s.gk.length, 2);
});

test('vista: o ponto do campo volta igual depois de girar e desgirar (retrato, deitada, convidado)', () => {
  for (const [land, flip] of [[false, false], [true, false], [false, true], [true, true]]) {
    const G = { land, flip }, v = vista(G);
    for (const [x, y] of [[0, 0], [350, 500], [700, 1000], [120, 880]]) {
      const { x: vx, y: vy } = paraVista(G, x, y);
      const p = aoCampo(G, vx, vy);
      assert.ok(Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6, `${land} ${flip} ${x},${y}`);
      assert.ok(vx >= -1 && vx <= v.w + 1 && vy >= -1 && vy <= v.h + 1, 'dentro da vista');
    }
  }
});

test('lateral e escanteio: quem cobra escolhe a peça, que vai para trás da bola', () => {
  const G = novo();
  jogada(G, [60, 500], [30, 500], -300, 0); // bola sai pela esquerda
  assert.equal(G.phase, 'cobr'); assert.equal(G.turn, 1);
  const bl = G.bodies[0], peca = 15;
  cobrar(G, 3); assert.equal(G.phase, 'cobr', 'peça do time errado é ignorada');
  cobrar(G, peca);
  assert.equal(G.phase, 'aim'); assert.equal(G.kicker, peca);
  assert.ok(!podeJogar(G, 16), 'só a peça escolhida cobra');
  const b = G.bodies[peca];
  assert.ok(b.x < bl.x, 'atrás da bola, do lado de fora'); // bola na lateral esquerda: a peça fica fora da linha
  assert.ok(Math.hypot(b.x - bl.x, b.y - bl.y) < b.r + bl.r + 6);
  G.bodies[9].y = 300; // tira do caminho a peça que tocou antes
  applyFlick(G, peca, (bl.x - b.x) * 20, (bl.y - b.y) * 20); rodar(G);
  assert.ok(G.bodies[0].x > 40, 'a bola entrou no campo');
  assert.equal(G.turn, 1, 'a posse continua com o time que cobrou');
  assert.ok(!podeJogar(G, peca), 'quem cobrou não toca de novo');
  assert.ok(podeJogar(G, 16), 'outra peça deve tocar');
});
test('cobrar sem escolher usa a peça mais próxima da bola', () => {
  const G = novo();
  jogada(G, [100, 100], [100, 50], 0, -1500); // tiro de meta do time 1
  assert.equal(G.phase, 'cobr');
  cobrar(G);
  assert.equal(G.phase, 'aim'); assert.ok(G.bodies[G.kicker].t === 1);
});

test('chute na força máxima não atravessa o goleiro', () => {
  const G = novo();
  Object.assign(G.bodies[9], { x: 350, y: 300 }); Object.assign(G.bodies[0], { x: 350, y: 240 });
  reqShot(G); setGk(G, 1, W / 2); gkReady(G);
  applyFlick(G, 9, 0, -2300); rodar(G);
  assert.deepEqual(G.score, [0, 0]);
});

test('saída de bola: adversário fora do círculo, 2 peças de quem saca dentro, em todas as formações', () => {
  for (const form of Object.keys(FORMS)) {
    const G = novoJogo([{ ...clean(), form }, { ...RIVAL, form }], 'local', 0);
    const bl = G.bodies[0], d = (b) => Math.hypot(b.x - bl.x, b.y - bl.y);
    for (const b of G.bodies.filter((b) => b.t === 1)) assert.ok(d(b) >= CIRC + b.r, form + ': adversário dentro do círculo');
    assert.equal(G.bodies.filter((b) => b.t === 0 && d(b) < CIRC).length, 2, form);
    for (let i = 1; i < G.bodies.length; i++) for (let j = i + 1; j < G.bodies.length; j++) {
      assert.ok(Math.hypot(G.bodies[i].x - G.bodies[j].x, G.bodies[i].y - G.bodies[j].y) >= G.bodies[i].r + G.bodies[j].r, form + ' sobrepostos');
    }
  }
});

test('depois do gol a saída é de quem sofreu, e só vale pedir chute com a bola fora do círculo', () => {
  const G = novoJogo(fixColors([clean(), RIVAL]), 'local', 0);
  reqShot(G); assert.equal(G.phase, 'aim', 'trava na saída');
  assert.ok(G.saida);
  const a = G.bodies.filter((b) => b.t === 0).sort((p, q) => Math.hypot(p.x - 350, p.y - 500) - Math.hypot(q.x - 350, q.y - 500))[0];
  const ia = G.bodies.indexOf(a); // a peça de quem saca mais perto da bola chuta na direção dela
  applyFlick(G, ia, (350 - a.x) * 20, (500 - a.y) * 20); rodar(G);
  assert.ok(!G.saida, 'a bola saiu do círculo');
  reqShot(G); assert.equal(G.phase, 'gk');
});

test('goleiro: fica dentro da pequena área, inclina e rebate pela face inclinada', () => {
  const G = novo();
  setGk(G, 1, 9999, 9999); // tentativa de levar para fora da área
  const g = G.gk[1];
  assert.ok(g.x <= 350 + 120 && g.y <= 60 && g.y >= 0);
  gkRot(G, 1, 3); assert.ok(Math.abs(g.a - Math.PI / 4) < 1e-9);
  const p = gkPos(1, 0, 0, g.a); assert.ok(p.x >= 230 && p.y >= 0);
  // bola vinda de baixo contra goleiro inclinado a 45°: desvia para o lado, não atravessa
  g.x = 350; g.y = 30; Object.assign(G.bodies[0], { x: 350, y: 120, vx: 0, vy: -1500 });
  G.phase = 'moving'; G.mv = { team: 0, id: 1, ballTouched: false, last: -1, foul: false, t: 0 };
  for (let i = 0; i < 240 && G.phase === 'moving'; i++) simulate(G, 1 / 120);
  assert.ok(Math.abs(G.bodies[0].x - 350) > 5 && G.bodies[0].y > 0, 'desviou e não entrou');
  assert.deepEqual(G.score, [0, 0]);
});

test('torneio: empate no fim vai para o gol de ouro e o primeiro gol acaba o jogo', () => {
  const G = novoJogo(fixColors([clean(), RIVAL]), 'local', 0, true);
  G.saida = false; G.half = 2; G.time = 0.05; simulate(G, 0.1);
  assert.ok(G.ouro); assert.equal(G.phase, 'aim'); assert.match(G.msg.text, /Gol de ouro/);
  simulate(G, 5); assert.equal(G.phase, 'aim', 'o tempo não volta a acabar na prorrogação');
  G.gk[1].x = 290; reqShot(G); setGk(G, 1, 290); gkReady(G);
  Object.assign(G.bodies[9], { x: 350, y: 250 }); Object.assign(G.bodies[0], { x: 350, y: 200 });
  applyFlick(G, 9, 0, -1500); rodar(G);
  assert.deepEqual(G.score, [1, 0]); assert.equal(G.phase, 'end');
});
test('partida avulsa empatada continua terminando em empate', () => {
  const G = novo(); G.half = 2; G.time = 0.05; simulate(G, 0.1);
  assert.equal(G.phase, 'end'); assert.ok(!G.ouro);
});

test('goleiro: ângulo livre pela alça, normalizado e dentro da área', () => {
  const G = novo(), g = G.gk[1];
  gkAngulo(G, 1, 33 * Math.PI / 180); assert.ok(Math.abs(g.a - 33 * Math.PI / 180) < 1e-9);
  gkAngulo(G, 1, 120 * Math.PI / 180); assert.ok(Math.abs(g.a + 60 * Math.PI / 180) < 1e-9, '120° equivale a -60°');
  gkAngulo(G, 1, -Math.PI / 4); assert.ok(g.y >= 0 && g.y <= 60 && g.x >= 230 && g.x <= 470);
  const z = (dx, dy) => zonaGk({ x: 0, y: 0, a: 0 }, dx, dy);
  assert.equal(z(0, 0).modo, 'mov', 'meio arrasta'); assert.equal(z(GKW * .3, 0).modo, 'mov');
  assert.deepEqual(z(GKW * .9, 2), { modo: 'rot', lado: 1 }, 'ponta direita gira');
  assert.deepEqual(z(-GKW * .9, 0), { modo: 'rot', lado: -1 }, 'ponta esquerda gira');
  assert.equal(z(0, 100), null, 'longe do goleiro');
  assert.deepEqual(zonaGk({ x: 0, y: 0, a: Math.PI / 2 }, 0, GKW * .9), { modo: 'rot', lado: 1 }, 'goleiro de pé: a ponta é para baixo');
  const host = novoJogo(fixColors([clean(), RIVAL]), 'host', 0); host.saida = false; host.phase = 'gk'; host.turn = 0;
  hostCmd(host, { t: 'gka', a: Math.PI / 4 }); assert.ok(Math.abs(host.gk[1].a - Math.PI / 4) < 1e-9, 'convidado gira o goleiro dele');
  hostCmd(host, { t: 'gka', a: 'x' }); assert.ok(Math.abs(host.gk[1].a - Math.PI / 4) < 1e-9, 'ângulo inválido é ignorado');
});

test('3 toques seguidos de uma peça: se outra peça toca, a anterior volta a poder jogar', () => {
  const G = novo();
  G.cnt = { 9: 3 };
  assert.ok(!podeJogar(G, 9));
  jogada(G, [300, 500], [340, 500], 500, 0, 10); // a peça 10 toca na bola
  assert.equal(G.turn, 0, 'a posse continua');
  assert.deepEqual(G.cnt, { 10: 1 });
  assert.ok(podeJogar(G, 9), 'a peça 9 zerou');
  assert.ok(podeJogar(G, 10));
});
test('a mesma peça tocando 3 vezes seguidas fica travada até outra tocar', () => {
  const G = novo();
  G.cnt = { 10: 2 };
  jogada(G, [300, 500], [340, 500], 500, 0, 10);
  assert.equal(G.cnt[10], 3); assert.ok(!podeJogar(G, 10)); assert.ok(podeJogar(G, 9));
});

test('batida peça x bola: a bola sai na linha dos centros e a energia nunca aumenta', async () => {
  const { physics } = await import('../js/fisica.js');
  for (const h of [0, 4, 8, 12, 16, 20]) {
    const G = {
      gk: [{ x: 350, y: 900, a: 0 }, { x: 350, y: 100, a: 0 }], mv: { team: 0, id: 1, ballTouched: false, last: -1, foul: false, t: 0 }, out: null,
      bodies: [{ x: 420, y: 500 + h, vx: 0, vy: 0, r: 7, m: 1, t: -1 }, { x: 350, y: 500, vx: 1500, vy: 0, r: 15, m: 5, t: 0 }],
    };
    const e0 = .5 * 5 * 1500 ** 2;
    for (let i = 0; i < 4000; i++) {
      physics(G, 1 / 2400); const [b, p] = G.bodies;
      if (Math.hypot(b.x - p.x, b.y - p.y) > 25 && b.vx > 0) break;
    }
    const [b, p] = G.bodies, ang = Math.atan2(b.vy, b.vx) * 180 / Math.PI, teo = Math.asin(h / 22) * 180 / Math.PI;
    assert.ok(Math.abs(ang - teo) < 1.5, `offset ${h}: bola a ${ang.toFixed(1)}°, teórico ${teo.toFixed(1)}°`);
    assert.ok(.5 * 5 * (p.vx ** 2 + p.vy ** 2) + .5 * (b.vx ** 2 + b.vy ** 2) < e0, 'energia não aumenta');
  }
});

test('terceira cor é opcional e validada', () => {
  assert.equal(clean({}).c3, null);
  assert.equal(clean({ c3: '#112233' }).c3, '#112233');
  assert.equal(clean({ c3: 'azul' }).c3, null);
  assert.equal(fixColors([clean({ c3: '#112233' }), clean({ c3: '#445566' })])[0].c3, '#112233', 'a troca de cores iguais não mexe na borda');
});

test('tiro de meta: o goleiro de quem cobra sai da frente e volta depois, sem ninguém em cima dele', () => {
  const G = novo(); // bola sai pelo fundo de cima tocada pelo time 0: tiro de meta do time 1
  G.gk[1].x = 350; G.gk[1].y = 14;
  jogada(G, [100, 100], [100, 50], 0, -1500);
  assert.match(G.msg.text, /Tiro de meta/); assert.equal(G.phase, 'cobr');
  assert.ok(G.gk[1].fora, 'goleiro de quem cobra fora da mesa'); assert.ok(!G.gk[0].fora);
  const ia = G.bodies.findIndex((b, i) => i && b.t === 1 && Math.hypot(b.x - 350, b.y - 70) < 60);
  cobrar(G, ia >= 0 ? ia : 15);
  const peca = G.bodies[G.kicker], bl = G.bodies[0];
  // a peça pode ficar exatamente em cima de onde o goleiro estava
  applyFlick(G, G.kicker, 0, 600); rodar(G);
  assert.ok(!G.gk[1].fora, 'goleiro voltou');
  const g = G.gk[1];
  for (const b of G.bodies) assert.equal(gkColisao({ ...g }, { ...b }, 1), null, 'ninguém sobreposto ao goleiro');
  assert.ok(peca && bl);
});
test('cobrar com a peça em cima do goleiro (falta na pequena área) também tira o goleiro', () => {
  const G = novo();
  G.gk[1].x = 350; G.gk[1].y = 14; G.gk[1].fora = false;
  G.phase = 'cobr'; G.turn = 1; G.livre = true; Object.assign(G.bodies[0], { x: 350, y: 40 });
  cobrar(G, 12); // a peça fica atrás da bola, dentro da área, em cima do goleiro do time 1
  assert.ok(G.gk[1].fora, 'goleiro sobreposto sai da mesa');
});

test('tempo da jogada: estourou 20 s, a vez é revertida ao adversário', () => {
  const G = novo();
  simulate(G, 0.01); assert.equal(G.turn, 0);
  simulate(G, 19); assert.equal(G.turn, 0, 'ainda dentro do tempo');
  simulate(G, 1.5); assert.equal(G.turn, 1); assert.match(G.msg.text, /Reversão/);
  assert.ok(G.jog > 19, 'o relógio da jogada recomeça para o adversário');
  simulate(G, 21); assert.equal(G.turn, 0, 'o adversário também perde a vez se demorar');
});
test('o relógio da jogada não anda com a bola rolando, e recomeça quando a posse continua', () => {
  const G = novo();
  simulate(G, 15);
  jogada(G, [300, 500], [340, 500], 500, 0); // a tacada toca na bola: posse continua
  assert.equal(G.turn, 0); simulate(G, 0.01);
  assert.ok(G.jog > 19, 'relógio cheio de novo');
});
test('tempo estourado no goleiro e na cobrança resolve sozinho', () => {
  const G = novo();
  G.phase = 'gk'; simulate(G, 0.01); simulate(G, 31);
  assert.equal(G.phase, 'aim'); assert.ok(G.shot, 'goleiro ficou onde estava e o chute foi liberado');
  const H2 = novo(); jogada(H2, [100, 100], [100, 50], 0, -1500);
  assert.equal(H2.phase, 'cobr'); simulate(H2, 0.01); simulate(H2, 31);
  assert.equal(H2.phase, 'aim'); assert.ok(H2.kicker !== null, 'peça mais próxima foi escolhida');
});

test('a bola tocou em peça do adversário: a posse troca, mesmo que depois volte a tocar numa peça sua', () => {
  const G = novo();
  applyFlick(G, 9, 0, 0); G.bodies.forEach((b) => { b.vx = b.vy = 0; }); // tudo parado: a jogada acaba no próximo passo
  contact(G, G.bodies[0], G.bodies[9]);  // toque da peça jogada (posse continuaria)
  contact(G, G.bodies[0], G.bodies[11]); // a bola bate numa peça do adversário
  contact(G, G.bodies[0], G.bodies[10]); // e depois volta a tocar numa peça nossa
  simulate(G, 0.1);
  assert.equal(G.turn, 1, 'posse trocou');
});
test('bola que só toca em peças suas mantém a posse', () => {
  const G = novo();
  jogada(G, [300, 500], [340, 500], 500, 0);
  assert.equal(G.turn, 0);
});

test('câmera: segue a bola; com chute pedido, vai ao goleiro de quem defende', () => {
  const G = novo(); G.turn = 0;
  assert.equal(alvoCamera(G), G.bodies[0]);
  reqShot(G); assert.equal(G.phase, 'gk');
  assert.equal(alvoCamera(G), G.gk[1], 'o time 0 pediu chute: o goleiro do time 1 defende');
  G.phase = 'aim'; G.turn = 1; reqShot(G);
  assert.equal(alvoCamera(G), G.gk[0], 'o time 1 pediu chute: o goleiro do time 0 defende');
});

test('cobrança: escolher a peça, girar em volta da bola, trocar e só então confirmar', () => {
  const G = novo();
  jogada(G, [60, 500], [30, 500], -300, 0); // lateral do time 1
  const bl = G.bodies[0], antes = G.bodies.map((b) => [b.x, b.y]);
  const dist = (b) => Math.hypot(b.x - bl.x, b.y - bl.y);
  escolherCobrador(G, 15);
  assert.equal(G.phase, 'cobr', 'ainda não confirmou'); assert.equal(G.cob.id, 15);
  for (const ang of [0, Math.PI / 2, -Math.PI / 2, 2.5]) {
    posicionarCobrador(G, ang);
    const p = G.bodies[15];
    assert.ok(dist(p) <= p.r + bl.r + 5, 'encostada na bola, ang ' + ang);
    assert.ok(Math.abs(Math.atan2(p.y - bl.y, p.x - bl.x) - ang) < .6, 'no lado escolhido, ang ' + ang);
  }
  escolherCobrador(G, 16); // troca de peça: a anterior volta para onde estava
  assert.deepEqual([G.bodies[15].x, G.bodies[15].y], antes[15]);
  posicionarCobrador(G, NaN); assert.equal(G.cob.id, 16, 'ângulo inválido é ignorado');
  confirmarCobranca(G);
  assert.equal(G.phase, 'aim'); assert.equal(G.kicker, 16); assert.equal(G.cob, null);
});
test('cobrança online: o convidado escolhe, gira e confirma; o tempo estourado mantém a posição escolhida', () => {
  const G = novoJogo(fixColors([clean(), RIVAL]), 'host', 0); G.saida = false;
  G.phase = 'cobr'; G.turn = 1; Object.assign(G.bodies[0], { x: 350, y: 300 });
  hostCmd(G, { t: 'cobrar', id: 3 }); assert.ok(!G.cob, 'peça do adversário é recusada');
  hostCmd(G, { t: 'cobrar', id: 14 }); hostCmd(G, { t: 'cpos', ang: Math.PI / 2 });
  assert.ok(G.bodies[14].y > G.bodies[0].y);
  hostCmd(G, { t: 'cok' }); assert.equal(G.kicker, 14);
  const H2 = novo(); H2.phase = 'cobr'; H2.turn = 0; Object.assign(H2.bodies[0], { x: 350, y: 700 });
  escolherCobrador(H2, 4, 0); const x = H2.bodies[4].x;
  simulate(H2, 0.01); simulate(H2, 31);
  assert.equal(H2.phase, 'aim'); assert.equal(H2.kicker, 4); assert.equal(H2.bodies[4].x, x);
});

test('som: cada toque na bola é contado e vai no estado enviado ao convidado', () => {
  const G = novo();
  assert.equal(snapshot(G).tq, 0);
  jogada(G, [300, 500], [340, 500], 500, 0);
  assert.ok(G.toques >= 1); assert.equal(snapshot(G).tq, G.toques);
  const cli = novoJogo(fixColors([clean(), RIVAL]), 'guest', 1);
  applySnap(cli, snapshot(G)); assert.equal(cli.toques, G.toques);
});
test('som sem áudio no ambiente não quebra nada', async () => {
  const som = await import('../js/som.js');
  som.mutar(false); som.toque(); som.gol();
});

test('quem precisa agir: o da vez, ou o defensor quando há chute pedido; ninguém com a bola rolando', () => {
  const G = novo(); G.turn = 0;
  assert.equal(quemAge(G), 0);
  reqShot(G); assert.equal(quemAge(G), 1, 'o defensor posiciona o goleiro');
  gkReady(G); assert.equal(quemAge(G), 0);
  applyFlick(G, 9, 0, -500); assert.equal(quemAge(G), null);
});

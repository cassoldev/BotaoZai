import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novoJogo, simulate, reqShot } from '../js/regras.js';
import { botJoga } from '../js/bot.js';
import { clean, fixColors, RIVAL } from '../js/times.js';

const seed = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const novo = () => { const G = novoJogo(fixColors([clean(), RIVAL]), 'host', 0); G.bot = 1; G.saida = false; return G; };

test('na vez do bot ele joga: pede chute ou dá uma tacada depois de pensar um pouco', () => {
  const G = novo(); G.turn = 1;
  botJoga(G, 0.1, seed(1)); assert.equal(G.phase, 'aim', 'ainda pensando');
  botJoga(G, 3, seed(1));
  assert.ok(G.phase === 'moving' || G.phase === 'gk', 'jogou: ' + G.phase);
});
test('o bot não joga na vez do humano', () => {
  const G = novo(); G.turn = 0;
  botJoga(G, 10, seed(1)); assert.equal(G.phase, 'aim');
});
test('humano pede chute: o bot posiciona o goleiro perto da bola e libera o chute', () => {
  const G = novo(); G.turn = 0; Object.assign(G.bodies[0], { x: 300, y: 200 });
  reqShot(G); assert.equal(G.phase, 'gk');
  botJoga(G, 3, seed(2));
  assert.equal(G.phase, 'aim'); assert.ok(G.shot);
  assert.ok(Math.abs(G.gk[1].x - 300) < 60, 'goleiro do bot perto da bola');
});
test('cobrança do bot: escolhe a peça mais próxima', () => {
  const G = novo(); G.turn = 1; G.phase = 'cobr';
  botJoga(G, 3, seed(3));
  assert.equal(G.phase, 'aim'); assert.ok(G.kicker !== null);
});
test('bot contra bot: o jogo anda até o fim, sem travar e com várias tacadas', () => {
  for (const sd of [1, 2, 3]) {
    const r = seed(sd), G = novoJogo(fixColors([clean(), RIVAL]), 'host', 0); G.bot = 1;
    let t = 0, tacadas = 0, antes = 'aim';
    while (G.phase !== 'end' && t < 1500) {
      botJoga(G, 1 / 60, r, 0); botJoga(G, 1 / 60, r, 1); simulate(G, 1 / 60); t += 1 / 60;
      if (G.phase === 'moving' && antes !== 'moving') tacadas++;
      antes = G.phase;
    }
    assert.equal(G.phase, 'end', 'seed ' + sd + ' terminou'); assert.ok(tacadas > 100, 'seed ' + sd + ': ' + tacadas + ' tacadas');
  }
});

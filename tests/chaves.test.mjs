import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarChaves, registrar, ausente, prontas, campeao, nomeDaRodada } from '../js/chaves.js';

// Joga o torneio todo: o primeiro jogador de cada partida pronta vence (ou o escolhido por `quem`).
function jogarTudo(ch, quem = (p) => p.a) {
  let n = 0;
  for (let p = prontas(ch); p.length && n < 100; p = prontas(ch), n++) assert.ok(registrar(ch, p[0].r, p[0].i, quem(p[0])));
}

test('de 2 a 16 jogadores: todos entram uma vez, há campeão e cada perdedor perde uma vez', () => {
  for (let n = 2; n <= 16; n++) {
    const ch = montarChaves(n);
    const r0 = ch.rounds[0].flatMap((p) => [p.a, p.b]).filter((x) => x !== null).sort((x, y) => x - y);
    assert.deepEqual(r0, [...Array(n).keys()], 'jogadores na 1ª fase, n=' + n);
    jogarTudo(ch, (p) => (Math.random() < .5 ? p.a : p.b));
    const c = campeao(ch);
    assert.ok(c !== null && c >= 0 && c < n, 'campeão, n=' + n);
    const derrotas = new Array(n).fill(0);
    for (const rd of ch.rounds) for (const p of rd) if (!p.folga && p.a !== null && p.b !== null) derrotas[p.w === p.a ? p.b : p.a]++;
    derrotas.forEach((d, id) => assert.equal(d, id === c ? 0 : 1, 'n=' + n + ' jogador ' + id));
  }
});

test('folgas: nenhuma partida tem duas folgas e quem tem folga já avança', () => {
  const ch = montarChaves(5); // 8 vagas: 3 folgas
  assert.equal(ch.rounds[0].filter((p) => p.folga).length, 3);
  for (const p of ch.rounds[0]) if (p.folga) { assert.equal(p.w, p.a); assert.equal(p.b, null); }
  assert.equal(prontas(ch).filter((p) => p.r === 0).length, 1, 'só uma partida real na 1ª fase, as outras folgaram');
});

test('resultado inválido é recusado', () => {
  const ch = montarChaves(4), p = prontas(ch)[0];
  assert.ok(!registrar(ch, p.r, p.i, 99), 'vencedor que não joga');
  assert.ok(!registrar(ch, 1, 0, p.a), 'final ainda sem jogadores');
  assert.ok(registrar(ch, p.r, p.i, p.a));
  assert.ok(!registrar(ch, p.r, p.i, p.b), 'partida já decidida');
});

test('quem sai do torneio perde as partidas atuais e futuras por W.O.', () => {
  const ch = montarChaves(4), p0 = prontas(ch)[0];
  ausente(ch, p0.a);
  assert.equal(ch.rounds[p0.r][p0.i].w, p0.b, 'adversário avança');
  // o outro jogador ausente já na final: avança quem ficou
  jogarTudo(ch, (p) => p.a);
  assert.notEqual(campeao(ch), p0.a);
  const ch2 = montarChaves(2); ausente(ch2, 0); assert.equal(campeao(ch2), 1);
});

test('nomes das rodadas', () => {
  const ch = montarChaves(8);
  assert.deepEqual([0, 1, 2].map((r) => nomeDaRodada(ch, r)), ['Quartas de final', 'Semifinal', 'Final']);
  assert.equal(nomeDaRodada(montarChaves(16), 0), 'Oitavas de final');
});

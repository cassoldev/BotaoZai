// Torneio de ponta a ponta com um PeerJS falso em memória: sala, chaves, resultados e W.O.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novaRede } from '../js/rede.js';
import { campeao } from '../js/chaves.js';

const reg = new Map();
const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// Espera uma condição (os timers do PeerJS falso variam com a carga da máquina).
const ate = async (fn, ms = 4000) => { for (let t = 0; t < ms && !fn(); t += 10) await esperar(10); return fn(); };
class Conn {
  constructor() { this.open = false; this.h = {}; this.other = null; }
  on(e, f) { this.h[e] = f; }
  emit(e, ...a) { if (this.h[e]) this.h[e](...a); }
  send(m) { const o = this.other; setTimeout(() => o.emit('data', structuredClone(m)), 0); }
  close() { if (!this.open) return; const o = this.other; this.open = o.open = false; setTimeout(() => { this.emit('close'); o.emit('close'); }, 0); }
}
class Peer {
  constructor(id) {
    this.id = id || 'anon' + Math.random(); this.h = {}; this.cs = [];
    setTimeout(() => { if (reg.has(this.id)) return this.emit('error', { type: 'unavailable-id' }); reg.set(this.id, this); this.emit('open'); }, 0);
  }
  on(e, f) { this.h[e] = f; }
  emit(e, ...a) { if (this.h[e]) this.h[e](...a); }
  connect(id) {
    const c1 = new Conn(); this.cs.push(c1);
    setTimeout(() => {
      const t = reg.get(id); if (!t) return this.emit('error', { type: 'peer-unavailable' });
      const c2 = new Conn(); c1.other = c2; c2.other = c1; c1.open = c2.open = true; t.cs.push(c2);
      t.emit('connection', c2); c1.emit('open');
    }, 0);
    return c1;
  }
  destroy() { reg.delete(this.id); this.cs.forEach((c) => c.close()); }
}
globalThis.Peer = Peer;

// Cria `n` jogadores; o 0 é o organizador. `partida(info, i)` decide o que fazer quando uma partida está pronta.
async function montar(n, partida, entram = n) {
  reg.clear();
  const mods = [], salas = [], vistas = [];
  for (let i = 0; i < n; i++) {
    const TN = await import('../js/torneio.js?jogador=' + i + Math.random());
    const sala = novaRede(); mods.push(TN); salas.push(sala);
    TN.configurar({ sala, mudou: (T) => { vistas[i] = T; }, erro: () => {}, emPartida: () => false, partida: (info) => partida(info, i, mods) });
  }
  mods[0].criarTorneio(n, { name: 'P0' });
  await esperar(5);
  const code = mods[0].torneio().tcode;
  for (let i = 1; i < entram; i++) {
    salas[i].joinRoom(code, { aberta: () => salas[i].send({ t: 'join', look: { name: 'P' + i } }), msg: mods[i].mensagem, fechou: () => {}, erro: () => {} });
    await esperar(40);
  }
  await ate(() => vistas[0] && vistas[0].nomes.length === entram && vistas.slice(1, entram).every((v) => v && v.nomes.length === entram));
  return { mods, salas, vistas, code };
}

test('torneio de 6: todos entram, chaves iguais para todos, partidas avançam até o campeão', async () => {
  const jogadas = [];
  const { mods, vistas } = await montar(6, (info, i, mods) => {
    jogadas.push([i, info.r, info.i]);
    if (info.souHost) setTimeout(() => mods[i].resultado(info.r, info.i, info.a), 5); // o jogador `a` vence; só o anfitrião da partida informa
  });
  await ate(() => vistas[0].fase === 'fim' && vistas.every((v) => v.fase === 'fim'));
  assert.equal(vistas[0].nomes.length, 6);
  const c = campeao(vistas[0].br);
  assert.ok(c !== null, 'há campeão');
  for (let i = 1; i < 6; i++) assert.deepEqual(vistas[i].br, vistas[0].br, 'jogador ' + i + ' vê as mesmas chaves');
  assert.equal(vistas[0].fase, 'fim');
  // cada jogador é avisado das partidas dele: nenhuma em duplicidade
  assert.equal(new Set(jogadas.map((j) => j.join())).size, jogadas.length);
  // o campeão jogou ao menos a final
  assert.ok(jogadas.some((j) => j[0] === c && j[1] === vistas[0].br.rounds.length - 1));
});

test('jogador que sai da sala do torneio perde por W.O. e o torneio continua', async () => {
  let travar = true;
  const { mods, salas, vistas } = await montar(4, (info, i, mods) => {
    if (travar) return; // as partidas só começam a ser resolvidas depois da saída
    if (info.souHost) setTimeout(() => mods[i].resultado(info.r, info.i, info.a), 5);
  });
  const br = vistas[0].br;
  const r0 = br.rounds[0];
  const saindo = 3; // jogador 3 fecha a conexão com o organizador
  salas[saindo].reset();
  await ate(() => vistas[0].br.rounds[0].some((x) => (x.a === saindo || x.b === saindo) && x.w !== null));
  const p = r0.find((x) => x.a === saindo || x.b === saindo);
  assert.equal(vistas[0].br.rounds[0].find((x) => x.a === saindo || x.b === saindo).w, p.a === saindo ? p.b : p.a, 'o adversário avança');
  travar = false; mods.forEach((m) => m.verificar());
});

test('sala cheia recusa novos jogadores', async () => {
  const { salas, code } = await montar(2, () => {}); // torneio de 2: já começou, sala fechada
  let fechou = false;
  const extra = novaRede();
  extra.joinRoom(code, { aberta: () => extra.send({ t: 'join', look: { name: 'X' } }), msg: () => {}, fechou: () => { fechou = true; }, erro: () => {} });
  await esperar(100);
  assert.ok(fechou, 'conexão extra é fechada');
  salas.forEach((s) => s.reset());
});

test('no lobby, quem muda o nome do time aparece com o nome novo para todos', async () => {
  const { mods, vistas } = await montar(4, () => {}, 3); // 3 de 4 entraram: ainda no lobby
  assert.equal(vistas[0].fase, 'lobby'); assert.deepEqual(vistas[0].nomes, ['P0', 'P1', 'P2']);
  mods[2].atualizarNome('Os Craques'); mods[0].atualizarNome('Zai FC');
  await ate(() => vistas[1].nomes[2] === 'Os Craques' && vistas[1].nomes[0] === 'Zai FC');
  assert.deepEqual(vistas[0].nomes, ['Zai FC', 'P1', 'Os Craques']);
  assert.deepEqual(vistas[1].nomes, ['Zai FC', 'P1', 'Os Craques'], 'os outros jogadores também veem');
});

// Torneio online: uma sala do torneio (organizador + jogadores) e uma sala nova por partida.
// O organizador sorteia as chaves e guarda os resultados; cada partida roda entre os dois jogadores,
// no peer 'bdz-<torneio>r<rodada>m<partida>' criado pelo jogador `a` da chave.
import { montarChaves, registrar, ausente, prontas, campeao } from './chaves.js';
import { clean } from './times.js';

let T = null, H = null; // T: estado do torneio; H: ganchos da tela (ver app.js)
export const torneio = () => T;
export const configurar = (ganchos) => { H = ganchos; };
export const idPartida = (r, i) => `${T.tcode}r${r}m${i}`; // código da sala da partida

/* ---------- organizador ---------- */
export function criarTorneio(n, look) {
  T = { org: true, n, tcode: null, meu: 0, nomes: [clean(look).name], fase: 'lobby', br: null, iniciadas: new Set() };
  H.sala.hostRoom({
    codigo: (c) => { T.tcode = c; H.mudou(T); },
    msg: orgMsg, fechou: orgSaiu, erro: (t) => H.erro('Erro de conexão: ' + t),
  }, { multi: true });
}
function orgMsg(m, c) {
  if (m.t === 'join') {
    if (T.fase !== 'lobby' || T.nomes.length >= T.n) { c.close(); return; }
    c.__id = T.nomes.length; T.nomes.push(clean(m.look).name);
    H.sala.para(c, { t: 'torneio', meu: c.__id, tcode: T.tcode, n: T.n });
    lobby();
    if (T.nomes.length === T.n) comecar();
  } else if (m.t === 'look' && T.fase === 'lobby' && c.__id !== undefined) { T.nomes[c.__id] = clean(m.look).name; lobby(); }
  else if (m.t === 'res' && T.fase === 'jogo' && c.__id !== undefined) resultado(m.r, m.i, m.w);
}
function lobby() { H.sala.send({ t: 'lobby', nomes: T.nomes, n: T.n }); H.mudou(T); }
export function comecar() { // também vale com menos gente do que o previsto
  if (!T || !T.org || T.fase !== 'lobby' || T.nomes.length < 2) return;
  T.n = T.nomes.length; T.fase = 'jogo'; T.br = montarChaves(T.n);
  difundir(); verificar();
}
function difundir() {
  H.sala.send({ t: 'chaves', nomes: T.nomes, br: T.br });
  if (campeao(T.br) !== null) T.fase = 'fim';
  H.mudou(T);
}
export function resultado(r, i, w) {
  if (!T.org) { H.sala.send({ t: 'res', r, i, w }); return; }
  if (registrar(T.br, r, i, w)) { difundir(); verificar(); }
}
function orgSaiu(c) {
  if (!T || c.__id === undefined) return;
  const id = c.__id;
  if (T.fase === 'lobby') { // sai da lista e os seguintes sobem uma posição
    T.nomes.splice(id, 1);
    for (const o of H.sala.conns()) if (o.__id > id) { o.__id--; H.sala.para(o, { t: 'torneio', meu: o.__id, tcode: T.tcode, n: T.n }); }
    lobby();
  } else if (T.fase === 'jogo') { ausente(T.br, id); difundir(); verificar(); }
}

/* ---------- jogador (também o organizador, que joga como jogador 0) ---------- */
export function mensagem(m) { // mensagens vindas do organizador
  if (m.t === 'torneio') {
    T = { org: false, n: m.n, tcode: m.tcode, meu: m.meu, nomes: T && T.nomes || [], fase: T && T.fase || 'lobby', br: T && T.br || null, iniciadas: T ? T.iniciadas : new Set() };
    H.mudou(T);
  } else if (m.t === 'lobby' && T) { T.nomes = m.nomes; T.n = m.n; H.mudou(T); }
  else if (m.t === 'chaves' && T) {
    T.nomes = m.nomes; T.br = m.br; T.fase = campeao(m.br) !== null ? 'fim' : 'jogo';
    H.mudou(T); verificar();
  }
}
// Chama a tela para iniciar a próxima partida deste jogador, se houver e se ele estiver livre.
export function verificar() {
  if (!T || !T.br || H.emPartida()) return;
  for (const p of prontas(T.br)) {
    const key = p.r + '-' + p.i;
    if ((p.a !== T.meu && p.b !== T.meu) || T.iniciadas.has(key)) continue;
    T.iniciadas.add(key);
    H.partida({ r: p.r, i: p.i, a: p.a, b: p.b, souHost: p.a === T.meu, adversario: T.nomes[p.a === T.meu ? p.b : p.a], cod: idPartida(p.r, p.i) });
    return;
  }
}
// Troca de nome no lobby do torneio (o time inteiro vai no começo de cada partida).
export function atualizarNome(nome) {
  if (!T || T.fase !== 'lobby') return;
  const n = clean({ name: nome }).name;
  if (T.org) { T.nomes[0] = n; lobby(); } else H.sala.send({ t: 'look', look: { name: n } });
}
export const sair = () => { T = null; };

// Salas online com PeerJS (global `Peer`, carregado no index.html). Sem DOM.
// Cada chamada de novaRede() é uma conexão independente: o torneio usa uma para a sala
// do torneio e outra para a partida em andamento.
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand5 = () => Array.from({ length: 5 }, () => CODE_CH[Math.random() * CODE_CH.length | 0]).join('');

export function novaRede() {
  let peer = null, conns = [];

  function reset() {
    for (const c of conns) { try { c.close(); } catch (e) { /* já fechada */ } }
    try { if (peer) peer.destroy(); } catch (e) { /* já destruído */ }
    conns = []; peer = null;
  }
  // Manda para todas as conexões abertas (na partida e no convidado há só uma).
  function send(m) { for (const c of conns) if (c.open) c.send(m); }
  function para(c, m) { if (c.open) c.send(m); }

  // h: { codigo(c), msg(m, conn), fechou(conn), erro(tipo) }
  // opts: { code } fixa o código da sala (sem sorteio); { multi } aceita várias conexões.
  function hostRoom(h, opts = {}) {
    reset();
    const code = opts.code || rand5();
    peer = new Peer('bdz-' + code);
    peer.on('open', () => h.codigo(code));
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && !opts.code) hostRoom(h, opts); else h.erro(e.type); });
    peer.on('connection', (c) => {
      if (conns.length && !opts.multi) { c.close(); return; }
      conns.push(c);
      c.on('data', (m) => h.msg(m, c));
      c.on('close', () => { conns = conns.filter((x) => x !== c); h.fechou(c); });
    });
  }
  // h: { aberta(), msg(m), fechou(), erro(tipo) }
  function joinRoom(code, h) {
    reset();
    peer = new Peer();
    peer.on('open', () => {
      const c = peer.connect('bdz-' + code, { reliable: true });
      conns = [c];
      c.on('open', h.aberta);
      c.on('data', h.msg);
      c.on('close', h.fechou);
    });
    peer.on('error', (e) => h.erro(e.type));
  }
  return { hostRoom, joinRoom, reset, send, para, conns: () => conns };
}

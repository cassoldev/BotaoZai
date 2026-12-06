// Salas online com PeerJS (global `Peer`, carregado no index.html). Sem DOM.
let peer = null, conn = null;
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand5 = () => Array.from({ length: 5 }, () => CODE_CH[Math.random() * CODE_CH.length | 0]).join('');

export function netReset() {
  try { if (conn) conn.close(); } catch (e) { /* já fechada */ }
  try { if (peer) peer.destroy(); } catch (e) { /* já destruído */ }
  conn = peer = null;
}
export function send(m) { if (conn && conn.open) conn.send(m); }

// h: { codigo(c), msg(m), fechou(), erro(tipo) }
export function hostRoom(h) {
  netReset();
  const code = rand5();
  peer = new Peer('bdz-' + code);
  peer.on('open', () => h.codigo(code));
  peer.on('error', (e) => { if (e.type === 'unavailable-id') hostRoom(h); else h.erro(e.type); });
  peer.on('connection', (c) => {
    if (conn) { c.close(); return; }
    conn = c;
    c.on('data', h.msg);
    c.on('close', h.fechou);
  });
}
// h: { aberta(), msg(m), fechou(), erro(tipo) }
export function joinRoom(code, h) {
  netReset();
  peer = new Peer();
  peer.on('open', () => {
    conn = peer.connect('bdz-' + code, { reliable: true });
    conn.on('open', h.aberta);
    conn.on('data', h.msg);
    conn.on('close', h.fechou);
  });
  peer.on('error', (e) => h.erro(e.type));
}

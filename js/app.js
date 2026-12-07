// Tela: início, partida, entrada (mouse e toque), zoom e laço de animação.
import { W, H, VMAX, PULL, FORMS, formation, zonaGk } from './fisica.js';
import { PATS, PATN, DEF, RIVAL, clean, loadLook, saveLook, fixColors } from './times.js';
import {
  novoJogo, simulate, canAct, canCobr, canGk, alvoCamera, quemAge, escolherCobrador, posicionarCobrador, confirmarCobranca, podeJogar, reqShot, gkReady, setGk, gkAngulo, applyFlick, hostCmd, snapshot, applySnap,
} from './regras.js';
import { drawButton, drawGK, draw, vista, aoCampo, paraVista } from './desenho.js';
import { novaRede } from './rede.js';
import * as TN from './torneio.js';
import { nomeDaRodada, campeao } from './chaves.js';
import { botJoga } from './bot.js';
import * as som from './som.js';

const $ = (id) => document.getElementById(id);
// tela: automática (pela forma da janela), em pé ou deitada
let vistaPref = 'v';
try { vistaPref = localStorage.getItem('bdz-vista') || 'v'; } catch (e) { /* sem armazenamento */ }
if (!['auto', 'v', 'h'].includes(vistaPref)) vistaPref = 'v';
const salvarVista = (v) => { vistaPref = v; try { localStorage.setItem('bdz-vista', v); } catch (e) { /* sem armazenamento */ } };
// som ligado por padrão; a escolha fica salva
let semSom = false;
try { semSom = localStorage.getItem('bdz-som') === 'nao'; } catch (e) { /* sem armazenamento */ }
som.mutar(semSom);
addEventListener('pointerdown', som.destravar);
addEventListener('keydown', som.destravar);
const status = (t) => { $('status').textContent = t; };
let G = null;

/* ---------- tela inicial ---------- */
const look = loadLook();
const big = $('big').getContext('2d'), row = $('row').getContext('2d'), fp = $('fprev').getContext('2d');
Object.keys(FORMS).forEach((k) => $('form').add(new Option(k, k)));
$('form').value = look.form;
function renderPreview() {
  big.clearRect(0, 0, 340, 340); drawButton(big, 170, 170, 150, look);
  row.clearRect(0, 0, 1000, 200);
  for (let i = 0; i < 5; i++) drawButton(row, 100 + i * 200, 100, 80, look);
  document.querySelectorAll('.sw').forEach((s) => {
    const c = s.firstChild.getContext('2d'), p = s.dataset.pat;
    c.clearRect(0, 0, 104, 104); drawButton(c, 52, 52, 48, { ...look, pat: p });
    s.setAttribute('aria-pressed', p === look.pat);
  });
  document.querySelectorAll('.seg').forEach((s) => s.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === look[s.dataset.campo])));
  fp.clearRect(0, 0, 260, 347);
  formation([look, look]).slice(1, 11).forEach((b) => drawButton(fp, b.x / W * 260, 40 + (b.y / H - .57) / .27 * 260, 17, look));
  drawGK(fp, 130, 330, look, false);
}
const mudou = (campo, valor) => { look[campo] = valor; saveLook(look); renderPreview(); aoMudarTime(); };
$('form').onchange = (e) => mudou('form', e.target.value);
PATS.forEach((p) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'sw'; b.dataset.pat = p; b.title = PATN[p]; b.setAttribute('aria-label', PATN[p]);
  b.innerHTML = '<canvas width="104" height="104"></canvas>';
  b.onclick = () => mudou('pat', p); $('pats').appendChild(b);
});
document.querySelectorAll('.seg').forEach((s) => s.querySelectorAll('button').forEach((b) => { b.onclick = () => mudou(s.dataset.campo, b.dataset.v); }));
$('tName').value = look.name; $('c1').value = look.c1; $('c2').value = look.c2;
$('tName').oninput = (e) => { look.name = e.target.value.slice(0, 14) || DEF.name; saveLook(look); aoMudarTime(); };
$('c1').oninput = (e) => mudou('c1', e.target.value);
$('c2').oninput = (e) => mudou('c2', e.target.value);
$('c3on').checked = !!look.c3; $('c3').value = look.c3 || '#ffffff'; $('c3').disabled = !look.c3;
$('c3on').onchange = (e) => { $('c3').disabled = !e.target.checked; mudou('c3', e.target.checked ? $('c3').value : null); };
$('c3').oninput = (e) => mudou('c3', e.target.value);
renderPreview();

/* ---------- salas ---------- */
const sala = novaRede(), partida = novaRede(); // sala: sala avulsa ou do torneio; partida: jogo do torneio
let canal = sala, aguardando = null;
let R = null; // sala avulsa: { papel: 'host' | 'conv', code, anf, conv, pronto, bot } (anf/conv = times; pronto = convidado pronto; bot = o adversário é o bot)
const send = (m) => canal.send(m);
// O painel "Seu time" fica na tela inicial, na sala e no lobby do torneio: muda de lugar conforme a tela.
function moverTray(destino) { const t = $('tray'), alvo = destino ? $(destino) : $('home'); if (t.parentNode !== alvo) alvo.appendChild(t); }
const sair = (msg) => {
  if (aguardando) clearTimeout(aguardando.espera);
  G = null; aguardando = null; R = null; sala.reset(); partida.reset(); canal = sala; TN.sair(); moverTray(null);
  $('salaTela').hidden = true; $('torneio').hidden = true;
  $('game').hidden = true; $('home').hidden = false; $('end').hidden = true; status(msg || '');
};
// Quem mudou o time avisa os outros: o anfitrião redistribui, o convidado manda para o anfitrião.
function aoMudarTime() {
  if (R && R.papel === 'host') difundirSala();
  else if (R) { R.pronto = false; sala.send({ t: 'look', look }); renderSala(); } // mudar o time desfaz o "pronto"
  else if (TN.torneio()) TN.atualizarNome(look.name);
}
function mostrarSala() {
  $('home').hidden = true; $('torneio').hidden = true; $('game').hidden = true; $('salaTela').hidden = false;
  moverTray('sTray'); renderSala();
}
function renderSala() {
  const host = R.papel === 'host', ul = $('sJogadores');
  $('sCodigo').textContent = R.code; ul.textContent = '';
  const add = (L, rotulo, eu) => {
    const li = document.createElement('li'), chip = document.createElement('span');
    chip.className = 'chip'; chip.style.background = L.c1; chip.style.borderColor = L.c2;
    li.append(chip, document.createTextNode(rotulo + ': ' + L.name + (eu ? ' (você)' : '') + (rotulo === 'Convidado' ? (R.pronto ? ' · pronto' : ' · ainda montando o time') : ''))); ul.appendChild(li);
  };
  add(host ? look : R.anf, 'Anfitrião', host);
  if (host ? R.conv : true) add(host ? R.conv : look, 'Convidado', !host);
  else { const li = document.createElement('li'); li.textContent = 'Aguardando o adversário entrar…'; ul.appendChild(li); }
  $('sBot').hidden = !host || (!!R.conv && !R.bot); $('sBot').textContent = R.bot ? 'Remover bot' : 'Adicionar bot';
  $('sComecar').hidden = !host; $('sComecar').disabled = !(R.conv && R.pronto);
  $('sPronto').hidden = host; $('sPronto').textContent = R.pronto ? 'Não estou pronto' : 'Estou pronto';
  $('sPronto').className = 'btn ' + (R.pronto ? '' : 'main');
  $('sInfo').textContent = host ? (!R.conv ? 'Envie o link ao adversário. Enquanto isso, monte o seu time.' : R.pronto ? 'Tudo pronto: ajuste o seu time se quiser e comece.' : 'Aguardando o convidado ficar pronto.')
    : R.pronto ? 'Você está pronto. Aguardando o anfitrião começar.' : 'Monte o seu time e toque em "Estou pronto".';
}
function difundirSala() { sala.send({ t: 'sala', anf: look, conv: R.conv, pronto: R.pronto }); if (!G) renderSala(); }
function criarSala() {
  status('Criando sala…');
  sala.hostRoom({
    codigo: (c) => { R = { papel: 'host', code: c, conv: null, pronto: false }; status(''); mostrarSala(); },
    msg: (m) => {
      if (m.t === 'join' || m.t === 'look') { if (R && !G) { R.conv = clean(m.look); R.pronto = false; R.bot = false; difundirSala(); } } // time novo: o convidado precisa confirmar de novo
      else if (m.t === 'pronto') { if (R && R.conv && !G) { R.pronto = !!m.v; difundirSala(); } }
      else if (G && G.mode === 'host') hostCmd(G, m);
    },
    fechou: () => { if (G) sair('O adversário saiu da partida.'); else if (R) { R.conv = null; R.pronto = false; difundirSala(); } },
    erro: (t) => status('Erro de conexão: ' + t),
  });
}
function entrarSala(code) {
  status('Conectando…');
  sala.joinRoom(code, {
    aberta: () => send({ t: 'join', look }),
    msg: (m) => {
      if (m.t === 'start') iniciar(m.looks.map(clean), 'guest', 1);
      else if (m.t === 's' && G && G.mode === 'guest') applySnap(G, m);
      else if (m.t === 'sala') { if (!G) { R = { papel: 'conv', code, anf: clean(m.anf), conv: clean(m.conv), pronto: !!m.pronto }; status(''); mostrarSala(); } }
      else TN.mensagem(m); // o organizador respondeu como torneio
    },
    fechou: () => sair(TN.torneio() ? 'O organizador saiu do torneio.' : 'A sala foi encerrada.'),
    erro: (t) => status(t === 'peer-unavailable' ? 'Sala não encontrada. Confira o código.' : 'Erro de conexão: ' + t),
  });
}
$('bHost').onclick = criarSala;
$('joinF').onsubmit = (e) => {
  e.preventDefault(); const c = $('code').value.trim().toUpperCase();
  if (c.length === 5) entrarSala(c); else status('O código tem 5 letras ou números.');
};
const linkConvite = (c) => location.origin + location.pathname + '?sala=' + c;
$('sCodigo').onclick = () => {
  try { navigator.clipboard.writeText(linkConvite($('sCodigo').textContent)); $('sInfo').textContent = 'Link de convite copiado.'; } catch (e) { /* sem área de transferência */ }
};
$('sComecar').onclick = () => {
  if (!R || R.papel !== 'host' || !R.conv || !R.pronto) return;
  const looks = fixColors([clean(look), R.conv]);
  if (!R.bot) send({ t: 'start', looks });
  iniciar(looks, 'host', 0, null, R.bot);
};
$('sBot').onclick = () => { // bot como adversário: já entra pronto
  if (!R || R.papel !== 'host' || (R.conv && !R.bot)) return;
  R.bot = !R.bot; R.conv = R.bot ? clean({ ...RIVAL, name: 'Bot' }) : null; R.pronto = R.bot; difundirSala();
};
$('sPronto').onclick = () => { if (R && R.papel === 'conv') sala.send({ t: 'pronto', v: !R.pronto }); };
$('sSair').onclick = () => sair();
$('bLocal').onclick = () => iniciar(fixColors([clean(look), RIVAL]), 'local', 0);
$('exit').onclick = () => {
  if (!G || !G.torneio) return sair();
  if (confirm('Sair da partida dá a vitória ao adversário. Sair mesmo?')) sairPartida();
};
$('bBack').onclick = () => (G && G.torneio ? sairPartida() : sair());

/* ---------- torneio ---------- */
for (let n = 3; n <= 16; n++) $('tN').add(new Option(n, n));
$('tN').value = 4;
$('bTorneio').onclick = () => { status('Criando torneio…'); TN.criarTorneio(+$('tN').value, look); };
$('tComecar').onclick = () => TN.comecar();
$('tSair').onclick = () => sair();
$('tCodigo').onclick = () => {
  try { navigator.clipboard.writeText(linkConvite($('tCodigo').textContent)); $('tStatus').textContent = 'Link de convite copiado.'; } catch (e) { /* sem área de transferência */ }
};
TN.configurar({
  sala,
  mudou: (T) => { if (!G && !aguardando) mostrarTorneio(); renderTorneio(T); },
  erro: (m) => sair(m),
  emPartida: () => !!G || !!aguardando,
  partida: (info) => jogarPartida(info),
});
function mostrarTorneio() { $('home').hidden = true; $('game').hidden = true; $('salaTela').hidden = true; $('torneio').hidden = false; }
function renderTorneio(T) {
  $('tCodigo').textContent = T.tcode || '…';
  const lob = T.fase === 'lobby';
  moverTray(lob ? 'tTray' : null); // no lobby o jogador ainda ajusta o time
  $('tLobby').hidden = !lob; $('tChaves').hidden = lob;
  const ul = $('tJogadores'); ul.textContent = '';
  T.nomes.forEach((n, i) => { const li = document.createElement('li'); li.textContent = n + (i === T.meu ? ' (você)' : ''); ul.appendChild(li); });
  $('tInfo').textContent = 'Jogadores: ' + T.nomes.length + ' de ' + T.n + '. O torneio começa quando todos entrarem.';
  $('tComecar').hidden = !(T.org && lob && T.nomes.length >= 2);
  if (!T.br) return;
  const box = $('tRodadas'); box.textContent = '';
  T.br.rounds.forEach((rodada, r) => {
    const col = document.createElement('div'); col.className = 'rodada';
    const h = document.createElement('h3'); h.textContent = nomeDaRodada(T.br, r); col.appendChild(h);
    const jogos = document.createElement('div'); jogos.className = 'jogos'; col.appendChild(jogos);
    rodada.forEach((p) => {
      const d = document.createElement('div'); d.className = 'partida' + (p.a === T.meu || p.b === T.meu ? ' minha' : '');
      for (const [id, vazio] of [[p.a, 'a definir'], [p.b, p.folga ? 'folga' : 'a definir']]) {
        const l = document.createElement('div');
        l.textContent = id === null ? vazio : T.nomes[id];
        if (id === null) l.className = 'x'; else if (p.w === id) l.className = 'v';
        d.appendChild(l);
      }
      jogos.appendChild(d);
    });
    box.appendChild(col);
  });
  const camp = campeao(T.br), fora = T.br.rounds.some((rd) => rd.some((p) => p.w !== null && p.w !== T.meu && (p.a === T.meu || p.b === T.meu)));
  const s = $('tStatus');
  s.className = camp !== null ? 'campeao' : '';
  s.textContent = camp !== null ? 'Campeão: ' + T.nomes[camp] : fora ? 'Você foi eliminado. Acompanhe as chaves.' : 'Aguardando as outras partidas.';
}
// A partida do torneio roda numa sala própria: o jogador `a` da chave cria, o `b` entra (tentando até a sala existir).
function jogarPartida(info) {
  aguardando = info; canal = partida;
  $('tStatus').className = ''; $('tStatus').textContent = 'Sua partida contra ' + info.adversario + ': conectando…';
  if (info.souHost) {
    partida.hostRoom({
      codigo: () => {},
      msg: (m) => {
        if (m.t === 'join') { const looks = fixColors([clean(look), clean(m.look)]); send({ t: 'start', looks }); iniciar(looks, 'host', 0, info); }
        else if (G && G.mode === 'host') hostCmd(G, m);
      },
      fechou: () => adversarioSaiu(info), erro: (t) => $('tStatus').textContent = 'Erro de conexão: ' + t,
    }, { code: info.cod });
    info.espera = setTimeout(() => { if (aguardando === info && !G) adversarioSaiu(info); }, 90000); // adversário não apareceu
  } else entrarPartida(info, 0);
}
function entrarPartida(info, n) {
  partida.joinRoom(info.cod, {
    aberta: () => send({ t: 'join', look }),
    msg: (m) => {
      if (m.t === 'start') iniciar(m.looks.map(clean), 'guest', 1, info);
      else if (m.t === 's' && G && G.mode === 'guest') applySnap(G, m);
    },
    fechou: () => adversarioSaiu(info),
    erro: (t) => {
      if (t === 'peer-unavailable' && n < 40 && aguardando === info) setTimeout(() => { if (aguardando === info) entrarPartida(info, n + 1); }, 1500);
      else if (aguardando === info) adversarioSaiu(info);
    },
  });
}
function adversarioSaiu(info) { // vitória por W.O. para quem ficou
  if ((G && G.phase === 'end') || (!G && aguardando !== info)) return;
  TN.resultado(info.r, info.i, info.souHost ? info.a : info.b);
  sairPartida('Seu adversário saiu: vitória por W.O.');
}
function sairPartida(msg) {
  if (aguardando) clearTimeout(aguardando.espera);
  G = null; aguardando = null; partida.reset(); canal = sala;
  $('game').hidden = true; $('end').hidden = true; mostrarTorneio();
  if (TN.torneio()) renderTorneio(TN.torneio());
  if (msg) $('tStatus').textContent = msg;
  TN.verificar();
}

/* ---------- partida ---------- */
function iniciar(looks, mode, me, info, bot) {
  if (aguardando) clearTimeout(aguardando.espera);
  aguardando = null;
  G = novoJogo(looks, mode, me, !!info);
  G.torneio = info ? { ...info, reportado: false } : null;
  if (bot) G.bot = 1; // o time 1 é jogado pelo bot (só no anfitrião)
  Object.assign(G, { z: 1, px: 0, py: 0, seguir: true, zmul: 1, cam0: true, SW: 1, SH: 1, ox: 0, oy: 0, s: 1, pts: new Map(), drag: null, gdrag: false, pan: null, pinch: null, tgt: null, gtgt: null, sent: 0, seen: 0 });
  for (let t = 0; t < 2; t++) {
    $('n' + t).textContent = looks[t].name;
    $('chip' + t).style.background = looks[t].c1; $('chip' + t).style.borderColor = looks[t].c2;
  }
  $('bBack').textContent = info ? 'Voltar às chaves' : 'Voltar ao início';
  $('home').hidden = true; $('torneio').hidden = true; $('salaTela').hidden = true; $('game').hidden = false; $('end').hidden = true;
  resize();
}
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1800);
}
$('vista').value = vistaPref;
$('vista').onchange = (e) => salvarVista(e.target.value);
$('zRot').onclick = () => { salvarVista(G.land ? 'v' : 'h'); $('vista').value = vistaPref; resize(); };
const escolher = (id) => (G.mode === 'guest' ? send({ t: 'cobrar', id }) : escolherCobrador(G, id));
function girarCobrador(p) { // arrastar em volta da bola leva a peça escolhida para aquele lado
  const bl = G.bodies[0], ang = Math.atan2(p.y - bl.y, p.x - bl.x);
  if (G.mode === 'guest') send({ t: 'cpos', ang }); else posicionarCobrador(G, ang);
}
const rotuloSom = () => { $('zSom').textContent = semSom ? 'Mudo' : 'Som'; $('zSom').setAttribute('aria-pressed', !semSom); };
rotuloSom();
$('zSom').onclick = () => {
  semSom = !semSom; som.mutar(semSom); rotuloSom();
  try { localStorage.setItem('bdz-som', semSom ? 'nao' : 'sim'); } catch (e) { /* sem armazenamento */ }
};
$('bNear').onclick = () => escolher(undefined);
$('bBater').onclick = () => (G.mode === 'guest' ? send({ t: 'cok' }) : confirmarCobranca(G));
$('bShot').onclick = () => (G.mode === 'guest' ? send({ t: 'shot' }) : reqShot(G));
$('bReady').onclick = () => (G.mode === 'guest' ? send({ t: 'ready' }) : gkReady(G));

/* ---------- entrada ---------- */
const cv = $('cv'), ctx = cv.getContext('2d');
function world(e) { // pixels da tela -> campo, desfazendo zoom e giro
  const [sx, sy] = emTela(e.clientX, e.clientY);
  return aoCampo(G, (sx - G.ox - G.px) / G.z, (sy - G.oy - G.py) / G.z);
}
function moveGk(p) { if (G.mode === 'guest') send({ t: 'gk', x: p.x, y: p.y }); else setGk(G, 1 - G.turn, p.x, p.y); }
function anguloGk(a) { if (G.mode === 'guest') send({ t: 'gka', a }); else gkAngulo(G, 1 - G.turn, a); }
cv.onpointerdown = (e) => {
  if (!G) return;
  G.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (G.pts.size === 2) { G.drag = null; G.gdrag = false; G.pinch = null; return; }
  const p = world(e);
  if (canCobr(G)) {
    const i = G.bodies.findIndex((b, i) => i && b.t === G.turn && Math.hypot(b.x - p.x, b.y - p.y) <= b.r + 16);
    if (i > 0 && !(G.cob && G.cob.id === i)) { escolher(i); return; } // tocar em outra peça troca a escolhida
    const bl = G.bodies[0];
    if (G.cob && (i === G.cob.id || Math.hypot(p.x - bl.x, p.y - bl.y) < 90)) {
      G.cdrag = true; if (i !== G.cob.id) girarCobrador(p); cv.setPointerCapture(e.pointerId); return;
    }
  }
  if (canGk(G)) { // meio do goleiro: arrasta; pontas: gira; em qualquer outro ponto a câmera continua livre
    const g = G.gk[1 - G.turn], z = zonaGk(g, p.x, p.y);
    if (z) {
      G.gdrag = z.modo === 'rot' ? z : { modo: 'mov', dx: g.x - p.x, dy: g.y - p.y };
      cv.setPointerCapture(e.pointerId);
    } else if (G.z > 1) { G.pan = [e.clientX, e.clientY, e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }
    return;
  }
  // fora da sua vez (ou sem peça na mira), arrastar o fundo move a câmera
  const b = canAct(G) ? G.bodies.find((b, i) => podeJogar(G, i) && Math.hypot(b.x - p.x, b.y - p.y) <= b.r + 16) : null;
  if (b) { G.drag = { b, x: p.x, y: p.y }; cv.setPointerCapture(e.pointerId); }
  else if (G.z > 1) { G.pan = [e.clientX, e.clientY, e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }
};
cv.onpointermove = (e) => {
  if (!G) return;
  if (G.pts.has(e.pointerId)) G.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (G.pts.size === 2) {
    const [a, b] = [...G.pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    G.seguir = false;
    if (G.pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, G.z * d / G.pinch);
    G.pinch = d; return;
  }
  if (G.pan) {
    if (Math.hypot(e.clientX - G.pan[2], e.clientY - G.pan[3]) > 8) G.seguir = false; // arrastar o fundo solta a câmera
    panBy(e.clientX - G.pan[0], e.clientY - G.pan[1]); G.pan[0] = e.clientX; G.pan[1] = e.clientY; return;
  }
  const p = world(e);
  if (G.cdrag && canCobr(G)) { girarCobrador(p); return; }
  if (G.gdrag && canGk(G)) {
    const d = G.gdrag, g = G.gk[1 - G.turn];
    if (d.modo === 'rot') anguloGk(Math.atan2(p.y - g.y, p.x - g.x) + (d.lado < 0 ? Math.PI : 0)); // a ponta pegada segue o dedo
    else moveGk({ x: p.x + d.dx, y: p.y + d.dy });
  } else if (G.drag) { G.drag.x = p.x; G.drag.y = p.y; }
};
cv.onpointerup = cv.onpointercancel = (e) => {
  if (!G) return;
  G.pts.delete(e.pointerId); G.pinch = null; G.pan = null; G.gdrag = false; G.cdrag = false;
  const d = G.drag; if (!d) return;
  G.drag = null;
  if (!canAct(G)) return;
  const dx = d.b.x - d.x, dy = d.b.y - d.y, len = Math.hypot(dx, dy);
  if (len < 12) return;
  const k = Math.min(len, PULL) / PULL * VMAX / len, vx = dx * k, vy = dy * k, id = G.bodies.indexOf(d.b);
  if (G.mode === 'guest') send({ t: 'f', id, vx, vy }); else applyFlick(G, id, vx, vy);
};

/* câmera: segue a bola com a largura da mesa preenchendo a tela; zoom e arrastar o fundo soltam a câmera */
function emTela(cx, cy) { const r = cv.getBoundingClientRect(); return [(cx - r.left) / r.width * G.SW, (cy - r.top) / r.height * G.SH]; }
function clampPan() { // a mesa nunca deixa buraco na tela; menor que a tela, fica centrada
  const v = vista(G), cl = (p, o, S, L) => (L * G.z >= S ? Math.max(S - o - L * G.z, Math.min(-o, p)) : (S - L * G.z) / 2 - o);
  G.px = cl(G.px, G.ox, G.SW, v.w); G.py = cl(G.py, G.oy, G.SH, v.h);
}
function zoomAt(cx, cy, z) { // cx, cy em pixels de tela
  const [sx, sy] = emTela(cx, cy);
  z = Math.max(1, Math.min(4, z));
  const qx = (sx - G.ox - G.px) / G.z, qy = (sy - G.oy - G.py) / G.z;
  G.px = sx - G.ox - qx * z; G.py = sy - G.oy - qy * z; G.z = z; clampPan();
}
function panBy(dx, dy) { const r = cv.getBoundingClientRect(); G.px += dx / r.width * G.SW; G.py += dy / r.height * G.SH; clampPan(); }
function zoomBy(f, cx, cy) {
  if (G.seguir) G.zmul = Math.max(.5, Math.min(3, G.zmul * f)); else zoomAt(cx, cy, G.z * f);
}
cv.addEventListener('wheel', (e) => { if (!G) return; e.preventDefault();
  zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
const centro = () => { const r = cv.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
$('zIn').onclick = () => zoomBy(1.3, ...centro());
$('zOut').onclick = () => zoomBy(1 / 1.3, ...centro());
$('zSeg').onclick = () => { G.seguir = true; G.zmul = 1; };
$('zFit').onclick = () => { G.seguir = false; G.z = 1; G.px = G.py = 0; clampPan(); };
function camera(dt) {
  if (!G.seguir || G.drag || G.pan || G.pts.size) return;
  const v = vista(G), zf = Math.min(4, Math.max(1, G.SW / v.w * G.zmul));
  const alvo = alvoCamera(G);
  const p = paraVista(G, alvo.x, alvo.y), k = G.cam0 ? 1 : 1 - Math.exp(-dt * 6);
  G.z += (zf - G.z) * k;
  G.px += (v.w / 2 - G.z * p.x - G.px) * k; G.py += (v.h / 2 - G.z * p.y - G.py) * k;
  G.cam0 = false; clampPan();
}

function resize() {
  if (!G) return;
  const st = $('stage'), land = vistaPref === 'h' || (vistaPref === 'auto' && st.clientWidth > st.clientHeight);
  if (land !== !!G.land) { G.land = land; G.z = 1; G.px = G.py = 0; }
  const v = vista(G), s = Math.min(st.clientWidth / v.w, st.clientHeight / v.h), d = window.devicePixelRatio || 1;
  G.s = s; G.SW = st.clientWidth / s; G.SH = st.clientHeight / s; G.ox = (G.SW - v.w) / 2; G.oy = (G.SH - v.h) / 2;
  cv.style.width = st.clientWidth + 'px'; cv.style.height = st.clientHeight + 'px';
  cv.width = Math.round(st.clientWidth * d); cv.height = Math.round(st.clientHeight * d);
  G.cam0 = true; clampPan();
}
addEventListener('resize', resize);
// vista inteira com sobra nas laterais: placar à esquerda e botões à direita, fora da mesa
function layout() {
  const v = vista(G), sobra = (G.SW - v.w * G.z) / 2 * G.s;
  const lados = !G.seguir && G.z <= 1.01 && v.h * G.z * G.s >= G.SH * G.s - 2 && sobra >= 170;
  const g = $('game'); if (g.classList.contains('lados') !== lados) g.classList.toggle('lados', lados);
  g.style.setProperty('--m', sobra + 'px');
}

/* ---------- laço ---------- */
function hud() {
  $('s0').textContent = G.score[0]; $('s1').textContent = G.score[1];
  const t = Math.ceil(G.time), mm = t / 60 | 0, ss = String(t % 60).padStart(2, '0');
  $('clock').textContent = G.ouro ? 'Gol de ouro' : mm + ':' + ss + ' · ' + G.half + 'º tempo';
  const nm = G.looks[G.turn].name, mine = G.mode !== 'local' && G.me === G.turn;
  $('turn').textContent = G.phase === 'cobr' ? (canCobr(G) ? (G.cob ? 'Arraste em volta da bola e toque em "Bater daqui"' : 'Toque na peça que vai cobrar') : 'Aguardando a cobrança')
    : G.phase === 'gk' ? (canGk(G) ? 'Arraste o meio do goleiro; gire pelas pontas' : 'Aguardando o goleiro')
    : G.phase === 'aim' || G.phase === 'moving' ? (mine ? 'Sua vez' : 'Vez de ' + nm) + (G.phase === 'aim' ? ' · ' + Math.max(0, Math.ceil(G.jog)) + ' s' : '') + (G.kicker !== null ? ' · cobrança' : G.bloq !== null ? ' · outra peça deve tocar' : '') + (G.shot ? ' · chute' : '') : '';
  $('turn').classList.toggle('urgente', G.phase === 'aim' && G.jog <= 5); // últimos 5 s em amarelo
  $('bShot').hidden = !(canAct(G) && !G.shot && !G.saida); $('bReady').hidden = !canGk(G); $('bNear').hidden = !(canCobr(G) && !G.cob); $('bBater').hidden = !(canCobr(G) && G.cob);
  if (G.msg.n !== G.seen) { G.seen = G.msg.n; if (G.msg.text) toast(G.msg.text); }
  if (G.phase === 'end' && $('end').hidden) {
    const [a, b] = G.score;
    $('endT').textContent = a === b ? 'Empate' : 'Vitória do ' + G.looks[a > b ? 0 : 1].name;
    $('endP').textContent = G.looks[0].name + ' ' + a + ' x ' + b + ' ' + G.looks[1].name;
    $('end').hidden = false;
    if (G.torneio && G.mode === 'host' && !G.torneio.reportado) { // o anfitrião da partida informa o vencedor ao organizador
      G.torneio.reportado = true; TN.resultado(G.torneio.r, G.torneio.i, a > b ? G.torneio.a : G.torneio.b);
    }
  }
}
let last = 0;
// Toca o que mudou desde o último quadro: vale para anfitrião, convidado (pelo estado recebido) e local.
function sons(t) {
  const toques = G.toques || 0, gols = G.score[0] + G.score[1];
  if (toques !== (G.ouvidoT || 0)) { G.ouvidoT = toques; if (t - (G.ultSom || 0) > 60) { G.ultSom = t; som.toque(); } }
  if (gols !== (G.ouvidoG || 0)) { G.ouvidoG = gols; som.gol(); }
  const q = quemAge(G); // sininho quando a vez passa para você (no mesmo aparelho, a cada troca)
  if (q !== null && q !== G.vezOuvida) { G.vezOuvida = q; if (G.mode === 'local' || q === G.me) som.sininho(); }
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (!G) return;
  if (G.mode === 'guest') {
    if (G.tgt) {
      G.bodies.forEach((b, i) => { b.x += (G.tgt[i][0] - b.x) * .45; b.y += (G.tgt[i][1] - b.y) * .45; });
      G.gk.forEach((g, i) => { g.x += (G.gtgt[i][0] - g.x) * .45; g.y += (G.gtgt[i][1] - g.y) * .45; g.a += (G.gtgt[i][2] - g.a) * .45; g.fora = !!G.gtgt[i][3]; });
    }
  } else {
    if (G.bot !== undefined) botJoga(G, dt);
    simulate(G, dt);
    if (G.mode === 'host' && t - G.sent > 33) { G.sent = t; send(snapshot(G)); }
  }
  if (G.phase === 'gk' && G.fase !== 'gk' && canGk(G)) { G.seguir = true; G.zmul = 1; } // adversário pediu chute: a câmera vai ao seu goleiro, mesmo que você a tivesse soltado
  G.fase = G.phase;
  camera(dt); layout(); draw(ctx, G, cv); hud(); sons(t);
}
requestAnimationFrame(frame);

// convite entra direto: ?sala=CÓDIGO
const conv = new URLSearchParams(location.search).get('sala');
if (conv && /^[A-Za-z0-9]{5}$/.test(conv)) entrarSala(conv.toUpperCase());

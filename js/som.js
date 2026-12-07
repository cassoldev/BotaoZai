// Sons curtos feitos na hora com Web Audio: sem arquivos. O navegador só libera o áudio depois de um toque
// na página, por isso `destravar` roda no primeiro clique.
let ac = null, mudo = false, ruido = null;

export function mutar(m) { mudo = !!m; }
export function destravar() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ac && AC) {
      ac = new AC();
      ruido = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = ruido.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac && ac.state === 'suspended') ac.resume();
  } catch (e) { ac = null; /* sem áudio */ }
}
// Envelope: sobe rápido e cai até quase zero em `dur` segundos.
function saida(t, vol, dur, ataque = .005) {
  const g = ac.createGain();
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  g.connect(ac.destination);
  return g;
}
function tom(freq, dur, vol, quando = 0, tipo = 'sine', ate = freq) {
  const t = ac.currentTime + quando, o = ac.createOscillator();
  o.type = tipo; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(ate, t + dur);
  o.connect(saida(t, vol, dur)); o.start(t); o.stop(t + dur + .05);
}
function chiado(freq, dur, vol, quando = 0, ataque = .002) {
  const t = ac.currentTime + quando, s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = ruido; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .9;
  s.connect(f); f.connect(saida(t, vol, dur, ataque)); s.start(t); s.stop(t + dur + .05);
}

export function toque() { // "tac" de plástico na bola
  if (mudo || !ac) return;
  chiado(2600, .05, .5); tom(520, .07, .25, 0, 'triangle', 240);
}
export function gol() { // apito, acorde subindo e torcida
  if (mudo || !ac) return;
  tom(2350, .35, .18, 0, 'square');
  [523, 659, 784, 1047].forEach((f, i) => tom(f, .45, .2, .3 + i * .11, 'triangle'));
  chiado(900, 1.8, .45, .25, .35);
}
// Sininho de dois tons, o mesmo do Carteado da ZAI e da Zainuca: avisa que é a sua vez.
export function sininho() {
  if (mudo || !ac) return;
  const t = ac.currentTime;
  [660, 880].forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), ini = t + i * .16;
    o.frequency.value = f;
    g.gain.setValueAtTime(.0001, ini); g.gain.exponentialRampToValueAtTime(.2, ini + .02); g.gain.exponentialRampToValueAtTime(.0001, ini + .35);
    o.connect(g); g.connect(ac.destination);
    o.start(ini); o.stop(ini + .4);
  });
}

// Chaves do torneio (mata-mata). Sem DOM nem rede: só sorteio e avanço.
// Jogadores são números 0..n-1. chaves = { rounds: [[{a, b, w}]], fora: [ids que saíram] }.
// a/b = jogadores da partida (null = ainda não definido ou folga), w = vencedor (null = em aberto).

export function montarChaves(n, rand = Math.random) {
  if (n < 2) throw new Error('mínimo de 2 jogadores');
  const embaralhar = (v) => { for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; };
  let tam = 1; while (tam < n) tam *= 2;
  const ids = embaralhar([...Array(n).keys()]), folgas = tam - n;
  let k = 0;
  const r0 = [];
  for (let i = 0; i < tam / 2; i++) r0.push(i < folgas ? { a: ids[k++], b: null, w: null, folga: true } : { a: ids[k++], b: ids[k++], w: null });
  const rounds = [embaralhar(r0)];
  for (let m = tam / 4; m >= 1; m /= 2) rounds.push(Array.from({ length: m }, () => ({ a: null, b: null, w: null })));
  const ch = { rounds, fora: [] };
  avancar(ch);
  return ch;
}

// Propaga vencedores para a rodada seguinte e resolve folgas e jogadores que saíram, até estabilizar.
export function avancar(ch) {
  let mudou = true;
  while (mudou) {
    mudou = false;
    ch.rounds.forEach((rodada, r) => rodada.forEach((p, i) => {
      if (r > 0) {
        const a = ch.rounds[r - 1][2 * i].w, b = ch.rounds[r - 1][2 * i + 1].w;
        if (p.a !== a || p.b !== b) { p.a = a; p.b = b; mudou = true; }
      }
      if (p.w !== null) return;
      const fa = ch.fora.includes(p.a), fb = ch.fora.includes(p.b);
      let w = null;
      if (p.folga) w = p.a;
      else if (p.a !== null && p.b !== null && (fa || fb)) w = fa ? p.b : p.a; // quem saiu perde; se os dois saíram, passa o primeiro
      if (w !== null) { p.w = w; mudou = true; }
    }));
  }
}

// Registra o vencedor de uma partida pronta. Devolve false se o resultado não vale.
export function registrar(ch, r, i, w) {
  const p = ch.rounds[r] && ch.rounds[r][i];
  if (!p || p.w !== null || p.a === null || p.b === null || (w !== p.a && w !== p.b)) return false;
  p.w = w; avancar(ch);
  return true;
}
export function ausente(ch, id) { if (!ch.fora.includes(id)) { ch.fora.push(id); avancar(ch); } }

// Partidas prontas para jogar: os dois jogadores definidos e sem vencedor.
export function prontas(ch) {
  const l = [];
  ch.rounds.forEach((rodada, r) => rodada.forEach((p, i) => { if (p.a !== null && p.b !== null && p.w === null) l.push({ r, i, a: p.a, b: p.b }); }));
  return l;
}
export const campeao = (ch) => ch.rounds[ch.rounds.length - 1][0].w;

const NOMES = ['Final', 'Semifinal', 'Quartas de final', 'Oitavas de final'];
export function nomeDaRodada(ch, r) {
  const falta = ch.rounds.length - 1 - r;
  return falta < NOMES.length ? NOMES[falta] : (r + 1) + 'ª fase';
}

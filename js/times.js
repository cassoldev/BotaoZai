// Aparência do time: validação, cores e salvamento local.
import { FORMS } from './fisica.js';

export const PATS = ['liso', 'listras', 'metade', 'faixa', 'anel', 'pontos'];
export const PATN = { liso: 'Liso', listras: 'Listras', metade: 'Metade', faixa: 'Faixa', anel: 'Anel', pontos: 'Pontos' };
export const DEF = { name: 'Zai FC', c1: '#d6402b', c2: '#f3efe2', pat: 'listras', rim: 'serr', form: '4-4-2', c3: null };
export const RIVAL = { name: 'Visitante', c1: '#2b6fd6', c2: '#f2c230', pat: 'faixa', rim: 'lisa', form: '4-3-3', c3: null };

// Aceita qualquer coisa (localStorage, rede) e devolve um time válido.
export function clean(l) {
  l = l || {};
  const col = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  return {
    name: String(l.name || DEF.name).slice(0, 14), c1: col(l.c1, DEF.c1), c2: col(l.c2, DEF.c2), c3: col(l.c3, null), // c3 = cor da borda, opcional
    pat: PATS.includes(l.pat) ? l.pat : DEF.pat, rim: l.rim === 'lisa' ? 'lisa' : 'serr',
    form: Object.hasOwn(FORMS, l.form) ? l.form : DEF.form,
  };
}
export function loadLook() { try { return clean(JSON.parse(localStorage.getItem('bdz-team'))); } catch (e) { return clean(); } }
export function saveLook(look) { try { localStorage.setItem('bdz-team', JSON.stringify(look)); } catch (e) { /* sem armazenamento */ } }

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
export const lum = (h) => { const [r, g, b] = hex(h); return (.299 * r + .587 * g + .114 * b) / 255; };
export const cdist = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

// Cores principais parecidas: o 2º time inverte as suas.
export function fixColors(L) {
  if (cdist(L[0].c1, L[1].c1) < 110) L[1] = { ...L[1], c1: L[1].c2, c2: L[1].c1 };
  return L;
}

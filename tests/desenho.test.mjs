import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawButton, drawGK } from '../js/desenho.js';
import { clean, PATS, RIMS, MIOLOS, ACABS, GKCS } from '../js/times.js';

// Contexto falso: qualquer método aceita qualquer chamada. Serve para pegar exceções de desenho.
const ctx = () => new Proxy({}, {
  get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});

test('todas as combinações de desenho, borda, marca, acabamento e goleiro desenham sem erro', () => {
  const c = ctx();
  for (const pat of PATS) for (const rim of RIMS) for (const miolo of MIOLOS) for (const brilho of ACABS) for (const c3 of [null, '#f5c518']) {
    drawButton(c, 50, 50, 20, clean({ pat, rim, miolo, brilho, c3 }));
  }
  for (const gkc of GKCS) for (const c3 of [null, '#f5c518']) drawGK(c, 10, 10, clean({ gkc, c3 }), false, 0.4);
});

test('opções novas são validadas', () => {
  const l = clean({ pat: 'x', rim: 'x', miolo: 'x', brilho: 'x', gkc: 'x' });
  assert.deepEqual([l.pat, l.rim, l.miolo, l.brilho, l.gkc], ['listras', 'serr', 'nenhum', 'brilho', 'c2']);
  const k = clean({ pat: 'xadrez', rim: 'hex', miolo: 'estrela', brilho: 'fosco', gkc: 'c1' });
  assert.deepEqual([k.pat, k.rim, k.miolo, k.brilho, k.gkc], ['xadrez', 'hex', 'estrela', 'fosco', 'c1']);
});

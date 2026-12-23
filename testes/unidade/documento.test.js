import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agruparEmParagrafos, formatarEstimativa, formatarTempo } from '../../js/documento.js';
import { comoTexto, gerarDocx, gerarTxt } from '../../js/exportar.js';
import { codigoDoErro } from '../../js/erros.js';

const s = (inicio, fim, texto, falante) => ({ inicio, fim, texto, falante });

test('parágrafos quebram em pausas e em troca de falante', () => {
  const p = agruparEmParagrafos([s(0, 2, 'Um.'), s(2, 4, 'Dois.'), s(8, 9, 'Três.'), s(9, 10, 'Quatro.', 'B')]);
  assert.deepEqual(p.map((x) => x.texto), ['Um. Dois.', 'Três.', 'Quatro.']);
  assert.deepEqual(p.map((x) => x.inicio), [0, 8, 9]);
});

test('tempos', () => {
  assert.equal(formatarTempo(3725.9), '01:02:05');
  assert.equal(formatarEstimativa(30), 'menos de 1 minuto');
  assert.equal(formatarEstimativa(3600 * 2), 'cerca de 2 h');
});

test('marcações só aparecem quando pedidas', async () => {
  const p = [{ inicio: 5, texto: 'Olá' }, { inicio: null, texto: 'sem marca' }];
  assert.equal(comoTexto(p), 'Olá\n\nsem marca');
  assert.equal(comoTexto(p, { tempos: true }), '[00:00:05] Olá\n\nsem marca');
  const bytes = new Uint8Array(await gerarTxt(p).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
});

test('docx é um arquivo zip válido na assinatura', async () => {
  const b = new Uint8Array(await (await gerarDocx([{ inicio: 0, texto: 'Ação & réu <x>' }])).arrayBuffer());
  assert.equal(String.fromCharCode(b[0], b[1]), 'PK');
});

test('classificação de erros', () => {
  assert.equal(codigoDoErro(new RangeError('Array buffer allocation failed')), 'MEMORIA');
  assert.equal(codigoDoErro(new TypeError('Failed to fetch')), 'REDE');
  assert.equal(codigoDoErro(new Error('x')), 'DESCONHECIDO');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transcreverBloco } from '../../js/transcricao/motor.js';
import { ehCreditoInventado, encontrarRepeticao, resumirRepeticao } from '../../js/transcricao/texto.js';

const TAXA = 16000;
const fala = (seg) => Float32Array.from({ length: seg * TAXA }, (_, i) => 0.3 * Math.sin(i * 0.3));

test('tempos são somados ao início do bloco', async () => {
  const r = await transcreverBloco(async () => [{ inicio: 0, fim: 10, texto: ' Bom dia.' }], { inicio: 60, amostras: fala(10) });
  assert.deepEqual(r, [{ inicio: 60, fim: 70, texto: 'Bom dia.' }]);
});

test('silêncio não chega ao modelo', async () => {
  const r = await transcreverBloco(() => assert.fail(), { inicio: 0, amostras: new Float32Array(TAXA) });
  assert.deepEqual(r, []);
});

test('se o modelo para antes do fim, continua de onde parou', async () => {
  const tamanhos = [];
  const reconhecer = async (a) => {
    tamanhos.push(a.length / TAXA);
    return [{ inicio: 0, fim: Math.min(12, a.length / TAXA), texto: `parte ${tamanhos.length}` }];
  };
  const r = await transcreverBloco(reconhecer, { inicio: 0, amostras: fala(30) });
  assert.deepEqual(tamanhos, [30, 18, 6]);
  assert.deepEqual(r.map((s) => [s.inicio, s.fim]), [[0, 12], [12, 24], [24, 30]]);
});

test('repetição: tenta trechos menores e, se persistir, avisa no texto', async () => {
  const loop = Array(30).fill('e aí').join(' ');
  const resolvido = await transcreverBloco(
    async (a) => [{ inicio: 0, fim: null, texto: a.length > 25 * TAXA ? loop : 'texto bom' }],
    { inicio: 0, amostras: fala(30) },
  );
  assert.deepEqual(resolvido.map((s) => s.texto), ['texto bom', 'texto bom']);
  const persistente = await transcreverBloco(async () => [{ inicio: 0, fim: null, texto: loop }], { inicio: 0, amostras: fala(30) });
  assert.ok(persistente.length >= 2);
  for (const s of persistente) assert.equal(s.texto, 'e aí [trecho repetitivo ou inaudível: conferir no áudio]');
});

test('repetições naturais da fala são preservadas', () => {
  for (const t of ['Não, não, não, não, eu não assinei.', 'sim sim sim', 'O réu disse que não, que não, que não sabia.']) {
    assert.equal(encontrarRepeticao(t), null, t);
  }
  assert.equal(resumirRepeticao('Início ' + 'muito obrigado '.repeat(20) + 'fim'), 'Início muito obrigado [trecho repetitivo ou inaudível: conferir no áudio] fim');
});

test('só créditos de legenda inteiros são descartados', () => {
  assert.ok(ehCreditoInventado(' Legendas pela comunidade Amara.org'));
  assert.ok(!ehCreditoInventado('Ele citou as legendas pela comunidade Amara.org no contrato.'));
});

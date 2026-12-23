import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Reamostrador } from '../../js/transcricao/reamostrar.js';

const seno = (freq, taxa, seg) => Float32Array.from({ length: taxa * seg }, (_, i) => Math.sin((2 * Math.PI * freq * i) / taxa));
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

function converter(entrada, taxa, pedaco) {
  const r = new Reamostrador(taxa, 16000);
  const partes = [];
  for (let i = 0; i < entrada.length; i += pedaco) partes.push(...r.processar(entrada.subarray(i, i + pedaco)));
  partes.push(...r.finalizar());
  return Float32Array.from(partes);
}

for (const taxa of [8000, 16000, 24000, 44100, 48000, 96000]) {
  test(`${taxa} Hz -> 16 kHz preserva duração, volume e fase`, () => {
    const saida = converter(seno(1000, taxa, 2), taxa, 960);
    assert.equal(saida.length, 32000);
    const ideal = seno(1000, 16000, 2);
    let erro = 0;
    for (let i = 200; i < 31800; i++) erro = Math.max(erro, Math.abs(saida[i] - ideal[i]));
    assert.ok(erro < 0.01, `erro máximo ${erro}`);
  });
}

test('frequências acima de 8 kHz são filtradas', () => {
  assert.ok(rms(converter(seno(10000, 48000, 1), 48000, 960).slice(200, -200)) < 0.01);
});

test('o tamanho dos pedaços não altera o resultado', () => {
  const x = seno(440, 44100, 1);
  assert.deepEqual(converter(x, 44100, 7), converter(x, 44100, 44100));
});

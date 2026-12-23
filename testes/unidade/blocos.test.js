import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirEmBlocos, ehSilencio } from '../../js/transcricao/blocos.js';

const TAXA = 16000;
const fala = (seg) => Float32Array.from({ length: seg * TAXA }, (_, i) => 0.3 * Math.sin(i * 0.3) + 1e-4);

async function blocosDe(audio, pedaco = 5000) {
  const pedacos = [];
  for (let i = 0; i < audio.length; i += pedaco) pedacos.push(audio.subarray(i, i + pedaco));
  return Array.fromAsync(dividirEmBlocos(pedacos));
}

test('nada se perde nem se repete, e nenhum bloco passa de 30 s', async () => {
  const audio = Float32Array.from({ length: 95 * TAXA }, () => Math.random() - 0.5);
  for (const pedaco of [777, 5000, audio.length]) {
    const blocos = await blocosDe(audio, pedaco);
    let pos = 0;
    for (const b of blocos) {
      assert.equal(b.inicio, pos / TAXA);
      assert.ok(b.amostras.length <= 30 * TAXA);
      assert.deepEqual(b.amostras, audio.slice(pos, pos + b.amostras.length));
      pos += b.amostras.length;
    }
    assert.equal(pos, audio.length);
  }
});

test('corta dentro da pausa', async () => {
  const audio = fala(60);
  audio.fill(0, 24 * TAXA, 25 * TAXA);
  const [b] = await blocosDe(audio);
  const corte = b.amostras.length / TAXA;
  assert.ok(corte > 24 && corte < 25, `corte em ${corte}`);
});

test('áudio curto vira um bloco só; vazio, nenhum', async () => {
  assert.equal((await blocosDe(fala(3))).length, 1);
  assert.equal((await blocosDe(new Float32Array(0))).length, 0);
});

test('silêncio é reconhecido sem descartar fala baixa', () => {
  assert.equal(ehSilencio(new Float32Array(TAXA)), true);
  const baixa = new Float32Array(TAXA * 5);
  baixa.set(fala(1).map((v) => v * 0.01), 2 * TAXA);
  assert.equal(ehSilencio(baixa), false);
});

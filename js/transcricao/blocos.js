// Divide o áudio em blocos de até 30 s (a janela do Whisper), cortando nos
// pontos mais silenciosos para não partir palavras ao meio.

import { TAXA } from '../config.js';

const MAXIMO = 30 * TAXA;
const MINIMO = 20 * TAXA; // o corte é procurado entre 20 s e 30 s
const QUADRO = 0.02 * TAXA;
const QUADROS_JANELA = 15; // 300 ms

/** Abaixo disto (cerca de -60 dBFS) não há fala nem baixa: o bloco é silêncio. */
const LIMIAR_SILENCIO = 0.001;

function energiaPorQuadro(amostras) {
  const e = new Float32Array(Math.floor(amostras.length / QUADRO));
  for (let q = 0; q < e.length; q++) {
    let soma = 0;
    for (let i = q * QUADRO, fim = i + QUADRO; i < fim; i++) soma += amostras[i] * amostras[i];
    e[q] = soma / QUADRO;
  }
  return e;
}

/** Volume RMS do trecho de 100 ms mais alto. */
export function volumeMaximo(amostras) {
  const e = energiaPorQuadro(amostras);
  if (!e.length) return 0;
  let maior = 0;
  for (let q = 0; q < e.length; q += 5) {
    let soma = 0;
    const fim = Math.min(q + 5, e.length);
    for (let i = q; i < fim; i++) soma += e[i];
    maior = Math.max(maior, soma / (fim - q));
  }
  return Math.sqrt(maior);
}

export const ehSilencio = (amostras) => volumeMaximo(amostras) < LIMIAR_SILENCIO;

/** Índice da amostra mais adequada para cortar entre `de` e `ate`. */
export function pontoDeCorte(amostras, de, ate) {
  const e = energiaPorQuadro(amostras.subarray(de, ate));
  if (e.length <= QUADROS_JANELA) return ate;
  let soma = 0;
  let menor = Infinity;
  let melhor = 0;
  for (let q = 0; q < e.length; q++) {
    soma += e[q];
    if (q >= QUADROS_JANELA) soma -= e[q - QUADROS_JANELA];
    // `<=` prefere o corte mais tardio, que gera blocos mais longos.
    if (q >= QUADROS_JANELA - 1 && soma <= menor) {
      menor = soma;
      melhor = q;
    }
  }
  return de + Math.round((melhor + 1 - QUADROS_JANELA / 2) * QUADRO);
}

/**
 * Recebe pedaços de áudio de qualquer tamanho (iterável assíncrono) e produz
 * { inicio, amostras }, com `inicio` em segundos.
 */
export async function* dividirEmBlocos(pedacos) {
  let buffer = new Float32Array(MAXIMO * 2);
  let usado = 0;
  let inicio = 0; // em amostras

  function* retirar(final) {
    while (usado >= MAXIMO || (final && usado > 0)) {
      const corte = usado > MAXIMO || !final ? pontoDeCorte(buffer.subarray(0, usado), MINIMO, MAXIMO) : usado;
      yield { inicio: inicio / TAXA, amostras: buffer.slice(0, corte) };
      buffer.copyWithin(0, corte, usado);
      usado -= corte;
      inicio += corte;
    }
  }

  for await (const pedaco of pedacos) {
    for (let i = 0; i < pedaco.length; ) {
      const n = Math.min(pedaco.length - i, buffer.length - usado);
      buffer.set(pedaco.subarray(i, i + n), usado);
      usado += n;
      i += n;
      yield* retirar(false);
    }
  }
  yield* retirar(true);
}

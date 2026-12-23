// Transcreve um bloco de até 30 s. Recebe a função `reconhecer`, o que mantém
// esta lógica independente do modelo e testável sem ele.

import { TAXA } from '../config.js';
import { ehSilencio, pontoDeCorte, volumeMaximo } from './blocos.js';
import { ehCreditoInventado, encontrarRepeticao, resumirRepeticao } from './texto.js';

const RESTO_MINIMO = 2; // s
const DIVISAO_MINIMA = 6; // s

/**
 * @param {(amostras: Float32Array) => Promise<{inicio:number, fim:number|null, texto:string}[]>} reconhecer
 * @returns {Promise<{inicio:number, fim:number, texto:string}[]>} tempos relativos ao áudio inteiro
 */
export async function transcreverBloco(reconhecer, { inicio, amostras }) {
  const saida = [];
  let pos = 0;
  while (pos < amostras.length) {
    const trecho = amostras.subarray(pos);
    if (ehSilencio(trecho)) break;
    const base = inicio + pos / TAXA;
    const duracao = trecho.length / TAXA;
    const brutos = await reconhecer(trecho);

    if (encontrarRepeticao(brutos.map((s) => s.texto).join(' ')) && duracao >= DIVISAO_MINIMA) {
      // O modelo travou repetindo. Trechos menores costumam resolver.
      const meio = pontoDeCorte(trecho, Math.floor(trecho.length * 0.3), Math.floor(trecho.length * 0.7));
      saida.push(
        ...(await transcreverBloco(reconhecer, { inicio: base, amostras: trecho.subarray(0, meio) })),
        ...(await transcreverBloco(reconhecer, { inicio: base + meio / TAXA, amostras: trecho.subarray(meio) })),
      );
      break;
    }

    const segmentos = brutos
      .map((s) => ({ inicio: s.inicio, fim: Math.min(s.fim ?? duracao, duracao), texto: s.texto.trim() }))
      .filter((s) => s.texto && !ehCreditoInventado(s.texto));
    for (const s of juntarRepetidos(segmentos)) {
      saida.push({ inicio: base + s.inicio, fim: base + s.fim, texto: s.texto });
    }

    // Às vezes o modelo encerra antes do fim do bloco. Se ainda houver fala
    // depois do último trecho reconhecido, continua dali para não perder conteúdo.
    const ultimo = brutos.at(-1)?.fim;
    if (ultimo == null || ultimo < 1 || duracao - ultimo < RESTO_MINIMO) break;
    const corte = Math.round(ultimo * TAXA);
    const falaRestante = volumeMaximo(trecho.subarray(corte)) > volumeMaximo(trecho.subarray(0, corte)) * 0.25;
    if (!falaRestante) break;
    pos += corte;
  }
  return saida;
}

function juntarRepetidos(segmentos) {
  const texto = segmentos.map((s) => s.texto).join(' ');
  if (!encontrarRepeticao(texto)) return segmentos;
  return [{ inicio: segmentos[0].inicio, fim: segmentos.at(-1).fim, texto: resumirRepeticao(texto) }];
}

// Tratamento do que o modelo devolve para cada bloco.

/**
 * Créditos de legenda que o Whisper em português "inventa" em trechos sem fala,
 * por ter sido treinado com legendas de vídeo.
 */
const CREDITOS = [
  /^legendas? (pela|da) comunidade (de )?amara\.?org\.?$/i,
  /^legendas? (por )?adriana zanotto\.?$/i,
  /^transcrição e legendas (pela|por) .*amara\.?org\.?$/i,
];

export const ehCreditoInventado = (texto) => CREDITOS.some((r) => r.test(texto.trim()));

const normalizar = (p) => p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Procura uma sequência de 1 a 12 palavras repetida muitas vezes seguidas, sinal
 * de que o modelo travou. Repetições naturais ("não, não, não") passam.
 */
export function encontrarRepeticao(texto) {
  const palavras = texto.trim().split(/\s+/);
  const norm = palavras.map(normalizar);
  for (let n = 1; n <= 12; n++) {
    const minimo = Math.max(4, Math.ceil(10 / n));
    let iguais = 0;
    for (let i = n; i < norm.length; i++) {
      iguais = norm[i] === norm[i - n] ? iguais + 1 : 0;
      if (iguais >= n * (minimo - 1)) {
        let fim = i + 1;
        while (fim < norm.length && norm[fim] === norm[fim - n]) fim++;
        return { palavras, inicio: i + 1 - iguais - n, tamanho: n, fim };
      }
    }
  }
  return null;
}

/** Troca a repetição por uma ocorrência e um aviso visível para conferência. */
export function resumirRepeticao(texto) {
  let r;
  while ((r = encontrarRepeticao(texto))) {
    texto = [
      ...r.palavras.slice(0, r.inicio + r.tamanho),
      '[trecho repetitivo ou inaudível: conferir no áudio]',
      ...r.palavras.slice(r.fim),
    ].join(' ');
  }
  return texto;
}

// Modelo de dados da transcrição, independente da tela.
//
// Segmento: { inicio, fim, texto, falante? }   (tempos em segundos)
// Parágrafo: { inicio, fim, texto, falante? }
//
// `falante` ainda não é preenchido por ninguém. Uma futura identificação de
// quem fala só precisa preenchê-lo nos segmentos: o agrupamento já abre um
// parágrafo novo quando ele muda.

const PAUSA_LONGA = 2; // s
const TAMANHO_ALVO = 350; // caracteres
const TAMANHO_MAXIMO = 800;

export function agruparEmParagrafos(segmentos) {
  const paragrafos = [];
  let atual = null;
  for (const s of segmentos) {
    const texto = s.texto.trim();
    if (!texto) continue;
    const fimDeFrase = atual && /[.!?…]["”»)]?$/.test(atual.texto);
    const quebrar =
      !atual ||
      s.falante !== atual.falante ||
      s.inicio - atual.fim >= PAUSA_LONGA ||
      (fimDeFrase && atual.texto.length >= TAMANHO_ALVO) ||
      atual.texto.length >= TAMANHO_MAXIMO;
    if (quebrar) {
      atual = { inicio: s.inicio, fim: s.fim, texto, falante: s.falante };
      paragrafos.push(atual);
    } else {
      atual.texto += ` ${texto}`;
      atual.fim = s.fim;
    }
  }
  return paragrafos;
}

/** 3725.4 -> "01:02:05" */
export function formatarTempo(segundos) {
  const t = Math.max(0, Math.floor(segundos || 0));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

/** Duração por extenso e aproximada, para a estimativa de tempo. */
export function formatarEstimativa(segundos) {
  if (segundos < 60) return 'menos de 1 minuto';
  const min = Math.round(segundos / 60);
  if (min < 60) return `cerca de ${min} ${min === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return `cerca de ${h} h${resto ? ` ${resto} min` : ''}`;
}

// Leitura do arquivo: abre o formato, decodifica aos poucos (WebCodecs) e
// entrega áudio mono a 16 kHz. Uma reunião de horas nunca fica inteira na memória.

import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from '../../vendor/mediabunny/mediabunny.min.mjs';
import { TAXA } from '../config.js';
import { ErroApp } from '../erros.js';
import { Reamostrador } from './reamostrar.js';

const LACUNA_MINIMA = 0.05; // s

/**
 * Devolve { duracao, pedacos } ou `null` quando este navegador não consegue
 * decodificar em fluxo (a página tenta então o decodificador comum).
 */
export async function abrirAudio(arquivo) {
  if (!arquivo.size) throw new ErroApp('VAZIO');
  const entrada = new Input({ formats: ALL_FORMATS, source: new BlobSource(arquivo) });
  if (!(await entrada.canRead())) return null;
  const faixa = await entrada.getPrimaryAudioTrack();
  if (!faixa) throw new ErroApp('SEM_AUDIO');
  if (typeof AudioDecoder === 'undefined' || !(await faixa.canDecode())) return null;
  const duracao = await faixa.computeDuration();
  return { duracao, pedacos: decodificar(faixa) };
}

async function* decodificar(faixa) {
  let reamostrador = null;
  let taxa = 0;
  let posicao = 0; // s de áudio já entregues ao reamostrador

  for await (const amostra of new AudioSampleSink(faixa).samples()) {
    let mono;
    let inicio;
    try {
      if (amostra.sampleRate !== taxa) {
        if (reamostrador) yield reamostrador.finalizar();
        taxa = amostra.sampleRate;
        reamostrador = new Reamostrador(taxa, TAXA);
      }
      inicio = amostra.timestamp;
      mono = misturar(amostra);
    } finally {
      amostra.close();
    }
    // Lacunas no arquivo viram silêncio, para as marcações de tempo baterem.
    if (inicio - posicao > LACUNA_MINIMA) {
      let faltam = Math.round((inicio - posicao) * taxa);
      posicao += faltam / taxa;
      while (faltam > 0) {
        const n = Math.min(faltam, taxa * 10);
        yield reamostrador.processar(new Float32Array(n));
        faltam -= n;
      }
    }
    // Descarta o que vier antes do instante zero (preparação do codec).
    const descartar = inicio < 0 ? Math.min(mono.length, Math.round(-inicio * taxa)) : 0;
    mono = mono.subarray(descartar);
    posicao += mono.length / taxa;
    yield reamostrador.processar(mono);
  }
  if (reamostrador) yield reamostrador.finalizar();
}

function misturar(amostra) {
  const quadros = amostra.numberOfFrames;
  const canais = amostra.numberOfChannels;
  const mono = new Float32Array(quadros);
  amostra.copyTo(mono, { planeIndex: 0, format: 'f32-planar' });
  if (canais === 1) return mono;
  const plano = new Float32Array(quadros);
  for (let c = 1; c < canais; c++) {
    amostra.copyTo(plano, { planeIndex: c, format: 'f32-planar' });
    for (let i = 0; i < quadros; i++) mono[i] += plano[i];
  }
  for (let i = 0; i < quadros; i++) mono[i] /= canais;
  return mono;
}

// Cria o worker e, quando necessário, decodifica pelo caminho alternativo.

import { TAXA } from './config.js';
import { ErroApp } from './erros.js';

/**
 * O worker nasce de um blob para herdar a Content-Security-Policy da página:
 * assim o bloqueio de conexões vale nele mesmo sem o service worker.
 */
export function criarWorker() {
  const url = new URL('./transcricao/worker.js', import.meta.url).href;
  // Pedidos que chegam antes de o módulo terminar de carregar ficam guardados.
  const codigo = `
    const pendentes = [];
    self.onmessage = (e) => pendentes.push(e);
    import(${JSON.stringify(url)}).then(
      () => pendentes.forEach((e) => self.onmessage(e)),
      (e) => self.postMessage({ tipo: 'erro', codigo: 'NAVEGADOR', detalhe: String(e) }),
    );`;
  const blob = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
  const worker = new Worker(blob, { type: 'module' });
  setTimeout(() => URL.revokeObjectURL(blob), 30_000);
  return worker;
}

/** Decodificador comum do navegador: aceita mais formatos, mas usa mais memória. */
export async function decodificarNaPagina(arquivo) {
  let audio;
  try {
    audio = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(await arquivo.arrayBuffer());
  } catch (e) {
    throw new ErroApp('LEITURA', String(e));
  }
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const canal = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += canal[i] / audio.numberOfChannels;
  }
  return mono;
}

// Web Worker: decodifica o áudio e roda o Whisper fora da página, que continua
// respondendo. Atende um pedido por vez; cancelar é encerrar o worker.
//
// Página -> worker: { arquivo, amostras?, modelo, dispositivo }
// Worker -> página: { tipo: 'baixando' | 'carregando' | 'pronto' | 'inicio' |
//                     'parcial' | 'concluido' | 'decodificar' | 'erro', ... }

import { env, pipeline } from '../../vendor/transformers/transformers.min.js';
import { IDIOMA, TAXA, modeloPorId } from '../config.js';
import { ErroApp, codigoDoErro } from '../erros.js';
import { abrirAudio } from './audio.js';
import { dividirEmBlocos } from './blocos.js';
import { transcreverBloco } from './motor.js';

const vendor = new URL('../../vendor/onnxruntime/', import.meta.url).href;
env.allowLocalModels = false;
env.useWasmCache = false; // o próprio navegador já guarda os arquivos do site
env.backends.onnx.wasm.wasmPaths = {
  mjs: `${vendor}ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${vendor}ort-wasm-simd-threaded.asyncify.wasm`,
};
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated
  ? Math.max(1, Math.min(8, Math.ceil(navigator.hardwareConcurrency / 2)))
  : 1;

const enviar = (tipo, dados = {}) => self.postMessage({ tipo, ...dados });

let carregado = null; // { chave, reconhecedor, dispositivo }

async function carregarModelo(idModelo, dispositivo) {
  const chave = `${idModelo}/${dispositivo}`;
  if (carregado?.chave === chave) return carregado;
  await carregado?.reconhecedor.dispose();
  carregado = null;

  const modelo = modeloPorId(idModelo);
  const variante = dispositivo === 'webgpu' ? modelo.gpu : modelo.cpu;
  const arquivos = new Map();
  let completo = false;
  const reconhecedor = await pipeline('automatic-speech-recognition', modelo.repo, {
    revision: modelo.revisao,
    device: dispositivo,
    dtype: variante.dtype,
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return;
      arquivos.set(p.file, p);
      let baixado = 0;
      for (const a of arquivos.values()) baixado += a.loaded;
      // O total vem da configuração: a lista de arquivos só é conhecida aos poucos.
      const total = variante.mb * 1e6;
      if (baixado < total * 0.995) enviar('baixando', { baixado, total });
      else if (!completo) {
        completo = true;
        enviar('carregando');
      }
    },
  });
  carregado = { chave, reconhecedor, dispositivo };
  return carregado;
}

function criarReconhecer(reconhecedor) {
  return async (amostras) => {
    const { chunks = [] } = await reconhecedor(amostras, {
      language: IDIOMA,
      task: 'transcribe',
      return_timestamps: true,
    });
    return chunks.map((c) => ({ inicio: c.timestamp[0] ?? 0, fim: c.timestamp[1], texto: c.text }));
  };
}

async function executar({ arquivo, amostras, modelo, dispositivo }) {
  // Abre o áudio antes de baixar o modelo: arquivo ruim falha na hora.
  let audio;
  if (amostras) {
    audio = { duracao: amostras.length / TAXA, pedacos: [amostras] };
  } else {
    try {
      audio = await abrirAudio(arquivo);
    } catch (e) {
      throw new ErroApp(codigoDoErro(e, 'LEITURA'), String(e?.message ?? e));
    }
    if (!audio) return enviar('decodificar');
  }

  enviar('carregando');
  let motor;
  const usarCpu = async (erro) => {
    if (motor?.dispositivo === 'wasm' || dispositivo === 'wasm' || codigoDoErro(erro) === 'REDE') throw erro;
    console.warn('WebGPU falhou; usando o processador.', erro);
    dispositivo = 'wasm';
    enviar('troca');
    motor = await carregarModelo(modelo, 'wasm');
    enviar('pronto', { dispositivo: 'wasm' });
  };
  try {
    motor = await carregarModelo(modelo, dispositivo);
    enviar('pronto', { dispositivo });
  } catch (e) {
    await usarCpu(e);
  }

  enviar('inicio', { duracao: audio.duracao });
  let processado = 0;
  const blocos = dividirEmBlocos(lerComErroClaro(audio.pedacos));
  for await (const bloco of blocos) {
    let segmentos;
    try {
      segmentos = await transcreverBloco(criarReconhecer(motor.reconhecedor), bloco);
    } catch (e) {
      await usarCpu(e);
      segmentos = await transcreverBloco(criarReconhecer(motor.reconhecedor), bloco);
    }
    processado = bloco.inicio + bloco.amostras.length / TAXA;
    enviar('parcial', { segmentos, processado });
  }
  if (!processado) throw new ErroApp('SEM_AUDIO');
  enviar('concluido', { duracao: processado });
}

async function* lerComErroClaro(pedacos) {
  try {
    yield* pedacos;
  } catch (e) {
    throw new ErroApp(codigoDoErro(e, 'LEITURA'), String(e?.message ?? e));
  }
}

self.onmessage = async ({ data }) => {
  try {
    await executar(data);
  } catch (e) {
    console.error(e);
    enviar('erro', { codigo: codigoDoErro(e), detalhe: String(e?.message ?? e) });
  }
};

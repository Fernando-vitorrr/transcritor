// Página principal: liga os controles, mantém a fila e conversa com o worker.

import { EXTENSOES, MODELOS, modeloPorId } from './config.js';
import { ativarIsolamento, detectarGpu, dispositivoPara, modeloBaixado, navegadorSuportado } from './ambiente.js';
import { Cartao } from './cartao.js';
import { codigoDoErro, mensagemDeErro } from './erros.js';
import { criarWorker, decodificarNaPagina } from './trabalhador.js';

const $ = (id) => document.getElementById(id);
const fila = [];
let atual = null; // cartão em processamento
let worker = null;
let gpu = { webgpu: false, f16: false };
let travaDeTela = null;

// ---------- Modelos ----------

const modeloEscolhido = () => modeloPorId(document.querySelector('input[name=modelo]:checked').value);
const dispositivoDe = (modelo) => dispositivoPara(modelo, gpu, $('processamento').value);

function montarModelos() {
  for (const m of MODELOS) {
    const rotulo = document.createElement('label');
    rotulo.className = 'modelo';
    rotulo.innerHTML = '<span class="nome"><input type="radio" name="modelo"></span><p></p><p class="tamanho"></p>';
    const radio = rotulo.querySelector('input');
    radio.value = m.id;
    radio.checked = Boolean(m.padrao);
    rotulo.querySelector('.nome').append(m.nome + (m.padrao ? ' (padrão)' : ''));
    rotulo.querySelector('p').textContent = m.descricao;
    rotulo.dataset.modelo = m.id;
    $('modelos').append(rotulo);
  }
}

async function atualizarModelos() {
  for (const m of MODELOS) {
    const dispositivo = dispositivoDe(m);
    const { mb } = dispositivo === 'webgpu' ? m.gpu : m.cpu;
    const rotulo = document.querySelector(`[data-modelo=${m.id}]`);
    const lento = m.pesado && dispositivo === 'wasm' ? ' Neste computador, pode levar várias vezes a duração do áudio.' : '';
    rotulo.querySelector('p').textContent = m.descricao + lento;
    rotulo.querySelector('.tamanho').textContent = (await modeloBaixado(m, dispositivo))
      ? 'Já baixado'
      : `Download: cerca de ${mb.toLocaleString('pt-BR')} MB`;
  }
}

// ---------- Fila ----------

function adicionar(arquivos) {
  const rejeitados = [];
  for (const arquivo of arquivos) {
    const extensao = arquivo.name.split('.').pop().toLowerCase();
    if (!EXTENSOES.includes(extensao) && !/^(audio|video)\//.test(arquivo.type)) {
      rejeitados.push(`${arquivo.name}: ${mensagemDeErro('FORMATO')}`);
      continue;
    }
    const cartao = new Cartao(arquivo, {
      comTempos: () => $('tempos').checked,
      aoCancelar: cancelar,
      aoRemover: remover,
      aoRefazer: (c) => {
        c.reiniciar();
        proximo();
      },
    });
    fila.push(cartao);
    $('fila').append(cartao.el);
  }
  $('rejeitados').hidden = !rejeitados.length;
  $('rejeitados').replaceChildren(
    ...rejeitados.map((t) => Object.assign(document.createElement('p'), { textContent: t })),
  );
  atualizarControles();
}

function remover(cartao) {
  fila.splice(fila.indexOf(cartao), 1);
  cartao.el.remove();
  atualizarControles();
}

function atualizarControles() {
  const aguardando = fila.filter((c) => c.estado === 'aguardando').length;
  $('iniciar').disabled = Boolean(atual) || !aguardando;
  $('iniciar').textContent = atual ? 'Transcrevendo…' : aguardando > 1 ? `Transcrever ${aguardando} áudios` : 'Transcrever';
  $('modelos').disabled = $('processamento').disabled = Boolean(atual);
}

/** Inicia o próximo da fila, se nada estiver em andamento. */
function proximo() {
  if (atual) return;
  atual = fila.find((c) => c.estado === 'aguardando') ?? null;
  atualizarControles();
  manterTelaLigada(Boolean(atual));
  if (!atual) return;
  const modelo = modeloEscolhido();
  atual.mudar('preparando');
  enviar({ arquivo: atual.arquivo, modelo: modelo.id, dispositivo: dispositivoDe(modelo) });
}

function encerrarAtual() {
  atual = null;
  $('painel-modelo').hidden = true;
  atualizarModelos();
  proximo();
}

function cancelar(cartao) {
  if (cartao !== atual) return;
  descartarWorker();
  cartao.interromper('interrompido', 'Transcrição cancelada.');
  encerrarAtual();
}

// ---------- Worker ----------

function descartarWorker() {
  worker?.terminate();
  worker = null;
}

function enviar(pedido) {
  if (!worker) {
    worker = criarWorker();
    worker.onmessage = ({ data }) => receber(data, pedido);
    worker.onerror = (e) => falhar(codigoDoErro(e), e.message);
  }
  worker.onmessage = ({ data }) => receber(data, pedido);
  worker.postMessage(pedido, pedido.amostras ? [pedido.amostras.buffer] : []);
}

function falhar(codigo, detalhe) {
  if (!atual) return;
  console.error(codigo, detalhe);
  descartarWorker(); // libera a memória e evita reaproveitar um estado ruim
  atual.interromper('erro', mensagemDeErro(codigo));
  encerrarAtual();
}

async function receber(msg, pedido) {
  if (!atual) return;
  switch (msg.tipo) {
    case 'baixando':
      mostrarPainel('Baixando o modelo (só no primeiro uso)', msg.baixado / msg.total, `${Math.round(msg.baixado / 1e6)} de ${Math.round(msg.total / 1e6)} MB`);
      atual.$('.estado').textContent = 'Aguardando o download do modelo…';
      break;
    case 'troca':
      mostrarPainel('A placa de vídeo não deu conta. Continuando com o processador…');
      break;
    case 'carregando':
      mostrarPainel('Carregando o modelo na memória…');
      atual.$('.estado').textContent = 'Preparando…';
      break;
    case 'pronto':
      $('painel-modelo').hidden = true;
      $('ambiente').textContent = `Em uso agora: ${msg.dispositivo === 'webgpu' ? 'placa de vídeo' : 'processador'}.`;
      break;
    case 'inicio':
      atual.iniciar(msg.duracao);
      break;
    case 'parcial':
      atual.acrescentar(msg.segmentos, msg.processado);
      break;
    case 'concluido':
      atual.concluir();
      encerrarAtual();
      break;
    case 'decodificar': {
      const cartao = atual;
      try {
        const amostras = await decodificarNaPagina(cartao.arquivo);
        if (cartao === atual) enviar({ ...pedido, arquivo: null, amostras });
      } catch (e) {
        if (cartao === atual) falhar(codigoDoErro(e), e.detalhe);
      }
      break;
    }
    case 'erro':
      falhar(msg.codigo, msg.detalhe);
      break;
  }
}

function mostrarPainel(texto, fracao = null, valor = '') {
  $('painel-modelo').hidden = false;
  if ($('modelo-texto').textContent !== texto) $('modelo-texto').textContent = texto;
  $('modelo-valor').textContent = valor;
  if (fracao == null) $('modelo-barra').removeAttribute('value');
  else $('modelo-barra').value = Math.min(1, fracao);
}

// ---------- Navegador ----------

/** Evita que o computador suspenda no meio de uma transcrição longa. */
async function manterTelaLigada(sim) {
  try {
    if (sim && !travaDeTela && document.visibilityState === 'visible') {
      travaDeTela = await navigator.wakeLock?.request('screen');
      travaDeTela?.addEventListener('release', () => (travaDeTela = null));
    } else if (!sim) {
      await travaDeTela?.release();
    }
  } catch {
    // Recurso opcional.
  }
}

function ligarEventos() {
  const area = $('area');
  $('arquivos').addEventListener('change', (e) => {
    adicionar(e.target.files);
    e.target.value = '';
  });
  // A página inteira aceita arquivos: soltar fora da área não abre o áudio no navegador.
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    area.classList.add('sobre');
  });
  document.addEventListener('dragleave', (e) => !e.relatedTarget && area.classList.remove('sobre'));
  document.addEventListener('drop', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    area.classList.remove('sobre');
    adicionar(e.dataTransfer.files);
  });
  $('iniciar').addEventListener('click', () => {
    navigator.storage?.persist?.(); // pede ao navegador que não descarte o modelo salvo
    import('../vendor/docx/docx.mjs').catch(() => {}); // já deixa pronto, para baixar mesmo sem internet
    proximo();
  });
  $('tempos').addEventListener('change', (e) => document.body.classList.toggle('com-tempos', e.target.checked));
  $('processamento').addEventListener('change', atualizarModelos);
  document.addEventListener('visibilitychange', () => manterTelaLigada(Boolean(atual)));
  window.addEventListener('beforeunload', (e) => {
    if (atual || fila.some((c) => c.pendente)) e.preventDefault();
  });
}

function avisarNavegador() {
  const aviso = $('aviso-navegador');
  if (!navegadorSuportado()) {
    aviso.textContent = mensagemDeErro('NAVEGADOR');
    aviso.classList.add('erro');
    aviso.hidden = false;
    $('arquivos').disabled = true;
    return false;
  }
  const chromium = navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium') ?? /Chrome\//.test(navigator.userAgent);
  if (!chromium) {
    aviso.textContent = 'Este navegador pode ser mais lento ou não abrir alguns formatos. Prefira o Chrome ou o Edge atualizado, no computador.';
    aviso.hidden = false;
  }
  return true;
}

async function iniciar() {
  montarModelos();
  if (!avisarNavegador()) return;
  $('tempos').checked = false;
  ligarEventos();
  ativarIsolamento(() => !fila.length);
  gpu = await detectarGpu();
  $('ambiente').textContent = gpu.webgpu
    ? 'Placa de vídeo compatível encontrada.'
    : 'Placa de vídeo compatível não encontrada: o processador será usado.';
  await atualizarModelos();
}

iniciar();

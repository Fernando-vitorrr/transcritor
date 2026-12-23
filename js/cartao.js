// Cartão de um arquivo na fila: andamento, texto e botões.

import { Editor } from './editor.js';
import { agruparEmParagrafos, formatarEstimativa, formatarTempo } from './documento.js';
import { baixar, comoTexto, gerarDocx, gerarTxt } from './exportar.js';

const tamanho = (bytes) =>
  bytes >= 1e6
    ? `${(bytes / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

export class Cartao {
  /** @param {{ comTempos: () => boolean, aoCancelar, aoRefazer, aoRemover }} acoes */
  constructor(arquivo, acoes) {
    this.arquivo = arquivo;
    this.segmentos = [];
    this.pendente = false; // há texto ainda não copiado nem baixado
    this.acoes = acoes;

    this.el = document.getElementById('modelo-cartao').content.firstElementChild.cloneNode(true);
    this.$ = (s) => this.el.querySelector(s);
    this.$('h3').textContent = arquivo.name;
    this.$('.meta').textContent = tamanho(arquivo.size);
    this.editor = new Editor(this.$('.texto'), () => {
      this.pendente = true;
    });
    this.el.addEventListener('click', (e) => {
      const acao = e.target.closest('[data-acao]')?.dataset.acao;
      if (acao) this.#executar(acao, e.target);
    });
    this.mudar('aguardando');
  }

  get nomeBase() {
    return this.arquivo.name.replace(/\.[^.]+$/, '') || 'transcricao';
  }

  /** estado: aguardando | preparando | transcrevendo | concluido | interrompido | erro */
  mudar(estado, texto) {
    this.estado = estado;
    const ativo = estado === 'preparando' || estado === 'transcrevendo';
    const TEXTOS = {
      aguardando: 'Na fila.',
      preparando: 'Preparando…',
      transcrevendo: 'Transcrevendo…',
      concluido: 'Transcrição concluída. Clique no texto para corrigir.',
      interrompido: 'Transcrição interrompida.',
    };
    this.$('.estado').textContent = texto ?? TEXTOS[estado] ?? '';
    this.el.classList.toggle('erro', estado === 'erro');
    this.$('.andamento').hidden = !ativo;
    this.$('[data-acao=cancelar]').hidden = !ativo;
    this.$('[data-acao=remover]').hidden = ativo;
    this.$('[data-acao=refazer]').hidden = ativo || estado === 'aguardando';
    this.$('.resultado').hidden = !this.segmentos.length;
    this.$('.saidas').hidden = ativo;
    this.editor.editavel = !ativo;
    if (estado === 'preparando') {
      this.$('progress').removeAttribute('value');
      this.$('.porcento').textContent = '';
      this.$('.restante').textContent = '';
    }
  }

  reiniciar() {
    this.segmentos = [];
    this.pendente = false;
    this.editor.limpar();
    this.mudar('aguardando');
  }

  iniciar(duracao) {
    this.duracao = duracao;
    this.inicioRelogio = performance.now();
    this.$('.meta').textContent = `${tamanho(this.arquivo.size)} · ${formatarTempo(duracao)}`;
    this.mudar('transcrevendo');
    this.$('.restante').textContent = 'Calculando o tempo restante…';
  }

  acrescentar(segmentos, processado) {
    this.processado = processado;
    if (segmentos.length) {
      this.segmentos.push(...segmentos);
      this.pendente = true;
      this.$('.resultado').hidden = false;
      this.editor.mostrar(agruparEmParagrafos(this.segmentos));
    }
    const fracao = Math.min(1, processado / this.duracao);
    this.$('progress').value = fracao;
    this.$('.porcento').textContent =
      `${Math.floor(fracao * 100)}% (${formatarTempo(processado)} de ${formatarTempo(this.duracao)})`;
    const decorrido = (performance.now() - this.inicioRelogio) / 1000;
    const restante = (decorrido / processado) * Math.max(0, this.duracao - processado);
    this.$('.restante').textContent = `Tempo restante: ${formatarEstimativa(restante)}`;
  }

  concluir() {
    if (this.segmentos.length) this.mudar('concluido');
    else this.mudar('concluido', 'Nenhuma fala foi encontrada neste áudio.');
  }

  /** Encerra antes do fim, deixando claro no próprio texto até onde foi. */
  interromper(estado, mensagem) {
    if (this.segmentos.length) {
      this.editor.mostrar([
        ...agruparEmParagrafos(this.segmentos),
        { inicio: null, texto: `[Transcrição parcial: interrompida em ${formatarTempo(this.processado)} de ${formatarTempo(this.duracao)}]` },
      ]);
      mensagem = `${mensagem} O texto obtido até ${formatarTempo(this.processado)} foi mantido.`;
    }
    this.mudar(estado, mensagem);
  }

  confirmarDescarte(pergunta) {
    return !this.pendente || window.confirm(pergunta);
  }

  async #executar(acao, botao) {
    const opcoes = { tempos: this.acoes.comTempos() };
    if (acao === 'cancelar') return this.acoes.aoCancelar(this);
    if (acao === 'remover') {
      if (this.confirmarDescarte('Este texto ainda não foi copiado nem baixado. Remover mesmo assim?')) this.acoes.aoRemover(this);
      return;
    }
    if (acao === 'refazer') {
      if (this.confirmarDescarte('O texto atual será substituído e ainda não foi copiado nem baixado. Continuar?')) this.acoes.aoRefazer(this);
      return;
    }
    const paragrafos = this.editor.ler();
    try {
      if (acao === 'copiar') {
        await navigator.clipboard.writeText(comoTexto(paragrafos, opcoes));
        avisar(botao, 'Copiado');
      } else if (acao === 'txt') {
        baixar(gerarTxt(paragrafos, opcoes), `${this.nomeBase}.txt`);
      } else if (acao === 'docx') {
        baixar(await gerarDocx(paragrafos, { ...opcoes, titulo: `Transcrição: ${this.arquivo.name}` }), `${this.nomeBase}.docx`);
      }
      this.pendente = false;
    } catch (e) {
      console.error(e);
      avisar(botao, acao === 'copiar' ? 'Não foi possível copiar' : 'Não foi possível gerar');
    }
  }
}

function avisar(botao, texto) {
  const original = (botao.dataset.rotulo ??= botao.textContent);
  botao.textContent = texto;
  setTimeout(() => (botao.textContent = original), 2000);
}

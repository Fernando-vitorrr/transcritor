// Texto editável. Cada parágrafo guarda seu instante inicial em `data-inicio`;
// mostrar ou esconder as marcações é só CSS, e nunca desfaz correções do usuário.

import { formatarTempo } from './documento.js';

export class Editor {
  constructor(elemento, aoEditar) {
    this.el = elemento;
    elemento.addEventListener('input', () => {
      this.#corrigirMarcas();
      aoEditar();
    });
    elemento.addEventListener('paste', (e) => {
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    elemento.addEventListener('drop', (e) => e.preventDefault());
  }

  set editavel(sim) {
    this.el.contentEditable = sim ? 'true' : 'false';
    this.el.setAttribute('aria-readonly', String(!sim));
    if (sim) document.execCommand('defaultParagraphSeparator', false, 'p');
  }

  /** Atualiza só o que mudou: durante a transcrição, a lista apenas cresce. */
  mostrar(paragrafos) {
    const { children } = this.el;
    paragrafos.forEach((p, i) => {
      let el = children[i];
      if (!el) {
        el = document.createElement('p');
        if (p.inicio != null) {
          el.dataset.inicio = p.inicio;
          el.dataset.marca = formatarTempo(p.inicio);
        }
        this.el.append(el);
      }
      if (el.textContent !== p.texto) el.textContent = p.texto;
    });
  }

  limpar() {
    this.el.replaceChildren();
  }

  /** Conteúdo atual, com as edições do usuário. */
  ler() {
    return [...this.el.childNodes]
      .map((no) => ({
        inicio: no.dataset?.inicio != null ? Number(no.dataset.inicio) : null,
        texto: (no.innerText ?? no.textContent).replace(/\u00a0/g, ' ').trim(),
      }))
      .filter((p) => p.texto);
  }

  /** Ao dividir um parágrafo com Enter, o navegador copia a marca para os dois. */
  #corrigirMarcas() {
    let anterior = null;
    for (const p of this.el.querySelectorAll('p[data-inicio]')) {
      if (anterior && p.dataset.inicio === anterior.dataset.inicio) {
        const repetido = anterior.textContent.trim() ? p : anterior;
        delete repetido.dataset.inicio;
        delete repetido.dataset.marca;
        if (repetido === p) continue;
      }
      anterior = p;
    }
  }
}

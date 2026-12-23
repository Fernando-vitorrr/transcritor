// Saídas da transcrição. Recebe parágrafos { inicio, texto } e devolve texto ou Blob.

import { formatarTempo } from './documento.js';

export function comoTexto(paragrafos, { tempos = false } = {}) {
  return paragrafos
    .map((p) => (tempos && p.inicio != null ? `[${formatarTempo(p.inicio)}] ${p.texto}` : p.texto))
    .join('\n\n');
}

export function gerarTxt(paragrafos, opcoes) {
  // BOM e CRLF: o Bloco de Notas antigo mostra acentos e linhas corretamente.
  const texto = comoTexto(paragrafos, opcoes).replace(/\r?\n/g, '\r\n');
  return new Blob(['\ufeff', texto], { type: 'text/plain;charset=utf-8' });
}

export async function gerarDocx(paragrafos, { tempos = false, titulo = 'Transcrição' } = {}) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = await import(
    '../vendor/docx/docx.mjs'
  );
  const corpo = paragrafos.map((p) => {
    const marca = tempos && p.inicio != null ? `[${formatarTempo(p.inicio)}] ` : '';
    const linhas = p.texto.split('\n');
    return new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 160, line: 320 },
      children: [
        ...(marca ? [new TextRun({ text: marca, color: '5B6472' })] : []),
        ...linhas.map((text, i) => new TextRun({ text, break: i ? 1 : 0 })),
      ],
    });
  });
  const doc = new Document({
    title: titulo,
    creator: 'Transcritor',
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 22, language: { value: 'pt-BR' } } },
        heading1: { run: { font: 'Arial', size: 28, bold: true }, paragraph: { spacing: { after: 280 } } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 1418, bottom: 1418, left: 1701, right: 1418 },
          },
        },
        children: [new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(titulo)] }), ...corpo],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export function baixar(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

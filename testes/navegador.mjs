// Teste do fluxo completo em um Chrome real, com o modelo Rápido.
// Requer Playwright e internet (baixa o modelo). Uso: npm run test:navegador
// CHROME=/caminho/do/chrome escolhe o navegador; o Chromium comum não abre .m4a.

import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { servir } from './servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const audio = (nome) => fileURLToPath(new URL(`./audios/${nome}`, import.meta.url));
const passo = (texto) => console.log(`ok - ${texto}`);

const servidor = await servir(8090);
const navegador = await chromium.launch({ executablePath: process.env.CHROME });
const contexto = await navegador.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const enderecos = new Set();
contexto.on('request', (r) => r.url().startsWith('http') && enderecos.add(`${r.method()} ${new URL(r.url()).host}`));

const pagina = await contexto.newPage();
pagina.on('pageerror', (e) => console.log('ERRO NA PÁGINA', e));
let avisosDeSaida = 0;
pagina.on('dialog', (d) => {
  if (d.type() !== 'beforeunload') return d.accept();
  avisosDeSaida++;
  return d.dismiss(); // "Cancelar": continuar na página
});
/** Tenta sair da página e devolve quantos avisos do navegador apareceram. */
async function tentarSair(comando) {
  avisosDeSaida = 0;
  await pagina.evaluate((c) => void setTimeout(() => (c === 'recarregar' ? location.reload() : (location.href = 'about:blank')), 0), comando);
  await pagina.waitForTimeout(700);
  return avisosDeSaida;
}
const cartao = (n) => pagina.locator('.cartao').nth(n);
const estado = (n, texto, limite = 100_000) => cartao(n).locator('.estado', { hasText: texto }).waitFor({ timeout: limite });

try {
  await pagina.goto('http://localhost:8090/transcritor/');
  await pagina.waitForFunction(() => window.crossOriginIsolated);
  passo('a página ativa o uso de vários núcleos');

  assert.match(await pagina.evaluate(() => fetch('https://example.com').then(() => 'passou', (e) => e.message)), /Failed to fetch/);
  passo('conexões com outros endereços são bloqueadas');

  await pagina.setInputFiles('#arquivos', { name: 'notas.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
  await pagina.locator('#rejeitados', { hasText: 'notas.pdf: Formato não suportado' }).waitFor();
  assert.equal(await pagina.locator('.cartao').count(), 0);
  passo('formato não suportado é recusado com aviso');

  await pagina.setInputFiles('#arquivos', [
    { name: 'corrompido.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('isto não é um mp3'.repeat(50)) },
    { name: 'vazio.opus', mimeType: 'audio/ogg', buffer: Buffer.alloc(0) },
  ]);
  await pagina.setInputFiles('#arquivos', audio('recado.opus'));
  await pagina.check('input[value=rapido]');
  await pagina.click('#iniciar');
  await estado(0, 'Não foi possível ler o áudio');
  await estado(1, 'O arquivo está vazio');
  passo('arquivos com defeito mostram o erro e a fila continua');

  await pagina.locator('#modelo-texto', { hasText: 'Baixando o modelo' }).waitFor({ timeout: 60_000 });
  passo('o download do modelo tem barra própria');
  assert.equal(await tentarSair('recarregar'), 1);
  passo('recarregar durante a transcrição pede confirmação');
  await estado(2, 'Transcrição concluída');
  const texto = cartao(2).locator('.texto');
  const lido = (await texto.innerText()).toLowerCase();
  for (const termo of ['reunião', 'contrato', 'cláusula', 'audiência', 'parcelas', 'contestação']) {
    assert.ok(lido.includes(termo), `faltou "${termo}" em: ${lido}`);
  }
  passo('.opus transcrito em português');
  await pagina.locator('[data-modelo=rapido] .tamanho', { hasText: 'Já baixado' }).waitFor();
  passo('o modelo fica salvo no navegador');

  assert.equal(await tentarSair('recarregar'), 1);
  assert.equal(await tentarSair('sair'), 1);
  assert.ok((await texto.innerText()).toLowerCase().includes('contrato'));
  passo('sair com texto pendente pede confirmação, e cancelar preserva o texto');

  await texto.locator('p').first().click();
  await pagina.keyboard.press('Home');
  await pagina.keyboard.type('CORREÇÃO ');
  const baixarTexto = async (acao) => {
    const [d] = await Promise.all([pagina.waitForEvent('download'), cartao(2).locator(`[data-acao=${acao}]`).click()]);
    const destino = join(await mkdtemp(join(tmpdir(), 'transcritor-')), d.suggestedFilename());
    await d.saveAs(destino);
    return { nome: d.suggestedFilename(), dados: await readFile(destino) };
  };
  let txt = await baixarTexto('txt');
  assert.equal(txt.nome, 'recado.txt');
  assert.match(txt.dados.toString(), /CORREÇÃO/);
  assert.doesNotMatch(txt.dados.toString(), /\[00:/);
  await pagina.check('#tempos');
  txt = await baixarTexto('txt');
  assert.match(txt.dados.toString(), /\[00:00:0\d\] .*CORREÇÃO/);
  await cartao(2).locator('[data-acao=copiar]').click();
  await cartao(2).getByText('Copiado').waitFor();
  assert.match(await pagina.evaluate(() => navigator.clipboard.readText()), /\[00:00:0\d\] .*CORREÇÃO/);
  const docx = await baixarTexto('docx');
  assert.equal(docx.nome, 'recado.docx');
  assert.equal(docx.dados.subarray(0, 2).toString(), 'PK');
  passo('edição, marcações de tempo, copiar, .txt e .docx');

  await contexto.setOffline(true);
  const trecho = process.env.CHROME ? 'curto.m4a' : 'recado.opus';
  await pagina.setInputFiles('#arquivos', audio(trecho));
  await pagina.click('#iniciar');
  await estado(3, 'Transcrição concluída');
  passo(`${trecho} transcrito com a internet desligada`);
  await contexto.setOffline(false);

  await cartao(2).locator('[data-acao=refazer]').click();
  await cartao(2).locator('[data-acao=cancelar]').click();
  await estado(2, 'cancelada');
  passo('cancelar interrompe na hora');

  // Tudo baixado ou copiado: a página recarrega sem perguntar, e o texto não fica salvo.
  for (const c of await pagina.locator('.cartao').all()) {
    if (await c.locator('[data-acao=copiar]').isVisible()) await c.locator('[data-acao=copiar]').click();
  }
  await pagina.waitForTimeout(300);
  assert.equal(await tentarSair('recarregar'), 0);
  await pagina.waitForFunction(() => window.crossOriginIsolated && document.querySelectorAll('.modelo').length === 3);
  assert.equal(await pagina.locator('.cartao').count(), 0);
  passo('sem texto pendente, sai sem perguntar e nada fica guardado');

  const externos = [...enderecos].filter((e) => !e.includes('localhost'));
  assert.ok(externos.every((e) => /^GET (huggingface\.co|[\w.-]+\.hf\.co|[\w.-]+\.huggingface\.co)$/.test(e)), externos.join(', '));
  passo(`acessos externos, só para baixar o modelo: ${externos.join(', ')}`);
} finally {
  await navegador.close();
  servidor.close();
}

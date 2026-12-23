// Servidor local mínimo, com o mesmo comportamento do GitHub Pages (sem cabeçalhos especiais).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript' };

/** Serve o site sob /transcritor/, como em usuario.github.io/transcritor/. */
export function servir(porta = 8080) {
  const servidor = createServer(async (req, res) => {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!caminho.startsWith('/transcritor/')) return res.writeHead(302, { location: '/transcritor/' }).end();
    caminho = normalize(caminho.slice('/transcritor'.length));
    if (caminho.endsWith('/')) caminho += 'index.html';
    try {
      const corpo = await readFile(join(RAIZ, caminho));
      res.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream' }).end(corpo);
    } catch {
      res.writeHead(404).end('404');
    }
  });
  return new Promise((ok) => servidor.listen(porta, '127.0.0.1', () => ok(servidor)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await servir();
  console.log('http://localhost:8080/transcritor/');
}

// Service worker sem cache próprio: não guarda nem envia nada. Só acrescenta aos
// arquivos deste site cabeçalhos que o GitHub Pages não permite configurar:
//  - COOP/COEP: liberam o uso de vários núcleos do processador;
//  - CSP: reforça, inclusive dentro dos workers, o bloqueio de conexões externas.

const CABECALHOS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self'; " +
    "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.type === 'opaqueredirect' || r.status === 0) return r;
      const headers = new Headers(r.headers);
      for (const [nome, valor] of Object.entries(CABECALHOS)) headers.set(nome, valor);
      const semCorpo = [204, 205, 304].includes(r.status);
      return new Response(semCorpo ? null : r.body, { status: r.status, statusText: r.statusText, headers });
    }),
  );
});

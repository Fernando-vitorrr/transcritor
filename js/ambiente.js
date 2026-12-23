// Verificações do navegador e escolha entre placa de vídeo (WebGPU) e processador (WASM).

const CHAVE_RECARGA = 'isolamento-tentado';

export function navegadorSuportado() {
  return typeof WebAssembly === 'object' && typeof Worker === 'function' && window.isSecureContext;
}

/**
 * Sem os cabeçalhos COOP/COEP o processamento usa um só núcleo. O service worker
 * os acrescenta, mas só vale a partir do carregamento seguinte: daí a recarga,
 * uma única vez e apenas se o usuário ainda não começou a usar a página.
 */
export async function ativarIsolamento(podeRecarregar) {
  if (window.crossOriginIsolated) {
    sessionStorage.removeItem(CHAVE_RECARGA);
    return;
  }
  if (!('serviceWorker' in navigator) || sessionStorage.getItem(CHAVE_RECARGA)) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    if (!podeRecarregar()) return;
    sessionStorage.setItem(CHAVE_RECARGA, '1');
    window.location.reload();
  } catch (e) {
    console.warn('Service worker indisponível; o app usará um só núcleo.', e);
  }
}

export async function temGpu() {
  try {
    const adaptador = await navigator.gpu?.requestAdapter();
    // O adaptador "fallback" simula a placa de vídeo no processador: seria mais lento.
    return Boolean(adaptador) && !adaptador.info?.isFallbackAdapter;
  } catch {
    return false;
  }
}

export function dispositivoPara(gpu, preferencia) {
  return preferencia === 'auto' && gpu ? 'webgpu' : 'wasm';
}

/** O modelo (na variante deste dispositivo) já está no cache do navegador? */
export async function modeloBaixado(modelo, dispositivo) {
  try {
    if (!(await caches.has('transformers-cache'))) return false;
    const urls = (await (await caches.open('transformers-cache')).keys()).map((r) => r.url);
    const { dtype } = dispositivo === 'webgpu' ? modelo.gpu : modelo.cpu;
    const sufixo = { fp32: '', q8: '_quantized' };
    return Object.entries(dtype).every(([nome, tipo]) =>
      urls.some((u) => u.includes(modelo.repo) && u.endsWith(`/${nome}${sufixo[tipo] ?? `_${tipo}`}.onnx`)),
    );
  } catch {
    return false;
  }
}

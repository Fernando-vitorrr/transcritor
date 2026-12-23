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

export async function detectarGpu() {
  try {
    const adaptador = await navigator.gpu?.requestAdapter();
    if (!adaptador || adaptador.info?.isFallbackAdapter) return { webgpu: false, f16: false };
    return { webgpu: true, f16: adaptador.features.has('shader-f16') };
  } catch {
    return { webgpu: false, f16: false };
  }
}

export function dispositivoPara(modelo, gpu, preferencia) {
  const precisaF16 = Object.values(modelo.gpu.dtype).some((d) => d.includes('f16') || d === 'fp16');
  return preferencia === 'auto' && gpu.webgpu && (gpu.f16 || !precisaF16) ? 'webgpu' : 'wasm';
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

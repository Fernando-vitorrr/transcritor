// Erros com código. O worker envia o código; a tela mostra a mensagem.

export class ErroApp extends Error {
  constructor(codigo, detalhe = '') {
    super(detalhe || codigo);
    this.codigo = codigo;
    this.detalhe = detalhe;
  }
}

const MENSAGENS = {
  FORMATO: 'Formato não suportado. Use .opus, .ogg, .mp3, .m4a, .wav, .webm ou .mp4.',
  VAZIO: 'O arquivo está vazio. Copie-o ou baixe-o novamente.',
  SEM_AUDIO: 'Este arquivo não contém som para transcrever.',
  LEITURA:
    'Não foi possível ler o áudio. O arquivo pode estar corrompido ou usar uma codificação que este navegador não abre. Tente no Chrome ou no Edge atualizado.',
  MEMORIA:
    'Faltou memória para concluir. Feche outras abas e programas, ou escolha um modelo menor, e tente de novo.',
  REDE:
    'Não foi possível baixar o modelo. Verifique a internet e tente de novo. Em redes de empresa, o endereço huggingface.co pode estar bloqueado.',
  NAVEGADOR:
    'Este navegador não tem os recursos necessários. Use o Chrome ou o Edge atualizado, no computador.',
  DESCONHECIDO: 'Ocorreu um erro inesperado. Tente de novo ou escolha outro modelo.',
};

export const mensagemDeErro = (codigo) => MENSAGENS[codigo] ?? MENSAGENS.DESCONHECIDO;

/** Descobre o código a partir de uma exceção qualquer. */
export function codigoDoErro(erro, padrao = 'DESCONHECIDO') {
  if (erro?.codigo) return erro.codigo;
  const texto = `${erro?.name ?? ''} ${erro?.message ?? erro}`;
  if (/out of memory|bad_alloc|allocation failed|failed to allocate|memory access|could not allocate|array buffer allocation|OrtRun.*memory/i.test(texto)) {
    return 'MEMORIA';
  }
  if (/failed to fetch|networkerror|load failed|could not locate file|occurred while trying to load|network error|err_/i.test(texto)) {
    return 'REDE';
  }
  return padrao;
}

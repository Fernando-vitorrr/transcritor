// Configuração central: modelos disponíveis e parâmetros de processamento.

export const TAXA = 16000; // Hz, exigência do Whisper
export const IDIOMA = 'portuguese';

/**
 * Modelos oferecidos na tela. `gpu` e `cpu` descrevem a variante baixada em
 * cada modo; `mb` é a soma dos arquivos daquela variante.
 */
export const MODELOS = [
  {
    id: 'rapido',
    nome: 'Rápido',
    descricao: 'Para ter uma ideia do conteúdo. Erra mais nomes, números e termos jurídicos.',
    repo: 'onnx-community/whisper-base',
    revisao: 'main',
    gpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, mb: 0 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 0 },
  },
  {
    id: 'equilibrado',
    nome: 'Equilibrado',
    descricao: 'Bom resultado em tempo razoável. Indicado para o dia a dia.',
    repo: 'onnx-community/whisper-small',
    revisao: 'main',
    padrao: true,
    gpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, mb: 0 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 0 },
  },
  {
    id: 'qualidade',
    nome: 'Melhor qualidade',
    descricao: 'O mais preciso e o mais lento.',
    repo: 'onnx-community/whisper-large-v3-turbo',
    revisao: 'main',
    pesado: true,
    gpu: { dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' }, mb: 0 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 0 },
  },
];

export const modeloPorId = (id) => MODELOS.find((m) => m.id === id);

export const EXTENSOES = ['opus', 'ogg', 'oga', 'mp3', 'm4a', 'wav', 'webm', 'mp4'];

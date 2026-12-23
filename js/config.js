// Configuração central: modelos disponíveis e parâmetros de processamento.

export const TAXA = 16000; // Hz, exigência do Whisper
export const IDIOMA = 'portuguese';

/**
 * Modelos oferecidos na tela. `gpu` e `cpu` descrevem a variante baixada em
 * cada modo; `mb` é a soma dos arquivos daquela variante. `revisao` fixa a versão
 * exata do modelo, para que ele não mude sem passar por este repositório.
 */
export const MODELOS = [
  {
    id: 'rapido',
    nome: 'Rápido',
    descricao: 'Só para ter uma ideia do conteúdo. Erra bastante, sobretudo nomes e termos jurídicos.',
    repo: 'onnx-community/whisper-base',
    revisao: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
    gpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, mb: 209 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 80 },
  },
  {
    id: 'equilibrado',
    nome: 'Equilibrado',
    descricao: 'Bom resultado em tempo razoável. Indicado para o dia a dia.',
    repo: 'onnx-community/whisper-small',
    revisao: '36050c46d777d46dc4b5f43f6d90574fc38f8732',
    padrao: true,
    gpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, mb: 589 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 252 },
  },
  {
    id: 'qualidade',
    nome: 'Melhor qualidade',
    descricao: 'O mais preciso e o mais lento.',
    repo: 'onnx-community/whisper-large-v3-turbo',
    revisao: '360ebcde2559d60bb474678be3c1de9ef347d01a',
    pesado: true,
    gpu: { dtype: { encoder_model: 'q4', decoder_model_merged: 'q4' }, mb: 762 },
    cpu: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 1088 },
  },
];

export const modeloPorId = (id) => MODELOS.find((m) => m.id === id);

export const EXTENSOES = ['opus', 'ogg', 'oga', 'mp3', 'm4a', 'wav', 'webm', 'mp4'];

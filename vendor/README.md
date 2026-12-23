# Bibliotecas de terceiros

Cópias sem modificação dos pacotes publicados no npm. Ficam no repositório para
que o navegador não carregue código de nenhum outro servidor.

| Pasta | Pacote npm | Versão | Licença | Arquivo de origem |
| --- | --- | --- | --- | --- |
| `transformers/` | `@huggingface/transformers` | 4.3.2 | Apache-2.0 | `dist/transformers.min.js` |
| `onnxruntime/` | `onnxruntime-web` | 1.31.0-dev.20260914-8d85527a0 | MIT | `dist/ort-wasm-simd-threaded.asyncify.{mjs,wasm}` |
| `mediabunny/` | `mediabunny` | 1.66.8 | MPL-2.0 | `dist/bundles/mediabunny.min.mjs` |
| `docx/` | `docx` | 9.19.0 | MIT | `dist/index.mjs` |

Para atualizar, baixe o pacote (`npm pack nome@versão`), substitua os arquivos,
ajuste esta tabela e rode os testes. A versão do `onnxruntime-web` precisa ser
exatamente a que o `@huggingface/transformers` declara em `dependencies`.

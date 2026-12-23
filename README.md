# Transcritor

Aplicativo web que transcreve áudios em português **dentro do próprio navegador**.
O áudio não é enviado a nenhum servidor, e não é preciso instalar nada: basta abrir a página.

Endereço, depois de ativado o GitHub Pages: <https://fernando-vitorrr.github.io/transcritor/>

## Como usar

1. Abra a página no **Chrome** ou no **Edge** atualizado, no computador.
2. Arraste um ou mais arquivos para a área indicada, ou clique nela para escolher. São aceitos `.opus` e `.ogg` (WhatsApp), `.mp3`, `.m4a`, `.wav`, `.webm` e `.mp4` (só o som é usado).
3. Escolha o modelo e clique em **Transcrever**. Os arquivos são processados um de cada vez.
4. Corrija o texto na tela, se precisar.
5. Use **Copiar**, **Baixar .txt** ou **Baixar .docx**. A opção **Incluir marcações de tempo** vale para a tela, a cópia e os arquivos.

O texto **não fica salvo**: ao fechar ou recarregar a página, ele se perde. O navegador pede confirmação se houver texto ainda não copiado nem baixado.

### Qual modelo escolher

| Modelo | Download sem / com placa de vídeo | Erros no teste | Tempo no teste |
| --- | --- | --- | --- |
| **Rápido** (Whisper base) | 80 MB / 209 MB | 30% das palavras | 1/4 da duração do áudio |
| **Equilibrado**, padrão (Whisper small) | 252 MB / 589 MB | 12% | igual à duração do áudio |
| **Melhor qualidade** (Whisper large-v3-turbo) | 1,1 GB / 762 MB | 8% | 2 vezes a duração do áudio |

O teste usou 87 segundos de frases lidas em português, do conjunto público FLEURS, só com o processador (4 núcleos). A amostra é pequena: use os números para comparar os modelos entre si, não como garantia. Áudio com ruído ou várias pessoas falando ao mesmo tempo tende a ter mais erros. Parte dos “erros” é só grafia diferente, como “20” e “vinte”.

O modelo é baixado no primeiro uso e fica guardado no navegador. Nas vezes seguintes, começa direto. Limpar os dados do site ou usar uma janela anônima obriga a baixar de novo.

O app usa a placa de vídeo quando o navegador oferece WebGPU, inclusive em muitos computadores com vídeo integrado. Sem ela, usa o processador. O download muda de tamanho porque cada caso usa uma versão diferente do modelo.

### Reuniões longas

O áudio é lido e transcrito em blocos de até 30 segundos, cortados nas pausas da fala. Por isso, gravações de uma hora ou mais não precisam caber inteiras na memória. Mantenha a aba aberta e o computador ligado na tomada. Se você cancelar ou ocorrer um erro, o texto obtido até ali é mantido, com a indicação de onde parou.

### Limites da transcrição

A transcrição é automática e contém erros. Confira no áudio nomes, números, datas e valores antes de usar o texto em uma peça ou como prova. Em trechos com ruído ou sem fala, o modelo pode escrever palavras que ninguém disse. Quando ele fica preso em uma repetição, o app marca o ponto com “[trecho repetitivo ou inaudível: conferir no áudio]”.

## Garantia de privacidade

- **O áudio e o texto não saem do computador.** A leitura do arquivo e a transcrição acontecem no navegador. Não há servidor do aplicativo, API de transcrição, cookies nem estatísticas de uso.
- **O navegador bloqueia conexões não previstas.** Uma regra da página (Content Security Policy) só permite conexões com este site e com o Hugging Face, de onde o modelo é baixado.
- **As bibliotecas ficam neste repositório**, na pasta [`vendor/`](vendor/). Nenhum código é carregado de outros servidores.
- **Nada do conteúdo é gravado.** O navegador guarda apenas os arquivos do modelo.

O que é visível para terceiros: o GitHub recebe o acesso à página, e o Hugging Face recebe o pedido de download do modelo. Como em qualquer site, ambos veem o endereço IP. Nenhum dos dois recebe o áudio, o nome do arquivo ou o texto.

Para conferir por conta própria: abra as ferramentas do navegador (F12), vá à aba **Rede** e faça uma transcrição. Outro teste é desligar a internet depois que o modelo estiver carregado: a transcrição continua funcionando.

Os cuidados com o próprio computador continuam valendo. Os arquivos baixados ficam na pasta de downloads, e extensões do navegador com acesso às páginas podem ler o que está na tela.

## Problemas comuns

| Situação | O que fazer |
| --- | --- |
| Não foi possível baixar o modelo | Verifique a internet. Em redes de empresa, peça a liberação de `huggingface.co` e `*.hf.co`. |
| Faltou memória | Feche outras abas e programas ou use um modelo menor. |
| O texto sai sem sentido ou a página trava | Em **Opções avançadas**, escolha **Somente processador**. |
| Formato recusado ou áudio que não abre | Use o Chrome ou o Edge. Se persistir, converta para `.mp3`. |

## Para quem for mexer no código

HTML, CSS e JavaScript puros, sem etapa de build. O GitHub Pages publica a branch `main` como está.

```
index.html               página
sw.js                    acrescenta cabeçalhos de segurança; não guarda nada
js/app.js                tela, fila e conversa com o worker
js/config.js             modelos oferecidos (repositório, versão, tamanho)
js/cartao.js, editor.js  cartão de cada arquivo e texto editável
js/documento.js          segmentos e parágrafos, sem depender da tela
js/exportar.js           .txt e .docx
js/transcricao/worker.js carrega o modelo e processa o áudio fora da página
js/transcricao/audio.js  abre o arquivo e entrega áudio mono a 16 kHz, aos poucos
js/transcricao/blocos.js corta o áudio nas pausas
js/transcricao/motor.js  transcreve cada bloco e trata falhas do modelo
vendor/                  bibliotecas de terceiros, com versões e licenças
```

O service worker existe porque o GitHub Pages não permite configurar cabeçalhos HTTP, e o navegador só libera vários núcleos do processador quando a página envia dois deles (COOP e COEP). Por isso a página se recarrega sozinha uma vez na primeira visita.

**Próximas funções.** A transcrição circula como uma lista de segmentos `{ inicio, fim, texto, falante }`:

- *Identificação de falantes*: basta preencher `falante` nos segmentos. O agrupamento em `documento.js` já abre um parágrafo a cada troca; faltaria exibir o nome na tela e nos arquivos.
- *Resumo*: uma função que receba os parágrafos de `Editor.ler()`, já com as correções do usuário, rodando em um worker próprio. Se usar um modelo do Hugging Face, a regra de conexões atual já atende.

### Testes

```
npm test                  # unidade, sem dependências
npm run servir            # http://localhost:8080/transcritor/
npm run test:navegador    # fluxo completo; requer Playwright e internet
```

# Setlist

App de celular para consultar o repertório da banda durante o show, com uma visão para cada função (guitarra, bateria e voz). Os dados vêm de uma planilha do Google Sheets e o app funciona **offline** (PWA).

## Funcionalidades

- **Perfis**: o seletor no topo alterna entre 🎸 Guitarra, 🥁 Bateria, 🎤 Voz e 🎷 Sax. Cada perfil mostra só as colunas que interessam àquela função. Um link como `?perfil=bateria` abre o app direto no perfil.
- **Tela sempre acesa**: no modo Palco a tela não apaga sozinha, em qualquer perfil. Na Lista, volta ao normal. Precisa de Android com Chrome atualizado ou iPhone com iOS 16.4 ou mais novo.
  - **Guitarra**: TOM em destaque. SOLO, TIMBRE e MODO logo abaixo, e depois OBS.
  - **Bateria**: BPM em destaque. Tocar no BPM liga o **metrônomo**: click sonoro (🔊/🔇) e pisca da tela no andamento da música. Ao trocar de música, o metrônomo desliga. No iPhone, a chave de silencioso corta o som.
    - **Configurações do metrônomo (⚙, no topo):** ligar/desligar a **acentuação** do 1º tempo e escolher o **som do clique** — Eletrônico (bipe sintetizado) ou Mecânico (amostra real de um metrônomo, cortada de uma gravação de referência). Vale para o app inteiro, salvo só neste aparelho.
    - Na tela da música, logo abaixo do TAP: com a acentuação **ligada**, escolha o **compasso** (4/4, 3/4, 2/4 ou 6/8) — define de quantos em quantos tempos cai o acento. Com a acentuação **desligada**, o mesmo lugar vira a **subdivisão** (1x ou 2x) — 2x dobra o click, útil para sentir a métrica em músicas lentas. Cada música guarda sua própria escolha (padrão **4/4** e **1x**), salva só neste aparelho (nunca vai para a planilha).
    - O **TAP** mede o andamento e já ajusta o BPM da música, e o metrônomo acompanha. Com o metrônomo ligado, o TAP também **encaixa o click no toque**: ouça a música (🎧), toque o TAP no tempo, começando no tempo 1, e o click se alinha. Os botões **− / +** ao lado do BPM ajustam de 1 em 1. O ajuste vale só naquele celular e até fechar o app. O link "↺ voltar para o BPM da planilha" desfaz. Para gravar na planilha, é preciso ter acesso de edição (veja "Edição pelo app"). Abaixo ficam DURAÇÃO, o botão **TAP** (tap tempo) e OBS BATERIA.
  - **Voz**: a LETRA em texto grande, vinda da aba "Letras" (sem o TOM). Cada trecho mostra quem canta (**Nil**, **Cantor**, **Todos**) com uma cor, e o seletor **Destacar** apaga os trechos dos outros. **▶ Rolar letra** faz a rolagem automática, com velocidade − / + lembrada por música. Tocar na tela pausa. Ao rolar além do título, uma faixa fina no topo mostra número e nome.
  - **Sax**: TOM já **transposto** para o sax escolhido (Alto / Barítono ou Tenor / Soprano, lembrado no celular), com o tom real discreto abaixo, depois OBS SAX. Sax em Mi♭ (alto e barítono): 3 semitons abaixo (Fm → Dm). Sax em Si♭ (soprano e tenor): 2 semitons acima (Fm → Gm). A lista também mostra o tom transposto.
- **Lista**: todas as músicas numeradas, com busca pelo nome (ignora acentos) e o destaque principal do perfil ao lado.
- **Palco**: uma música por tela, com o título grande.
  - Navegação: deslizar para os lados, botões ‹ › ou teclado/pedal Bluetooth (setas, PageUp/PageDown, espaço).
  - **Tela cheia**: dois toques rápidos na área da música, ou o botão ⛶ no canto de cima, liga e desliga. Somem a barra de cima, a navegação e o rodapé; ficam a música, o player (se aberto) e, no perfil Voz, a barra de rolagem da letra. Swipe e pedal continuam trocando de música. No Android, as barras do sistema também somem, e o botão voltar sai da tela cheia. Toques em botões (TAP, − / +, seletores) não contam como duplo toque.
  - **Ouvir a música (🎧)**: se a música tiver a coluna VIDEO, o botão 🎧 ao lado do contador toca o áudio do YouTube **sem sair do app**. Uma barra de uma linha, acima da navegação, traz ▶/⏸, a posição (arraste para avançar ou voltar), o tempo, a velocidade **1x / 0.75x** (para tirar frases e solos) e 📺 (mostra o vídeo). Tocar no 🎧 de novo fecha a barra. Ao trocar de música, a nova já é carregada: se a anterior estava **tocando**, a nova continua tocando; se estava **pausada**, a nova fica pausada. No perfil Voz, o ▶/⏸ da música também liga e pausa a rolagem da letra, que passa a acompanhar a duração real da música. Precisa de internet.
- **Cores dos modos da ToneX** (perfil Guitarra): Stomp (azul), Scene (roxo), Preset (verde). Aparecem na faixa do topo, no bloco MODO e na tarja da lista.
- **Zoom** (A− / A+): ajusta o tamanho do texto, que fica salvo no aparelho.
- **Offline**: o app fica salvo no aparelho, e a última versão da planilha também. Quando há internet, ele sincroniza sozinho (ou pelo botão ⟳).

## Como funciona

```
Google Sheets ──(Publicar na Web: CSV)──▶ app (GitHub Pages)
                                           ├─ Service Worker: guarda os arquivos do app
                                           └─ localStorage: guarda o último CSV
```

Sem dependências nem build: HTML, CSS e JavaScript puro.

| Arquivo | Função |
|---|---|
| `index.html` | Estrutura das telas (lista e palco) |
| `app.js` | Leitura do CSV, cache, perfis, busca, navegação, zoom, tap tempo e player do YouTube |
| `style.css` | Tema escuro de alto contraste |
| `config.js` | URL da planilha, perfis, colunas e cores dos modos |
| `sw.js` | Service Worker (uso offline) |
| `click-mecanico.wav` | Amostra do clique "Mecânico" do metrônomo (perfil Bateria), cortada de uma gravação de referência |
| `manifest.webmanifest` + ícones | Instalação como app |
| `apps-script/Code.gs` | Script da planilha: salvar BPM com senha e log |

## Planilha

A primeira linha da planilha é o cabeçalho. As colunas são reconhecidas pelo nome, sem diferenciar maiúsculas de minúsculas e ignorando acentos:

| Coluna | Uso |
|---|---|
| `#` | Número da música |
| `MÚSICA` | Título (também é o campo da busca) |
| `TOM` | Guitarra e Sax: destaque grande |
| `SOLO`, `TIMBRE`, `MODO` | Guitarra: destaques menores. O MODO define a cor |
| `OBS` | Guitarra: observações |
| `BPM` | Bateria: destaque grande e pulso visual |
| `DURAÇÃO` | Bateria: destaque menor |
| `OBS BATERIA` | Bateria: observações |
| `LETRA` | Voz: letra da música (prefira a aba "Letras", abaixo) |
| `OBS VOZ` | Voz: observações |
| `VIDEO` | Todos: botão 🎧 (aceita o ID do vídeo do YouTube ou o link `watch?v=`, `youtu.be` ou `shorts`) |

Em OBS, ` | ` vira quebra de linha. Colunas que não estão em nenhum perfil ficam ocultas.

### Coluna VIDEO (ouvir a música)

`python3 tools/video.py` lê a playlist (`tools/out/playlist.json`) e gera `tools/out/video_coluna.txt`, com um ID por linha na ordem do repertório. Cole esse conteúdo na coluna **VIDEO**, a partir da linha do #1. O script também confere se cada vídeo **permite tocar dentro de outro site**. Alguns vídeos de gravadora não permitem: o app avisa "Este vídeo não toca dentro do app" e mostra o link ↗ YouTube. Nesse caso, troque por outro vídeo com o mesmo áudio.

Para começar depois da introdução, use um link com tempo, por exemplo `https://youtu.be/ID?t=15` (15 s) ou `?t=1m5s`.

**Observações**
- O vídeo fica escondido e só o áudio toca. As regras do YouTube pedem o player visível, então algum vídeo ou aparelho pode não tocar assim. Nesse caso, toque em **📺** e, se preciso, no próprio vídeo. No iPhone, isso às vezes é necessário para o primeiro play.
- Se a tela apagar ou você trocar de app, o áudio pode parar. É o comportamento normal do navegador.
- **Precisa de internet**, sempre. Músicas baixadas no app do YouTube (Premium) só tocam dentro do próprio app do YouTube.
- **Não usa a sua conta do YouTube.** O player usa o modo de privacidade (`youtube-nocookie.com`), então não entra no seu histórico e o Premium não vale ali. Alguns vídeos podem tocar um anúncio antes da música: com o vídeo escondido, ele aparece só como áudio.

Para ajustar o que cada perfil mostra, edite `profiles` em `config.js`. Os nomes das colunas ficam sem acento e em minúsculas. Nomes de colunas fixas e cores dos modos também são configurados nesse arquivo.

### Aba "Letras"

As letras ficam numa aba própria, para não deixar as linhas do Repertório enormes:

| `#` | `MÚSICA` | `LETRA` |
|---|---|---|
| Mesmo número do Repertório | Nome (usado se o # faltar) | A letra inteira numa célula (Ctrl+Enter quebra a linha) |

Publique essa aba como um **segundo CSV** (Publicar na Web → aba Letras → CSV) e cole a URL em `lyricsCsv` no `config.js`. Se a aba Letras e a coluna LETRA do Repertório tiverem letra para a mesma música, vale a da aba.

**Marcações na letra** (cada uma sozinha numa linha):
- `[Nil]`, `[Cantor]`, `[Todos]`: quem canta a partir dali, até a próxima marcação. Cada um tem uma cor e no app dá para **destacar** um cantor (os trechos dos outros ficam apagados). Nomes e cores ficam em `voices` no `config.js`.
- Qualquer outro texto entre colchetes, como `[Refrão]`, `[Ponte]` ou `[2x]`, vira um rótulo amarelo de parte.

**Busca automática das letras:** `python3 tools/letras.py` busca cada música do Repertório no [LRCLIB](https://lrclib.net) (grátis, sem cadastro) e gera `tools/out/letras.csv`. Para importar na planilha: Arquivo → Importar → Upload → "Inserir nova página" → renomeie a aba para **Letras** e apague a coluna FONTE. O script mostra o que achou. Confira as marcadas como **CONFERIR** (ele achou outro artista ou outra versão) e complete as que faltarem. Com uma chave grátis do Vagalume (`VAGALUME_KEY=... python3 tools/letras.py`), ele usa o Vagalume quando o LRCLIB não achar. As marcações de quem canta são feitas à mão. Para corrigir uma música em todas as próximas execuções, use `tools/letras_correcoes.json`. Exemplos: `"3": {"artist": "Mara Pavanelly", "track": "Obsessão"}` busca outra versão, `"33": {"ok": true}` aceita o que o script achou, e `"7": {"manual": "<link>"}` pula a música para você colar a letra à mão.

> As letras têm direito autoral. Elas ficam só na planilha e em `tools/out` (fora deste repositório). Não faça commit delas aqui.

## Edição pelo app (salvar BPM na planilha)

No perfil Bateria, quem tem acesso vê o botão **"Salvar N na planilha"** depois de medir no TAP. O app envia o valor a um Google Apps Script colado na própria planilha (`apps-script/Code.gs`). O script:
- só aceita pedidos com uma **senha ativa** da aba **Acessos**;
- só altera a coluna **BPM** e só aceita valores entre 40 e 250;
- encontra a música pelo `#` (ou, se o `#` estiver vazio, pelo título);
- registra cada alteração na aba **Log**: data, quem alterou, música, valor antigo e valor novo.

Nem a senha nem a URL do script ficam no código do app. Cada pessoa recebe um **link de ativação**, e a senha fica guardada só no celular dela. Sem internet, o ajuste entra numa fila e é enviado quando a conexão voltar.

### Instalação (uma vez)

1. Na planilha, abra **Extensões → Apps Script**.
2. Apague o conteúdo de `Código.gs`, cole o conteúdo de `apps-script/Code.gs` e ajuste no topo:
   - `APP_URL`: o link do app no GitHub Pages;
   - `SHEET_REPERTORIO`: o nome da aba das músicas.
3. Salve (💾).
4. Clique em **Implantar → Nova implantação**, escolha o tipo ⚙ **App da Web** e configure:
   - **Executar como:** Eu;
   - **Quem pode acessar:** Qualquer pessoa.

   Depois clique em **Implantar** e autorize com a sua conta. O Google mostra um aviso de "app não verificado": clique em **Avançado → Acessar (não seguro)**. O aviso aparece porque o script é seu e não foi publicado na loja do Google.
5. Recarregue a planilha. Vai aparecer o menu **Setlist**.
6. Em **Implantar → Gerenciar implantações**, copie a **URL do app da Web**, que termina em `/exec`. Cole essa URL em **Setlist → Configurar URL do App da Web…**. Isso é necessário porque o Google às vezes informa ao script a URL de teste (`/dev`), que não funciona no app.

**"Qualquer pessoa"** significa que qualquer um pode *chamar* o script. Mesmo assim, o script recusa todo pedido que não traga uma senha ativa da aba Acessos.

### Dar e tirar acesso

- **Dar acesso:** use **Setlist → Novo acesso…** e digite o nome da pessoa. O script cria a linha na aba **Acessos** e mostra o link de ativação. Envie o link no privado. A pessoa abre o link uma vez no celular, e o app mostra "✎ Edição ativada para Nome".
- **Reenviar o link:** use **Setlist → Ver link de ativação de um acesso…**.
- **Tirar acesso:** na aba **Acessos**, mude ATIVO para **NÃO** ou apague a linha. Vale na hora.
- **Em um celular específico:** no perfil Bateria, toque em "desativar neste celular".

**Atenção:** no "Publicar na Web", publique **somente a aba Repertório**, nunca o "Documento inteiro". Assim a aba Acessos não fica pública.

### Atualizar o script

Depois de alterar o código no editor do Apps Script, vá em **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar**. Assim a URL continua a mesma e os links de ativação continuam valendo.

## Extração automática de BPM

O BPM de cada música pode ser estimado a partir da playlist do YouTube da banda. Os scripts ficam na pasta `tools/` do projeto, fora deste repositório. Eles baixam só o áudio, extraem o "envelope rítmico" de cada música e apagam o áudio em seguida.

```bash
# 1. Uma vez: cria o ambiente Python isolado (tools/.venv) com yt-dlp, librosa e av
python3 tools/bootstrap.py

# 2. Lista os vídeos da playlist (só metadados)
python3 tools/run.py tools/playlist.py "<URL_DA_PLAYLIST>" tools/out/playlist.json

# 3. Baixa o áudio, extrai os envelopes rítmicos e apaga o áudio.
#    Retoma de onde parou e só processa vídeos novos.
python3 tools/run.py tools/bpm.py tools/out/playlist.json tools/out/feat

# 4. Estima o BPM (rápido, não baixa nada; pode rodar quantas vezes quiser)
python3 tools/run.py tools/bpm_analyze.py tools/out/playlist.json tools/out/feat tools/out/bpm.csv
```

O resultado `tools/out/bpm.csv` traz, para cada música, o **BPM sugerido**, uma **alternativa** e a **confiança**. Para preencher a planilha, cole os valores na coluna `BPM` seguindo a ordem da playlist, que é a mesma da planilha.

**Calibração.** No forró, a zabumba (3-3-2) cria picos rítmicos em proporções 2:1 e 3:2, e o detector sozinho não sabe qual deles a banda conta. A análise pontua cada andamento pelo próprio pulso, pelo dobro e pela metade, e busca só na faixa **75–140 BPM**. Essa faixa foi calibrada com 5 músicas medidas pelo baterista, e o detector acertou todas:

| Música | Medido | Detectado |
|---|---|---|
| Fernandinha - Pode Me Torturar | 108 | 108 |
| Eclipse Total | ~97 | 96 |
| Banda Líbanos - Brigas | 89 | 89 |
| Limão com Mel - Minha Sereia | ~130 | 129 |
| Onde Canta o Sabiá | 92 | 92 |

Para outra faixa, passe o mínimo e o máximo no fim do comando: `... tools/out/bpm.csv 80 150`.

**Revisão.** Trate o valor como sugestão. Quando ele estiver errado, o certo costuma ser a alternativa, a uma proporção de 3:4. Confira com o **TAP** do perfil Bateria principalmente as músicas de confiança média e as que ficaram perto dos limites da faixa.

**Observações**
- O YouTube às vezes recusa um download (erro 403). Rodar o passo 3 de novo resolve, porque ele só tenta as músicas que faltam.
- Os termos de uso do YouTube não permitem baixar conteúdo fora do próprio app. Aqui o áudio serve só para análise local e é apagado em seguida.

### Publicar a planilha

1. No Google Sheets, vá em **Arquivo → Compartilhar → Publicar na Web**.
2. Escolha a aba do repertório e o formato **CSV**, e clique em **Publicar**.
3. Em **Conteúdo publicado e configurações**, deixe marcada a opção **Republicar automaticamente**.
4. Copie a URL gerada para `sources` em `config.js`.

As alterações feitas na planilha chegam ao app em até uns 5 minutos, por causa do cache do Google.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Abra http://localhost:8000. Se `config.js` não tiver uma URL configurada, o app carrega o `sample.csv` local, que está no `.gitignore`.

Para testar no celular pela rede Wi-Fi, use `python3 -m http.server 8000 --bind 0.0.0.0` e abra `http://IP-DO-COMPUTADOR:8000`. Por esse endereço (HTTP), o modo offline e a instalação como app não funcionam.

## Publicar (GitHub Pages)

```bash
git add . && git commit -m "descrição" && git push
```

O GitHub Pages está configurado em **Settings → Pages**, publicando a branch `main` a partir da raiz (`/`). A atualização leva cerca de 1 minuto. No celular, abra o app com internet para ele baixar a versão nova (às vezes é preciso fechar e abrir duas vezes).

Ao mudar a lista de arquivos do app, atualize `ASSETS` em `sw.js` e aumente a versão em `CACHE` (por exemplo, `setlist-v3`).

## Instalar no celular

Faça a instalação com internet. Depois disso, o app funciona sem internet.

### Android

1. Abra o link do app no **Chrome**.
2. Toque nos **3 pontinhos ⋮**, no canto de cima à direita.
3. Toque em **"Instalar app"**. Se essa opção não aparecer, toque em **"Adicionar à tela inicial"**.
4. Confirme tocando em **"Instalar"**.
5. Pronto: o ícone do **Setlist** aparece junto com os seus outros apps.

### iPhone (iOS)

1. Abra o link do app no **Safari**, o navegador da bússola azul.
2. Toque no botão **Compartilhar**, o quadrado com uma seta para cima, na barra de baixo.
3. Role a lista para baixo e toque em **"Adicionar à Tela de Início"**.
4. Toque em **"Adicionar"**, no canto de cima à direita.
5. Pronto: o ícone do **Setlist** aparece na tela inicial.

### Antes do show

1. Abra o app **com internet** e espere o rodapé mostrar **"Sincronizado"**.
2. Para testar, ative o **modo avião**, feche o app e abra de novo. As músicas precisam aparecer.

### Dúvidas comuns

- **Não aparece "Instalar app" no Android:** confira se está usando o Chrome e se o link começa com `https://`.
- **No iPhone não aparece "Adicionar à Tela de Início":** abra o link no Safari, não no Chrome nem no navegador do WhatsApp ou do Instagram. Se estiver dentro do WhatsApp, toque em ⋯ e depois em "Abrir no Safari".
- **As músicas estão desatualizadas:** abra o app com internet e toque em **⟳**.
- **Não precisa reinstalar** quando o app ou a planilha mudam. Ele se atualiza sozinho ao abrir com internet.

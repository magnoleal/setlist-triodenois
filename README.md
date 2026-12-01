# Setlist

App de celular para consultar o repertório da banda durante o show: cada música com tom, solo, timbre, modo da ToneX e observações. Os dados vêm de uma planilha do Google Sheets e o app funciona **offline** (PWA).

## Funcionalidades

- **Lista**: todas as músicas numeradas, com busca pelo nome (ignora acentos) e o tom ao lado.
- **Palco**: uma música por tela. Título grande, TOM em destaque e SOLO / TIMBRE / MODO logo abaixo, com OBS por último.
  - Navegação: deslizar para os lados, botões ‹ › ou teclado/pedal Bluetooth (setas, PageUp/PageDown, espaço).
- **Cores dos modos da ToneX**: Stomp (azul), Scene (roxo), Preset (verde). Aparecem na faixa do topo, no bloco MODO e na tarja da lista.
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
| `app.js` | Leitura do CSV, cache, busca, navegação e zoom |
| `style.css` | Tema escuro de alto contraste |
| `config.js` | URL da planilha, colunas e cores dos modos |
| `sw.js` | Service Worker (uso offline) |
| `manifest.webmanifest` + ícones | Instalação como app |

## Planilha

A primeira linha da planilha é o cabeçalho. As colunas são reconhecidas pelo nome, sem diferenciar maiúsculas de minúsculas e ignorando acentos:

| Coluna | Uso |
|---|---|
| `#` | Número da música |
| `MÚSICA` | Título (também é o campo da busca) |
| `TOM` | Destaque grande |
| `SOLO`, `TIMBRE`, `MODO` | Destaques menores. O MODO define a cor |
| `OBS` e outras | Texto abaixo dos destaques. ` \| ` vira quebra de linha |

Para ajustar nomes de colunas, cores ou quais destaques ficam grandes, edite `config.js`.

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

1. Abra o link do GitHub Pages no Chrome, com internet.
2. Toque no menu ⋮ e escolha **Instalar app** (ou "Adicionar à tela inicial").
3. Antes do show, sincronize com internet e teste em modo avião.

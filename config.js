// Configuração do Setlist.
// 1) No Google Sheets: Arquivo → Compartilhar → Publicar na Web
//    → escolha a aba do repertório → formato "Valores separados por vírgula (.csv)" → Publicar.
// 2) Cole a URL gerada abaixo.
window.SETLIST_CONFIG = {
  appName: "Setlist",

  // Uma ou mais abas publicadas como CSV. Com mais de uma, aparece um seletor.
  sources: [
    { name: "Repertório", url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vR0I4nOdXkkXaSLssEZBiyloTBO_hoc2d9q2eEr6R1Xq-n42CY4Y5wNOTPxwlHzp27j_80iqAr__uFg/pub?gid=345242603&single=true&output=csv" },
  ],

  // Colunas fixas, detectadas pelo nome do cabeçalho (sem acento, minúsculas, regex).
  columns: {
    number: /^(#|n|no|num|numero|ordem)$/,
    title:  /^(musica|nome|titulo|song|cancao)/,
    video:  /^(video|youtube|link)$/,   // vira o botão "▶ Ouvir"
  },

  // Perfis por função. Os nomes das colunas são escritos sem acento e em minúsculas.
  //   big   → destaque grande (o 1º também aparece na lista, à direita)
  //   small → destaques menores, na linha de baixo
  //   body  → textos abaixo dos destaques
  // Colunas que não estão no perfil ficam ocultas.
  profiles: {
    guitarra: { label: "🎸 Guitarra", big: ["tom"], small: ["solo", "timbre", "modo"], body: ["obs"], tonex: true },
    bateria:  { label: "🥁 Bateria",  big: ["bpm"], small: ["duracao"], body: ["obs bateria"], tap: true },
    voz:      { label: "🎤 Voz",      big: [], small: [], body: ["obs voz", "letra"], lyrics: true },
    // transpose: o TOM aparece já transposto para o sax escolhido; "tom real" mostra o tom da banda.
    sax:      { label: "🎷 Sax",      big: ["tom"], small: ["tom real"], body: ["obs sax"], transpose: true },
  },
  defaultProfile: "guitarra",

  // Instrumentos transpositores (perfil sax): semitons somados ao tom real.
  // Mi♭ (alto, barítono): 3 semitons abaixo. Si♭ (soprano, tenor): 2 semitons acima.
  saxTypes: [
    { id: "alto",  label: "Alto / Barítono", shift: -3 },
    { id: "tenor", label: "Tenor / Soprano", shift: 2 },
  ],

  // Som do clique do metrônomo (perfil bateria), sintetizado ao vivo (sem arquivos de áudio).
  clickTypes: [
    { id: "eletronico", label: "Eletrônico" },
    { id: "mecanico",   label: "Mecânico" },
  ],
  defaultClickType: "eletronico",

  // Fórmulas de compasso predefinidas (perfil bateria): acento a cada "beats" tempos.
  // Escolhido por música e salvo só no aparelho (não vai para a planilha).
  compassos: [
    { id: "4/4", label: "4/4", beats: 4 },
    { id: "3/4", label: "3/4", beats: 3 },
    { id: "2/4", label: "2/4", beats: 2 },
    { id: "6/8", label: "6/8", beats: 6 },
  ],
  defaultCompasso: "4/4",

  // Subdivisão do click quando a acentuação está desligada (perfil bateria): sem acento, o compasso
  // não faz diferença no som, então o seletor vira isso — 1x é o click normal, 2x dobra (duas notas
  // por tempo), útil pra manter a referência em músicas lentas. Por música, só neste aparelho.
  subdivisoes: [
    { id: "1x", label: "1x", mult: 1 },
    { id: "2x", label: "2x", mult: 2 },
  ],
  defaultSubdivisao: "1x",

  // Colunas exibidas como letra de música (texto maior, sem rótulo).
  lyricsColumns: ["letra"],

  // Aba "Letras" (#, MÚSICA, LETRA) publicada como CSV à parte. Junta com o repertório pelo # (ou pelo nome).
  // Deixe "" enquanto a aba não estiver publicada.
  lyricsCsv: "https://docs.google.com/spreadsheets/d/e/2PACX-1vR0I4nOdXkkXaSLssEZBiyloTBO_hoc2d9q2eEr6R1Xq-n42CY4Y5wNOTPxwlHzp27j_80iqAr__uFg/pub?gid=904183688&single=true&output=csv",

  // Marcações de quem canta dentro da letra: uma linha [Nil], [Cantor] ou [Todos] vale até a próxima.
  // Qualquer outro [Texto] (ex.: [Refrão], [2x]) vira rótulo de parte. pick: aparece no seletor "Destacar".
  voices: {
    nil:    { label: "Nil",    color: "#ff5fa2", pick: true },
    cantor: { label: "Cantor", color: "#4fc3ff", pick: true },
    todos:  { label: "Todos",  color: "#ffd60a" },
  },

  // Cores dos modos da ToneX (coluna MODO), só no perfil com tonex: true.
  modeColumn: "modo",
  modes: {
    stomp:  { color: "#35B3F1", text: "#000000" }, // azul
    scene:  { color: "#756CE6", text: "#000000" }, // roxo
    preset: { color: "#3AFF43", text: "#000000" }, // verde
  },

  // Em textos (OBS), " | " vira quebra de linha.
  lineSeparator: " | ",
};

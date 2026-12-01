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
    bateria:  { label: "🥁 Bateria",  big: ["bpm"], small: ["tom", "duracao"], body: ["obs bateria"], tap: true },
    voz:      { label: "🎤 Voz",      big: ["tom"], small: [], body: ["obs voz", "letra"] },
  },
  defaultProfile: "guitarra",

  // Colunas exibidas como letra de música (texto maior, sem rótulo).
  lyricsColumns: ["letra"],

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

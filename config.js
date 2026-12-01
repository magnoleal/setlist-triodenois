// Configuração do Setlist.
// 1) No Google Sheets: Arquivo → Compartilhar → Publicar na Web
//    → escolha a aba do repertório → formato "Valores separados por vírgula (.csv)" → Publicar.
// 2) Cole a URL gerada abaixo.
window.SETLIST_CONFIG = {
  appName: "Setlist",

  // Uma ou mais abas publicadas como CSV. Com mais de uma, aparece um seletor.
  sources: [
    { name: "Repertório", url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vSVDyVcge_GS_MO3TgrsYOyfXP8RoJs4QWNCVZqNCXIORPBPKWkQR0cUEheCRNxRQ/pub?gid=345242603&single=true&output=csv" },
  ],

  // Colunas detectadas pelo nome do cabeçalho (sem acento, minúsculas, regex).
  // Ajuste se a sua planilha usar outros nomes.
  columns: {
    number:    /^(#|n|no|num|numero|ordem)$/,
    title:     /^(musica|nome|titulo|song|cancao)/,
    subtitle:  /^(artista|interprete|autor|banda|compositor)/,
    // Exibidos como "chips" grandes no topo do detalhe (o 1º também aparece na lista):
    highlight: /^(tom|solo|timbre|modo|key|bpm|andamento|capo|afinacao)/,
    // Destaques que ficam no tamanho grande; os demais ficam menores:
    bigHighlight: /^(tom|key)/,
  },

  // Cores dos modos da ToneX (coluna MODO). Chave = início do valor, sem acento/minúsculas.
  modeColumn: /^modo/,
  modes: {
    stomp:  { color: "#35B3F1", text: "#000000" }, // azul
    scene:  { color: "#756CE6", text: "#000000" }, // roxo
    preset: { color: "#3AFF43", text: "#000000" }, // verde
  },

  // Em textos longos (OBS), " | " vira quebra de linha.
  lineSeparator: " | ",
};

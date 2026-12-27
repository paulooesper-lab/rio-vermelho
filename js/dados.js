/* Rio Vermelho — história, missões, falas e cutscenes */
const DADOS = {
  CENAS: {
    intro: [
      { img: "c_intro1", nome: "", texto: "Porto de Manaus, madrugada de temporal. Quem manda no mercado de peixe do porto é Carlos — e o barco dele não leva só peixe." },
      { img: "c_intro1", nome: "Carlos", texto: "Um colecionador de Dubai paga milhões por esse bicho. Tubarão-branco vivo, no meio da Amazônia! Ninguém vai saber." },
      { img: "c_intro2", nome: "", texto: "Um raio. O tanque racha. Cinco metros de dentes caem nas águas do rio." },
      { img: "c_intro3", nome: "Érica", texto: "Bem-vindo ao Tucuxi, Rafael! Aqui a gente cuida de boto, peixe-boi, tartaruga… tudo que vive nesse rio." },
      { img: "c_intro3", nome: "Anderson", texto: "E eu filmo tudo. Inclusive você enjoando no primeiro dia, calouro." },
      { img: "c_intro4", nome: "Murici", texto: "Érica… olha esse pirarucu. Isso não foi jacaré. Nem piranha." },
      { img: "c_intro4", nome: "Rafael", texto: "Isso aqui é… um dente de tubarão? No rio?!" },
    ],
    tubarao: [
      { img: "c_tub_inicio", nome: "", texto: "Água doce, quente, barrenta. Nada aqui é o mar. Mas tem comida — e tem barcos." },
      { img: "c_tub_inicio", nome: "", texto: "Você é o tubarão. Coma para não enfraquecer. Afunde quem cruzar o seu caminho." },
    ],
    tucuxi: [
      { img: "c_intro3", nome: "Érica", texto: "Se for mesmo um tubarão-branco, ele vai morrer nessa água doce — e vai matar muita gente antes. A gente tem que pegar ele vivo." },
      { img: "c_intro3", nome: "Murici", texto: "Tenho o fuzil de dardos tranquilizantes. Chega perto que eu acerto." },
      { img: "c_intro3", nome: "Érica", texto: "E se ele vier pra cima, eu uso o apito. Os bichos do rio respeitam esse som." },
    ],
    carlos: [
      { img: "c_carlos", nome: "Carlos", texto: "Esse tubarão é MEU! Se não for pra Dubai, vai pro mercado. Joga a dinamite!" },
    ],
    fimTubarao: [
      { img: "c_tub_fim", nome: "", texto: "A geleira de Carlos afundou com a carga inteira. O Tucuxi encalhou na margem — a tripulação nadou até a praia." },
      { img: "c_tub_fim", nome: "Anderson", texto: "…pelo menos eu filmei tudo. Ninguém vai acreditar." },
      { img: "c_tub_fim", nome: "", texto: "E o tubarão seguiu rio abaixo, rumo ao mar. Naquele ano o povo chamou aquele trecho de Rio Vermelho." },
    ],
    fimTucuxi: [
      { img: "c_tuc_fim", nome: "", texto: "Sedado, o tubarão foi içado para um tanque e levado de volta ao Atlântico." },
      { img: "c_tuc_fim", nome: "Érica", texto: "E o vídeo do Anderson foi parar direto na Polícia Federal. Carlos, você vai explicar esse tanque." },
      { img: "c_tuc_fim", nome: "Rafael", texto: "Meu projeto foi recusado pela faculdade… mas acho que agora eu tenho uma tese." },
    ],
  },
  /* modo tubarão: cada missão tem um objetivo contado por eventos (comer, afundar) */
  // skins do tubarão (modelos do Tripo); "custo" = pontos somados de todas as partidas para desbloquear
  SKINS: [
    { id: "branco", nome: "Tubarão-branco", arq: "tubarao_branco", custo: 0, txt: "O que subiu o rio." },
    { id: "cicatriz", nome: "Velho Cicatriz", arq: "tubarao_cicatriz", custo: 1500, txt: "Coberto de marcas de briga." },
    { id: "tigre", nome: "Listrado", arq: "tubarao_tigre", custo: 4000, txt: "Pele de tubarão-tigre." },
    { id: "sombra", nome: "Sombra do Rio", arq: "tubarao_sombra", custo: 8000, txt: "Negro como a água funda." },
    { id: "albino", nome: "Fantasma Albino", arq: "tubarao_albino", custo: 15000, txt: "Lenda dos ribeirinhos." },
  ],
  MISSOES_TUBARAO: [
    { titulo: "Fome", texto: "Coma 6 peixes.", meta: { comer: 6 }, dica: "W nada · Clique ou F morde · peixes fogem: chegue por trás" },
    { titulo: "Caça grande", texto: "Coma um pirarucu e uma tartaruga.", meta: { pirarucu: 1, tartaruga: 1 }, dica: "Pirarucus nadam fundo. Tartarugas ficam perto da superfície." },
    { titulo: "Primeiro sangue", texto: "Afunde 2 canoas e 1 voadeira.", meta: { canoa: 2, voadeira: 1 }, spawn: [["canoa", -70], ["canoa", -150], ["voadeira", -220]], dica: "Bata de frente em alta velocidade (Shift) ou salte em cima (Espaço na superfície)." },
    { titulo: "Barco de recreio", texto: "Afunde o barco de recreio que desce o rio.", meta: { recreio: 1 }, spawn: [["recreio", -260]], dica: "Barcos grandes aguentam muito: salte sobre o convés." },
    { titulo: "A balsa", texto: "Afunde a balsa de carga.", meta: { balsa: 1 }, spawn: [["balsa", -260]], dica: "Cuidado com os poraquês: o choque dói." },
    { titulo: "Missão especial: Ariaú Towers", texto: "Ache o velho hotel de selva rio abaixo e derrube 2 torres e o heliponto.", meta: { torre: 2, heliponto: 1 }, hotel: true, dica: "Tab abre o mapa. Bata de frente nas estacas, em velocidade (Shift), até a estrutura ceder." },
    { titulo: "O dono do rio", texto: "Afunde a geleira do Carlos. Fuja da dinamite!", meta: { geleira: 1 }, spawn: [["geleira", -240]], cena: "carlos", dica: "A dinamite boia e explode: mergulhe fundo quando ela cair." },
    { titulo: "Boto Vida", texto: "Afunde o Tucuxi. Os dardos do Murici deixam você lento.", meta: { tucuxi: 1 }, spawn: [["tucuxi", -220]], dica: "O apito da Érica espanta você por alguns segundos." },
  ],
  MISSOES_TUCUXI: [
    { titulo: "Rastro de sangue", texto: "Vá até a Comunidade São Raimundo.", meta: { chegar: -420 }, dica: "W/S motor · A/D leme · V muda a câmera" },
    { titulo: "Primeiro contato", texto: "Acerte 4 dardos tranquilizantes no tubarão.", meta: { dardos: 4 }, dica: "Mire com o mouse e clique. O dardo cai com a distância." },
    { titulo: "Proteja o recreio", texto: "Não deixe o tubarão afundar o barco de recreio por 70 s.", meta: { proteger: 70 }, spawn: [["recreio", -90]], dica: "F: apito da Érica afasta o tubarão (recarrega em 15 s)." },
    { titulo: "O dono do rio", texto: "Carlos quer o tubarão morto. Sede o tubarão antes dele: mais 6 dardos.", meta: { dardos: 6 }, spawn: [["geleira", -110]], cena: "carlos", dica: "R: Anderson filma o tubarão perto da superfície — prova contra o Carlos." },
  ],
  FALAS: {
    comeu: ["", ""],
    carlos: ["Vem, bichinho! Vem pro papai!", "Dinamite nele!", "Esse peixe vale milhões!", "Ninguém mexe no MEU rio!", "Joga mais! Joga mais!"],
    carlosApanha: ["Meu barco! MEU BARCO!", "Socorro! Alguém me tira daqui!", "Isso vai sair caro, bicho!"],
    erica: ["Murici, o dardo!", "Segura firme, gente!", "Ele tá circulando a gente…", "Calma… ele tá só curioso. Eu acho."],
    ericaApito: ["Vai embora! Xô!", "Ouve o apito… isso, vai…"],
    murici: ["Acertei!", "Mais perto… mais perto…", "Esse bicho é forte!"],
    anderson: ["Tô filmando! Isso vai viralizar!", "Alguém segura minha câmera?!", "Que close! QUE CLOSE!"],
    rafael: ["Eu só queria estudar boto!", "Ele tá vindo de novo!", "Isso não tava no meu projeto!"],
    batida: ["Segura!", "Ele bateu no casco!", "Tá entrando água!"],
  },
  // pontos por presa
  PRESA: { pirarucu: 60, tambaqui: 25, piranha: 8, tucunare: 18, tartaruga: 35, tracaja: 25, matamata: 90, arraia: 30, poraque: 40, boto: 0, peixeboi: 0, jacare: 80, sucuri: 70 },
};

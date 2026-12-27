/* Rio Vermelho — ajustes de cada modelo do Tripo, conferidos na tela (ferramentas/ver.html).
   GIRO = rotação [x, y, z] em rad que leva a cabeça / proa para +Z. */
const P2 = Math.PI / 2;
window.GIRO_ANIMAIS = {
  tubarao_branco: [0, P2, 0],
  tubarao_cicatriz: [0, P2, 0], tubarao_tigre: [0, P2, 0], tubarao_sombra: [0, P2, 0], tubarao_albino: [0, P2, 0],
  peixe_pirarucu: [0, P2, 0],
  peixe_tambaqui: [0, -P2, 0],
  peixe_piranha: [0, P2, 0],
  peixe_tucunare: [0, P2, 0],
  tartaruga_amazonia: [0, 0, 0],
  tartaruga_tracaja: [0, 0, 0],
  tartaruga_matamata: [0, 0, 0],
  arraia: [0, P2, 0],
  poraque: [0, -P2, 0],
  ave_garca: [0, 0, 0],
  ave_arara: [0.35, 0, 0],
  ave_tuiuiu: [0, 0, 0],
  boto: [0, P2, 0],
  peixe_boi: [0, -P2, 0],
  jacare: [0, P2, 0],
  sucuri: [0, 0, 0],
};
// casas: frente (varanda / porta) em +Z
window.GIRO_CASAS = { casa_palafita: [0, 0, 0], posto_flutuante: [0, 0, 0], igreja: [0, 0, 0] };
// hotel Ariaú: frente (escada / porta) em +Z; helicóptero com o nariz em +Z
window.GIRO_HOTEL = { hotel_torre: [0, 0, 0], hotel_passarela: [0, 0, 0], hotel_heliponto: [0, 0, 0], hotel_recepcao: [0, 0, 0], helicoptero: [0, P2, 0] };
window.GIRO_BARCOS = {
  barco_geleira: [0, 0, 0],
  barco_balsa: [0, 0, 0],
  barco_recreio: [0, 0, 0],
  barco_voadeira: [0, P2, 0],
  barco_canoa: [0, P2, 0],
  barco_tucuxi: [0, -P2, 0],
};
// fração da altura do modelo que fica abaixo d'água
window.LINHA_BARCOS = {
  barco_geleira: 0.2, barco_balsa: 0.22, barco_recreio: 0.16, barco_voadeira: 0.25, barco_canoa: 0.3, barco_tucuxi: 0.17,
};

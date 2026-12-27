/* Rio Vermelho — jogo: modos (tubarão / Tucuxi / nado livre), missões, câmera, combate, HUD e cutscenes */
(() => {
  const V3 = THREE.Vector3, $ = id => document.getElementById(id);
  const tela = $("tela");
  const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 3000);
  addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

  const J = { modo: null, rodando: false, pausado: false, missao: 0, prog: {}, pontos: 0, t: 0, tucuxi: null, geleira: null, tripulacao: {}, carlos: null,
    camLonge: false, dardos: [], dinamites: [], cdApito: 0, filmando: false, filme: 0, tFala: 0, alvoMira: new V3(), mouse: new THREE.Vector2(), tProteger: 0, fim: false, cdBatida: 0, bateuNoSalto: false };
  window.__rv = J;
  const T = Tubarao.T;

  /* ---------- carregamento ---------- */
  async function carregar() {
    const txt = $("cargaTexto");
    txt.textContent = "desenhando o rio…"; await quadro();
    await Rio.iniciar(cena, renderer); Efeitos.iniciar(cena); Barcos.iniciar(cena);
    txt.textContent = "soltando os peixes…"; await quadro();
    await Promise.all([Animais.iniciar(cena), Tubarao.iniciar(cena), Hotel.iniciar(cena)]);
    txt.textContent = "preparando os barcos…";
    await Promise.all(Object.keys(Barcos.TIPOS).map(t => Barcos.carregar(t).catch(e => console.warn("barco", t, e.message))));
    // capa do título (se a arte existir)
    const capa = new Image(); capa.onload = () => { $("capa").style.backgroundImage = `url(${capa.src})`; $("capa").classList.add("img"); }; capa.src = "img/cenas/capa.jpg";
    $("carregando").classList.add("oculto");
    // câmera de enfeite no título
    T.p.set(Rio.cx(80), -2, 80);
  }
  const quadro = () => new Promise(r => requestAnimationFrame(r));

  /* ---------- entrada ---------- */
  const tec = {};
  addEventListener("keydown", e => {
    tec[e.code] = true;
    if (e.code === "Escape") { if (!$("cena").classList.contains("oculto")) pularCena(); else if (J.rodando) pausar(!J.pausado); }
    if (e.code === "KeyM") Som.alternar();
    if (e.code === "KeyV") J.camLonge = !J.camLonge;
    if (e.code === "Tab") { e.preventDefault(); if (J.rodando) alternarMapa(); }
    if (e.code === "KeyR" && J.modo === "tucuxi") { J.filmando = !J.filmando; msg(J.filmando ? "Anderson está filmando" : "Câmera desligada"); }
    if ((e.code === "Space" || e.code === "Enter") && !$("cena").classList.contains("oculto")) { e.preventDefault(); avancarCena(); }
    if (e.code === "Space") e.preventDefault();
  });
  addEventListener("keyup", e => { tec[e.code] = false; });
  let cliqueMorder = false, mouseDX = 0, mouseDY = 0;
  tela.addEventListener("mousedown", e => {
    if (!J.rodando || J.pausado) return;
    if (J.modo !== "tucuxi" && document.pointerLockElement !== tela) tela.requestPointerLock?.();
    if (e.button === 0) { if (J.modo === "tucuxi") atirarDardo(true); else cliqueMorder = true; }
  });
  addEventListener("mousemove", e => {
    J.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (document.pointerLockElement === tela) { mouseDX += e.movementX; mouseDY += e.movementY; }
  });

  /* ---------- telas ---------- */
  document.body.addEventListener("click", e => {
    const b = e.target.closest("[data-acao]"); if (!b) return;
    Som.iniciar();
    const a = b.dataset.acao;
    if (a === "tubarao" || a === "tucuxi" || a === "livre") iniciarModo(a);
    if (a === "controles") { $("titulo").classList.add("oculto"); $("controles").classList.remove("oculto"); }
    if (a === "voltar") { $("controles").classList.add("oculto"); $("titulo").classList.remove("oculto"); }
    if (a === "continuar") pausar(false);
    if (a === "skins") { montarSkins(); $("titulo").classList.add("oculto"); $("skins").classList.remove("oculto"); }
    if (a === "voltarSkins") { $("skins").classList.add("oculto"); $("titulo").classList.remove("oculto"); mostrarTotal(); }
    if (a === "mapa") alternarMapa(true);
    if (a === "fecharMapa") alternarMapa(false);
    if (a === "menu") menu();
  });
  $("cena").addEventListener("click", () => avancarCena());

  /* ---------- pontos acumulados e skins ---------- */
  const total = () => +(localStorage.rvPontos || 0);
  const skinAtual = () => DADOS.SKINS.find(s => s.id === localStorage.rvSkin && s.custo <= total()) || DADOS.SKINS[0];
  function mostrarTotal() { $("totalPontos").textContent = `· ${total()} pts`; }
  function guardarPontos() {
    const novo = Math.max(0, J.pontos - (J.salvo || 0)); if (!novo) return;
    const antes = total(); localStorage.rvPontos = antes + novo; J.salvo = J.pontos;
    for (const s of DADOS.SKINS) if (s.custo > antes && s.custo <= antes + novo) msg(`Novo tubarão desbloqueado: ${s.nome}!`);
  }
  function montarSkins() {
    const tot = total(), atual = skinAtual(); $("skTotal").textContent = tot;
    $("skLista").innerHTML = DADOS.SKINS.map(s => {
      const livre = s.custo <= tot;
      return `<div class="skin ${livre ? "" : "travada"} ${s.id === atual.id ? "escolhida" : ""}" data-skin="${s.id}">
        <img src="img/ui/skin_${s.id}.jpg" alt=""><b>${s.nome}</b><small>${livre ? s.txt : `🔒 ${s.custo} pontos (faltam ${s.custo - tot})`}</small></div>`;
    }).join("");
  }
  $("skLista").addEventListener("click", e => {
    const c = e.target.closest("[data-skin]"); if (!c) return;
    const s = DADOS.SKINS.find(s => s.id === c.dataset.skin); if (s.custo > total()) return;
    localStorage.rvSkin = s.id; montarSkins(); Tubarao.usarSkin(s.arq);
  });
  mostrarTotal();
  function pausar(s) { J.pausado = s; $("pausa").classList.toggle("oculto", !s); if (s) document.exitPointerLock?.(); }
  function menu() {
    if (J.rodando) guardarPontos(); mostrarTotal();
    $("mapa").classList.add("oculto");
    J.rodando = false; J.pausado = false; document.exitPointerLock?.();
    for (const id of ["pausa", "fim", "hud", "cena"]) $(id).classList.add("oculto");
    $("titulo").classList.remove("oculto");
    limparMundo();
  }

  /* ---------- cutscenes (artes do ChatGPT em img/cenas/<img>.jpg) ---------- */
  let filaCena = null, aoFimCena = null, iCena = 0;
  function tocarCena(nome, depois) {
    const L = DADOS.CENAS[nome]; if (!L) { depois && depois(); return; }
    filaCena = L; iCena = -1; aoFimCena = depois; $("cena").classList.remove("oculto"); document.exitPointerLock?.();
    avancarCena();
  }
  function avancarCena() {
    if (!filaCena) return;
    iCena++;
    if (iCena >= filaCena.length) { const f = aoFimCena; filaCena = null; $("cena").classList.add("oculto"); f && f(); return; }
    const s = filaCena[iCena], ant = filaCena[iCena - 1];
    if (!ant || ant.img !== s.img) {
      const f = $("cFundo"); f.style.animation = "none"; f.offsetHeight; f.style.animation = "";
      f.style.backgroundImage = `url(img/cenas/${s.img}.jpg), radial-gradient(ellipse at 60% 40%, #4a1410, #0c0705)`;
    }
    $("cNome").textContent = s.nome || ""; $("cNome").style.display = s.nome ? "" : "none";
    $("cTexto").textContent = s.texto;
  }
  function pularCena() { if (!filaCena) return; iCena = filaCena.length - 1; avancarCena(); }

  /* ---------- mundo de cada modo ---------- */
  function limparMundo() {
    Barcos.limpar(); nadadores.forEach(P => cena.remove(P.raiz)); nadadores.length = 0; J.tucuxi = J.geleira = J.carlos = null; J.tripulacao = {}; J.dardos.forEach(d => cena.remove(d.m)); J.dardos = []; J.dinamites.forEach(d => cena.remove(d.m)); J.dinamites = [];
  }
  async function criarBarco(tipo, z, opc = {}) {
    const B = await Barcos.criar(tipo, opc);
    Barcos.colocar(B, z, opc.x);
    if (tipo === "geleira") { J.geleira = B; await embarcarCarlos(B); }
    if (tipo === "tucuxi") { J.tucuxi = B; await embarcarTripulacao(B); }
    if (POS_PESC[tipo]) await embarcarPescadores(B);
    return B;
  }
  async function embarcarTripulacao(B) {
    // Tucuxi (medido com Barcos.conves): proa elevada em z≈+0.4 (y≈2.1), teto com grade de z −0.35..+0.35 (y≈3.5), convés de popa z≈−0.44 (y≈0.4)
    const pos = { erica: [0, 0.40, 0], murici: [0.5, -0.44, Math.PI], rafael: [1.3, 0.12, Math.PI / 2], anderson: [-1.2, -0.2, 0] };
    for (const id of Object.keys(pos)) {
      try {
        const P = await Gente.criar(id); const [x, fz, yaw] = pos[id];
        Gente.embarcar(P, B, x, fz * B.comp, yaw); P.yawBase = yaw; J.tripulacao[id] = P;
      } catch (e) { console.warn("pessoa", id, e.message); }
    }
  }
  async function embarcarCarlos(B) {
    // geleira: convés aberto em z≈0 (y≈0.2) à frente da casa do leme; o raio parte de 2.2 m para não pegar o mastro
    try { const P = await Gente.criar("carlos"); Gente.embarcar(P, B, 0.6, 0.02 * B.comp, 0, B.alt * 0.25); P.yawBase = 0; J.carlos = P; } catch (e) { console.warn("carlos", e.message); }
  }
  /* pescadores ribeirinhos nos barcos de tráfego (um modelo do Tripo com rig, várias cópias) */
  const POS_PESC = { canoa: [[0, -0.32, 0, "sentar"]], voadeira: [[0, -0.3, 0, "sentar"]], recreio: [[1.2, 0.3, Math.PI / 2, "olhar"], [-1.0, -0.15, -Math.PI / 2, "andar"]], balsa: [[0.8, 0.25, 0, "andar"]] };
  async function embarcarPescadores(B) {
    for (const [x, fz, yaw, acao] of POS_PESC[B.tipo] || []) {
      try {
        const P = await Gente.criar("pescador");
        Gente.embarcar(P, B, x, fz * B.comp, yaw, B.tipo === "recreio" || B.tipo === "balsa" ? B.alt * 0.3 : null);
        P.yawBase = yaw; P.fazer(acao === "andar" && !P.tem("andar") ? "parado" : acao);
        if (acao === "andar" && P.tem("andar")) P.ronda = { z0: P.raiz.position.z, alc: B.comp * 0.18, dir: 1 };
      } catch (e) { console.warn("pescador", e.message); return; }
    }
  }
  /* quem cai na água quando o barco afunda nada até a margem */
  const nadadores = [];
  function abandonarBarco(B) {
    for (const P of B.tripulacao.splice(0)) {
      cena.attach(P.raiz);
      const e = new THREE.Euler().setFromQuaternion(P.raiz.quaternion, "YXZ"); P.raiz.rotation.set(0, e.y, 0);
      P.raiz.position.y = -0.82; P.raiz.position.x += (Math.random() - 0.5) * 3; P.raiz.position.z += (Math.random() - 0.5) * 3;
      const c = Rio.cx(P.raiz.position.z), lado = Math.sign(P.raiz.position.x - c) || 1;
      P.alvoNado = new V3(c + lado * Rio.largura(P.raiz.position.z) / 2, -1.15, P.raiz.position.z + (Math.random() - 0.5) * 20);
      P.fazer(P.tem("nadar") ? "nadar" : "medo", { fade: 0.5 }); P.tNado = 0;
      nadadores.push(P);
    }
  }
  function atualizarNadadores(dt, t) {
    for (let i = nadadores.length - 1; i >= 0; i--) {
      const P = nadadores[i]; P.tNado += dt; P.atualizar(dt);
      const d = tmp.copy(P.alvoNado).sub(P.raiz.position); d.y = 0;
      const ay = Math.atan2(d.x, d.z); let dy = ay - P.raiz.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); P.raiz.rotation.y += THREE.MathUtils.clamp(dy, -dt, dt);
      if (d.length() > 1.5) P.raiz.position.addScaledVector(d.normalize(), 0.9 * dt);
      P.raiz.position.y = -0.82 + Math.sin(t * 2 + i) * 0.05;
      if (Math.random() < dt * 2) Efeitos.soltar("espuma", tmp2.copy(P.raiz.position).setY(0.05), 1, 0.5, 0.4);
      if (P.tNado > 40) { cena.remove(P.raiz); nadadores.splice(i, 1); }
    }
  }
  async function trafego() {
    await criarBarco("canoa", 60, { faixa: 0.4 }); await criarBarco("voadeira", -900, { faixa: -0.3, sentido: 1 });
    await criarBarco("canoa", -1700, { faixa: -0.45, sentido: 1 }); await criarBarco("recreio", -2000, { faixa: 0.2, sentido: 1 });
  }

  /* barcos atracados no trapiche de cada comunidade (parados, de lado para o píer) */
  const ATRACADOS = [[["canoa", 1], ["voadeira", -1], ["canoa", 3]], [["voadeira", 1], ["canoa", -1], ["recreio", 0]], [["canoa", 1], ["balsa", 0], ["voadeira", -1]]];
  async function atracarBarcos() {
    for (const [i, C] of Rio.comunidades.entries()) {
      for (const [tipo, lado] of ATRACADOS[i] || []) {
        try {
          const B = await criarBarco(tipo, C.z, { ia: false, renascer: false, faixa: 0 });
          const w = Rio.largura(C.z) / 2;
          // lado ±1: encostado de um lado do píer (2,5 m de largura); 0/3: paralelo à margem, rio acima/abaixo do píer
          let x, z;
          if (lado === 0) { z = C.z - (B.comp / 2 + 6); x = Rio.cx(z) + C.lado * (w - B.larg / 2 - 3); }
          else if (lado === 3) { z = C.z + (B.comp / 2 + 5); x = Rio.cx(z) + C.lado * (w - B.larg / 2 - 2); }
          else { z = C.z + lado * (1.25 + B.larg / 2 + 0.4); x = Rio.cx(z) + C.lado * (w - B.comp / 2 - 1); }
          B.p.set(x, 0, z); B.vel = 0; B.atracado = true;
          // lado ±1: proa apontando para o rio (perpendicular à margem); senão alinhado com a correnteza
          B.yaw = lado === 1 || lado === -1 ? (C.lado > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(Rio.direcao(z).x, Rio.direcao(z).z);
        } catch (e) { console.warn("atracado", tipo, e.message); }
      }
    }
  }
  async function iniciarModo(modo) {
    $("titulo").classList.add("oculto"); $("carregando").classList.remove("oculto"); $("cargaTexto").textContent = "entrando no rio…";
    limparMundo(); Hotel.reset(); J.salvo = 0; await Tubarao.usarSkin(skinAtual().arq); J.modo = modo; J.missao = 0; J.prog = {}; J.pontos = 0; J.fim = false; J.filme = 0; J.filmando = false;
    T.ia = modo === "tucuxi";
    if (modo === "tucuxi") {
      await criarBarco("tucuxi", 120, { ia: false, faixa: 0, renascer: false });
      Tubarao.colocar(Rio.cx(-380), -4, -380, 0);
      J.tucuxi.yaw = Math.PI; T.vidaMax = T.vida = 400;
    } else { Tubarao.colocar(Rio.cx(150), -3, 150, Math.PI); T.vidaMax = T.vida = 100; }
    await trafego(); await atracarBarcos();
    $("carregando").classList.add("oculto");
    $("linhaCasco").classList.toggle("oculto", modo !== "tucuxi");
    $("linhaTamanho").classList.toggle("oculto", modo === "tucuxi");
    $("lFolego").textContent = modo === "tucuxi" ? "SEDATIVO" : "FÔLEGO";
    $("mira").classList.toggle("oculto", modo !== "tucuxi");
    $("ajuda").textContent = modo === "tucuxi" ? "W/S motor · A/D leme · clique dardo · F apito · R filmar · V câmera · Esc pausa" : "W nadar · A/D virar · Espaço subir/saltar · C descer · Shift arrancada · clique morder · Esc pausa";
    const comecar = () => { $("hud").classList.remove("oculto"); J.rodando = true; J.pausado = false; iniciarMissao(); };
    if (modo === "livre") comecar();
    else tocarCena(sessionStorage.rvIntro ? modo : "intro", () => { if (!sessionStorage.rvIntro) { sessionStorage.rvIntro = 1; tocarCena(modo, comecar); } else comecar(); });
  }

  /* ---------- missões ---------- */
  const missoes = () => J.modo === "tubarao" ? DADOS.MISSOES_TUBARAO : J.modo === "tucuxi" ? DADOS.MISSOES_TUCUXI : [];
  async function iniciarMissao() {
    const M = missoes()[J.missao];
    if (!M) { if (J.modo === "livre") { $("oTitulo").textContent = "Nado livre"; $("oTexto").textContent = "O rio é seu."; } return; }
    J.prog = {}; J.tProteger = 0;
    $("oTitulo").textContent = `${J.missao + 1}. ${M.titulo}`; atualizarObjetivo();
    msg(M.titulo); if (M.dica) dica(M.dica);
    // spawn: deslocamento em z a partir do jogador (negativo = rio abaixo, à frente); perto do fim do trecho, vai para trás
    const base = J.modo === "tucuxi" && J.tucuxi ? J.tucuxi.p.z : T.p.z;
    for (const [tipo, off] of M.spawn || []) {
      if (tipo === "tucuxi" && J.tucuxi) continue;
      if (tipo === "geleira" && J.geleira && !J.geleira.afundou) continue;
      let z = base + off; if (z < Rio.Z1 + 150) z = base - off;
      z = THREE.MathUtils.clamp(z, Rio.Z1 + 150, Rio.Z0 - 60);
      const B = await criarBarco(tipo, z, { renascer: false, faixa: (Math.random() - 0.5) * 0.4, sentido: z < base ? 1 : -1 });
      B.missao = true;
      if (tipo === "tucuxi") { B.ia = true; B.velAlvo = 6; }
    }
    if (M.cena) { J.pausado = true; tocarCena(M.cena, () => { J.pausado = false; }); }
  }
  function atualizarObjetivo() {
    const M = missoes()[J.missao]; if (!M) return;
    const partes = Object.entries(M.meta).map(([k, v]) => {
      if (k === "chegar") return M.texto;
      if (k === "proteger") return `${M.texto} (${Math.floor(J.tProteger)}/${v})`;
      return `${(J.prog[k] || 0)}/${v} ${{ comer: "peixes", torre: "torres" }[k] || k}`;
    });
    $("oTexto").textContent = M.meta.chegar || M.meta.proteger ? partes[0] : `${M.texto} — ${partes.join(" · ")}`;
    if (M.hotel) { const d = Math.round(Math.hypot(T.p.x - Hotel.ponto(20, 0).x, T.p.z - Hotel.Z)); if (d > 90) $("oTexto").textContent += ` · hotel a ${d} m`; }
  }
  function contar(chave, n = 1) {
    J.prog[chave] = (J.prog[chave] || 0) + n; atualizarObjetivo();
    const M = missoes()[J.missao]; if (!M) return;
    if (Object.entries(M.meta).every(([k, v]) => k === "chegar" || k === "proteger" ? false : (J.prog[k] || 0) >= v)) concluirMissao();
  }
  function concluirMissao() {
    msg("Missão cumprida!"); J.pontos += 200; J.missao++; guardarPontos();
    if (J.missao >= missoes().length) { setTimeout(() => terminar(true), 1800); return; }
    setTimeout(iniciarMissao, 2200);
  }
  function terminar(vitoria, texto) {
    if (J.fim) return; J.fim = true; J.rodando = false; document.exitPointerLock?.(); guardarPontos(); mostrarTotal();
    const final = () => { $("hud").classList.add("oculto"); $("fim").classList.remove("oculto");
      $("fimTitulo").textContent = vitoria ? (J.modo === "tubarao" ? "O rio é seu" : "Tubarão salvo!") : "Fim de linha";
      $("fimTexto").textContent = (texto || (vitoria ? "Você terminou a história." : "")) + ` Pontos: ${J.pontos}. Total acumulado: ${total()}.`; };
    if (vitoria) tocarCena(J.modo === "tubarao" ? "fimTubarao" : "fimTucuxi", final); else final();
  }

  /* ---------- mensagens e falas ---------- */
  function msg(t, ruim) { const d = document.createElement("div"); d.textContent = t; if (ruim) d.className = "ruim"; $("msgs").appendChild(d); setTimeout(() => d.remove(), 2400); }
  let tDica = 0; function dica(t) { $("ajuda").dataset.base = $("ajuda").dataset.base || $("ajuda").textContent; $("ajuda").textContent = "💡 " + t; tDica = 9; }
  function falar(quem, lista, prob = 1) {
    if (J.tFala > 0 || Math.random() > prob) return;
    const L = DADOS.FALAS[lista]; const t = L[Math.floor(Math.random() * L.length)];
    $("fNome").textContent = quem; $("fTexto").textContent = t; $("fala").classList.remove("oculto"); J.tFala = 3.2;
  }
  function flash(tipo) { const f = $("flash"); f.className = tipo === "choque" ? "choque" : ""; f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 180); }
  let tremor = 0;

  /* ---------- combate ---------- */
  const tmp = new V3(), tmp2 = new V3();
  function morderAgora() {
    // 1) presas
    const presa = Animais.morder(T.cabeca, 1.9 * T.escalaVis);
    if (presa) {
      const E = presa.E;
      if (J.modo !== "tucuxi") crescer(XP_PRESA[presa.nome] ?? 1);
      T.vida = Math.min(T.vidaMax, T.vida + E.vida); J.pontos += DADOS.PRESA[presa.nome] || 10;
      Efeitos.soltar("sangue", presa.p, 14, 1.5, 1.2); Rio.manchar(0.04); Som.efeito("mordida");
      msg(`+${E.vida} vida · ${presa.nome}`);
      if (E.revida) { T.vida -= E.revida; msg(presa.nome === "jacare" ? "O jacaré morde de volta!" : "A mata-mata morde de volta!", true); flash(); }
      if (E.protegido) { J.pontos -= 150; msg("Peixe-boi é espécie ameaçada! -150 pontos", true); }
      if (presa.nome === "boto") msg("Um boto… o Boto Vida não vai perdoar.", true);
      if (E.dano) { T.vida -= E.dano * 0.5; msg("Ferrão da arraia!", true); flash(); }
      if (E.choque) { T.vida -= E.choque; msg("Choque do poraquê!", true); flash("choque"); }
      if (J.modo !== "tucuxi") {
        if (E.tipo === "peixe" || E.tipo === "enguia") contar("comer");
        if (presa.nome === "pirarucu") contar("pirarucu");
        if (E.tipo === "tartaruga") contar("tartaruga");
      }
      return;
    }
    // 2) barcos
    const B = Barcos.noCasco(T.cabeca, 1.4);
    if (B && B !== (J.modo === "tucuxi" ? null : undefined)) { baterBarco(B, 16, T.cabeca); Som.efeito("mordida"); }
    else if (!T.ia && baterHotel(14, T.cabeca)) Som.efeito("mordida");
    else Som.efeito("mordida", 0.4);
  }
  /* crescimento do tubarão: comida e barcos afundados dão experiência; 3 tamanhos */
  const XP_PRESA = { piranha: 1, tucunare: 1, tambaqui: 2, pirarucu: 3, tartaruga: 2, tracaja: 2, matamata: 4, arraia: 2, poraque: 2, boto: 3, peixeboi: 3, jacare: 4, sucuri: 4 };
  const XP_BARCO = { canoa: 4, voadeira: 5, recreio: 10, balsa: 10, geleira: 14, tucuxi: 14 };
  function crescer(n) {
    const novo = Tubarao.ganharXp(n);
    if (novo) {
      msg(`O tubarão cresceu! ${novo.nome} (${T.estagio + 1}/3)`); dica(`Tamanho ${T.estagio + 1}: mordida e pancada mais fortes, mais vida.`);
      tremor = Math.min(1, tremor + 0.6); Som.efeito("batida", 1.4); Efeitos.soltar("bolha", T.p, 50, 3, 2 * T.escala); J.pontos += 250;
    }
  }
  /* hotel: pancada/mordida nas estacas das torres e do heliponto */
  function baterHotel(dano, ponto) {
    const r = Hotel.golpe(ponto, dano * (1 + T.estagio * 0.5), T.p);
    if (!r) return false;
    Efeitos.soltar("respingo", tmp.copy(ponto).setY(0.2), 20, 5, 1.5); Efeitos.soltar("espuma", tmp, 10, 2, 3);
    Som.efeito("batida"); tremor = Math.min(1, tremor + 0.35); J.pontos += Math.round(dano);
    const nome = r.peca.tipo === "torre" ? "A torre" : "O heliponto";
    if (r.caiu) { msg(`${nome} do hotel vai cair!`); J.pontos += r.peca.tipo === "torre" ? 500 : 800; }
    else if (r.peca.hp < r.peca.hpMax * 0.35 && !r.peca.avisou) { r.peca.avisou = true; msg(`${nome} está rangendo…`); }
    return true;
  }
  function baterBarco(B, dano, ponto) {
    // tubarão da IA (modo Tucuxi): golpe mais fraco e recua depois de acertar (dá tempo de reagir)
    if (T.ia) { dano *= 0.55; T.fugindo = Math.max(T.fugindo, 3.5); }
    else dano *= 1 + T.estagio * 0.5; // maior = mais forte
    const afundou = Barcos.danificar(B, dano, ponto);
    Efeitos.soltar("respingo", tmp.copy(ponto).setY(0.2), 26, 6, 1.5); Efeitos.soltar("espuma", tmp, 12, 2, 3);
    Som.efeito("batida"); tremor = Math.min(1, tremor + dano / 40);
    if (B.tripulacao.length) {
      for (const P of B.tripulacao) if (Math.random() < 0.6) P.fazer(P.tem("medo") ? "medo" : "parado");
      if (B === J.tucuxi) falar(["Rafael", "Anderson", "Érica"][Math.floor(Math.random() * 3)], Math.random() < 0.5 ? "batida" : "rafael", 0.8);
      if (B === J.geleira) falar("Carlos", "carlosApanha", 0.7);
    }
    if (J.modo !== "tucuxi") J.pontos += Math.round(dano);
    if (afundou) {
      Efeitos.destrocar(B.p, B.comp > 15 ? 14 : 7); Efeitos.soltar("bolha", tmp.copy(B.p).setY(-1), 60, 2, B.comp * 0.4);
      msg(`${B.D.nome} afundou!`); J.pontos += B.D.pontos;
      for (const P of B.tripulacao) P.fazer("cair", { depois: "medo" });
      if (J.modo !== "tucuxi") { contar(B.tipo); crescer(XP_BARCO[B.tipo] || 4); }
      if (J.modo === "tucuxi") { if (B === J.tucuxi) setTimeout(() => terminar(false, "O Tucuxi afundou."), 2500); else if (B.missao && missoes()[J.missao]?.meta.proteger) setTimeout(() => terminar(false, "O barco de recreio afundou."), 2000); }
    }
  }

  /* dardos tranquilizantes (Murici): do jogador (mira) ou da IA (no modo tubarão) */
  const matDardo = new THREE.MeshStandardMaterial({ color: "#e8c23a", roughness: 0.4, metalness: 0.4 });
  function atirarDardo(doJogador) {
    const M = J.tripulacao.murici, B = J.tucuxi; if (!B) return;
    if (J.cdDardo > 0) return; J.cdDardo = doJogador ? 1.1 : 3.4;
    const origem = M ? M.raiz.getWorldPosition(new V3()).add(new V3(0, 1.45, 0)) : B.p.clone().add(new V3(0, 3, 0));
    let alvo;
    if (doJogador) alvo = J.alvoMira.clone();
    else { // IA: mira no tubarão com antecipação e erro
      const lead = origem.distanceTo(T.p) / 38;
      alvo = T.p.clone().add(new V3(Math.sin(T.yaw) * T.vel * lead, 0, Math.cos(T.yaw) * T.vel * lead)).add(new V3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4));
      alvo.y = Math.min(alvo.y, 0);
    }
    // balística: tempo de voo pela distância
    const d = alvo.clone().sub(origem), dist = Math.hypot(d.x, d.z), tv = Math.max(0.25, dist / 38);
    const v = new V3(d.x / tv, (d.y + 0.5 * 9.8 * tv * tv) / tv, d.z / tv);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), matDardo); m.rotation.order = "YXZ"; cena.add(m);
    J.dardos.push({ p: origem, v, m, t: 0, ia: !doJogador });
    Som.efeito("dardo"); M && M.fazer("atirar");
    if (Math.random() < 0.3) falar("Murici", "murici", 0.6);
  }
  function atualizarDardos(dt) {
    for (let i = J.dardos.length - 1; i >= 0; i--) {
      const D = J.dardos[i]; D.t += dt;
      const naAgua = D.p.y < 0;
      D.v.y -= (naAgua ? 2 : 9.8) * dt; if (naAgua) D.v.multiplyScalar(Math.exp(-dt * 3));
      if (naAgua && !D.molhou) { D.molhou = true; Efeitos.soltar("respingo", D.p, 6, 2, 0.3); }
      D.p.addScaledVector(D.v, dt); D.m.position.copy(D.p);
      D.m.rotation.set(Math.atan2(Math.hypot(D.v.x, D.v.z), D.v.y) , Math.atan2(D.v.x, D.v.z), 0);
      // acerto: distância ao eixo do tubarão (cabeça → cauda)
      const cauda = tmp.copy(T.cabeca).sub(T.p).multiplyScalar(-1).add(T.p);
      const lin = new THREE.Line3(T.cabeca, cauda), perto = lin.closestPointToPoint(D.p, true, tmp2);
      if (perto.distanceTo(D.p) < 1.25) {
        T.dardos++; T.tranquilizado = Math.min(14, T.tranquilizado + 5);
        Efeitos.soltar("respingo", D.p, 8, 2, 0.3);
        if (J.modo === "tucuxi") { msg("Dardo no tubarão!"); J.pontos += 50; contar("dardos"); falar("Murici", "murici", 0.7); }
        else { T.vida -= 5; msg("Dardo tranquilizante! Você está lento", true); }
        cena.remove(D.m); J.dardos.splice(i, 1); continue;
      }
      if (D.t > 4 || D.p.y < -6) { cena.remove(D.m); J.dardos.splice(i, 1); }
    }
  }

  /* dinamite do Carlos */
  const matDin = new THREE.MeshStandardMaterial({ color: "#b8231a", roughness: 0.6 });
  function jogarDinamite() {
    const B = J.geleira; if (!B || B.afundando || B.afundou) return;
    const C = J.carlos;
    const origem = C ? C.raiz.getWorldPosition(new V3()).add(new V3(0, 1.6, 0)) : B.p.clone().add(new V3(0, 4, 0));
    const alvo = T.p.clone().add(new V3(Math.sin(T.yaw) * T.vel * 1.2 + (Math.random() - 0.5) * 6, 0, Math.cos(T.yaw) * T.vel * 1.2 + (Math.random() - 0.5) * 6)); alvo.y = 0;
    const d = alvo.clone().sub(origem), tv = 1.3;
    const v = new V3(d.x / tv, (d.y + 0.5 * 9.8 * tv * tv) / tv, d.z / tv);
    const m = new THREE.Group(); for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.35, 8), matDin); c.position.x = (k - 1) * 0.12; m.add(c); }
    cena.add(m); J.dinamites.push({ p: origem, v, m, t: 0, pavio: 2.4 + Math.random() * 0.6 });
    C && C.fazer("arremesso"); falar("Carlos", "carlos", 0.5);
  }
  function atualizarDinamites(dt) {
    for (let i = J.dinamites.length - 1; i >= 0; i--) {
      const D = J.dinamites[i]; D.t += dt;
      if (D.p.y > 0.05 || D.v.y > 0) { D.v.y -= 9.8 * dt; D.p.addScaledVector(D.v, dt); if (D.p.y <= 0.05) { D.p.y = 0.05; D.v.set(0, 0, 0); Efeitos.soltar("respingo", D.p, 8, 2.5, 0.3); } }
      else { D.p.y -= dt * 0.8; } // afunda devagar
      D.m.position.copy(D.p); D.m.rotation.x += dt * 6;
      if (Math.random() < 0.6) Efeitos.soltar(D.p.y > 0 ? "fogo" : "bolha", tmp.copy(D.p).setY(D.p.y + 0.2), 1, 0.5, 0.05);
      if (D.t > D.pavio) {
        Efeitos.soltar("respingo", tmp.copy(D.p).setY(0.1), 70, 12, 2); Efeitos.soltar("fumaca", tmp, 14, 2, 2); Efeitos.soltar("fogo", tmp, 12, 4, 1);
        Som.efeito("explosao"); const dist = D.p.distanceTo(T.p);
        tremor = Math.min(1, tremor + Math.max(0, 1 - dist / 40));
        if (dist < 8) { const dano = 8 + 18 * (1 - dist / 8); T.vida -= dano; flash(); msg(`Dinamite! -${Math.round(dano)}`, true); T.vel *= 0.4; }
        for (const B of Barcos.vivos()) if (B.p.distanceTo(D.p) < B.comp * 0.5 + 5 && B !== J.geleira) baterBarco(B, 25, D.p);
        cena.remove(D.m); J.dinamites.splice(i, 1);
      }
    }
  }

  /* ---------- passo do jogo ---------- */
  let ultimo = performance.now();
  function passo(dt) {
    J.t += dt; const t = J.t;
    J.tFala -= dt; if (J.tFala <= 0) $("fala").classList.add("oculto");
    tDica -= dt; if (tDica <= 0 && $("ajuda").dataset.base) { $("ajuda").textContent = $("ajuda").dataset.base; delete $("ajuda").dataset.base; }
    J.cdDardo = (J.cdDardo || 0) - dt; J.cdApito -= dt; J.cdBatida -= dt;
    // entrada do tubarão
    let ent;
    if (T.ia) ent = Tubarao.entradaIA(dt, J.tucuxi ? (J.missao === 2 && Barcos.vivos().find(B => B.missao && B.tipo === "recreio")?.p || J.tucuxi.p) : T.p);
    else {
      ent = { frente: tec.KeyW || tec.ArrowUp, re: tec.KeyS || tec.ArrowDown, esq: tec.KeyA || tec.ArrowLeft, dir: tec.KeyD || tec.ArrowRight,
        subir: tec.Space, descer: tec.KeyC || tec.ControlLeft, turbo: tec.ShiftLeft || tec.ShiftRight, morder: cliqueMorder || tec.KeyF,
        mouseX: -mouseDX * 0.06, mouseY: -mouseDY * 0.01 };
      cliqueMorder = false; mouseDX *= 0.0; mouseDY = 0;
    }
    if (!J.rodando) ent = { frente: true, esq: Math.sin(t * 0.2) > 0.6 };
    const ev = Tubarao.atualizar(dt, t, ent);
    if (ev) {
      if (ev.salto) { Efeitos.soltar("respingo", T.p.clone().setY(0.1), 40, 7, 1.5); Som.efeito("respingo"); J.bateuNoSalto = false; for (const nome in Animais.grupos) {} }
      if (ev.mergulho) { Efeitos.soltar("respingo", T.p.clone().setY(0.1), 60, 9, 2.5); Efeitos.soltar("espuma", T.p.clone(), 20, 3, 4); Som.efeito("respingo", 1.3); tremor = Math.min(1, tremor + 0.3); }
      if (ev.mordeu && J.rodando) morderAgora();
    }
    // salto caindo em cima de um barco
    if (T.noAr && T.vy < 0 && !J.bateuNoSalto) {
      const B = Barcos.noCasco(T.p, 1.0);
      if (B) { J.bateuNoSalto = true; baterBarco(B, 55 + T.vel * 2, T.p); B.impZ += (Math.random() < 0.5 ? -1 : 1) * 0.35; T.vy = 3; T.vel *= 0.5; msg("POR CIMA!"); }
    }
    // pancada de frente (aríete) em velocidade
    if (!T.noAr && T.vel > 7.5 && J.cdBatida <= 0) {
      const B = Barcos.noCasco(T.cabeca, 0.4);
      if (B) { J.cdBatida = 0.8; baterBarco(B, (T.vel - 4) * 3.2, T.cabeca); T.vel *= 0.25; }
      else if (!T.ia && baterHotel((T.vel - 4) * 3.4, T.cabeca)) { J.cdBatida = 0.8; T.vel *= 0.25; }
    }
    // hotel: as estacas seguram o tubarão; o que cai faz onda e conta para a missão
    Hotel.colidir(T.p, T.raio);
    for (const ev of Hotel.atualizar(dt, t)) {
      if (ev.tipo === "splash") { Efeitos.soltar("respingo", ev.p.setY(0.2), 80, 10, 6); Efeitos.soltar("espuma", ev.p, 40, 4, 8); Efeitos.destrocar(ev.p, 10); Som.efeito("respingo", 1.5); if (ev.p.distanceTo(T.p) < 80) tremor = Math.min(1, tremor + 0.7); }
      if (ev.tipo === "caiu") { msg(ev.peca.tipo === "torre" ? "Uma torre do Ariaú foi ao fundo!" : "O heliponto desabou — e o helicóptero junto!"); if (J.modo !== "tucuxi") { contar(ev.peca.tipo); crescer(8); } }
    }
    // barcos não atravessam o tubarão (empurra para fora do casco)
    if (!T.noAr) { const B = Barcos.noCasco(T.p, 0.2); if (B && T.p.y > -B.calado - 1.5) T.p.y = Math.min(T.p.y, -B.calado - 1.6); }
    // perigos da fauna (só quando é o jogador)
    const TXT_PERIGO = { choque: "Choque do poraquê!", ferrao: "Ferrão da arraia!", jacare: "Mordida do jacaré-açu!", sucuri: "A sucuri aperta!", boto: "Os botos te atacam!" };
    if (J.rodando) for (const P of Animais.perigos(T.p, dt)) {
      if (T.ia && P.tipo !== "boto") continue;
      T.vida -= P.dano; Som.efeito(P.tipo === "choque" ? "choque" : "batida", 0.7);
      if (P.tipo === "choque") Efeitos.soltar("choque", P.p, 20, 3, 3);
      if (P.tipo === "boto") { T.fugindo = Math.max(T.fugindo, 4); T.vel *= 0.6; Efeitos.soltar("bolha", P.p, 20, 2, 1); }
      if (!T.ia) { flash(P.tipo === "choque" ? "choque" : null); msg(`${TXT_PERIGO[P.tipo]} -${P.dano}`, true); }
      else if (J.modo === "tucuxi") msg("Os botos empurram o tubarão!");
    }
    // fome
    if (J.rodando && !T.ia) T.vida -= dt * 0.35;
    if (J.rodando && T.vida <= 0) { T.vida = 0; terminar(false, J.modo === "tucuxi" ? "O Carlos matou o tubarão." : "O tubarão não resistiu."); }

    // Tucuxi: jogador ou IA (no modo tubarão)
    if (J.tucuxi && !J.tucuxi.afundando && !J.tucuxi.afundou) {
      const B = J.tucuxi;
      if (J.modo === "tucuxi" && J.rodando) {
        const acel = (tec.KeyW ? 1 : 0) - (tec.KeyS ? 0.5 : 0), leme = (tec.KeyA ? 1 : 0) - (tec.KeyD ? 1 : 0);
        B.vel += (acel * B.D.vel - B.vel) * Math.min(1, dt * (acel ? 0.5 : 0.35));
        B.yaw += leme * dt * (0.15 + Math.min(1, Math.abs(B.vel) / 4) * 0.35) * Math.sign(B.vel || 1);
        B.impZ += -leme * B.vel * 0.0006;
        Som.volume("motor_lento", 0.08 + Math.abs(B.vel) * 0.02);
        if (tec.KeyF && J.cdApito <= 0) apito();
        // mira: raio da câmera até a água
        const r = new THREE.Raycaster(); r.setFromCamera(J.mouse, cam);
        const pl = new THREE.Plane(new V3(0, 1, 0), 0.3); r.ray.intersectPlane(pl, J.alvoMira) || J.alvoMira.copy(B.p);
        $("mira").style.left = (J.mouse.x + 1) * 50 + "%"; $("mira").style.top = (1 - J.mouse.y) * 50 + "%";
        // Anderson filmando
        if (J.filmando && T.p.y > -3 && T.p.distanceTo(B.p) < 45) { J.filme += dt; if (J.filme > 12 && !J.provas) { J.provas = true; msg("Anderson tem as provas!"); J.pontos += 300; falar("Anderson", "anderson"); } if (Math.random() < dt * 0.15) falar("Anderson", "anderson", 0.5); }
      } else if (J.modo === "tubarao") {
        // IA: segue o tubarão à distância; Murici atira, Érica apita
        const d = T.p.distanceTo(B.p);
        tmp.copy(T.p).sub(B.p); let dy = Math.atan2(tmp.x, tmp.z) - B.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        B.ia = false; B.yaw += THREE.MathUtils.clamp(dy, -0.3 * dt, 0.3 * dt); B.vel += ((d > 25 ? B.D.vel : d < 12 ? -1 : 1.5) - B.vel) * dt * 0.5;
        if (d < 38 && T.p.y > -4.5) atirarDardo(false);
        if (d < 11 && J.cdApito <= 0) apito();
      }
      // tripulação vira para o tubarão quando ele está perto
      for (const id in J.tripulacao) {
        const P = J.tripulacao[id];
        const pw = P.raiz.getWorldPosition(tmp), dd = pw.distanceTo(T.p);
        let alvoYaw = P.yawBase;
        if (dd < 50) { const l = B.grupo.worldToLocal(tmp2.copy(T.p)); alvoYaw = Math.atan2(l.x - P.raiz.position.x, l.z - P.raiz.position.z); if (P.atual === "parado" && Math.random() < dt * 0.3) P.fazer(Math.random() < 0.5 ? "medo" : "olhar"); }
        let dy = alvoYaw - P.raiz.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        P.raiz.rotation.y += THREE.MathUtils.clamp(dy, -1.2 * dt, 1.2 * dt);
      }
    }
    // Carlos
    if (J.geleira && !J.geleira.afundando && !J.geleira.afundou) {
      const d = T.p.distanceTo(J.geleira.p);
      J.tDin = (J.tDin || 0) - dt;
      if (d < 42 && J.tDin <= 0 && (J.rodando)) { J.tDin = 3.2 + Math.random() * 1.5; jogarDinamite(); }
      if (J.carlos) { const l = J.geleira.grupo.worldToLocal(tmp2.copy(T.p)); const ay = d < 60 ? Math.atan2(l.x - J.carlos.raiz.position.x, l.z - J.carlos.raiz.position.z) : 0; let dy = ay - J.carlos.raiz.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); J.carlos.raiz.rotation.y += THREE.MathUtils.clamp(dy, -1.5 * dt, 1.5 * dt); if (J.carlos.atual === "parado" && d < 60 && Math.random() < dt * 0.25) J.carlos.fazer(Math.random() < 0.5 ? "bravo" : "rir"); }
    }
    atualizarDardos(dt); atualizarDinamites(dt); atualizarNadadores(dt, t);
    // barco afundando: a tripulação cai, depois pula na água e nada para a margem
    for (const B of Barcos.lista) if (B.afundando && B.tripulacao.length) {
      if (!B.caiu) { B.caiu = true; for (const P of B.tripulacao) P.fazer("cair", { depois: "medo" }); }
      if (B.afundando > 1.8) abandonarBarco(B);
    }

    // missões de tempo/lugar (Tucuxi)
    const M = missoes()[J.missao];
    if (J.rodando && M && J.tucuxi) {
      if (M.meta.chegar !== undefined && Math.abs(J.tucuxi.p.z - M.meta.chegar) < 40) { M.meta.chegar = undefined; concluirMissao(); M.meta.chegar = -420; }
      if (M.meta.proteger) { J.tProteger += dt; atualizarObjetivo(); if (J.tProteger >= M.meta.proteger && !J.protegido) { J.protegido = true; concluirMissao(); setTimeout(() => J.protegido = false, 3000); } }
    }

    Barcos.atualizar(dt, t, T);
    Animais.atualizar(dt, t, T);
    Efeitos.atualizar(dt, cam.position.y < 0); Efeitos.atualizarDestrocos(dt, t);
    // rastro: bolhas do tubarão e espuma da barbatana na superfície
    if (T.vel > 6 && Math.random() < 0.5) Efeitos.soltar(T.p.y > -0.6 ? "espuma" : "bolha", T.p.y > -0.6 ? tmp.copy(T.p).setY(0.05) : T.cabeca, 1, 0.6, 0.4);
    if (J.tucuxi && Math.abs(J.tucuxi.vel) > 2 && Math.random() < 0.7) { const B = J.tucuxi; Efeitos.soltar("espuma", tmp.set(B.p.x - Math.sin(B.yaw) * B.comp * 0.5, 0.05, B.p.z - Math.cos(B.yaw) * B.comp * 0.5), 1, 1, 1.2); }
    // som dos motores pela distância do barco mais próximo
    if (J.modo !== "tucuxi") { let dm = 1e9; for (const B of Barcos.vivos()) dm = Math.min(dm, B.p.distanceTo(cam.position)); Som.volume("motor_lento", Math.max(0, 0.22 - dm / 300)); }

    camera(dt);
    Rio.atualizar(dt, t, cam, J.modo === "tucuxi" && J.tucuxi ? J.tucuxi.p : T.p);
    Som.debaixo(cam.position.y < 0);
    hud();
  }
  function apito() {
    J.cdApito = 15; Som.efeito("apito");
    const E = J.tripulacao.erica; E && E.fazer(E.tem("apito") ? "apito" : "tchau");
    falar("Érica", "ericaApito");
    if (J.tucuxi && T.p.distanceTo(J.tucuxi.p) < 40) { T.fugindo = 6; if (!T.ia) { T.vel *= 0.3; T.yaw += Math.PI * 0.7; msg("O apito te deixa tonto!", true); } }
    // o apito chama os botos
    if (J.tucuxi && Animais.chamarBotos(T.p) && J.modo === "tucuxi") msg("Os botos atendem o apito!");
  }

  /* ---------- câmera ---------- */
  const camAlvo = new V3(), olhar = new V3(), olharS = new V3();
  function camera(dt) {
    if (J.modo === "tucuxi" && J.tucuxi && J.rodando) {
      const B = J.tucuxi, dist = J.camLonge ? 38 : 24, alt = J.camLonge ? 16 : 10;
      camAlvo.set(B.p.x - Math.sin(B.yaw) * dist, alt, B.p.z - Math.cos(B.yaw) * dist);
      olhar.set(B.p.x + Math.sin(B.yaw) * 10, 1.5, B.p.z + Math.cos(B.yaw) * 10);
    } else {
      const e = T.escalaVis, dist = (J.camLonge ? 12 : 6.8) * e, alt = (J.camLonge ? 3.6 : 1.9) * e;
      camAlvo.set(T.p.x - Math.sin(T.yaw) * dist, T.p.y + alt - Math.sin(T.pitch) * 3, T.p.z - Math.cos(T.yaw) * dist);
      olhar.copy(T.p).add(tmp.set(Math.sin(T.yaw) * 5 * e, 0.6 * e, Math.cos(T.yaw) * 5 * e));
      // a câmera fica do mesmo lado da água que o tubarão (sem atravessar a superfície)
      const emCima = T.noAr || T.p.y > -1.0;
      camAlvo.y = emCima ? Math.max(camAlvo.y, 1.6) : Math.min(camAlvo.y, -0.7);
      if (!J.rodando) { camAlvo.set(T.p.x + 14, 3.5, T.p.z + 10); olhar.copy(T.p); }
    }
    const k = 1 - Math.exp(-dt * 4);
    cam.position.lerp(camAlvo, k); olharS.lerp(olhar, k * 1.5);
    const f = Rio.fundo(cam.position.x, cam.position.z); if (cam.position.y < f + 0.7) cam.position.y = f + 0.7;
    // não deixa a câmera parar rente à superfície: atravessa para o lado do alvo
    if (Math.abs(cam.position.y) < 0.25) cam.position.y = camAlvo.y < 0 ? -0.25 : 0.25;
    cam.lookAt(olharS);
    if (tremor > 0) { cam.position.x += (Math.random() - 0.5) * tremor * 0.6; cam.position.y += (Math.random() - 0.5) * tremor * 0.4; tremor = Math.max(0, tremor - dt * 1.6); }
  }

  /* ---------- HUD ---------- */
  const radar = $("radar").getContext("2d");
  function hud() {
    if (!J.rodando) return;
    $("bVida").style.width = Math.max(0, T.vida / T.vidaMax * 100) + "%";
    if (J.modo === "tucuxi") {
      $("bFolego").style.width = Math.min(100, T.dardos / 10 * 100) + "%";
      const B = J.tucuxi; $("bCasco").style.width = B ? (B.hp / B.hpMax * 100) + "%" : "0%";
    } else {
      $("bFolego").style.width = T.folego + "%";
      $("lTamanho").textContent = `TAMANHO ${T.estagio + 1}/3`; $("bTamanho").style.width = Tubarao.progresso() * 100 + "%";
    }
    $("pontos").textContent = J.pontos;
    if (missoes()[J.missao]?.hotel && Math.floor(J.t * 2) !== J.tObj) { J.tObj = Math.floor(J.t * 2); atualizarObjetivo(); }
    if (!$("mapa").classList.contains("oculto")) desenharMapa();
    $("profundidade").textContent = T.noAr ? "NO AR!" : T.p.y > -0.6 ? "SUPERFÍCIE" : `${(-T.p.y).toFixed(1)} m`;
    // barco mais próximo (mostra o casco)
    let alvo = null, dm = 60;
    for (const B of Barcos.vivos()) { if (J.modo === "tucuxi" && B === J.tucuxi) continue; const d = B.p.distanceTo(T.p); if (d < dm) { dm = d; alvo = B; } }
    $("alvoBarco").classList.toggle("oculto", !alvo);
    if (alvo) { $("aNome").textContent = alvo.D.nome; $("aHp").style.width = (alvo.hp / alvo.hpMax * 100) + "%"; }
    // radar (para cima = frente)
    const g = radar, R = 90, esc = 0.9, centro = J.modo === "tucuxi" && J.tucuxi ? J.tucuxi : { p: T.p, yaw: T.yaw };
    g.clearRect(0, 0, 180, 180); g.save(); g.translate(90, 90);
    g.strokeStyle = "rgba(243,233,214,.25)"; g.beginPath(); g.arc(0, 0, 45, 0, 6.28); g.stroke();
    const cy = Math.cos(centro.yaw), sy = Math.sin(centro.yaw);
    const proj = p => { const dx = p.x - centro.p.x, dz = p.z - centro.p.z; return [(-dx * cy + dz * sy) * esc, -(dx * sy + dz * cy) * esc]; };
    // margens do rio
    g.fillStyle = "rgba(80,110,50,.35)";
    for (let dz = -110; dz <= 110; dz += 8) { const z = centro.p.z + dz; for (const lado of [-1, 1]) { const [x, y] = proj({ x: Rio.cx(z) + lado * Rio.largura(z) / 2, z }); if (x * x + y * y < R * R) g.fillRect(x - 1.5, y - 1.5, 3, 3); } }
    for (const a of Animais.perto(centro.p, 95)) { const [x, y] = proj(a.p); g.fillStyle = a.perigo ? "#ffd34a" : a.protegido ? "#f08cc0" : "#7fd67a"; g.fillRect(x - 1, y - 1, 2.5, 2.5); }
    for (const B of Barcos.vivos()) { const [x, y] = proj(B.p); if (x * x + y * y > R * R) continue; g.fillStyle = B === J.tucuxi ? "#5fb0cf" : B === J.geleira ? "#e2412f" : "#f3e9d6"; g.fillRect(x - 3, y - 3, 6, 6); }
    if (J.modo === "tucuxi") { const [x, y] = proj(T.p); if (x * x + y * y < R * R) { g.fillStyle = "#d21f17"; g.beginPath(); g.arc(x, y, 4, 0, 6.28); g.fill(); } }
    // hotel: ícone (na borda do radar quando longe)
    { let [x, y] = proj(Hotel.ponto(20, 0)); const d = Math.hypot(x, y); if (d > R - 8) { x *= (R - 8) / d; y *= (R - 8) / d; }
      g.fillStyle = "#e8c23a"; g.strokeStyle = "#1a120b"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y + 5); g.lineTo(x - 6, y + 5); g.closePath(); g.fill(); g.stroke(); }
    g.fillStyle = J.modo === "tucuxi" ? "#5fb0cf" : "#d21f17"; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(-5, 5); g.fill();
    g.restore();
  }

  /* ---------- mapa da região (Tab) ---------- */
  const mapaG = $("mapaTela").getContext("2d");
  function desenharMapa() {
    const g = mapaG, W = 1500, H = 600, M0 = 60, MW = W - 120;
    const X = z => M0 + (Rio.Z0 - z) / (Rio.Z0 - Rio.Z1) * MW, Y = x => H / 2 + 20 + x * 0.6;
    g.clearRect(0, 0, W, H);
    // floresta
    g.fillStyle = "#2f4a26"; g.fillRect(M0 - 20, 70, MW + 40, H - 110);
    for (let i = 0; i < 900; i++) { const x = M0 - 20 + ((i * 97.13) % (MW + 40)), y = 70 + ((i * 53.7) % (H - 110)); g.fillStyle = i % 3 ? "rgba(70,110,50,.5)" : "rgba(25,40,20,.5)"; g.beginPath(); g.arc(x, y, 5 + (i % 5), 0, 6.28); g.fill(); }
    // rio (barranco + água)
    const lado = s => { const pts = []; for (let z = Rio.Z0; z >= Rio.Z1; z -= 20) pts.push([X(z), Y(Rio.cx(z) + s * Rio.largura(z) / 2)]); return pts; };
    const a = lado(-1), b = lado(1).reverse();
    for (const [cor, k] of [["#6b5a3a", 10], ["#5a3a26", 0]]) {
      g.fillStyle = cor; g.beginPath(); [...a, ...b].forEach(([x, y], i) => { const yy = y + (i < a.length ? -k : k); i ? g.lineTo(x, yy) : g.moveTo(x, yy); }); g.closePath(); g.fill();
    }
    const sang = Math.min(1, J.pontos / 6000); g.fillStyle = `rgba(150,25,18,${0.15 + sang * 0.35})`; g.beginPath(); [...a, ...b].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
    // correnteza
    g.strokeStyle = "rgba(243,233,214,.25)"; g.setLineDash([8, 10]); g.beginPath(); for (let z = Rio.Z0; z >= Rio.Z1; z -= 20) { const x = X(z), y = Y(Rio.cx(z)); z === Rio.Z0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.setLineDash([]);
    const rotulo = (t, x, y, cor = "#f3e9d6", tam = 17) => { g.font = `${tam}px Oswald, sans-serif`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "rgba(15,10,6,.85)"; g.strokeText(t, x, y); g.fillStyle = cor; g.fillText(t, x, y); };
    // comunidades
    for (const C of Rio.comunidades) {
      const x = X(C.z), y = Y(Rio.cx(C.z) + C.lado * (Rio.largura(C.z) / 2 + 28));
      g.fillStyle = "#c98a6a"; for (let k = -2; k <= 2; k++) g.fillRect(x + k * 9 - 3, y - 3, 7, 7);
      g.fillStyle = "#f2efe6"; g.fillRect(x - 3, y + C.lado * 12 - 4, 7, 8); // igreja
      rotulo(C.nome, x, y + C.lado * 34 + 6);
    }
    // hotel
    { const p = Hotel.ponto(15, 0), x = X(p.z), y = Y(p.x); const caidas = Hotel.pecas.length - Hotel.inteiras().length;
      g.fillStyle = "#8a5a32"; for (const P of Hotel.pecas) { const px = X(P.p.z), py = Y(P.p.x); g.globalAlpha = P.caindo || P.caiu ? 0.35 : 1; g.beginPath(); g.arc(px, py, 5, 0, 6.28); g.fill(); }
      g.globalAlpha = 1; const yl = Y(Rio.cx(p.z) + Hotel.LADO * (Rio.largura(p.z) / 2 + 45));
      rotulo("Hotel Ariaú Towers", x, yl, "#e8c23a", 19);
      if (caidas) rotulo(`${caidas} estrutura(s) derrubada(s)`, x, yl + Hotel.LADO * 20, "#e8c23a", 13); }
    // barcos
    for (const B of Barcos.vivos()) { const x = X(B.p.z), y = Y(B.p.x); g.fillStyle = B === J.tucuxi ? "#5fb0cf" : B === J.geleira ? "#e2412f" : "#f3e9d6"; g.fillRect(x - 3, y - 2, 6, 4); if (B === J.geleira) rotulo("Carlos", x, y - 8, "#e2412f", 13); if (B === J.tucuxi) rotulo("Tucuxi", x, y - 8, "#5fb0cf", 13); }
    // tubarão
    { const x = X(T.p.z), y = Y(T.p.x), ang = Math.atan2(Math.sin(T.yaw) * 0.6, -Math.cos(T.yaw) * MW / (Rio.Z0 - Rio.Z1));
      g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2); g.fillStyle = "#d21f17"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    // moldura e legenda
    g.font = "34px 'Permanent Marker', cursive"; g.textAlign = "left"; g.fillStyle = "#2a1a10"; g.fillText("Rio Vermelho — trecho do Amazonas", M0, 48);
    g.font = "15px Oswald, sans-serif"; g.fillStyle = "#3a2a1a"; g.textAlign = "right"; g.fillText(`rio abaixo →     ${Math.round(Rio.Z0 - Rio.Z1)} m de rio  ·  ▲ você  ·  ■ barcos  ·  ● hotel`, W - M0, 48);
    g.textAlign = "left"; g.fillText("Tab fecha o mapa", M0, H - 14);
  }
  function alternarMapa(abrir) {
    const m = $("mapa"); const ab = abrir ?? m.classList.contains("oculto");
    m.classList.toggle("oculto", !ab); if (ab) { desenharMapa(); if (J.rodando) document.exitPointerLock?.(); }
  }

  /* ---------- laço ---------- */
  function laco(agora) {
    requestAnimationFrame(laco);
    const dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora;
    if (!J.pausado && $("carregando").classList.contains("oculto")) passo(dt);
    renderer.render(cena, cam);
  }
  // para testes com o painel oculto (sem rAF): avança n quadros na mão
  J.passo = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) passo(dt); renderer.render(cena, cam); };
  J.concluir = concluirMissao; J.contar = contar;
  J.tec = tec; J.iniciarModo = iniciarModo; J.T = T; J.cam = cam; J.cena = cena; J.renderer = renderer; J.terminar = terminar; J.pularCena = pularCena;
  carregar().then(() => requestAnimationFrame(laco)).catch(e => { $("cargaTexto").textContent = "erro: " + e.message; console.error(e); });
})();

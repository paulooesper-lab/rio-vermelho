/* Rio Vermelho — pessoas: modelos do Tripo com rig Mixamo e animações prontas do Tripo (captura de movimento),
   tocadas no AnimationMixer com transições suaves (crossFade). Nada de poses calculadas à mão: o movimento é
   o da animação, só trocamos entre elas. O deslocamento do quadril é travado (a pessoa fica no lugar no convés). */
const Gente = (() => {
  const V3 = THREE.Vector3;
  const PESSOAS = {
    erica:    { nome: "Érica", alt: 1.66 },
    murici:   { nome: "Murici", alt: 1.74 },
    rafael:   { nome: "Rafael", alt: 1.75 },
    anderson: { nome: "Anderson", alt: 1.78 },
    carlos:   { nome: "Carlos", alt: 1.72 },
    pescador: { nome: "Pescador", alt: 1.68 },
  };
  // nome da ação no jogo → padrão do nome da animação no arquivo (português do Tripo ou inglês)
  const ACOES = {
    parado: /ocioso|idle/i, olhar: /olhar|look/i, medo: /assustado|com.?medo|scared|afraid|terrif/i, viva: /viva|cheer/i,
    aplaudir: /aplaud|clap/i, tchau: /tchau|wave/i, cair: /cair|fall/i, atirar: /atirar|shoot|fire/i, apito: /feiti|spell/i,
    rir: /rir|laugh/i, bravo: /bravo|angry/i, arremesso: /arremesso|throw|pitch/i, bracos: /cruzar|cross|fold/i, ligar: /ligac|call|phone/i,
    levantar: /levantar|lift/i, relaxado: /relax/i,
    nadar: /nadar|swim/i, sentar: /sentar|sit/i, andar: /caminhar|walk/i, pancada: /golpe|hit|lateral/i,
  };
  const UMA_VEZ = new Set(["cair", "atirar", "arremesso", "tchau", "viva", "aplaudir", "apito", "rir", "bravo", "levantar", "medo", "pancada", "sentar"]);
  const FICA = new Set(["sentar"]); // terminam e ficam na última pose (sentado)

  async function criar(id) {
    const D = PESSOAS[id];
    const r = await GLB.lerSkin(`modelos/pessoa_${id}.glb`);
    const raiz = new THREE.Group(); raiz.name = "pessoa_" + id;
    const giro = new THREE.Group(); raiz.add(giro); giro.add(r.cena);
    r.cena.updateMatrixWorld(true);
    // altura e pés no chão (medido na pose de descanso)
    const bb = new THREE.Box3().setFromObject(r.malha || r.cena, true), alt = bb.max.y - bb.min.y;
    const k = D.alt / alt; r.cena.scale.multiplyScalar(k); r.cena.position.y -= bb.min.y * k;
    // frente: direção dos dedos dos pés (no plano) → +Z
    r.cena.updateMatrixWorld(true);
    const frente = new V3(), MX = "mixamorig:";
    for (const L of ["Left", "Right"]) {
      const pe = r.ossos[MX + L + "Foot"], dedo = r.ossos[MX + L + "ToeBase"] || r.ossos[MX + L + "Toe_End"];
      if (pe && dedo) frente.add(dedo.getWorldPosition(new V3()).sub(pe.getWorldPosition(new V3())).setY(0));
    }
    if (frente.lengthSq() > 1e-8) giro.rotation.y = -Math.atan2(frente.x, frente.z);
    raiz.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material) { o.material.roughness = 0.8; o.material.metalness = 0; } } });
    const mixer = new THREE.AnimationMixer(r.cena);
    const acoes = {};
    for (const an of r.anims || []) {
      const chave = Object.keys(ACOES).find(c => ACOES[c].test(an.nome) && !acoes[c]);
      if (!chave) { console.log("animação sem uso", id, an.nome); continue; }
      const clip = GLB.clipe(an, r.ossos, { semPosicao: !/cair/.test(chave) });
      const a = mixer.clipAction(clip);
      if (UMA_VEZ.has(chave)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      acoes[chave] = a;
    }
    const P = {
      id, D, raiz, mixer, acoes, atual: null, tAcao: 0, depois: "parado", fala: null,
      tem: n => !!acoes[n],
      fazer(n, { fade = 0.35, depois = null, vel = 1 } = {}) {
        if (!acoes[n]) n = acoes.parado ? "parado" : Object.keys(acoes)[0];
        if (!n) return;
        const a = acoes[n];
        if (P.atual === n && !UMA_VEZ.has(n)) return;
        a.reset(); a.setEffectiveTimeScale(vel); a.setEffectiveWeight(1); a.play();
        if (P.atual && acoes[P.atual] && acoes[P.atual] !== a) acoes[P.atual].crossFadeTo(a, fade, false);
        P.atual = n; P.tAcao = 0; P.depois = FICA.has(n) ? null : depois || (UMA_VEZ.has(n) ? (acoes.olhar && Math.random() < 0.4 ? "olhar" : "parado") : null);
      },
      atualizar(dt) {
        mixer.update(dt); P.tAcao += dt;
        const a = acoes[P.atual];
        // ação de uma vez terminou → volta (com transição) para a próxima
        if (a && UMA_VEZ.has(P.atual) && P.depois && P.tAcao > a.getClip().duration / Math.max(0.01, a.getEffectiveTimeScale()) - 0.3) P.fazer(P.depois, { fade: 0.45 });
        // de vez em quando, olhar em volta
        if ((P.atual === "parado" || P.atual === "relaxado") && P.tAcao > 7 + Math.random() * 40 && acoes.olhar) { P.fazer("olhar"); P.depois = "parado"; }
        if (P.atual === "olhar" && P.tAcao > (acoes.olhar.getClip().duration || 5)) P.fazer("parado", { fade: 0.6 });
      },
    };
    P.fazer(acoes.parado ? "parado" : Object.keys(acoes)[0], { fade: 0 });
    return P;
  }
  /* coloca a pessoa num ponto do convés (coordenadas locais do barco) olhando para yaw */
  function embarcar(P, B, x, z, yaw = 0, teto = null) {
    B.grupo.add(P.raiz);
    const y = Barcos.conves(B, x, z, teto);
    P.raiz.position.set(x, y, z); P.raiz.rotation.y = yaw;
    P.barco = B; B.tripulacao.push(P);
    P.atualizarBarco = (dt) => {
      P.atualizar(dt);
      // ronda: anda de um lado para o outro do convés (vira no fim)
      const R = P.ronda;
      if (R && P.atual === "andar") {
        P.raiz.position.z += R.dir * 0.85 * dt;
        if (Math.abs(P.raiz.position.z - R.z0) > R.alc) { R.dir *= -1; P.raiz.position.z = R.z0 + Math.sign(P.raiz.position.z - R.z0) * R.alc; }
        const alvo = R.dir > 0 ? 0 : Math.PI; let dy = alvo - P.raiz.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        P.raiz.rotation.y += THREE.MathUtils.clamp(dy, -3 * dt, 3 * dt);
      } else if (R && P.atual === "parado" && P.tAcao > 3) P.fazer("andar");
    };
    return P;
  }
  return { PESSOAS, criar, embarcar };
})();

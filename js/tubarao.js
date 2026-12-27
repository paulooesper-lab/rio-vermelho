/* Rio Vermelho — o tubarão-branco. Modelo do Tripo com o nado feito no shader:
   onda lateral suave que cresce para a cauda (frequência e amplitude acompanham a velocidade) e
   a mandíbula de baixo que abre ao morder. Pode ser controlado pelo jogador ou pela IA (modo Tucuxi). */
const Tubarao = (() => {
  const V3 = THREE.Vector3;
  const COMP = 5.0;
  const T = {
    p: new V3(), yaw: Math.PI, pitch: 0, roll: 0, vel: 3, vy: 0, noAr: false,
    vida: 100, vidaMax: 100, folego: 100, fase: 0, boca: 0, tMordida: 0, cdMordida: 0,
    grupo: null, malha: null, U: null, ia: false, tranquilizado: 0, dardos: 0, raio: 1.4,
    cabeca: new V3(), tSangue: 0, pronto: false, fugindo: 0,
    estagio: 0, xp: 0, escala: 1, escalaVis: 1,
  };
  // três tamanhos: cresce comendo e afundando barcos
  const ESTAGIOS = [
    { escala: 1.0, vida: 100, xp: 0, nome: "Jovem" },
    { escala: 1.35, vida: 150, xp: 22, nome: "Adulto" },
    { escala: 1.75, vida: 220, xp: 60, nome: "Monstro do rio" },
  ];
  /* soma experiência; devolve o novo estágio se cresceu */
  function ganharXp(n) {
    T.xp += n;
    const prox = ESTAGIOS[T.estagio + 1];
    if (prox && T.xp >= prox.xp) {
      T.estagio++; T.escala = prox.escala;
      const ganho = prox.vida - T.vidaMax; T.vidaMax = prox.vida; T.vida = Math.min(T.vidaMax, T.vida + ganho + 30);
      return prox;
    }
    return null;
  }
  function progresso() { const a = ESTAGIOS[T.estagio], p = ESTAGIOS[T.estagio + 1]; return p ? (T.xp - a.xp) / (p.xp - a.xp) : 1; }
  let cena;
  async function iniciar(_cena) {
    cena = _cena;
    T.grupo = new THREE.Group(); cena.add(T.grupo);
    await usarSkin("tubarao_branco");
    T.pronto = true;
  }
  /* skins: cada uma é um modelo do Tripo; a malha (com o shader de nado) fica em cache */
  const malhas = {};
  T.skin = null;
  async function usarSkin(arq) {
    if (T.skin === arq) return;
    if (!malhas[arq]) malhas[arq] = montarMalha(arq);
    const r = await malhas[arq];
    if (!r) return;
    if (T.malha) T.grupo.remove(T.malha);
    T.malha = r.malha; T.U = r.U; T.alt = r.alt; T.grupo.add(T.malha); T.skin = arq;
  }
  async function montarMalha(arq) {
    try {
      const P = await Animais.preparar(arq, COMP);
      const mat = P.mat; mat.roughness = 0.55;
      const U = { tempo: { value: 0 }, fase: { value: 0 }, amp: { value: 0.4 }, boca: { value: 0 }, curva: { value: 0 } };
      const bb = P.geo.boundingBox, alt = bb.max.y - bb.min.y;
      const zh = COMP * 0.5 - COMP * 0.13, yh = bb.min.y + alt * ((window.BOCA_SKIN || {})[arq] ?? window.BOCA_Y ?? 0.40);
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.uniforms.uZh = { value: zh }; sh.uniforms.uYh = { value: yh }; sh.uniforms.uAlt = { value: alt };
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float fase, amp, boca, curva, uZh, uYh, uAlt;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            {
            float L = ${COMP.toFixed(2)};
            // mandíbula: abaixo da linha da boca e à frente da articulação, gira para baixo
            float kz = smoothstep(uZh - L*0.03, uZh + L*0.03, position.z);
            float ky = smoothstep(uYh + uAlt*0.03, uYh - uAlt*0.05, position.y);
            float k = kz * ky;
            float a = -boca * 0.55 * k;
            vec2 d = vec2(transformed.z - uZh, transformed.y - uYh);
            float c = cos(a), s = sin(a);
            vec2 r = vec2(d.x*c - d.y*s, d.x*s + d.y*c);
            transformed.z = mix(transformed.z, r.x + uZh, k);
            transformed.y = mix(transformed.y, r.y + uYh, k);
            // focinho sobe um pouco ao abrir
            float kc = smoothstep(uZh, L*0.5, position.z) * (1.0 - ky);
            transformed.y += boca * kc * 0.06;
            // nado: onda lateral da cabeça até a cauda (cabeça quase parada)
            float t = clamp((L*0.5 - position.z)/L, 0.0, 1.0);
            float w = sin(fase - t*3.6) * amp * (0.02 + t*t*1.05) * L * 0.13;
            // curva do corpo quando vira (o corpo dobra para o lado da curva)
            w += curva * t*t * L * 0.18;
            transformed.x += w;
            }`);
      };
      mat.customProgramCacheKey = () => "tubarao";
      const malha = new THREE.Mesh(P.geo, mat); malha.castShadow = true;
      return { malha, U, alt };
    } catch (e) {
      console.warn("sem modelo do tubarão", arq, e.message);
      if (arq !== "tubarao_branco") return null;
      const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.8, 3.4, 6, 12), new THREE.MeshStandardMaterial({ color: "#6d7478" })); g.rotation.x = Math.PI / 2;
      return { malha: g, U: { fase: { value: 0 }, amp: { value: 0 }, boca: { value: 0 }, curva: { value: 0 } }, alt: 1.5 };
    }
  }
  function colocar(x, y, z, yaw) { T.p.set(x, y, z); T.yaw = yaw; T.vel = 3; T.vy = 0; T.vyNado = 0; T.noAr = false; T.vida = T.vidaMax; T.folego = 100; T.tranquilizado = 0; T.dardos = 0; T.fugindo = 0; T.estagio = 0; T.xp = 0; T.escala = T.escalaVis = 1; }

  const frente = new V3(), tmp = new V3();
  /* entrada: { frente, re, esq, dir, subir, descer, turbo, morder, mouseX, mouseY } */
  function atualizar(dt, t, ent) {
    if (!T.pronto) return null;
    const ev = { mordeu: false, salto: false, mergulho: false };
    const lento = T.tranquilizado > 0 ? 0.35 : 1;
    T.tranquilizado = Math.max(0, T.tranquilizado - dt);
    if (!T.noAr) {
      const turbo = ent.turbo && T.folego > 2;
      const velAlvo = (ent.frente ? (turbo ? 14 : 7) : ent.re ? 0.6 : 2.2) * lento * (1 + T.estagio * 0.1);
      T.vel += (velAlvo - T.vel) * Math.min(1, dt * (ent.frente ? 1.4 : 0.9));
      T.folego = THREE.MathUtils.clamp(T.folego + (turbo && ent.frente ? -22 : 12) * dt, 0, 100);
      const giro = ((ent.esq ? 1 : 0) - (ent.dir ? 1 : 0)) * (1.5 - Math.min(0.6, T.vel * 0.04)) + (ent.mouseX || 0);
      T.yaw += giro * dt;
      T.roll += (-giro * 0.35 - T.roll) * Math.min(1, dt * 3);
      const pAlvo = ((ent.subir ? 1 : 0) - (ent.descer ? 1 : 0)) * 0.65 + (ent.mouseY || 0);
      T.pitch += (THREE.MathUtils.clamp(pAlvo, -0.7, 0.7) - T.pitch) * Math.min(1, dt * 2.5);
      frente.set(Math.sin(T.yaw) * Math.cos(T.pitch), Math.sin(T.pitch), Math.cos(T.yaw) * Math.cos(T.pitch));
      T.p.addScaledVector(frente, T.vel * dt);
      // Espaço/C também empurram direto para cima/baixo (não depende só da inclinação e da velocidade)
      const vyAlvo = (ent.subir ? 4.5 : 0) - (ent.descer ? 4 : 0);
      T.vyNado = (T.vyNado || 0) + (vyAlvo - (T.vyNado || 0)) * Math.min(1, dt * 3);
      T.p.y += T.vyNado * dt;
      // superfície: a barbatana fica de fora; com velocidade e subindo → salto
      const sup = -0.35 * T.escalaVis;
      if (T.p.y > sup) {
        if (ent.subir && T.vel > 8.5) { T.noAr = true; T.vy = T.vel * Math.sin(Math.max(T.pitch, 0.6)) * 1.15; ev.salto = true; }
        else { T.p.y = sup; T.pitch = Math.min(T.pitch, 0); }
      }
      const f = Rio.fundo(T.p.x, T.p.z), chao = f + 1.0 * T.escalaVis;
      if (T.p.y < chao) { T.p.y = chao; T.pitch = Math.max(T.pitch, 0); if (T.vyNado < 0) T.vyNado = 0; }
      // margens: escorrega ao longo do barranco
      if (!Rio.dentro(T.p.x, T.p.z, 3)) {
        const c = Rio.cx(T.p.z), w = Rio.largura(T.p.z) / 2 - 3;
        T.p.x = c + Math.sign(T.p.x - c) * w; T.vel *= 0.96;
      }
      T.p.z = THREE.MathUtils.clamp(T.p.z, Rio.Z1 + 20, Rio.Z0 - 20);
      T.curva = giro * 0.12;
    } else {
      // no ar: balístico
      T.vy -= 18 * dt;
      T.p.x += Math.sin(T.yaw) * T.vel * dt; T.p.z += Math.cos(T.yaw) * T.vel * dt; T.p.y += T.vy * dt;
      T.pitch = Math.atan2(T.vy, T.vel) * 0.9;
      T.roll *= 0.98;
      if (T.p.y < -0.4 && T.vy < 0) { T.noAr = false; T.vel *= 0.6; ev.mergulho = true; T.pitch = -0.3; }
    }
    // mordida
    T.cdMordida -= dt;
    if (ent.morder && T.cdMordida <= 0) { T.tMordida = 0.45; T.cdMordida = 0.7; ev.mordeu = true; T.vel += 3; }
    T.tMordida -= dt;
    const bocaAlvo = T.tMordida > 0.2 ? 1 : T.tMordida > 0 ? 0.15 : 0.12 + Math.sin(t * 0.7) * 0.05;
    T.boca += (bocaAlvo - T.boca) * Math.min(1, dt * (bocaAlvo > T.boca ? 14 : 9));
    // nado
    const ritmo = 1.4 + T.vel * 0.55;
    T.fase += dt * ritmo * (T.noAr ? 0.4 : 1);
    T.U.fase.value = T.fase; T.U.amp.value = THREE.MathUtils.clamp(0.35 + T.vel * 0.06, 0.3, 1.1) * (T.noAr ? 0.5 : 1);
    T.U.boca.value = T.boca; T.U.curva.value += ((T.curva || 0) - T.U.curva.value) * Math.min(1, dt * 3);
    // pose
    T.grupo.position.copy(T.p);
    T.grupo.rotation.set(0, 0, 0, "YXZ"); T.grupo.rotation.order = "YXZ";
    T.grupo.rotation.set(-T.pitch, T.yaw, T.roll);
    // crescimento suave até o tamanho do estágio
    T.escalaVis += (T.escala - T.escalaVis) * Math.min(1, dt * 1.2);
    T.grupo.scale.setScalar(T.escalaVis); T.raio = 1.4 * T.escalaVis;
    T.cabeca.set(0, 0, COMP * 0.48 * T.escalaVis).applyEuler(T.grupo.rotation).add(T.p);
    return ev;
  }

  /* IA do modo Tucuxi: ronda o barco, investe e se afasta; foge com o apito; lento com dardos */
  const ia = { estado: "rondar", tEstado: 0, ang: 0, alvo: new V3() };
  function entradaIA(dt, alvo) {
    ia.tEstado -= dt;
    const ent = { frente: true };
    if (T.fugindo > 0) { T.fugindo -= dt; ia.estado = "fugir"; }
    else if (ia.tEstado <= 0) {
      ia.estado = ia.estado === "rondar" ? "investir" : "rondar"; ia.tEstado = ia.estado === "rondar" ? 7 + Math.random() * 6 : 6;
    }
    let destino;
    if (ia.estado === "fugir") destino = tmp.copy(T.p).sub(alvo).setY(0).normalize().multiplyScalar(40).add(T.p);
    else if (ia.estado === "rondar") { ia.ang += dt * 0.35; destino = tmp.set(alvo.x + Math.cos(ia.ang) * 28, -3, alvo.z + Math.sin(ia.ang) * 28); }
    else { destino = tmp.copy(alvo).setY(-1.2); ent.turbo = alvo.distanceTo(T.p) < 35; if (T.p.distanceTo(alvo) < 6) { ent.morder = true; } }
    const d = tmp.copy(destino).sub(T.p);
    let dy = Math.atan2(d.x, d.z) - T.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    ent.esq = dy > 0.08; ent.dir = dy < -0.08;
    ent.mouseX = THREE.MathUtils.clamp(dy, -0.8, 0.8);
    ent.subir = d.y > 1.2; ent.descer = d.y < -1.2;
    return ent;
  }
  return { T, iniciar, atualizar, colocar, entradaIA, COMP, ESTAGIOS, ganharXp, progresso, usarSkin };
})();

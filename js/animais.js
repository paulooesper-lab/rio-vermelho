/* Rio Vermelho — bichos: peixes, tartarugas, arraia, poraquê e aves.
   Os modelos do Tripo são estáticos; o movimento (nado, bater de asas) é feito no shader de vértice,
   com a geometria já normalizada: cabeça em +Z, centro na origem, comprimento = `comp`.
   Cada espécie é um InstancedMesh (fase e amplitude por instância). */
const Animais = (() => {
  const V3 = THREE.Vector3;
  /* tipos de movimento:
     peixe   – onda lateral que cresce para a cauda
     enguia  – onda lateral ao longo do corpo todo
     arraia  – onda vertical nas bordas do disco
     tartaruga – nadadeiras (fora do casco) remando
     ave     – asas (|x| grande) batendo; dobra = asas fechadas (pousada) */
  const ESPECIES = {
    pirarucu:  { arq: "peixe_pirarucu",  comp: 2.4, tipo: "peixe", vida: 25, qtd: 14, prof: [-9, -2], vel: 1.6, cardume: 1 },
    tambaqui:  { arq: "peixe_tambaqui",  comp: 0.9, tipo: "peixe", vida: 10, qtd: 40, prof: [-8, -1.5], vel: 1.8, cardume: 5 },
    piranha:   { arq: "peixe_piranha",   comp: 0.35, tipo: "peixe", vida: 4, qtd: 90, prof: [-6, -1], vel: 2.6, cardume: 15, escala: 1.3 },
    tucunare:  { arq: "peixe_tucunare",  comp: 0.7, tipo: "peixe", vida: 8, qtd: 40, prof: [-6, -1], vel: 2.4, cardume: 4 },
    tartaruga: { arq: "tartaruga_amazonia", comp: 0.9, tipo: "tartaruga", vida: 14, qtd: 14, prof: [-3, -0.4], vel: 0.9, cardume: 2 },
    tracaja:   { arq: "tartaruga_tracaja", comp: 0.5, tipo: "tartaruga", vida: 9, qtd: 16, prof: [-3, -0.4], vel: 1.0, cardume: 3 },
    matamata:  { arq: "tartaruga_matamata", comp: 2.2, tipo: "tartaruga", vida: 35, qtd: 3, prof: [-12, -5], vel: 0.4, cardume: 1, revida: 12 },
    arraia:    { arq: "arraia",          comp: 1.4, tipo: "arraia", vida: 6, qtd: 10, prof: [-30, -30], vel: 0.6, cardume: 1, dano: 18, fundo: true },
    poraque:   { arq: "poraque",         comp: 2.2, tipo: "enguia", vida: 6, qtd: 6, prof: [-10, -3], vel: 0.8, cardume: 1, choque: 10 },
    // novos: boto (sobe para respirar; ajuda a Érica), peixe-boi (protegido: comer dá penalidade),
    // jacaré e sucuri (ficam nas margens, na superfície, e atacam o tubarão que chega perto)
    boto:      { arq: "boto",     comp: 2.3, tipo: "boto", vida: 20, qtd: 10, prof: [-5, -0.8], vel: 2.4, cardume: 3, respira: true },
    peixeboi:  { arq: "peixe_boi", comp: 2.6, tipo: "boto", vida: 30, qtd: 5, prof: [-4, -1], vel: 0.5, cardume: 1, respira: true, protegido: true },
    jacare:    { arq: "jacare",   comp: 4.0, tipo: "jacare", vida: 30, qtd: 8, prof: [-0.08, -0.08], vel: 0.7, cardume: 1, margem: true, revida: 10, mordida: 12 },
    sucuri:    { arq: "sucuri",   comp: 6.0, tipo: "enguia", vida: 25, qtd: 5, prof: [-0.1, -0.1], vel: 0.5, cardume: 1, margem: true, aperta: 7 },
  };
  const AVES = {
    // margem: pousa na beira d'água (garças e tuiuiús ficam no raso); bando: voam juntas; alt: altura do voo
    garca:  { arq: "ave_garca", comp: 1.25, env: 1.6, qtd: 120, margem: 0.8, bando: 5, alt: [5, 18] },
    arara:  { arq: "ave_arara", comp: 0.6, env: 1.1, qtd: 24, bando: 2, alt: [14, 40] },
    tuiuiu: { arq: "ave_tuiuiu", comp: 1.4, env: 2.6, qtd: 18, margem: 0.85, alt: [8, 26] },
  };
  // giro de cada modelo do Tripo para a cabeça ficar em +Z (conferido na tela) — rad em Y, e X/Z se precisar
  const GIRO = window.GIRO_ANIMAIS || {};

  function shaderNado(mat, tipo, extra = {}) {
    const U = { tempo: { value: 0 } };
    mat.onBeforeCompile = sh => {
      sh.uniforms.tempo = U.tempo;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
          uniform float tempo; attribute vec3 aAnim; // x=fase y=amplitude z=dobra (aves)
          uniform float uComp; uniform float uMeia;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          {
          float fase = aAnim.x, amp = aAnim.y;
          float L = uComp, t = clamp((L*0.5 - position.z)/L, 0.0, 1.0); // 0 cabeça, 1 cauda
          ${tipo === "peixe" ? `
            float w = sin(fase - t*4.2) * amp * (0.06 + t*t*0.9) * L * 0.16;
            transformed.x += w;
            transformed.z -= abs(w)*0.15;` : ""}
          ${tipo === "enguia" ? `
            float w = sin(fase - t*9.0) * amp * (0.25 + t*0.75) * L * 0.07;
            transformed.x += w;` : ""}
          ${tipo === "boto" ? `
            // mamíferos: a cauda sobe e desce (não vai de lado)
            float w = sin(fase - t*3.2) * amp * (0.04 + t*t*0.9) * L * 0.11;
            transformed.y += w;` : ""}
          ${tipo === "jacare" ? `
            // jacaré: só a cauda ondula (de 40% do corpo para trás); patas e cabeça paradas
            float kc = smoothstep(0.42, 0.6, t);
            float w = sin(fase - t*5.0) * amp * kc * (t - 0.42) * L * 0.25;
            transformed.x += w;` : ""}
          ${tipo === "arraia" ? `
            float bx = abs(position.x)/uMeia;
            float w = sin(fase - position.z*3.5/L*3.14) * amp * pow(clamp(bx,0.0,1.2), 2.0) * uMeia * 0.22;
            transformed.y += w * step(position.z, L*0.35 + 0.0);` : ""}
          ${tipo === "tartaruga" ? `
            float bx = abs(position.x)/uMeia;
            float k = smoothstep(0.55, 0.85, bx);
            float s = sign(position.z) ;
            float ang = sin(fase + (s>0.0?0.0:1.6)) * 0.55 * amp * k;
            // remada: sobe/desce e varre para trás
            transformed.y += ang * (abs(position.x) - uMeia*0.55);
            transformed.z += -abs(ang) * 0.12 * L * k;` : ""}
          ${tipo === "ave" ? `
            float bx = abs(position.x);
            float k = smoothstep(uMeia*0.12, uMeia*0.9, bx);
            float bater = sin(fase) * amp;
            float dobra = aAnim.z; // 0 = voando (asa aberta), 1 = pousada (asa recolhida)
            float ang = bater * 0.7 * k * (1.0 - dobra);
            transformed.y += ang * (bx - uMeia*0.12) * 0.9 - abs(ang)*0.1;
            // recolher: aproxima a ponta da asa do corpo e abaixa um pouco
            float fx = mix(1.0, 0.18 + 0.82*(1.0-k), dobra);
            transformed.x *= fx;
            transformed.y -= dobra * k * 0.08 * uMeia;
            transformed.z -= dobra * k * 0.25 * (bx - uMeia*0.12);` : ""}
          }`);
      sh.uniforms.uComp = { value: extra.comp || 1 };
      sh.uniforms.uMeia = { value: extra.meia || 0.5 };
    };
    mat.customProgramCacheKey = () => "nado_" + tipo + (extra.comp || 1) + "_" + (extra.meia || 0.5);
    return U;
  }

  /* carrega um modelo e normaliza: maior eixo horizontal = corpo; aplica GIRO; centraliza; escala para `comp` */
  async function preparar(arq, comp, ehAve = false) {
    const r = await GLB.ler(`modelos/${arq}.glb`);
    const { geo, mat } = GLB.geometriaUnica(r.cena);
    const g = GIRO[arq] || [0, 0, 0];
    geo.rotateX(g[0]); geo.rotateY(g[1]); geo.rotateZ(g[2]);
    geo.computeBoundingBox(); const b = geo.boundingBox, c = b.getCenter(new V3());
    geo.translate(-c.x, -c.y, -c.z);
    const s = comp / (b.max.z - b.min.z); geo.scale(s, s, s); geo.computeBoundingBox(); geo.computeVertexNormals();
    const meia = Math.max(Math.abs(geo.boundingBox.max.x), Math.abs(geo.boundingBox.min.x));
    const m = mat.clone(); m.roughness = 0.7; m.metalness = 0;
    return { geo, mat: m, comp, meia, alt: geo.boundingBox.max.y - geo.boundingBox.min.y };
  }

  const grupos = {}; // espécie → { im, ind[], U }
  let cena;
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new V3();

  function pontoNoRio(prof, fundoSim, margem) {
    for (let k = 0; k < 40; k++) {
      const z = Rio.Z0 - 60 - Math.random() * (Rio.Z0 - Rio.Z1 - 120), w = Rio.largura(z) / 2 - 10;
      const x = margem ? Rio.cx(z) + (Math.random() < 0.5 ? -1 : 1) * (w - Math.random() * 14) : Rio.cx(z) + (Math.random() * 2 - 1) * w, f = Rio.fundo(x, z);
      if (f > (margem ? -0.8 : -2.5)) continue;
      const y = fundoSim ? f + 0.25 : THREE.MathUtils.clamp(prof[0] + Math.random() * (prof[1] - prof[0]), f + 1, -0.6);
      return new V3(x, y, z);
    }
    return new V3(Rio.cx(-500), -4, -500);
  }

  async function criarEspecie(nome) {
    const E = ESPECIES[nome];
    const P = await preparar(E.arq, E.comp * (E.escala || 1));
    const U = shaderNado(P.mat, E.tipo, { comp: P.comp, meia: P.meia });
    const im = new THREE.InstancedMesh(P.geo, P.mat, E.qtd);
    const anim = new Float32Array(E.qtd * 3); P.geo.setAttribute("aAnim", new THREE.InstancedBufferAttribute(anim, 3));
    im.castShadow = false; im.frustumCulled = false; cena.add(im);
    const ind = [];
    let centro = null;
    for (let i = 0; i < E.qtd; i++) {
      if (i % E.cardume === 0) centro = pontoNoRio(E.prof, E.fundo, E.margem);
      const p = centro.clone().add(new V3((Math.random() - 0.5) * 6, E.fundo ? 0 : (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 6));
      ind.push({ i, p, yaw: Math.random() * 6.28, pitch: 0, vel: E.vel * (0.7 + Math.random() * 0.6), fase: Math.random() * 6.28, vivo: true, renasce: 0,
        alvo: null, tAlvo: 0, medo: 0, tChoque: Math.random() * 2, raio: P.comp * 0.5, lider: i - (i % E.cardume) });
      anim[i * 3 + 1] = 1;
    }
    grupos[nome] = { E, P, im, ind, U, anim };
  }

  async function criarAve(nome) {
    const A = AVES[nome];
    const P = await preparar(A.arq, A.comp, true);
    // aves: o maior eixo é a envergadura (X); o comprimento (Z) é o corpo
    const U = shaderNado(P.mat, "ave", { comp: P.comp, meia: P.meia });
    const im = new THREE.InstancedMesh(P.geo, P.mat, A.qtd);
    const anim = new Float32Array(A.qtd * 3); P.geo.setAttribute("aAnim", new THREE.InstancedBufferAttribute(anim, 3));
    im.frustumCulled = false; im.castShadow = true; cena.add(im);
    const ind = [], bando = A.bando || 1;
    for (let i = 0; i < A.qtd; i++) {
      const z = Rio.Z0 - Math.random() * (Rio.Z0 - Rio.Z1);
      const pousada = Math.random() < (A.margem ? 0.6 : 0.45);
      const pol = pousada ? escolherPouso(A, z) : null;
      const alt = A.alt[0] + Math.random() * (A.alt[1] - A.alt[0]);
      const a = { i, pousada: !!pol, pol, p: pol ? pol.clone() : new V3(Rio.cx(z), alt, z), yaw: Math.random() * 6.28, fase: Math.random() * 6.28,
        raioVoo: 40 + Math.random() * 90, cz: z, ang: Math.random() * 6.28, vel: (nome === "tuiuiu" ? 0.12 : 0.2) * (0.8 + Math.random() * 0.4), dobra: pol ? 1 : 0, tPouso: 10 + Math.random() * 30, alt };
      // bando: quem voa segue a trajetória do líder um pouco atrás (formação)
      const l = i - (i % bando);
      if (i !== l && !ind[l].pousada && !a.pousada) { const L = ind[l], k = i - l; Object.assign(a, { cz: L.cz, raioVoo: L.raioVoo + k * 1.5, vel: L.vel, ang: L.ang - k * 0.035, alt: L.alt + k * 0.6, tPouso: L.tPouso + k * 2 }); a.p.set(Rio.cx(a.cz), a.alt, a.cz); }
      ind.push(a);
    }
    grupos["ave_" + nome] = { A, P, im, ind, U, anim, ave: true };
  }

  async function iniciar(_cena) {
    cena = _cena;
    const todas = [...Object.keys(ESPECIES).map(n => criarEspecie(n).catch(e => console.warn("sem modelo", n, e.message))),
      ...Object.keys(AVES).map(n => criarAve(n).catch(e => console.warn("sem modelo ave", n, e.message)))];
    await Promise.all(todas);
  }

  /* ---------- comportamento ---------- */
  const tmp = new V3(), tmp2 = new V3();
  // jogador (tubarão) e predador opcional, para fugir
  function atualizar(dt, t, ameaca) {
    for (const nome in grupos) {
      const G = grupos[nome];
      G.U.tempo.value = t;
      if (G.ave) { atualizarAves(G, dt, t, ameaca); continue; }
      const E = G.E;
      for (const a of G.ind) {
        if (!a.vivo) {
          a.renasce -= dt;
          if (a.renasce <= 0) { // renasce longe do tubarão
            let p; for (let k = 0; k < 10; k++) { p = pontoNoRio(E.prof, E.fundo, E.margem); if (!ameaca || p.distanceTo(ameaca.p) > 120) break; }
            a.p.copy(p); a.vivo = true; a.medo = 0;
          } else { _m4.makeScale(0, 0, 0); G.im.setMatrixAt(a.i, _m4); continue; }
        }
        // cardume muito longe do tubarão reaparece adiante dele (mantém o rio vivo perto do jogador)
        const lider = G.ind[a.lider];
        if (ameaca && a === lider && !E.margem && Math.random() < dt * 0.25 && a.p.distanceTo(ameaca.p) > 220) {
          const ang = ameaca.yaw + (Math.random() - 0.5) * 2.4, dist = 70 + Math.random() * 110;
          const x = ameaca.p.x + Math.sin(ang) * dist, z = ameaca.p.z + Math.cos(ang) * dist;
          if (Rio.dentro(x, z, 10) && Rio.fundo(x, z) < -3) {
            const novo = new V3(x, E.fundo ? Rio.fundo(x, z) + 0.2 : THREE.MathUtils.clamp(E.prof[0] + Math.random() * (E.prof[1] - E.prof[0]), Rio.fundo(x, z) + 1, -0.6), z);
            for (const b of G.ind) if (b.lider === a.i && b.vivo) { b.p.copy(novo).add(new V3((Math.random() - 0.5) * 5, E.fundo ? 0 : (Math.random() - 0.5), (Math.random() - 0.5) * 5)); b.alvo = null; }
          }
        }
        // vagar: escolhe um alvo de vez em quando; o cardume segue o líder
        a.tAlvo -= dt;
        if (!a.alvo || a.tAlvo <= 0 || a.p.distanceTo(a.alvo) < 2) {
          a.alvo = (a !== lider && lider.vivo) ? lider.p.clone().add(new V3((Math.random() - 0.5) * 5, (Math.random() - 0.5), (Math.random() - 0.5) * 5)) : pertoNoRio(a.p, E, 30);
          a.tAlvo = 3 + Math.random() * 6;
        }
        let velAlvo = a.vel;
        // botos e peixes-boi sobem para respirar de vez em quando
        if (E.respira) { a.tResp = (a.tResp ?? Math.random() * 20) - dt; if (a.tResp < -2.5) a.tResp = 12 + Math.random() * 18; }
        const respirando = E.respira && a.tResp < 0;
        if (respirando) a.alvo.set(a.p.x + Math.sin(a.yaw) * 6, 0.25, a.p.z + Math.cos(a.yaw) * 6);
        // botos chamados pelo apito da Érica: vão para cima do tubarão
        a.chamado = Math.max(0, (a.chamado || 0) - dt);
        if (a.chamado > 0 && ameaca) { a.alvo.copy(ameaca.p); velAlvo = a.vel * 3.5; }
        tmp.copy(a.alvo).sub(a.p);
        // medo do tubarão (bichos de margem e botos chamados não fogem)
        if (ameaca && !a.chamado) {
          const d = a.p.distanceTo(ameaca.p);
          if (d < 16 && !E.fundo && !E.margem && E.tipo !== "enguia" && nome !== "matamata") { a.medo = 1; tmp2.copy(a.p).sub(ameaca.p).setY(0).normalize().multiplyScalar(10); tmp.copy(tmp2); velAlvo = a.vel * 3.2; }
          else a.medo = Math.max(0, a.medo - dt);
          // jacaré e sucuri viram para o tubarão quando ele chega perto
          if (E.margem && d < 12) { tmp.copy(ameaca.p).sub(a.p); velAlvo = a.vel * 1.5; }
        }
        const yawAlvo = Math.atan2(tmp.x, tmp.z), pitchAlvo = THREE.MathUtils.clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -0.5, 0.5);
        let dy = yawAlvo - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        a.yaw += THREE.MathUtils.clamp(dy, -2.5 * dt, 2.5 * dt);
        a.pitch += (pitchAlvo - a.pitch) * Math.min(1, dt * 2);
        const v = E.fundo ? (a.medo ? 0 : velAlvo * 0.4) : velAlvo;
        a.p.x += Math.sin(a.yaw) * Math.cos(a.pitch) * v * dt; a.p.z += Math.cos(a.yaw) * Math.cos(a.pitch) * v * dt; a.p.y += Math.sin(a.pitch) * v * dt;
        // limites: dentro do rio, acima do fundo, abaixo da superfície
        const f = Rio.fundo(a.p.x, a.p.z);
        const teto = respirando ? 0.3 : E.margem ? E.prof[1] : E.tipo === "tartaruga" ? -0.15 : -0.5;
        if (E.fundo) a.p.y = f + 0.2; else if (E.margem) a.p.y += (teto - a.p.y) * Math.min(1, dt * 2); else a.p.y = THREE.MathUtils.clamp(a.p.y, f + 0.8, teto);
        if (!Rio.dentro(a.p.x, a.p.z, E.margem ? 0.5 : 6)) { const c = Rio.cx(a.p.z), w = Rio.largura(a.p.z) / 2 - (E.margem ? 1 : 6); if (E.margem) a.p.x = c + Math.sign(a.p.x - c) * w; a.alvo = pertoNoRio(new V3(E.margem ? a.p.x : c, a.p.y, a.p.z), E, 10); a.tAlvo = 4; }
        a.fase += dt * (2 + v * (E.tipo === "enguia" ? 2 : 3.5)) ;
        G.anim[a.i * 3] = a.fase; G.anim[a.i * 3 + 1] = E.tipo === "tartaruga" ? 0.6 + v * 0.4 : Math.min(1.4, 0.5 + v * 0.35);
        _e.set(-a.pitch, a.yaw, 0, "YXZ"); _q.setFromEuler(_e);
        // arraia no fundo inclina com o terreno (só pitch suave)
        _m4.compose(a.p, _q, _s.set(1, 1, 1)); G.im.setMatrixAt(a.i, _m4);
      }
      G.im.instanceMatrix.needsUpdate = true; G.P.geo.attributes.aAnim.needsUpdate = true;
    }
  }
  function pertoNoRio(p, E, raio) {
    for (let k = 0; k < 12; k++) {
      const x = p.x + (Math.random() - 0.5) * raio * (E.margem ? 0.6 : 2), z = p.z + (Math.random() - 0.5) * raio * 2;
      if (!Rio.dentro(x, z, E.margem ? 1 : 8)) continue;
      const f = Rio.fundo(x, z); if (f > (E.margem ? -0.5 : -2)) continue;
      return new V3(x, E.fundo ? f + 0.2 : THREE.MathUtils.clamp(E.prof[0] + Math.random() * (E.prof[1] - E.prof[0]), f + 1, -0.6), z);
    }
    return new V3(Rio.cx(p.z), -4, p.z - 10);
  }
  /* ponto na beira d'água (no raso, pé na lama) perto de z */
  function pontoMargem(z) {
    for (let k = 0; k < 8; k++) {
      const zz = THREE.MathUtils.clamp(z + (Math.random() - 0.5) * 60, Rio.Z1 + 10, Rio.Z0 - 10), lado = Math.random() < 0.5 ? -1 : 1;
      const c = Rio.cx(zz), w = Rio.largura(zz) / 2;
      for (let d = w - 12; d < w + 25; d += 0.4) {
        const x = c + lado * d, y = Rio.altura(x, zz);
        if (y > -0.12) { const x2 = x + lado * Math.random() * 2.5; return new V3(x2, Math.max(-0.1, Rio.altura(x2, zz)), zz); }
      }
    }
    return null;
  }
  function escolherPouso(A, z) {
    if (A.margem && Math.random() < A.margem) { const p = pontoMargem(z); if (p) return p; }
    if (!Rio.poleiros.length) return null;
    // poleiro de árvore perto de z (tenta alguns e fica com o mais próximo)
    let melhor = null;
    for (let k = 0; k < 6; k++) { const p = Rio.poleiros[Math.floor(Math.random() * Rio.poleiros.length)]; if (!melhor || Math.abs(p.z - z) < Math.abs(melhor.z - z)) melhor = p; }
    return melhor;
  }
  function atualizarAves(G, dt, t, ameaca) {
    for (const a of G.ind) {
      // mantém as aves perto do jogador: as que ficaram muito longe reaparecem num trecho perto dele
      if (ameaca && Math.random() < dt * 0.3 && Math.abs(a.p.z - ameaca.p.z) > 380) {
        const z = ameaca.p.z + (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 260);
        if (a.pousada) { const p = escolherPouso(G.A, z); if (p) { a.pol = p; a.p.copy(p); } }
        else { a.cz = z; a.p.set(Rio.cx(z), a.alt, z); }
      }
      if (a.pousada) {
        a.tPouso -= dt;
        // levanta voo se o tubarão pular perto, passar raso perto da garça na margem, ou se cansar de ficar
        const susto = ameaca && ((ameaca.p.y > 1 && ameaca.p.distanceTo(a.p) < 35) || (a.p.y < 2 && ameaca.p.y > -2.5 && ameaca.p.distanceTo(a.p) < 16));
        if (a.tPouso < 0 || susto) { a.pousada = false; a.cz = a.p.z; a.ang = Math.random() * 6.28; a.tPouso = 25 + Math.random() * 40; }
        a.dobra = Math.min(1, a.dobra + dt * 1.5);
        a.fase += dt * 0.5; // quase parada (respira)
        G.anim[a.i * 3 + 1] = 0.05;
      } else {
        a.ang += a.vel * dt;
        const cxz = Rio.cx(a.cz);
        const alvo = tmp.set(cxz + Math.cos(a.ang) * a.raioVoo * 0.6, a.alt + Math.sin(a.ang * 2.3) * 3, a.cz + Math.sin(a.ang) * a.raioVoo);
        // depois de um tempo procura um poleiro
        a.tPouso -= dt;
        if (a.tPouso < 0) { if (!a.pol || a.pol.distanceTo(a.p) > 400) a.pol = escolherPouso(G.A, a.p.z); if (a.pol) alvo.copy(a.pol); else a.tPouso = 10; }
        tmp2.copy(alvo).sub(a.p); const d = tmp2.length();
        if (a.tPouso < 0 && a.pol && d < 1.2) { a.pousada = true; a.p.copy(a.pol); a.tPouso = 15 + Math.random() * 40; }
        const velV = THREE.MathUtils.clamp(d * 0.8, 3, 11);
        const yawAlvo = Math.atan2(tmp2.x, tmp2.z); let dy = yawAlvo - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        a.yaw += THREE.MathUtils.clamp(dy, -1.2 * dt, 1.2 * dt);
        a.p.x += Math.sin(a.yaw) * velV * dt; a.p.z += Math.cos(a.yaw) * velV * dt; a.p.y += THREE.MathUtils.clamp(tmp2.y, -3, 3) * dt;
        a.dobra = Math.max(0, a.dobra - dt * 2);
        // planeia de vez em quando (asas paradas abertas)
        const planar = Math.sin(t * 0.3 + a.i) > 0.3 && d > 5;
        a.fase += dt * (planar ? 0.6 : (G.A.env > 2 ? 5.5 : 8));
        G.anim[a.i * 3 + 1] = planar ? 0.12 : 1;
      }
      G.anim[a.i * 3] = a.fase; G.anim[a.i * 3 + 2] = a.dobra;
      _e.set(0, a.yaw, a.pousada ? 0 : -Math.sin(a.ang) * 0.15, "YXZ"); _q.setFromEuler(_e);
      _m4.compose(a.pousada ? tmp.copy(a.p).setY(a.p.y + G.P.alt * 0.5) : a.p, _q, _s.set(1, 1, 1)); G.im.setMatrixAt(a.i, _m4);
    }
    G.im.instanceMatrix.needsUpdate = true; G.P.geo.attributes.aAnim.needsUpdate = true;
  }

  /* o tubarão tenta morder num ponto: devolve o bicho mordido (e o remove) */
  function morder(ponto, raio) {
    let melhor = null, dMelhor = 1e9;
    for (const nome in grupos) {
      const G = grupos[nome]; if (G.ave) continue;
      for (const a of G.ind) {
        if (!a.vivo) continue;
        const d = a.p.distanceTo(ponto) - a.raio;
        if (d < raio && d < dMelhor) { dMelhor = d; melhor = { G, a, nome }; }
      }
    }
    if (!melhor) return null;
    melhor.a.vivo = false; melhor.a.renasce = 40 + Math.random() * 40;
    return { nome: melhor.nome, E: melhor.G.E, p: melhor.a.p.clone() };
  }
  /* perigos passivos: arraia (encostar) e poraquê (choque em volta) */
  function perigos(p, dt) {
    const res = [];
    for (const nome of ["arraia", "poraque", "jacare", "sucuri", "boto"]) {
      const G = grupos[nome]; if (!G) continue;
      for (const a of G.ind) {
        if (!a.vivo) continue;
        const d = a.p.distanceTo(p);
        if (nome === "jacare" && d < 3.6) { a.tChoque -= dt; if (a.tChoque <= 0) { a.tChoque = 3; res.push({ tipo: "jacare", dano: G.E.mordida, p: a.p }); } }
        if (nome === "sucuri" && d < 3.2) { a.tChoque -= dt; if (a.tChoque <= 0) { a.tChoque = 2; res.push({ tipo: "sucuri", dano: G.E.aperta, p: a.p }); } }
        if (nome === "boto" && a.chamado > 0 && d < 3.8) { a.tChoque -= dt; if (a.tChoque <= 0) { a.tChoque = 1.6; res.push({ tipo: "boto", dano: 4, p: a.p }); } }
        if (nome === "arraia" && d < 2.2) { a.tChoque -= dt; if (a.tChoque <= 0) { a.tChoque = 2.5; res.push({ tipo: "ferrao", dano: G.E.dano, p: a.p }); } }
        if (nome === "poraque" && d < 7) { a.tChoque -= dt; if (a.tChoque <= 0) { a.tChoque = 2.2; res.push({ tipo: "choque", dano: G.E.choque, p: a.p }); } }
      }
    }
    return res;
  }
  /* apito da Érica: os botos mais próximos vêm até o tubarão (e reaparecem perto se estiverem longe) */
  function chamarBotos(p, n = 4) {
    const G = grupos.boto; if (!G) return 0;
    const vivos = G.ind.filter(a => a.vivo).sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p)).slice(0, n);
    for (const a of vivos) {
      if (a.p.distanceTo(p) > 90) { const ang = Math.random() * 6.28; a.p.set(p.x + Math.cos(ang) * 40, -2, p.z + Math.sin(ang) * 40); if (!Rio.dentro(a.p.x, a.p.z, 5)) a.p.x = Rio.cx(a.p.z); }
      a.chamado = 9;
    }
    return vivos.length;
  }
  // presas por perto (para o radar)
  function perto(p, raio) {
    const r = [];
    for (const nome in grupos) { const G = grupos[nome]; if (G.ave) continue; for (const a of G.ind) if (a.vivo && a.p.distanceTo(p) < raio) r.push({ nome, p: a.p, perigo: !!(G.E.dano || G.E.choque || G.E.mordida || G.E.aperta), protegido: !!(G.E.protegido || nome === "boto") }); }
    return r;
  }
  return { iniciar, atualizar, morder, perigos, perto, chamarBotos, ESPECIES, AVES, grupos, preparar, shaderNado };
})();

/* Rio Vermelho — Hotel Ariaú Towers (inspirado no famoso hotel de selva do Rio Negro, fechado em 2015/16):
   recepção na margem, torres redondas de madeira sobre palafitas dentro d'água, passarelas elevadas ligando tudo
   e um heliponto com helicóptero. Torres e heliponto podem ser derrubados pelo tubarão (pancada nas estacas). */
const Hotel = (() => {
  const V3 = THREE.Vector3;
  const NOME = "Hotel Ariaú Towers";
  const Z = -2060, LADO = -1;          // trecho entre a Vila do Tucunaré e o Porto do Carlos, margem esquerda
  let cena, raiz;
  const pecas = [], passarelas = [];
  let pronto = false;

  // ponto (u = metros da margem para dentro do rio, v = metros ao longo do rio)
  function ponto(u, v) { const z = Z + v, w = Rio.largura(z) / 2; return new V3(Rio.cx(z) + LADO * (w - u), 0, z); }
  const giroFrente = LADO > 0 ? -Math.PI / 2 : Math.PI / 2; // frente (+Z do modelo) olhando para o rio

  async function prep(arq, alvo) {
    const r = await GLB.ler(`modelos/${arq}.glb`);
    const g = (window.GIRO_HOTEL || {})[arq] || [0, 0, 0];
    const piv = new THREE.Group(); r.cena.rotation.set(g[0], g[1], g[2]); piv.add(r.cena); piv.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(piv), c = bb.getCenter(new V3()), t = bb.getSize(new V3());
    const k = alvo.alt ? alvo.alt / t.y : alvo.comp ? alvo.comp / t.z : alvo.larg / Math.max(t.x, t.z);
    r.cena.position.set(-c.x, -bb.min.y, -c.z); piv.scale.setScalar(k);
    const m = new THREE.Group(); m.add(piv);
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { m, alt: t.y * k, larg: t.x * k, comp: t.z * k };
  }
  // estacas que descem do pé do modelo até o fundo do rio (o modelo termina na altura da água)
  const matEstaca = new THREE.MeshStandardMaterial({ color: "#3a2c1e", roughness: 1 });
  function estacas(g, raio, n, topo, fundo) {
    const h = topo - fundo; if (h <= 0.2) return;
    const geo = new THREE.CylinderGeometry(0.22, 0.28, h, 6);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, e = new THREE.Mesh(geo, matEstaca);
      e.position.set(Math.cos(a) * raio, topo - h / 2, Math.sin(a) * raio); e.castShadow = true; g.add(e);
    }
  }

  async function iniciar(_cena) {
    cena = _cena; raiz = new THREE.Group(); raiz.name = "hotel"; cena.add(raiz);
    try {
      const [torre, pass, heli, helic, rec] = await Promise.all([
        prep("hotel_torre", { alt: 21 }), prep("hotel_passarela", { comp: 12 }), prep("hotel_heliponto", { larg: 15 }),
        prep("helicoptero", { comp: 10 }), prep("hotel_recepcao", { comp: 26 })]);
      const BASE = -2.2; // os modelos começam um pouco abaixo da água; dali para baixo, estacas até o fundo
      // recepção em terra, na beira
      const pr = ponto(-9, 4), mr = rec.m.clone(true); mr.position.set(pr.x, Math.max(-0.4, Rio.altura(pr.x, pr.z)) - 0.3, pr.z); mr.rotation.y = giroFrente; raiz.add(mr);
      const deckRec = mr.position.y + rec.alt * 0.32;
      // torres e heliponto dentro d'água (destrutíveis)
      const defs = [
        { tipo: "torre", u: 13, v: -34, M: torre, hp: 170 },
        { tipo: "torre", u: 27, v: -12, M: torre, hp: 170 },
        { tipo: "torre", u: 15, v: 30, M: torre, hp: 170 },
        { tipo: "heliponto", u: 34, v: 22, M: heli, hp: 220 },
      ];
      for (const d of defs) {
        const p = ponto(d.u, d.v), g = new THREE.Group();
        g.position.set(p.x, BASE, p.z); g.rotation.y = giroFrente + (Math.random() - 0.5) * 0.6;
        const m = d.M.m.clone(true); g.add(m);
        const raio = Math.min(d.M.larg, d.M.comp) * 0.5;
        estacas(g, raio * 0.75, d.tipo === "torre" ? 8 : 10, 0.05, Rio.fundo(p.x, p.z) - BASE - 0.5);
        if (d.tipo === "heliponto") { const h = helic.m.clone(true); h.position.y = d.M.alt * 0.93; h.rotation.y = 0.7; g.add(h); }
        raiz.add(g);
        pecas.push({ tipo: d.tipo, g, hp: d.hp, hpMax: d.hp, raio: raio * 0.85, p: new V3(p.x, 0, p.z), alt: d.M.alt, caindo: 0, caiu: false,
          q0: g.quaternion.clone(), y0: BASE, eixo: new V3(1, 0, 0), deck: BASE + d.M.alt * (d.tipo === "torre" ? 0.3 : 0.93) });
      }
      // passarelas: recepção → cada peça, e torre 1 ↔ torre 2
      const frenteRec = ponto(2, 4); frenteRec.y = deckRec;
      const ligar = (a, b, pa, pb) => {
        const A = a ? new V3(a.p.x, a.deck, a.p.z) : frenteRec.clone(), Bp = b ? new V3(b.p.x, b.deck, b.p.z) : frenteRec.clone();
        // começa e termina na borda de cada peça
        const dir = Bp.clone().sub(A); dir.y = 0; const dist = dir.length(); dir.normalize();
        const ra = a ? a.raio : 0, rb = b ? b.raio : 0; const ini = A.clone().addScaledVector(dir, ra), fim = Bp.clone().addScaledVector(dir, -rb);
        const L = dist - ra - rb; if (L < 2) return;
        const n = Math.max(1, Math.round(L / pass.comp)), s = L / (n * pass.comp);
        const yaw = Math.atan2(dir.x, dir.z);
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n, c = ini.clone().lerp(fim, f), m = pass.m.clone(true);
          const yDeck = THREE.MathUtils.lerp(ini.y, fim.y, f);
          m.position.set(c.x, yDeck - pass.alt * 0.82, c.z); m.rotation.y = yaw; m.scale.set(1, 1, s);
          m.rotation.x = -Math.atan2(fim.y - ini.y, L) * 0.0; raiz.add(m);
          passarelas.push({ m, pecas: [a, b].filter(Boolean), cai: 0, y0: m.position.y, lado: Math.random() < 0.5 ? -1 : 1 });
        }
      };
      ligar(null, pecas[0]); ligar(null, pecas[1]); ligar(null, pecas[2]); ligar(null, pecas[3]); ligar(pecas[0], pecas[1]); ligar(pecas[2], pecas[3]);
      pronto = true;
    } catch (e) { console.warn("hotel", e.message); }
  }

  function reset() {
    for (const P of pecas) { P.hp = P.hpMax; P.caindo = 0; P.caiu = false; P.g.quaternion.copy(P.q0); P.g.position.y = P.y0; P.g.visible = true; }
    for (const S of passarelas) { S.cai = 0; S.m.position.y = S.y0; S.m.rotation.z = 0; }
  }
  /* golpe do tubarão num ponto (pancada nas estacas): devolve { peca, caiu } ou null */
  function golpe(ponto, dano, de) {
    if (!pronto) return null;
    for (const P of pecas) {
      if (P.caindo || P.caiu) continue;
      const dx = ponto.x - P.p.x, dz = ponto.z - P.p.z;
      if (Math.hypot(dx, dz) > P.raio + 1.8 || ponto.y > 1.5) continue;
      P.hp -= dano;
      // treme
      P.tremor = 0.6;
      if (P.hp <= 0) {
        P.hp = 0; P.caindo = 0.001;
        // cai para longe de quem bateu
        const d = new V3(P.p.x - (de ? de.x : ponto.x), 0, P.p.z - (de ? de.z : ponto.z)).normalize();
        P.eixo.set(d.z, 0, -d.x); // eixo horizontal perpendicular à direção da queda
        return { peca: P, caiu: true };
      }
      return { peca: P, caiu: false };
    }
    return null;
  }
  /* empurra o tubarão para fora das peças em pé */
  function colidir(p, raio) {
    for (const P of pecas) {
      if (P.caiu || P.caindo > 1.5) continue;
      const dx = p.x - P.p.x, dz = p.z - P.p.z, d = Math.hypot(dx, dz), min = P.raio * 0.8 + raio * 0.6;
      if (d < min && d > 0.01) { p.x = P.p.x + dx / d * min; p.z = P.p.z + dz / d * min; }
    }
  }
  const _q = new THREE.Quaternion();
  function atualizar(dt, t) {
    if (!pronto) return [];
    const eventos = [];
    for (const P of pecas) {
      if (P.tremor > 0) { P.tremor -= dt; const a = Math.sin(t * 40) * 0.012 * P.tremor; _q.setFromAxisAngle(new V3(1, 0, 0), a); P.g.quaternion.copy(P.q0).premultiply(_q); }
      if (!P.caindo || P.caiu) continue;
      P.caindo += dt;
      const k = Math.min(1, P.caindo / 3.6), ang = 1.5 * k * k;
      _q.setFromAxisAngle(P.eixo, ang); P.g.quaternion.copy(P.q0).premultiply(_q);
      if (k > 0.75 && !P.splash) { P.splash = true; eventos.push({ tipo: "splash", peca: P, p: P.p.clone().add(new V3().crossVectors(P.eixo, new V3(0, 1, 0)).multiplyScalar(-P.alt * 0.6)) }); }
      if (k >= 1) { P.g.position.y -= dt * 0.8; if (P.g.position.y < P.y0 - 5) { P.caiu = true; eventos.push({ tipo: "caiu", peca: P }); } }
    }
    // passarelas ligadas a uma peça que caiu despencam
    for (const S of passarelas) {
      if (S.cai >= 1) continue;
      if (S.cai > 0 || S.pecas.some(P => P.caindo > 0.6)) {
        S.cai = Math.min(1, S.cai + dt / 2.2);
        S.m.position.y = S.y0 - 4 * S.cai * S.cai; S.m.rotation.z = S.lado * 0.5 * S.cai;
      }
    }
    return eventos;
  }
  const inteiras = () => pecas.filter(P => !P.caindo && !P.caiu);
  return { NOME, Z, LADO, iniciar, reset, golpe, colidir, atualizar, pecas, inteiras, ponto, get pronto() { return pronto; } };
})();

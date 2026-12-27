/* Rio Vermelho — embarcações típicas do Amazonas (modelos do Tripo).
   Cada barco: proa em +Z depois do GIRO, linha d'água em LINHA (fração da altura abaixo d'água).
   Barcos de IA sobem e descem o rio; ao apanhar fogem; com casco a zero adernam e afundam. */
const Barcos = (() => {
  const V3 = THREE.Vector3;
  const TIPOS = {
    canoa:    { nome: "Canoa com rabeta", arq: "barco_canoa", comp: 7, hp: 45, vel: 4.2, pontos: 50 },
    voadeira: { nome: "Voadeira", arq: "barco_voadeira", comp: 6.5, hp: 70, vel: 9, pontos: 80 },
    recreio:  { nome: "Barco de recreio", arq: "barco_recreio", comp: 23, hp: 280, vel: 4.5, pontos: 300 },
    balsa:    { nome: "Balsa de carga", arq: "barco_balsa", comp: 21, hp: 340, vel: 3.4, pontos: 350 },
    geleira:  { nome: "Geleira do Carlos", arq: "barco_geleira", comp: 16, hp: 420, vel: 5.5, pontos: 600 },
    tucuxi:   { nome: "Tucuxi", arq: "barco_tucuxi", comp: 14, hp: 520, vel: 7.5, pontos: 0 },
  };
  const GIRO = window.GIRO_BARCOS || {};   // [x, y, z] em rad para a proa ir para +Z
  const LINHA = window.LINHA_BARCOS || {}; // fração da altura abaixo d'água

  const modelos = {};
  async function carregar(tipo) {
    if (modelos[tipo]) return modelos[tipo];
    const D = TIPOS[tipo];
    modelos[tipo] = GLB.ler(`modelos/${D.arq}.glb`).then(r => {
      const g = GIRO[D.arq] || [0, -Math.PI / 2, 0];
      const pivo = new THREE.Group(); pivo.add(r.cena);
      r.cena.rotation.set(g[0], g[1], g[2]);
      pivo.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(pivo), c = bb.getCenter(new V3()), tam = bb.getSize(new V3());
      const s = D.comp / tam.z;
      r.cena.position.sub(c); const raiz = new THREE.Group(); raiz.add(pivo); pivo.scale.setScalar(s);
      pivo.position.y = tam.y * s * (0.5 - (LINHA[D.arq] ?? 0.22));
      raiz.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.roughness = Math.max(o.material.roughness, 0.6); } } });
      return { raiz, larg: tam.x * s, alt: tam.y * s, calado: tam.y * s * (LINHA[D.arq] ?? 0.22) };
    });
    return modelos[tipo];
  }

  const lista = [];
  let cena;
  const ray = new THREE.Raycaster();
  async function criar(tipo, opc = {}) {
    const M = await carregar(tipo), D = TIPOS[tipo];
    const grupo = new THREE.Group(), corpo = M.raiz.clone(true); grupo.add(corpo);
    cena.add(grupo);
    const B = {
      tipo, D, grupo, corpo, larg: M.larg, alt: M.alt, comp: D.comp, calado: M.calado,
      p: new V3(), yaw: 0, vel: 0, velAlvo: D.vel, hp: opc.hp || D.hp, hpMax: opc.hp || D.hp,
      sentido: opc.sentido || -1, faixa: opc.faixa ?? (Math.random() - 0.5) * 0.5, ia: opc.ia !== false,
      afundando: 0, afundou: false, inclX: 0, inclZ: 0, impX: 0, impZ: 0, susto: 0, fase: Math.random() * 6,
      fumaca: 0, tripulacao: [], aoAfundar: opc.aoAfundar, tRenasce: 0, renascer: opc.renascer ?? true, id: lista.length,
    };
    lista.push(B);
    return B;
  }
  /* altura do convés num ponto local (x, z) do barco (raio de cima para baixo na malha) */
  function conves(B, x, z, teto = null) {
    B.grupo.updateMatrixWorld(true);
    // o raio começa em `teto` (altura local) para pular telhado, mastro e toldo quando a pessoa fica embaixo
    const o = new V3(x, teto ?? B.alt + 5, z).applyMatrix4(B.grupo.matrixWorld);
    ray.set(o, new V3(0, -1, 0)); ray.far = (teto ?? B.alt + 5) + B.calado + 2;
    const hit = ray.intersectObject(B.corpo, true)[0];
    if (!hit) return 0.5;
    return B.grupo.worldToLocal(hit.point.clone()).y;
  }
  function colocar(B, z, x) {
    B.p.set(x ?? Rio.cx(z) + B.faixa * Rio.largura(z) * 0.5, 0, z);
    const d = Rio.direcao(z).multiplyScalar(B.sentido < 0 ? 1 : -1);
    B.yaw = Math.atan2(d.x, d.z); B.vel = B.D.vel * 0.8;
    B.hp = B.hpMax; B.afundando = 0; B.afundou = false; B.caiu = false; B.grupo.visible = true; B.inclX = B.inclZ = 0;
  }

  /* dano: devolve true se este golpe afundou o barco */
  function danificar(B, dano, de) {
    if (B.afundando || B.afundou) return false;
    B.hp -= dano; B.susto = 8;
    // tranco: o barco inclina para longe do golpe
    if (de) { const l = B.grupo.worldToLocal(de.clone()); B.impZ += THREE.MathUtils.clamp(-l.x * 0.05, -0.25, 0.25) * Math.min(2, dano / 15); B.impX += THREE.MathUtils.clamp(l.z * 0.01, -0.1, 0.1); }
    if (B.hp <= 0) { B.hp = 0; B.afundando = 0.001; B.ladoAfunda = Math.sign(B.impZ || 1); Rio.manchar(0.05); return true; }
    return false;
  }

  const tmp = new V3();
  function atualizar(dt, t, ameaca) {
    for (const B of lista) {
      if (B.afundou) {
        if (B.renascer && B.ia) { B.tRenasce -= dt; if (B.tRenasce <= 0) { const z = ameaca && ameaca.p.z < (Rio.Z0 + Rio.Z1) / 2 ? Rio.Z0 - 80 : Rio.Z1 + 120; B.sentido = z > (Rio.Z0 + Rio.Z1) / 2 ? -1 : 1; colocar(B, z); } }
        continue;
      }
      if (B.afundando) {
        B.afundando += dt;
        const k = Math.min(1, B.afundando / 14);
        B.vel *= 0.97;
        B.inclZ += ((B.ladoAfunda * 0.45) * k - B.inclZ) * dt;
        B.inclX += (-0.25 * k * k - B.inclX) * dt * 0.5;
        B.p.y = -k * k * (B.alt + 2);
        if (k >= 1) { B.afundou = true; B.grupo.visible = false; B.tRenasce = 50 + Math.random() * 40; B.aoAfundar && B.aoAfundar(B); }
      } else if (B.ia) {
        // segue o rio na sua faixa; com susto acelera e ziguezagueia
        B.susto = Math.max(0, B.susto - dt);
        const zA = B.p.z + B.sentido * 25 * (B.sentido < 0 ? 1 : 1);
        const faixa = B.faixa + (B.susto ? Math.sin(t * 0.8 + B.id) * 0.25 : 0);
        tmp.set(Rio.cx(zA) + faixa * Rio.largura(zA) * 0.5, 0, zA).sub(B.p);
        let dy = Math.atan2(tmp.x, tmp.z) - B.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        B.yaw += THREE.MathUtils.clamp(dy, -0.25 * dt, 0.25 * dt);
        const alvoV = B.D.vel * (B.susto ? 1.6 : 1);
        B.vel += (alvoV - B.vel) * Math.min(1, dt * 0.4);
        // fim do trecho: dá meia-volta
        if ((B.sentido < 0 && B.p.z < Rio.Z1 + 60) || (B.sentido > 0 && B.p.z > Rio.Z0 - 60)) { B.sentido *= -1; }
      }
      if (!B.afundando || B.afundando < 6) { B.p.x += Math.sin(B.yaw) * B.vel * dt; B.p.z += Math.cos(B.yaw) * B.vel * dt; }
      // não sobe no barranco
      if (!Rio.dentro(B.p.x, B.p.z, B.larg)) { const c = Rio.cx(B.p.z), w = Rio.largura(B.p.z) / 2 - B.larg; B.p.x = c + Math.sign(B.p.x - c) * w; B.vel *= 0.98; }
      // balanço: ondas + trancos (mola amortecida)
      B.impX *= Math.exp(-dt * 1.6); B.impZ *= Math.exp(-dt * 1.2);
      const bal = 1.6 / Math.sqrt(B.comp);
      const rx = Math.sin(t * 0.9 + B.fase) * 0.012 * bal + B.impX * Math.cos(t * 3.1), rz = Math.sin(t * 0.7 + B.fase * 2) * 0.02 * bal + B.impZ * Math.cos(t * 2.4);
      const baixo = B.afundando ? 0 : Math.sin(t * 1.3 + B.fase) * 0.05;
      B.grupo.position.set(B.p.x, B.p.y + baixo, B.p.z);
      B.grupo.rotation.order = "YXZ";
      B.grupo.rotation.set(B.inclX + rx - (B.vel > 6 ? 0.04 : 0), B.yaw, B.inclZ + rz);
      for (const g of B.tripulacao) g.atualizarBarco && g.atualizarBarco(dt, t, B);
    }
  }
  /* o tubarão bate/morde: procura o barco cujo casco (caixa) contém o ponto */
  function noCasco(ponto, folga = 0) {
    for (const B of lista) {
      if (B.afundou || B.afundando > 8) continue;
      const l = B.grupo.worldToLocal(tmp.copy(ponto));
      if (Math.abs(l.x) < B.larg / 2 + folga && Math.abs(l.z) < B.comp / 2 + folga && l.y < B.alt * 0.6 + folga && l.y > -B.calado - 2.2 - folga) return B;
    }
    return null;
  }
  function vivos() { return lista.filter(B => !B.afundou && !B.afundando); }
  function iniciar(_cena) { cena = _cena; }
  function limpar() { for (const B of lista) cena.remove(B.grupo); lista.length = 0; }
  return { TIPOS, iniciar, carregar, criar, colocar, atualizar, danificar, noCasco, conves, vivos, lista, limpar };
})();

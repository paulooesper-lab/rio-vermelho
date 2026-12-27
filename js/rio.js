/* Rio Vermelho — o trecho de rio: leito, margens, água (por cima e por baixo), floresta e comunidades.
   O rio corre ao longo de −Z. Centro do canal em cx(z), largura em largura(z). Água no nível y = 0. */
const Rio = (() => {
  const Z0 = 260, Z1 = -3400;               // início e fim do trecho
  const cx = z => 130 * Math.sin(z / 420) + 55 * Math.sin(z / 170 + 1.3);
  const largura = z => 150 + 45 * Math.sin(z / 310 + 0.4) + 20 * Math.sin(z / 97);
  const dcx = z => (cx(z - 1) - cx(z + 1)) / 2; // derivada (para a direção do rio)
  // ruído barato
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  function ruido(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, z) => ruido(x, z) * 0.55 + ruido(x * 2.1, z * 2.1) * 0.28 + ruido(x * 4.3, z * 4.3) * 0.17;
  /* altura do terreno: fundo do rio no meio, barranco nas margens, terra firme com ondulação */
  function altura(x, z) {
    const d = Math.abs(x - cx(z)) / (largura(z) / 2);
    const prof = 13 + 5 * Math.sin(z / 230);
    if (d < 1) return -prof * (1 - d * d) * (0.85 + 0.15 * fbm(x / 40, z / 40)) - 0.8 + d * 0.6;
    const t = Math.min(1, (d - 1) * 3.2);
    const barranco = -0.2 + t * t * (3 - 2 * t) * 3.2;
    return barranco + (d > 1.2 ? (fbm(x / 70, z / 70) - 0.4) * 6 * Math.min(1, (d - 1.2) * 2) : 0);
  }
  const dentro = (x, z, folga = 0) => z < Z0 && z > Z1 && Math.abs(x - cx(z)) < largura(z) / 2 - folga;
  const fundo = (x, z) => altura(x, z);

  let cena, agua, aguaMat, sol, hemi, particulas, ceuTex = null, texs = {};
  const carregador = new THREE.TextureLoader();
  function tex(nome, rep = 1, srgb = true) {
    const t = carregador.load("texturas/" + nome);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------- terreno: faixa que acompanha o rio ---------- */
  function montarTerreno() {
    const passoZ = 5, nZ = Math.ceil((Z0 - Z1) / passoZ) + 1;
    const vs = []; // deslocamentos laterais (denso perto da água)
    for (let v = -620; v <= 620; v += (Math.abs(v) < 160 ? 5 : Math.abs(v) < 300 ? 10 : 25)) vs.push(v);
    const nV = vs.length;
    const pos = new Float32Array(nZ * nV * 3), uv = new Float32Array(nZ * nV * 2), cor = new Float32Array(nZ * nV * 3);
    const cLama = new THREE.Color("#6b5a42"), cGrama = new THREE.Color("#4f6a2c"), cAreia = new THREE.Color("#b49a6c"), cFundo = new THREE.Color("#5e5038"), c = new THREE.Color();
    for (let i = 0; i < nZ; i++) {
      const z = Z0 - i * passoZ, c0 = cx(z);
      for (let j = 0; j < nV; j++) {
        const x = c0 + vs[j], y = altura(x, z), k = i * nV + j;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
        if (y < -1.5) c.copy(cFundo).lerp(cLama, Math.max(0, 1 + y / 14) * 0.6);
        else if (y < 0.6) c.copy(cLama).lerp(cAreia, hash(x * 0.3, z * 0.3) * 0.5);
        else c.copy(cLama).lerp(cGrama, Math.min(1, (y - 0.6) / 1.5));
        cor[k * 3] = c.r; cor[k * 3 + 1] = c.g; cor[k * 3 + 2] = c.b;
      }
    }
    const idx = [];
    for (let i = 0; i < nZ - 1; i++) for (let j = 0; j < nV - 1; j++) {
      const a = i * nV + j, b = a + 1, c2 = a + nV, d = c2 + 1;
      idx.push(a, b, c2, b, d, c2); // normais para cima
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(cor, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ map: tex("lama.jpg"), vertexColors: true, roughness: 0.95, metalness: 0 });
    // mistura grama por cima (shader): textura de grama acima de y=1
    const tg = tex("grama.jpg");
    m.onBeforeCompile = sh => {
      sh.uniforms.tGrama = { value: tg };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMundo;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvMundo = (modelMatrix * vec4(transformed,1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tGrama; varying vec3 vMundo;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec4 g = texture2D(tGrama, vMundo.xz / 5.0);
          float kg = smoothstep(0.7, 1.8, vMundo.y);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, g.rgb * vColor * 1.25, kg);`);
    };
    const malha = new THREE.Mesh(geo, m); malha.receiveShadow = true;
    cena.add(malha);
    return malha;
  }

  /* ---------- água: superfície com ondas no shader; vista de baixo mais clara ---------- */
  function montarAgua() {
    const passoZ = 8, nZ = Math.ceil((Z0 - Z1) / passoZ) + 1, vs = [];
    for (let v = -150; v <= 150; v += 6) vs.push(v);
    const nV = vs.length, pos = new Float32Array(nZ * nV * 3), idx = [];
    for (let i = 0; i < nZ; i++) { const z = Z0 - i * passoZ, c0 = cx(z), w = largura(z) / 2 + 22; for (let j = 0; j < nV; j++) { const k = i * nV + j; pos[k * 3] = c0 + vs[j] * (w / 150); pos[k * 3 + 1] = 0; pos[k * 3 + 2] = z; } }
    for (let i = 0; i < nZ - 1; i++) for (let j = 0; j < nV - 1; j++) { const a = i * nV + j, b = a + 1, c2 = a + nV, d = c2 + 1; idx.push(a, c2, b, b, c2, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const nrm = tex("agua_normal.jpg", 1, false);
    aguaMat = new THREE.ShaderMaterial({
      uniforms: { tempo: { value: 0 }, tNormal: { value: nrm }, corRaso: { value: new THREE.Color("#8d6a3c") }, corFundo: { value: new THREE.Color("#4a3418") },
        corCeu: { value: new THREE.Color("#b9c6cf") }, dirSol: { value: new THREE.Vector3(0.6, 0.4, 0.5).normalize() }, corSol: { value: new THREE.Color("#ffd9a0") },
        sangue: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, ondas: { value: [] }, nOndas: { value: 0 } },
      vertexShader: `
        uniform float tempo; varying vec3 vP; varying float vY;
        #include <fog_pars_vertex>
        void main(){ vec3 p = position;
          p.y += sin(p.x*0.12+tempo*1.1)*0.06 + sin(p.z*0.09-tempo*0.8)*0.07;
          vP = (modelMatrix*vec4(p,1.0)).xyz; vY = p.y;
          vec4 mvPosition = viewMatrix*vec4(vP,1.0); gl_Position = projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float tempo, sangue; uniform sampler2D tNormal; uniform vec3 corRaso, corFundo, corCeu, dirSol, corSol;
        varying vec3 vP;
        #include <fog_pars_fragment>
        void main(){
          vec2 uv = vP.xz;
          vec3 n1 = texture2D(tNormal, uv/18.0 + vec2(tempo*0.012, tempo*0.02)).xyz*2.0-1.0;
          vec3 n2 = texture2D(tNormal, uv/7.0 - vec2(tempo*0.02, -tempo*0.01)).xyz*2.0-1.0;
          vec3 n = normalize(vec3(n1.x+n2.x, 6.0, n1.y+n2.y));
          vec3 v = normalize(cameraPosition - vP);
          bool deBaixo = cameraPosition.y < 0.0;
          if (deBaixo) n = -n;
          float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
          vec3 base = mix(corFundo, corRaso, 0.35 + 0.25*n1.x);
          base = mix(base, vec3(0.42,0.03,0.02), sangue);
          vec3 cor;
          if (!deBaixo) {
            vec3 r = reflect(-v, n);
            float esp = pow(max(dot(r, dirSol), 0.0), 220.0) * 2.2;
            cor = mix(base, corCeu, 0.06 + fres*0.55) + corSol*esp;
          } else {
            // de baixo: a superfície brilha (janela de Snell) e fica turva longe
            float jan = smoothstep(0.35, 0.95, dot(v, vec3(0.0,-1.0,0.0)));
            cor = mix(vec3(0.33,0.31,0.17), vec3(0.85,0.78,0.5), jan*0.85) + n1.x*0.04;
          }
          gl_FragColor = vec4(cor, deBaixo ? 1.0 : 0.86 + fres*0.12);
          #include <fog_fragment>
        }`,
      transparent: true, side: THREE.DoubleSide, fog: true, depthWrite: true,
    });
    agua = new THREE.Mesh(geo, aguaMat); agua.renderOrder = 2; agua.frustumCulled = false;
    cena.add(agua);
  }

  /* ---------- floresta: árvores feitas em código (instanciadas) ---------- */
  function geoArvore(tipo) {
    const partes = [], cores = [];
    const add = (g, cor) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new Float32Array(n * 3), col = new THREE.Color(cor); for (let i = 0; i < n; i++) { const s = 0.85 + Math.random() * 0.3; c[i * 3] = col.r * s; c[i * 3 + 1] = col.g * s; c[i * 3 + 2] = col.b * s; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.deleteAttribute("uv"); partes.push(g); };
    const blob = (r, x, y, z, sy = 0.7, cor = "#3d5e22") => { const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.8 + Math.random() * 0.35; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * sy, p.getZ(i) * f); } g.translate(x, y, z); add(g, cor); };
    if (tipo === 0) { // sumaúma / castanheira: tronco alto, copa em guarda-chuva
      const t = new THREE.CylinderGeometry(0.7, 1.4, 26, 7); t.translate(0, 13, 0); add(t, "#7d725f");
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2 + Math.random() * 0.5, r = 4 + Math.random() * 5; blob(4.5 + Math.random() * 2, Math.cos(a) * r, 24 + Math.random() * 5, Math.sin(a) * r, 0.5, ["#3f6324", "#4a6e2a", "#5a7a30", "#35561f"][k % 4]); }
      blob(6.5, 0, 29, 0, 0.45, "#466a26");
      for (const a of [0, 2.1, 4.2]) { const g = new THREE.BoxGeometry(0.25, 3.5, 2.4); g.translate(0, 1.7, 1.3); g.rotateY(a); add(g, "#7d725f"); } // sapopemas (raízes tabulares)
    } else if (tipo === 1) { // árvore média
      const t = new THREE.CylinderGeometry(0.3, 0.55, 10, 6); t.translate(0, 5, 0); add(t, "#5e5040");
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + Math.random(), r = 2 + Math.random() * 2.5; blob(3 + Math.random() * 1.6, Math.cos(a) * r, 7 + Math.random() * 6, Math.sin(a) * r, 0.75, ["#2f5320", "#3b6226", "#46702b", "#2a4a1b"][k % 4]); }
      blob(4, 0, 13.5, 0, 0.7, "#36591f");
    } else if (tipo === 3) { // mata ciliar: arbustos e cipós baixos que escondem os troncos
      for (let k = 0; k < 5; k++) { const a = Math.random() * 6.28, r = Math.random() * 3; blob(2.2 + Math.random() * 1.8, Math.cos(a) * r, 1.6 + Math.random() * 2.5, Math.sin(a) * r, 0.8, ["#35561d", "#2c4a18", "#41662a", "#4d6f2a"][k % 4]); }
    } else { // palmeira (açaí / buriti)
      const t = new THREE.CylinderGeometry(0.16, 0.24, 14, 6); t.translate(0, 7, 0); add(t, "#6d6352");
      for (let k = 0; k < 9; k++) {
        const g = new THREE.PlaneGeometry(1.1, 5.5, 1, 4); g.translate(0, 2.75, 0);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -y * y * 0.07); }
        g.rotateX(-1.0 - Math.random() * 0.4); g.rotateY(k / 9 * Math.PI * 2); g.translate(0, 14, 0); add(g, "#4b7a2a");
      }
    }
    const geo = new THREE.BufferGeometry();
    for (const nome of ["position", "normal", "color"]) {
      const tot = partes.reduce((s, g) => s + g.attributes[nome].array.length, 0), arr = new Float32Array(tot); let o = 0;
      for (const g of partes) { arr.set(g.attributes[nome].array, o); o += g.attributes[nome].array.length; }
      geo.setAttribute(nome, new THREE.BufferAttribute(arr, 3));
    }
    return geo;
  }
  const poleiros = []; // pontos no alto das árvores (para as aves pousarem)
  function montarFloresta() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    const quantos = [50, 1300, 250, 3200]; // o grosso da floresta agora vem do atlas (montarArvoresAtlas)
    const geos = [0, 1, 2, 3].map(geoArvore);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cor = new THREE.Color();
    for (let tipo = 0; tipo < 4; tipo++) {
      const im = new THREE.InstancedMesh(geos[tipo], mat, quantos[tipo]); let n = 0;
      for (let tent = 0; tent < quantos[tipo] * 6 && n < quantos[tipo]; tent++) {
        const z = Z0 - Math.random() * (Z0 - Z1), lado = Math.random() < 0.5 ? -1 : 1;
        const dist = largura(z) / 2 + (tipo === 3 ? 2 : 8) + Math.pow(Math.random(), tipo === 2 ? 1.6 : tipo === 3 ? 2.2 : 1.3) * (tipo === 3 ? 70 : 260);
        const x = cx(z) + lado * dist, y = altura(x, z);
        if (y < (tipo === 3 ? 0.2 : 0.8)) continue;
        if (comunidades.some(c => Math.hypot(c.x - x, c.z - z) < c.r)) continue;
        const e = (tipo === 0 ? 0.8 : 0.7) + Math.random() * 0.6;
        p.set(x, y - 0.5, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); s.set(e, e * (0.85 + Math.random() * 0.3), e);
        m4.compose(p, q, s); im.setMatrixAt(n, m4);
        cor.setHSL(0.22 + Math.random() * 0.08, 0.35 + Math.random() * 0.2, 0.75 + Math.random() * 0.3); im.setColorAt(n, cor);
        if ((tipo === 0 || tipo === 1) && dist < largura(z) / 2 + 60 && Math.random() < 0.3) poleiros.push(new THREE.Vector3(x, y - 0.5 + (tipo === 0 ? 30 : 16.5) * s.y, z));
        n++;
      }
      im.count = n; im.castShadow = tipo === 0 || tipo === 1; im.receiveShadow = tipo === 3; im.frustumCulled = false;
      cena.add(im);
    }
    // muralha distante de floresta (textura) para fechar o horizonte
    const tf = tex("floresta.jpg"); tf.repeat.set(60, 1);
    for (const lado of [-1, 1]) {
      const pts = []; for (let z = Z0 + 300; z >= Z1 - 300; z -= 40) pts.push(new THREE.Vector3(cx(z) + lado * 560, 0, z));
      const geo = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
      pts.forEach((pt, i) => { pos.push(pt.x, -2, pt.z, pt.x, 38, pt.z); uv.push(i / 2, 0, i / 2, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      const mm = new THREE.MeshBasicMaterial({ map: tf, side: THREE.DoubleSide, color: "#a8b89a", fog: true });
      cena.add(new THREE.Mesh(geo, mm));
    }
  }

  /* ---------- árvores do atlas (recortes da folha do Nano Banana): dois planos cruzados por árvore ---------- */
  async function montarArvoresAtlas() {
    let cel;
    try { cel = await (await fetch("texturas/arvores_amazonia.json")).json(); } catch (e) { return; }
    const tex = carregador.load("texturas/arvores_amazonia.png"); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // alturas típicas de cada recorte (m): sumaúma, açaí, buriti, palmeira alta, copa densa, castanheira
    const ALT = [38, 15, 22, 24, 14, 44], PESO = [0.08, 0.22, 0.14, 0.1, 0.34, 0.12];
    const geo = new THREE.BufferGeometry();
    const P = [], UV = [], N = [], I = [];
    for (const r of [0, Math.PI / 2]) { // dois planos em cruz, base em y=0, altura 1, largura 1
      const c = Math.cos(r) * 0.5, s = Math.sin(r) * 0.5, b = P.length / 3;
      P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); UV.push(0, 0, 1, 0, 1, 1, 0, 1); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I);
    const n = 5200, aCel = new Float32Array(n * 3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aCel;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2(mix(aCel.x, aCel.y, uv.x), uv.y * aCel.z);\n#endif");
    };
    const im = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cor = new THREE.Color();
    let k = 0;
    for (let t = 0; t < n * 5 && k < n; t++) {
      const z = Z0 + 200 - Math.random() * (Z0 - Z1 + 400), lado = Math.random() < 0.5 ? -1 : 1;
      const dist = largura(z) / 2 + 6 + Math.pow(Math.random(), 1.25) * 330, x = cx(z) + lado * dist, y = altura(x, z);
      if (y < 0.6 || comunidades.some(c => Math.hypot(c.x - x, c.z - z) < c.r)) continue;
      let r = Math.random(), tipo = 0; while (tipo < 5 && r > PESO[tipo]) { r -= PESO[tipo]; tipo++; }
      const C = cel[tipo], h = ALT[tipo] * (0.75 + Math.random() * 0.5);
      p.set(x, y - 0.4, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI); s.set(h * C.aspecto, h, h * C.aspecto);
      m4.compose(p, q, s); im.setMatrixAt(k, m4);
      aCel[k * 3] = C.u0; aCel[k * 3 + 1] = C.u1; aCel[k * 3 + 2] = C.v1;
      const lz = 1.35 + Math.random() * 0.35; cor.setRGB(lz, lz * 1.02, lz * 0.95); im.setColorAt(k, cor); // os planos recebem pouca luz: compensa
      if ((tipo === 0 || tipo === 4 || tipo === 5) && dist < largura(z) / 2 + 50 && Math.random() < 0.25) poleiros.push(new THREE.Vector3(x, y - 0.4 + h * (tipo === 4 ? 0.95 : 0.9), z));
      k++;
    }
    geo.setAttribute("aCel", new THREE.InstancedBufferAttribute(aCel, 3));
    im.count = k; im.frustumCulled = false; im.castShadow = false;
    cena.add(im);
  }

  /* ---------- comunidades ribeirinhas: palafitas, flutuante, igreja ---------- */
  const comunidades = [
    { nome: "Comunidade São Raimundo", z: -420, lado: 1, r: 70 },
    { nome: "Vila do Tucunaré", z: -1500, lado: -1, r: 80 },
    { nome: "Porto do Carlos", z: -2550, lado: 1, r: 90 },
  ];
  function casaPalafita(cor) {
    const g = new THREE.Group(), mad = new THREE.MeshStandardMaterial({ map: texs.madeira, color: cor, roughness: 0.9 });
    const corpo = new THREE.Mesh(new THREE.BoxGeometry(7, 3.2, 6), mad); corpo.position.y = 3.6; corpo.castShadow = true; g.add(corpo);
    const tel = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.2, 4), new THREE.MeshStandardMaterial({ color: "#8a8e8f", roughness: 0.6, metalness: 0.4 }));
    tel.rotation.y = Math.PI / 4; tel.scale.set(1.25, 1, 1.05); tel.position.y = 6.3; tel.castShadow = true; g.add(tel);
    const est = new THREE.MeshStandardMaterial({ color: "#4a3d2c", roughness: 1 });
    for (const x of [-3.2, 0, 3.2]) for (const z of [-2.7, 2.7]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 5), est); e.position.set(x, 0.5, z); g.add(e); }
    const piso = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 8), mad); piso.position.y = 2; g.add(piso);
    for (const x of [-1.5, 1.5]) { const j = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.1), new THREE.MeshBasicMaterial({ color: "#1b140c" })); j.position.set(x, 3.8, 3.02); g.add(j); }
    return g;
  }
  const casas = [];
  /* modelos do Tripo: palafita (troca as casas desenhadas) e posto flutuante (um por comunidade, na água) */
  async function montarCasasTripo() {
    const G = window.GIRO_CASAS || {};
    const prep = async (arq, larg) => {
      const r = await GLB.ler(`modelos/${arq}.glb`);
      const piv = new THREE.Group(), g = G[arq] || [0, 0, 0]; r.cena.rotation.set(g[0], g[1], g[2]); piv.add(r.cena); piv.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(piv), c = bb.getCenter(new THREE.Vector3()), t = bb.getSize(new THREE.Vector3());
      const k = larg / Math.max(t.x, t.z); r.cena.position.set(-c.x, -bb.min.y, -c.z); const raiz = new THREE.Group(); piv.scale.setScalar(k); raiz.add(piv);
      raiz.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return { raiz, alt: t.y * k };
    };
    try {
      const pal = await prep("casa_palafita", 9);
      for (const c of casas) { const m = pal.raiz.clone(true); m.position.set(c.position.x, altura(c.position.x, c.position.z) - 0.3, c.position.z); m.rotation.y = c.rotation.y; m.scale.setScalar(0.85 + Math.random() * 0.3); cena.add(m); c.visible = false; }
    } catch (e) { console.warn("palafita", e.message); }
    try {
      const pf = await prep("posto_flutuante", 16);
      for (const C of comunidades) {
        const z = C.z + 30, w = largura(z) / 2, x = cx(z) + C.lado * (w - 14);
        const m = pf.raiz.clone(true); m.position.set(x, -pf.alt * 0.12, z); m.rotation.y = C.lado > 0 ? -Math.PI / 2 : Math.PI / 2; cena.add(m); // porta virada para o canal
        flutuantes.push(m);
      }
    } catch (e) { console.warn("flutuante", e.message); }
    try {
      // igreja do Tripo no lugar da igrejinha feita em código (mesma posição; a frente olha para o rio)
      const ig = await prep("igreja", 12);
      for (const v of igrejas) {
        const m = ig.raiz.clone(true); m.position.copy(v.position); m.position.y = altura(v.position.x, v.position.z) - 0.2;
        m.rotation.y = v.rotation.y; cena.add(m); v.visible = false;
      }
    } catch (e) { console.warn("igreja", e.message); }
  }
  const flutuantes = [], igrejas = [];
  function montarComunidades() {
    texs.madeira = tex("madeira_velha.jpg");
    const cores = ["#d9c27a", "#7fb0c8", "#e0e0d6", "#c98a6a", "#9fc49a", "#e8b0c0"];
    for (const C of comunidades) {
      const z0 = C.z, w = largura(z0) / 2;
      C.x = cx(z0) + C.lado * (w + 30);
      for (let k = 0; k < 9; k++) {
        const z = z0 + (k - 4) * 15 + (Math.random() - 0.5) * 5, x = cx(z) + C.lado * (w + 4 + Math.random() * 30);
        const casa = casaPalafita(cores[k % cores.length]); casa.position.set(x, Math.max(altura(x, z), -0.5), z);
        casa.rotation.y = (C.lado > 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.random() - 0.5) * 0.3; cena.add(casa);
        casas.push(casa);
      }
      // trapiche (píer) até a água
      const pz = z0, px = cx(pz) + C.lado * (w - 6);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(24, 0.3, 2.5), new THREE.MeshStandardMaterial({ map: texs.madeira, roughness: 0.9 }));
      pier.position.set(px + C.lado * 10, 1.2, pz); cena.add(pier);
      // igrejinha
      const ig = new THREE.Group(); const parede = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 10), new THREE.MeshStandardMaterial({ color: "#f2efe6", roughness: 0.9 })); parede.position.y = 3; parede.castShadow = true; ig.add(parede);
      const torre = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 2.2), parede.material); torre.position.set(0, 5, 5.5); ig.add(torre);
      const cruz = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 0.2), new THREE.MeshStandardMaterial({ color: "#333" })); cruz.position.set(0, 10.8, 5.5); ig.add(cruz);
      const tel = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2, 4), new THREE.MeshStandardMaterial({ color: "#b24a32" })); tel.rotation.y = Math.PI / 4; tel.scale.set(1, 1, 1.7); tel.position.y = 7; ig.add(tel);
      const ix = cx(z0 - 10) + C.lado * (w + 48); ig.position.set(ix, altura(ix, z0 - 10), z0 - 10); ig.rotation.y = C.lado > 0 ? -Math.PI / 2 : Math.PI / 2; cena.add(ig);
      igrejas.push(ig);
    }
  }

  /* ---------- partículas em suspensão (debaixo d'água) ---------- */
  function montarParticulas() {
    const n = 1800, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = -Math.random() * 14; pos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    particulas = new THREE.Points(g, new THREE.PointsMaterial({ color: "#b8a070", size: 0.08, transparent: true, opacity: 0.55, depthWrite: false }));
    particulas.visible = false; cena.add(particulas);
  }

  function iniciar(_cena, renderer) {
    cena = _cena;
    const info = CEUS_INFO.tarde;
    const ceu = carregador.load("texturas/ceu_tarde.jpg", t => {
      t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
      cena.background = t; ceuTex = t;
      const pm = new THREE.PMREMGenerator(renderer); cena.environment = pm.fromEquirectangular(t).texture;
    });
    hemi = new THREE.HemisphereLight("#cfe0ea", "#5a4a30", 0.7); cena.add(hemi);
    sol = new THREE.DirectionalLight(new THREE.Color().fromArray(info.corSol), 2.2);
    sol.position.set(...info.sol.map(v => v * 200)); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); const sc = sol.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 500; sol.shadow.bias = -0.0005;
    cena.add(sol); cena.add(sol.target);
    cena.fog = new THREE.Fog("#b7c0bd", 250, 1400);
    montarComunidades(); montarTerreno(); montarAgua(); montarFloresta(); montarParticulas();
    aguaMat.uniforms.dirSol.value.fromArray(info.sol).normalize();
    aguaMat.uniforms.corCeu.value.set(info.horizonte);
    return Promise.all([montarArvoresAtlas(), montarCasasTripo()]);
  }
  const fogCima = new THREE.Color("#b7c0bd"), fogBaixo = new THREE.Color("#4d4a2a");
  let sangue = 0;
  function atualizar(dt, t, cam, foco) {
    aguaMat.uniforms.tempo.value = t;
    for (const [i, f] of flutuantes.entries()) { f.rotation.z = Math.sin(t * 0.8 + i) * 0.012; f.rotation.x = Math.sin(t * 0.6 + i * 2) * 0.01; }
    sangue = Math.max(0, sangue - dt * 0.05); aguaMat.uniforms.sangue.value = Math.min(0.55, sangue);
    const baixo = cam.position.y < 0;
    cena.fog.color.copy(baixo ? fogBaixo : fogCima);
    cena.fog.near = baixo ? 1 : 250; cena.fog.far = baixo ? 38 + Math.max(0, 4 + cam.position.y) * 2 : 1400;
    if (ceuTex) cena.background = baixo ? fogBaixo : ceuTex;
    particulas.visible = baixo; if (baixo) particulas.position.set(Math.round(cam.position.x / 20) * 20, 0, Math.round(cam.position.z / 20) * 20);
    // sombra acompanha o foco
    if (foco) { sol.target.position.copy(foco); sol.position.copy(foco).add(new THREE.Vector3().fromArray(CEUS_INFO.tarde.sol).multiplyScalar(200)); }
  }
  function manchar(q = 0.25) { sangue = Math.min(1.2, sangue + q); }
  // direção do rio (rio abaixo = −Z) num ponto
  const direcao = z => new THREE.Vector3(dcx(z), 0, -1).normalize();
  return { iniciar, atualizar, altura, fundo, dentro, cx, largura, direcao, comunidades, poleiros, Z0, Z1, manchar, get agua() { return agua; } };
})();

/* Rio Vermelho — partículas: respingo, bolhas, nuvem de sangue, fumaça, explosão, destroços boiando */
const Efeitos = (() => {
  const V3 = THREE.Vector3;
  let cena;
  function texCirculo(interno, externo, suave = 0.5) {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, interno); gr.addColorStop(suave, interno); gr.addColorStop(1, externo);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const MAX = 1400;
  let pontos, pos, cor, tam, alfa, dados;
  const TIPOS = {
    respingo: { cor: [0.85, 0.82, 0.72], g: -14, vida: 1.1, tam: 0.5, cresce: 1.2 },
    bolha:    { cor: [0.75, 0.8, 0.7], g: 2.2, vida: 2.2, tam: 0.05, cresce: 0.05 },
    sangue:   { cor: [0.32, 0.03, 0.02], g: 0.05, vida: 6, tam: 0.6, cresce: 0.9 },
    fumaca:   { cor: [0.25, 0.23, 0.22], g: 1.6, vida: 4, tam: 1.4, cresce: 2.2 },
    fogo:     { cor: [1.0, 0.55, 0.15], g: 3, vida: 0.7, tam: 1.6, cresce: 2 },
    espuma:   { cor: [0.82, 0.8, 0.72], g: 0, vida: 2.2, tam: 0.35, cresce: 0.6 },
    choque:   { cor: [0.6, 0.85, 1.0], g: 0, vida: 0.35, tam: 0.5, cresce: 0.6 },
  };
  function iniciar(_cena) {
    cena = _cena;
    pos = new Float32Array(MAX * 3); cor = new Float32Array(MAX * 3); tam = new Float32Array(MAX); alfa = new Float32Array(MAX); dados = [];
    for (let i = 0; i < MAX; i++) { dados.push({ vivo: false, v: new V3(), t: 0, vida: 1, tipo: null }); pos[i * 3 + 1] = -9999; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("cor", new THREE.BufferAttribute(cor, 3));
    g.setAttribute("tam", new THREE.BufferAttribute(tam, 1)); g.setAttribute("alfa", new THREE.BufferAttribute(alfa, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { mapa: { value: texCirculo("rgba(255,255,255,1)", "rgba(255,255,255,0)", 0.25) }, escala: { value: 600 } },
      vertexShader: `attribute vec3 cor; attribute float tam, alfa; varying vec3 vC; varying float vA;
        uniform float escala; void main(){ vC = cor; vA = alfa; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = tam*escala/max(0.5,-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D mapa; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(mapa, gl_PointCoord); gl_FragColor = vec4(vC, t.a*vA); if (gl_FragColor.a < 0.01) discard; }`,
      transparent: true, depthWrite: false,
    });
    pontos = new THREE.Points(g, m); pontos.frustumCulled = false; pontos.renderOrder = 5; cena.add(pontos);
  }
  let prox = 0;
  function soltar(tipo, p, n = 10, forca = 4, espalha = 0.6) {
    const T = TIPOS[tipo];
    for (let k = 0; k < n; k++) {
      const i = prox; prox = (prox + 1) % MAX; const d = dados[i];
      d.vivo = true; d.t = 0; d.vida = T.vida * (0.7 + Math.random() * 0.6); d.tipo = T;
      pos[i * 3] = p.x + (Math.random() - 0.5) * espalha; pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * espalha * 0.5; pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * espalha;
      d.v.set((Math.random() - 0.5) * forca, tipo === "respingo" ? forca * (0.6 + Math.random()) : (Math.random() - 0.3) * forca * 0.3, (Math.random() - 0.5) * forca);
      cor[i * 3] = T.cor[0]; cor[i * 3 + 1] = T.cor[1]; cor[i * 3 + 2] = T.cor[2];
      tam[i] = T.tam * (0.7 + Math.random() * 0.6);
    }
  }
  function atualizar(dt, camBaixo) {
    for (let i = 0; i < MAX; i++) {
      const d = dados[i]; if (!d.vivo) continue;
      d.t += dt; const T = d.tipo;
      if (d.t > d.vida) { d.vivo = false; alfa[i] = 0; pos[i * 3 + 1] = -9999; continue; }
      d.v.y += T.g * dt; d.v.multiplyScalar(Math.exp(-dt * (T === TIPOS.respingo ? 0.3 : 1.5)));
      pos[i * 3] += d.v.x * dt; pos[i * 3 + 1] += d.v.y * dt; pos[i * 3 + 2] += d.v.z * dt;
      // bolhas e respingos param na superfície
      if (T === TIPOS.bolha && pos[i * 3 + 1] > -0.05) { d.vivo = false; alfa[i] = 0; continue; }
      if (T === TIPOS.respingo && pos[i * 3 + 1] < 0 && d.v.y < 0) { d.vivo = false; alfa[i] = 0; continue; }
      if (T === TIPOS.espuma) pos[i * 3 + 1] = 0.05;
      const k = d.t / d.vida;
      alfa[i] = (T === TIPOS.sangue ? 0.4 : T === TIPOS.fumaca ? 0.5 : T === TIPOS.espuma ? 0.35 : 0.85) * (1 - k) * Math.min(1, d.t * 8);
      tam[i] += T.cresce * dt;
    }
    for (const n of ["position", "alfa", "tam", "cor"]) pontos.geometry.attributes[n].needsUpdate = true;
  }
  /* destroços boiando (caixas e tábuas) quando um barco afunda */
  const destrocos = [];
  function destrocar(p, n = 8) {
    const mats = [new THREE.MeshStandardMaterial({ color: "#7a5a36", roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#3a6fb0", roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: "#d8d0bc", roughness: 0.8 })];
    for (let k = 0; k < n; k++) {
      const geo = Math.random() < 0.5 ? new THREE.BoxGeometry(0.6 + Math.random(), 0.4, 0.6 + Math.random()) : new THREE.BoxGeometry(2.5 + Math.random() * 2, 0.12, 0.3);
      const m = new THREE.Mesh(geo, mats[k % 3]); m.castShadow = true;
      m.position.set(p.x + (Math.random() - 0.5) * 10, 0.05, p.z + (Math.random() - 0.5) * 14); m.rotation.y = Math.random() * 6;
      cena.add(m); destrocos.push({ m, t: 0, v: new V3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2), fase: Math.random() * 6 });
    }
  }
  function atualizarDestrocos(dt, t) {
    for (let i = destrocos.length - 1; i >= 0; i--) {
      const d = destrocos[i]; d.t += dt; d.v.multiplyScalar(Math.exp(-dt * 0.5));
      d.m.position.addScaledVector(d.v, dt); d.m.position.y = 0.04 + Math.sin(t * 1.4 + d.fase) * 0.05 - Math.max(0, d.t - 50) * 0.05;
      d.m.rotation.x = Math.sin(t + d.fase) * 0.08; d.m.rotation.z = Math.cos(t * 0.8 + d.fase) * 0.08;
      if (d.t > 60) { cena.remove(d.m); d.m.geometry.dispose(); destrocos.splice(i, 1); }
    }
  }
  return { iniciar, soltar, atualizar, destrocar, atualizarDestrocos };
})();

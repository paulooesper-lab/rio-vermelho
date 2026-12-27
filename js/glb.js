/* Leitor mínimo de GLB (glTF binário) para scripts clássicos: malhas, hierarquia de nós e
   material PBR com textura base. Suficiente para os modelos do Tripo e do Poly Haven. */
const GLB = (() => {
  const TIPOS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const cache = {};

  function ler(url) {
    // a versão do jogo (?v= do index.html) vai junto para o navegador não usar um modelo antigo do cache
    const v = (document.querySelector('script[src*="glb.js"]')?.src.match(/\?v=(\w+)/) || [])[1];
    if (!cache[url]) cache[url] = fetch(v && !url.includes("?") ? `${url}?v=${v}` : url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r.arrayBuffer(); }).then(montar);
    return cache[url].then(g => ({ cena: g.cena.clone(true), info: g.info }));
  }
  /* personagem com esqueleto (rig do Tripo, padrão Mixamo): devolve { cena, malha, ossos: {nome: Bone} }.
     Sem cache de cena: cada chamada monta um personagem novo (SkinnedMesh não se clona direito). */
  function lerSkin(url) {
    const v = (document.querySelector('script[src*="glb.js"]')?.src.match(/\?v=(\w+)/) || [])[1];
    return fetch(v ? `${url}?v=${v}` : url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r.arrayBuffer(); }).then(ab => montar(ab, true));
  }
  async function montar(ab, comSkin) {
    const dv = new DataView(ab);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error("não é GLB");
    let off = 12, json = null, bin = null;
    while (off < ab.byteLength) {
      const len = dv.getUint32(off, true), tipo = dv.getUint32(off + 4, true);
      if (tipo === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, off + 8, len)));
      else if (tipo === 0x004E4942) bin = ab.slice(off + 8, off + 8 + len);
      off += 8 + len;
    }
    const acessor = i => {
      const a = json.accessors[i], bv = json.bufferViews[a.bufferView], T = TIPOS[a.componentType], n = COMP[a.type];
      const ini = (bv.byteOffset || 0) + (a.byteOffset || 0), passo = bv.byteStride || 0, tam = T.BYTES_PER_ELEMENT * n;
      if (!passo || passo === tam) return { arr: new T(bin.slice(ini, ini + a.count * tam)), n, norm: !!a.normalized };
      const out = new T(a.count * n), src = new DataView(bin); // dados intercalados
      for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
        const p = ini + k * passo + c * T.BYTES_PER_ELEMENT;
        out[k * n + c] = T === Float32Array ? src.getFloat32(p, true) : T === Uint16Array ? src.getUint16(p, true) : T === Uint32Array ? src.getUint32(p, true) : src.getUint8(p);
      }
      return { arr: out, n, norm: !!a.normalized };
    };
    const texs = {};
    async function textura(i, srgb) {
      const chave = i + (srgb ? "s" : "l"); if (texs[chave]) return texs[chave];
      const t = json.textures[i], img = json.images[t.source], bv = json.bufferViews[img.bufferView];
      const blob = new Blob([bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)], { type: img.mimeType });
      const bmp = await createImageBitmap(blob);
      const tx = new THREE.Texture(bmp); tx.flipY = false; tx.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tx.anisotropy = 4; tx.needsUpdate = true;
      return (texs[chave] = tx);
    }
    const mats = await Promise.all((json.materials || []).map(async m => {
      const pbr = m.pbrMetallicRoughness || {};
      const mat = new THREE.MeshStandardMaterial({
        color: pbr.baseColorFactor ? new THREE.Color().fromArray(pbr.baseColorFactor) : 0xffffff,
        metalness: pbr.metallicFactor ?? 0.1, roughness: pbr.roughnessFactor ?? 0.6, side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (pbr.baseColorTexture) mat.map = await textura(pbr.baseColorTexture.index, true);
      if (m.normalTexture) mat.normalMap = await textura(m.normalTexture.index, false);
      if (pbr.metallicRoughnessTexture) { const t = await textura(pbr.metallicRoughnessTexture.index, false); mat.metalnessMap = mat.roughnessMap = t; }
      if (m.alphaMode === "MASK") mat.alphaTest = m.alphaCutoff ?? 0.5;
      if (m.alphaMode === "BLEND") mat.transparent = true;
      return mat;
    }));
    let tris = 0;
    const comOssos = comSkin && json.skins && json.skins.length;
    const juntas = new Set(comOssos ? json.skins.flatMap(s => s.joints) : []);
    const malhas = (json.meshes || []).map(me => {
      const g = new THREE.Group();
      for (const pr of me.primitives) {
        const geo = new THREE.BufferGeometry();
        const attrs = [["POSITION", "position"], ["NORMAL", "normal"], ["TEXCOORD_0", "uv"], ["COLOR_0", "color"]];
        if (comOssos) attrs.push(["JOINTS_0", "skinIndex"], ["WEIGHTS_0", "skinWeight"]);
        for (const [nome, attr] of attrs) {
          if (pr.attributes[nome] === undefined) continue;
          const a = acessor(pr.attributes[nome]); geo.setAttribute(attr, new THREE.BufferAttribute(a.arr, a.n, a.norm));
        }
        if (pr.indices !== undefined) { const ix = acessor(pr.indices); geo.setIndex(new THREE.BufferAttribute(ix.arr, 1)); tris += ix.arr.length / 3; }
        else tris += geo.attributes.position.count / 3;
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const mat = pr.material !== undefined ? mats[pr.material] : new THREE.MeshStandardMaterial();
        g.add(geo.attributes.skinIndex ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat));
      }
      return g;
    });
    const nos = (json.nodes || []).map((n, i) => {
      const o = juntas.has(i) ? new THREE.Bone() : n.mesh !== undefined ? (comOssos ? malhas[n.mesh] : malhas[n.mesh].clone()) : new THREE.Group();
      if (n.name) o.name = n.name;
      if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
      return o;
    });
    (json.nodes || []).forEach((n, i) => (n.children || []).forEach(c => nos[i].add(nos[c])));
    const cena = new THREE.Group();
    for (const i of json.scenes[json.scene || 0].nodes) cena.add(nos[i]);
    // animações do arquivo: guardadas por NOME do nó, para ligar a qualquer instância do mesmo esqueleto
    const anims = (json.animations || []).map(an => {
      const canais = [];
      for (const ch of an.channels) {
        const no = json.nodes[ch.target.node]; if (!no || !no.name) continue;
        const sm = an.samplers[ch.sampler], t = acessor(sm.input).arr, v = acessor(sm.output);
        const path = { translation: "position", rotation: "quaternion", scale: "scale" }[ch.target.path];
        if (!path) continue;
        canais.push({ no: no.name, path, t: Float32Array.from(t), v: Float32Array.from(v.arr), interp: sm.interpolation || "LINEAR" });
      }
      return { nome: an.name || "anim", canais };
    });
    if (!comOssos) return { cena, info: { tris }, anims };
    // liga cada SkinnedMesh ao esqueleto (matrizes inversas de ligação do arquivo)
    cena.updateMatrixWorld(true);
    let malha = null; const ossos = {};
    json.skins[0].joints.forEach(j => { ossos[nos[j].name] = nos[j]; });
    (json.nodes || []).forEach((n, i) => {
      if (n.mesh === undefined || n.skin === undefined) return;
      const s = json.skins[n.skin], bones = s.joints.map(j => nos[j]), inv = [];
      if (s.inverseBindMatrices !== undefined) { const a = acessor(s.inverseBindMatrices).arr; for (let k = 0; k < bones.length; k++) inv.push(new THREE.Matrix4().fromArray(a, k * 16)); }
      // glTF: o vértice vai só por osso × matriz inversa; a transformação do nó da malha não entra (matriz de ligação = identidade)
      nos[i].traverse(o => { if (o.isSkinnedMesh) { o.bind(new THREE.Skeleton(bones, inv.length ? inv : undefined), new THREE.Matrix4()); o.frustumCulled = false; malha = o; } });
    });
    return { cena, malha, ossos, info: { tris }, anims };
  }
  /* liga uma animação lida (por nome de nó) aos ossos de uma instância → THREE.AnimationClip.
     semPosicao: descarta o deslocamento do quadril (o personagem anda no lugar; quem move é o jogo). */
  function clipe(anim, ossos, { semPosicao = false, nome } = {}) {
    const tracks = [];
    for (const c of anim.canais) {
      const o = ossos[c.no]; if (!o) continue;
      if (c.path === "scale") continue;
      if (c.path === "position" && !/Hips$/.test(c.no)) continue; // só o quadril se desloca (evita ossos esticando)
      let v = c.v;
      if (c.path === "position" && semPosicao) { v = Float32Array.from(v); for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } }
      const T = c.path === "quaternion" ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
      const tr = new T(o.uuid + "." + c.path, c.t, v);
      if (c.interp === "STEP") tr.setInterpolation(THREE.InterpolateDiscrete);
      tracks.push(tr);
    }
    return new THREE.AnimationClip(nome || anim.nome, -1, tracks);
  }
  /* geometria única (posições já no espaço do modelo) para usar em InstancedMesh */
  function geometriaUnica(obj) {
    // junta todas as peças (já transformadas) numa geometria só, para instanciar
    obj.updateMatrixWorld(true); const pecas = [];
    obj.traverse(o => { if (o.isMesh) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(o.matrixWorld); pecas.push({ g, mat: o.material }); } });
    if (pecas.length === 1) return { geo: pecas[0].g, mat: pecas[0].mat };
    const out = new THREE.BufferGeometry();
    for (const nome of ["position", "normal", "uv"]) {
      if (!pecas.every(p => p.g.attributes[nome])) continue;
      const n = pecas[0].g.attributes[nome].itemSize, arr = new Float32Array(pecas.reduce((s, p) => s + p.g.attributes[nome].count * n, 0));
      let off = 0; for (const p of pecas) { const a = p.g.attributes[nome]; for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) arr[off++] = a.array[i * n + c]; }
      out.setAttribute(nome, new THREE.BufferAttribute(arr, n));
    }
    return { geo: out, mat: pecas[0].mat };
  }
  /* só as animações de um GLB (outro arquivo exportado do mesmo rig) */
  function lerAnims(url) {
    const v = (document.querySelector('script[src*="glb.js"]')?.src.match(/\?v=(\w+)/) || [])[1];
    return fetch(v ? `${url}?v=${v}` : url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r.arrayBuffer(); }).then(ab => montar(ab, true)).then(g => g.anims);
  }
  return { ler, lerSkin, lerAnims, clipe, geometriaUnica };
})();

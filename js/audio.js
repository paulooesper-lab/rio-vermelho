/* Rio Vermelho — som: gravações do Commons (água, motor) + efeitos suaves (ruído filtrado, nada de onda quadrada).
   Debaixo d'água tudo passa por um passa-baixa. Volumes baixos de propósito. */
const Som = (() => {
  let ctx, mestre, filtro, ligado = true, buffers = {}, loops = {};
  async function iniciar() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    mestre = ctx.createGain(); mestre.gain.value = 0.55;
    filtro = ctx.createBiquadFilter(); filtro.type = "lowpass"; filtro.frequency.value = 18000;
    filtro.connect(mestre); mestre.connect(ctx.destination);
    for (const n of ["agua", "motor_lento", "motor_cheio"]) {
      try { buffers[n] = await ctx.decodeAudioData(await (await fetch(`audio/${n}.ogg`)).arrayBuffer()); } catch (e) { console.warn("som", n, e.message); }
    }
    loop("agua", 0.25); loop("motor_lento", 0); loop("motor_cheio", 0);
  }
  function loop(n, vol) {
    if (!buffers[n]) return;
    const s = ctx.createBufferSource(); s.buffer = buffers[n]; s.loop = true;
    const g = ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(filtro); s.start();
    loops[n] = { s, g };
  }
  function volume(n, v, taxa = 1) { const L = loops[n]; if (L) L.g.gain.setTargetAtTime(v, ctx.currentTime, 0.3 / taxa); if (L && n.startsWith("motor")) L.s.playbackRate.setTargetAtTime(0.8 + v * 1.2, ctx.currentTime, 0.4); }
  function ruido(dur) { const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  // efeito de ruído com envelope e filtro (respingo, mordida, explosão, choque)
  function efeito(tipo, vol = 1) {
    if (!ctx || !ligado) return;
    const P = { respingo: [0.7, 900, 0.5], mordida: [0.18, 600, 0.6], explosao: [1.6, 260, 0.9], choque: [0.35, 3200, 0.25], dardo: [0.12, 2200, 0.2], batida: [0.4, 180, 0.8], apito: [0, 0, 0] }[tipo];
    if (!P) return;
    const t = ctx.currentTime;
    if (tipo === "apito") { // apito indígena: seno com vibrato, suave
      const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = "sine"; o.frequency.value = 1650; lfo.frequency.value = 7; lg.gain.value = 40; lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07 * vol, t + 0.08); g.gain.setValueAtTime(0.07 * vol, t + 0.9); g.gain.linearRampToValueAtTime(0, t + 1.3);
      o.connect(g); g.connect(filtro); o.start(t); lfo.start(t); o.stop(t + 1.4); lfo.stop(t + 1.4); return;
    }
    const s = ctx.createBufferSource(); s.buffer = ruido(P[0]);
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(P[1] * 2, t); f.frequency.exponentialRampToValueAtTime(P[1] * 0.4, t + P[0]);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(P[2] * vol * 0.5, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + P[0]);
    s.connect(f); f.connect(g); g.connect(filtro); s.start(t);
  }
  function debaixo(sim) { if (filtro) filtro.frequency.setTargetAtTime(sim ? 650 : 18000, ctx.currentTime, 0.15); if (loops.agua) volume("agua", sim ? 0.4 : 0.25); }
  function alternar() { ligado = !ligado; if (mestre) mestre.gain.setTargetAtTime(ligado ? 0.55 : 0, ctx.currentTime, 0.1); return ligado; }
  return { iniciar, volume, efeito, debaixo, alternar };
})();

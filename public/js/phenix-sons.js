/* PHENIX-SONS.JS — sons du Supernova, entièrement synthétisés : nappe chaude, percussions de feu, souffle du vortex */
const PhSon = (() => {
  let c = null, out, rev, nb, amb = null, tm = null; const hz = m => 440 * Math.pow(2, (m - 69) / 12), R = (a, b) => a + Math.random() * (b - a);
  const pret = () => { try { Snd.unlock(); } catch (e) {} c = Snd.ac(); out = Snd.out(); rev = Snd.rv(); nb = Snd.noiseBuf(); return !!(c && out); };
  function env(g, t, a, v, d) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); }
  function n(f, t, d, v = .1, o = {}) { const s = c.createOscillator(), g = c.createGain(); s.type = o.ty || 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d); if (o.det) s.detune.value = o.det; env(g, t, o.a || .006, v, d); let e = s; if (o.lp) { e = c.createBiquadFilter(); e.type = 'lowpass'; e.frequency.setValueAtTime(o.lp, t); if (o.lpTo) e.frequency.exponentialRampToValueAtTime(o.lpTo, t + d); s.connect(e); } e.connect(g); g.connect(o.vers || out); if (o.r && rev) { const w = c.createGain(); w.gain.value = o.r; g.connect(w); w.connect(rev); } s.start(t); s.stop(t + d + .05); }
  function b(t, d, v, o = {}) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; f.type = o.ty || 'bandpass'; f.Q.value = o.q || .8; f.frequency.setValueAtTime(o.f || 800, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); env(g, t, o.a || .005, v, d); s.connect(f); f.connect(g); g.connect(o.vers || out); if (o.r && rev) { const w = c.createGain(); w.gain.value = o.r; g.connect(w); w.connect(rev); } s.start(t, Math.random() * .5); s.stop(t + d + .05); }
  const cl = (m, t, v = .1, d = 1.3) => { n(hz(m), t, d, v, { r: .5 }); n(hz(m) * 2.76, t, d * .35, v * .3, { r: .4 }); n(hz(m) * 5.4, t, d * .14, v * .16); };
  const G = [0, 2, 4, 7, 9]; // pentatonique majeure : tout sonne juste ensemble
  const F = {
    lance() { const t = c.currentTime; b(t, .5, .13, { f: 260, to: 1900, a: .12 }); n(90, t, .35, .16, { to: 190, ty: 'triangle' }); },
    arret(i) { const t = c.currentTime; n(150 - i * 3, t, .13, .15, { to: 62 }); b(t, .05, .08, { ty: 'highpass', f: 2400 }); },
    bonus(k) { const t = c.currentTime, m = 72 + G[k % 5] + 12 * Math.floor(k / 5); cl(m, t, .13, 1.4); cl(m + 7, t + .06, .06, 1); b(t, .35, .10, { f: 700, to: 3200, a: .02 }); n(70, t, .3, .22, { to: 40 }); },
    oeuf() { const t = c.currentTime; [0, 4, 7, 12, 16].forEach((x, i) => cl(76 + x, t + i * .06, .08, 1.6)); n(60, t, .6, .22, { to: 38 }); },
    tension() { const t = c.currentTime; n(110, t, 1.3, .07, { ty: 'sawtooth', to: 330, lp: 400, lpTo: 2400, a: .4, r: .3 }); for (let i = 0; i < 6; i++) n(62, t + i * .2, .13, .10 + i * .015, { to: 45 }); },
    gain(l = 1) { const t = c.currentTime, r = 60 + [0, 2, 5][Math.random() * 3 | 0], k = 4 + l * 3; for (let i = 0; i < k; i++) cl(r + 12 + G[i % 5] + 12 * Math.floor(i / 5), t + i * .075, .07 + l * .012, 1.1); if (l > 1) [0, 4, 7, 11].forEach(x => n(hz(r + x), t, 1.4 + l * .3, .05, { ty: 'sawtooth', lp: 500, lpTo: 2200, a: .05, r: .5 })); if (l > 2) { n(hz(r - 24), t, 1.6, .28, { to: hz(r - 29) }); b(t + .1, 1.8, .06, { ty: 'highpass', f: 3000, to: 9000, a: .5 }); } },
    fusion() { const t = c.currentTime; b(t, 1.7, .22, { f: 120, to: 2600, a: 1.1, r: .4 }); n(42, t, 2.6, .34, { to: 30, a: .05 }); [48, 55, 60, 64, 67, 72].forEach((m, i) => { n(hz(m), t + .9 + i * .05, 2.2, .07, { ty: 'sawtooth', lp: 700, lpTo: 3400, a: .06, r: .6, det: i * 3 }); }); },
    relance(k) { const t = c.currentTime; b(t, .55, .08, { f: 400, to: 1500, a: .15 }); if (k === 1) for (let i = 0; i < 3; i++) n(58, t + i * .19, .15, .2, { to: 40 }); },
    trois() { const t = c.currentTime; [0, 5, 9].forEach((x, i) => n(hz(67 + x), t + i * .07, .4, .07, { ty: 'triangle', r: .3 })); },
    vide() { const t = c.currentTime; n(98, t, .25, .12, { to: 60 }); },
    fissure(k) { const t = c.currentTime; for (let i = 0; i < 2 + k; i++) b(t + i * R(.02, .05), .04, .16, { ty: 'highpass', f: R(1800, 4200) }); n(300 + k * 90, t, .08, .06, { ty: 'square', lp: 1600 }); },
    eclos() { const t = c.currentTime; b(t, .5, .2, { f: 2600, to: 300 }); n(70, t, .45, .3, { to: 34 }); [0, 4, 7, 12].forEach((x, i) => cl(74 + x, t + .04 + i * .04, .08, 1.3)); },
    compte(i) { const t = c.currentTime; cl(72 + G[i % 5] + 12 * Math.min(2, Math.floor(i / 5)), t, .08, .5); },
    vortex(d) { const t = c.currentTime; b(t, d, .26, { f: 180, to: 3400, a: d * .75, q: 1.4, r: .4 }); n(48, t, d, .26, { ty: 'sawtooth', to: 190, lp: 240, lpTo: 1800, a: d * .6 }); for (let i = 0; i < 14; i++) n(300 + i * 60, t + d * (1 - Math.pow(1 - i / 14, 1.7)), .09, .05, { ty: 'triangle', to: 900 + i * 90 }); },
    mult() { const t = c.currentTime; n(1300, t, .04, .08, { ty: 'triangle' }); },
    jackpot(k) { const t = c.currentTime; for (let a = 0; a <= k + 1; a++) [0, 4, 7, 12, 16].forEach((x, i) => n(hz(55 + x + a * 5), t + a * .42 + i * .035, 1.3, .06, { ty: 'sawtooth', lp: 1500 + a * 500, r: .5 })); for (let i = 0; i < 10 + k * 6; i++) cl(79 + G[i % 5] + 12 * (i % 2), t + .15 + i * .085, .06, 1); n(hz(31), t, 1.8, .34, { to: 26 }); },
    pile() { const t = c.currentTime; [67, 71, 74, 79].forEach((m, i) => cl(m, t + i * .07, .1, 1)); }, rate() { const t = c.currentTime; n(hz(55), t, .8, .18, { ty: 'sawtooth', to: hz(41), lp: 700 }); }
  };
  function musique() {
    if (amb || !pret()) return; try { Snd.stopMusic(); } catch (e) {} const t = c.currentTime; amb = c.createGain(); amb.gain.value = 0; amb.connect(Snd.mus()); try { Snd.lvl(); } catch (e) {} amb.gain.setTargetAtTime(1, t, 1.5); amb.o = [];
    const AC = [[36, 55, 60, 64, 71], [33, 52, 57, 60, 67], [41, 53, 57, 60, 64], [43, 55, 59, 62, 69]]; let i = 0;
    const tour = () => { if (!amb) return; const T = c.currentTime + .05, A = AC[i++ % 4]; A.forEach((m, k) => n(hz(m), T, 7.4, k ? .035 : .10, { ty: k ? 'sawtooth' : 'triangle', lp: k ? 420 : 300, lpTo: k ? 1100 : 200, a: 1.8, det: R(-6, 6), vers: amb })); for (let k = 0; k < 8; k++) if (Math.random() < .62) { const m = A[1 + (Math.random() * 4 | 0)] + 12; n(hz(m), T + k * .8 + R(0, .05), 1.6, .035, { r: .5, vers: amb }); } for (let k = 0; k < 4; k++) { n(52, T + k * 1.6, .35, .10, { to: 36, vers: amb }); b(T + k * 1.6 + .8, .10, .018, { ty: 'highpass', f: 6000, vers: amb }); } tm = setTimeout(tour, 6400); };
    tour();
  }
  function silence() { if (!amb) return; const a = amb; amb = null; clearTimeout(tm); a.gain.setTargetAtTime(0, c.currentTime, .3); setTimeout(() => { try { a.disconnect(); } catch (e) {} }, 1800); try { Snd.startMusic(); } catch (e) {} }
  const api = { musique, silence }; Object.keys(F).forEach(k => { api[k] = (...a) => { try { if (!c && !pret()) return; if (c.state === 'suspended') { if (document.hidden) return; c.resume(); } F[k](...a); } catch (e) {} }; }); return api;
})();

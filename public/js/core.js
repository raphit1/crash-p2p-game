'use strict';
const socket = io({ transports: ['websocket', 'polling'] }); // websocket direct : pas de long-polling
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Pseudo du créateur : rouge néon + couronne sur la 1re lettre, visible par TOUT LE MONDE (seul le panneau admin est privé)
const COS_MAP = {};
const nm = n => { if (n && String(n).trim().toLowerCase() === 'dario') return '<span class="daria-name">daria</span> 👀'; const e = esc(n); let r = e, vip = false; if (n && ((S.isAdmin && n === S.myName) || (S.vip && S.vip.has(n)))) { r = `<span class="adm-name">${e}</span>`; vip = true; } const f = vip ? 7 : n ? (COS_MAP[String(n).toLowerCase()] | 0) : 0; return f >= 5 ? `<span class="pn pn-${f}">${r}${f !== 6 ? '<i class="pst"><b></b><b></b><b></b><b></b></i>' : ''}</span>` : r; };
// un téléphone ne garde que 8 à 16 scènes WebGL à la fois et ferme la plus ancienne : pour la rouvrir, il faut une toile neuve à la même place
const toileNeuve = cv => { const n = cv.cloneNode(false); delete n.dataset.perdue; cv.replaceWith(n); return n; };
const show = (id, on = true) => $(id).classList.toggle('hidden', !on);

/* ---------- État ---------- */
const S = { code:null, phase:'waiting', balance:1000, slots:[{},{}], iceState:null, iceBusy:false, iceAnimating:false, iceLanes:0, yetiPos:null, icePick:null, view:'hub', crashRun:false, raf:0, ang:-3, si:0, lastTxt:'', iceCol:0, iceGen:0, icePending:0, iceWait:false, yetiP:Promise.resolve(), crState:null, crGen:0, crPending:0, crWait:false, crP:Promise.resolve(), crStep:0, crMode:'easy', crBuilt:'', crLanes:[], crPos:{x:0,y:0}, crDead:false, crCars:0, crTimer:0, crPick:0, crBet:0, crHist:[], jmPhase:'idle', jmCups:null, jmAt:[0,1,2], jmPick:0,
            arState:null, arMode:'easy', arBuilt:'', arBusy:false, arThrowing:false, arHist:[], rlBets:[], rlBusy:false, rlHist:[], rlLast:null, bjBusy:false, bjHist:[], meBj:null,
            history:[], target:1, shown:1, t0:0, smoke:[], wasConnected:false };

/* ---------- Audio : la console de mixage. Les sons eux-mêmes sont de vrais échantillons, voir sons.js ---------- */
const Snd = (() => {
  let ctx, sfx, musicBus, baisse, verb, noiseBuf, musicOn = true, lancee = false, mVol = 1, sVol = 1, amorce = false;
  const banc = () => typeof Sons === 'undefined' ? null : Sons; // sons.js absent : tout reste muet, sans erreur
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return false; } }
    const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(); // filet de sécurité : jamais de saturation quand plusieurs sons se superposent
    comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .16;
    master.gain.value = .8; master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = sVol; sfx.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? .62 * mVol : 0;
    baisse = ctx.createGain(); musicBus.connect(baisse); baisse.connect(master); // la musique s'efface un instant sous les grands moments
    return true;
  }
  const level = () => { if (ctx) musicBus.gain.setTargetAtTime(musicOn ? .62 * mVol : 0, ctx.currentTime, .25); const b = banc(); if (b) b._musique(lancee && musicOn && mVol > 0); };
  // salle de réverbération et bruit blanc : fabriqués seulement si quelqu'un les demande
  const rv = () => {
    if (!init()) return null; if (verb) return verb;
    const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < len; i++) { const k = i / len; y += ((Math.random() * 2 - 1) - y) * (.75 - .6 * k); d[i] = y * Math.pow(1 - k, 3.2); } }
    verb = ctx.createConvolver(); verb.buffer = ir; const g = ctx.createGain(); g.gain.value = .4; verb.connect(g); g.connect(sfx); return verb;
  };
  const bruit = () => { if (!init()) return null; if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; } return noiseBuf; };
  return {
    unlock() {
      if (!init()) return;
      if (ctx.state !== 'running' && !document.hidden) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
      if (!amorce) { amorce = true; try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (e) {} } // iPhone : un son vide dans le geste débloque tout
      const b = banc(); if (b) b._pret();
    },
    play(name) { const b = banc(); if (b) try { b.ancien(name); } catch (e) {} },
    startMusic() { if (!init()) return; lancee = true; level(); },
    stopMusic() { lancee = false; if (ctx) level(); },
    setVol(k, v) { v = Math.max(0, Math.min(1, +v || 0)); if (k === 'music') { mVol = v; if (ctx) level(); } else { sVol = v; if (ctx) sfx.gain.setTargetAtTime(v, ctx.currentTime, .05); } },
    ac: () => ctx, out: () => sfx, mus: () => musicBus, rv, lvl: () => level(), noiseBuf: bruit,
    toggle() { musicOn = !musicOn; level(); return musicOn; },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }, resume() { if (ctx && ctx.state !== 'running') ctx.resume(); },
    /** baisse la musique pendant d secondes (grands gains, fanfare) */
    baisse(d) { if (!ctx) return; const t = ctx.currentTime, g = baisse.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.3, t, .06); g.setTargetAtTime(1, t + d, .7); }
  };
})();
const sound = name => Snd.play(name);
document.addEventListener('visibilitychange', () => document.hidden ? Snd.suspend() : Snd.resume()); // onglet caché : plus de son ni de calcul audio
const startAudio = () => { Snd.unlock(); Snd.startMusic(); };
const toggleMusic = () => { const i = Snd.toggle() ? '🎵' : '🔇'; document.querySelectorAll('.musicBtn').forEach(b => b.textContent = i); };
let lastShown = 1;


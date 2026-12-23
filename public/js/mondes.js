/* =====================================================================
   MONDES.JS — l'habillage vivant du jeu (aucune règle de jeu ici)
   1. décor illustré de chaque univers + particules (neige, braises…)
   2. passage d'un écran à l'autre : la vignette du jeu devient la scène
   3. pastille qui glisse dans les sélecteurs, solde qui défile, +/- gains
   4. ordinateur : scène à gauche, réglages à droite
   ===================================================================== */
(() => {
  const root = document.documentElement, calme = matchMedia('(prefers-reduced-motion: reduce)');
  const MONDE = { hub: 'salon', crash: 'crash', ice: 'ice', jm: 'jm', cr: 'cr', ar: 'ar', rl: 'rl', bj: 'bj', mn: 'mn', pk: 'pk', dc: 'dc', hl: 'hl', cf: 'cf', sl: 'sl', ph: 'ph' };

  // ---------- 1. DÉCORS ----------
  // petit hasard reproductible : le décor est le même à chaque visite
  const alea = g => () => (g = (g * 16807) % 2147483647) / 2147483647;
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const grad = (id, ...st) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const lueur = (id, c, a = 1) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  const fond = id => `<rect width="1600" height="1000" fill="url(#${id})"/>`;
  const etoiles = (g, n, h, c = '#fff') => { const r = alea(g); return `<g fill="${c}">${rep(n, () => `<circle cx="${(r() * 1600).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(.6 + r() * 1.5).toFixed(1)}" opacity="${(.25 + r() * .7).toFixed(2)}"/>`)}</g>`; };
  // chaîne de reliefs (montagnes, collines) : ligne brisée ou douce
  const relief = (g, y, amp, pas, c, doux) => { const r = alea(g); let d = `M0 1000 L0 ${y}`, px = 0, py = y; for (let x = pas; x <= 1600 + pas; x += pas) { const ny = y - amp + r() * amp * 2; d += doux ? ` C${px + pas / 2} ${py} ${x - pas / 2} ${ny} ${x} ${ny}` : ` L${x} ${ny.toFixed(0)}`; px = x; py = ny; } return `<path d="${d} L1700 1000Z" fill="${c}"/>`; };
  const sapins = (g, y, h, pas, c) => { const r = alea(g); let s = ''; for (let x = -20; x < 1640; x += pas * (.6 + r() * .8)) { const k = h * (.6 + r() * .6), w = k * .23, b = y + r() * 26; s += `M${x.toFixed(0)} ${(b - k).toFixed(0)}l${w.toFixed(0)} ${(k * .42).toFixed(0)}h${(-w * .45).toFixed(0)}l${(w * .8).toFixed(0)} ${(k * .58).toFixed(0)}h${(-w * 2.7).toFixed(0)}l${(w * .8).toFixed(0)} ${(-k * .58).toFixed(0)}h${(-w * .45).toFixed(0)}z`; } return `<path d="${s}" fill="${c}"/><rect y="${y}" width="1600" height="600" fill="${c}"/>`; };
  const nuage = (x, y, k, c, a) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}" opacity="${a}"><ellipse cx="0" cy="0" rx="150" ry="20"/><ellipse cx="-46" cy="-16" rx="62" ry="28"/><ellipse cx="30" cy="-24" rx="76" ry="38"/></g>`;

  const DECOR = {
    // salon : éventails art déco et lampe au-dessus de la table
    salon: () => `<defs>${grad('a', [0, '#1d6b52'], [.6, '#0c3328'], [1, '#061813'])}${lueur('l', '#ffdc94', .5)}<pattern id="p" width="160" height="80" patternUnits="userSpaceOnUse">${rep(3, j => { const [x, y] = [[80, 80], [0, 40], [160, 40]][j]; return rep(5, i => `<circle cx="${x}" cy="${y + (j ? 80 : 40)}" r="${78 - i * 15}" fill="none" stroke="#ecbe5c" stroke-width="1.4"/>`); })}</pattern><linearGradient id="m" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient><mask id="k">${fond('m')}</mask></defs>${fond('a')}${`<rect width="1600" height="1000" fill="url(#p)" mask="url(#k)"/>`}<ellipse cx="800" cy="-40" rx="980" ry="560" fill="url(#l)"/>`,
    crash: () => `<defs>${grad('a', [0, '#150d3d'], [.35, '#4a2272'], [.62, '#c04a72'], [.8, '#ff9a58'], [1, '#ffd08a'])}${lueur('s', '#ffe9b0')}${grad('e', [0, '#7a3568'], [1, '#1c0f3a'])}</defs>${fond('a')}${etoiles(7, 120, 480)}<circle cx="1180" cy="760" r="330" fill="url(#s)" opacity=".8"/><circle cx="1180" cy="770" r="74" fill="#fff0c4"/>${nuage(260, 420, 1.5, '#ffb08a', .32)}${nuage(1330, 330, 1.2, '#ffb08a', .26)}${nuage(1050, 640, 2, '#ffd2a0', .4)}${nuage(180, 690, 2.2, '#ffc08e', .42)}<rect y="820" width="1600" height="180" fill="url(#e)"/>${rep(11, i => `<rect x="${1180 - 90 + (i % 3) * 14 - i * 4}" y="${832 + i * 14}" width="${150 - i * 4}" height="3" rx="1.5" fill="#ffe0a4" opacity="${.75 - i * .055}"/>`)}`,
    ice: () => `<defs>${grad('a', [0, '#041a3a'], [.55, '#0d5a92'], [1, '#8fd8f5'])}${grad('v', [0, '#63ffc8', 0], [.5, '#63ffc8', .55], [1, '#4aa8ff', 0])}<filter id="f"><feGaussianBlur stdDeviation="26"/></filter></defs>${fond('a')}${etoiles(11, 110, 420)}<g filter="url(#f)"><path d="M-60 330 C300 120 520 420 860 210 S1420 260 1700 90 V330 C1420 470 1160 330 880 420 S340 330 -60 540Z" fill="url(#v)"/></g>${relief(21, 610, 130, 110, '#5fb4dc')}${relief(5, 720, 100, 90, '#a9e0f6')}${relief(9, 850, 46, 220, '#e6f8ff', 1)}`,
    jm: () => `<defs>${grad('a', [0, '#4a2113'], [1, '#1c0a06'])}${lueur('b', '#ffcf6a', .9)}${grad('t', [0, '#000', .05], [1, '#000', .7])}</defs>${fond('a')}${rep(20, i => `<rect x="${i * 80}" width="40" height="1000" fill="#c23a2a" opacity=".3"/>`)}${fond('t')}${rep(3, k => { const y = 60 + k * 86; return `<path d="${rep(5, i => `${i ? '' : `M-40 ${y}`} Q${120 + i * 340} ${y + 110} ${300 + i * 340} ${y}`)}" fill="none" stroke="#1a0905" stroke-width="3"/>` + rep(20, i => { const t = (i % 4 + .5) / 4, x = -40 + Math.floor(i / 4) * 340 + t * 340, yy = y + 4 * 55 * t * (1 - t); return `<circle cx="${x}" cy="${yy + 12}" r="34" fill="url(#b)" opacity=".55"/><circle cx="${x}" cy="${yy + 12}" r="8" fill="#ffe9b4"/>`; }); })}`,
    cr: () => `<defs>${grad('a', [0, '#0f3b57'], [.5, '#4f9f8c'], [.78, '#f3d982'], [1, '#f7e7a6'])}${lueur('s', '#fff3bd')}</defs>${fond('a')}<circle cx="420" cy="620" r="300" fill="url(#s)"/><circle cx="420" cy="620" r="56" fill="#fffbe0"/>${nuage(1200, 260, 1.8, '#fff', .3)}${nuage(300, 200, 1.2, '#fff', .22)}${relief(31, 690, 60, 260, '#3f8a5a', 1)}${sapins(8, 745, 80, 60, '#2a6b45')}${relief(12, 800, 34, 320, '#2f7a3c', 1)}<g fill="#f5efd8">${rep(28, i => `<rect x="${i * 60}" y="850" width="9" height="62" rx="4"/>`)}<rect y="864" width="1600" height="8"/><rect y="888" width="1600" height="8"/></g><rect y="908" width="1600" height="92" fill="#1f5a2c"/>`,
    ar: () => `<defs>${grad('a', [0, '#0b2036'], [.6, '#2f7a78'], [1, '#c4e8b0'])}${lueur('s', '#f3ffd9')}</defs>${fond('a')}${etoiles(3, 80, 360)}<circle cx="1120" cy="300" r="260" fill="url(#s)" opacity=".5"/><circle cx="1120" cy="300" r="66" fill="#f7ffe6"/>${sapins(5, 760, 330, 70, '#3f8579')}${sapins(17, 860, 430, 96, '#1d5353')}${sapins(29, 960, 560, 150, '#0a2b30')}`,
    rl: () => `<defs>${lueur('l', '#38b483', .75)}${grad('a', [0, '#0c4a36'], [1, '#02140e'])}</defs>${fond('a')}<ellipse cx="800" cy="100" rx="900" ry="600" fill="url(#l)"/><g transform="translate(800 1010)" opacity=".5">${rep(37, i => { const a = i / 37 * 6.2832, b = (i + 1) / 37 * 6.2832, p = (r, t) => `${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`; return `<path d="M${p(760, a)} A760 760 0 0 1 ${p(760, b)} L${p(600, b)} A600 600 0 0 0 ${p(600, a)}Z" fill="${i === 28 ? '#17a673' : i % 2 ? '#a81f35' : '#0a1512'}" stroke="#e9c36a" stroke-width="3"/>`; })}<circle r="790" fill="none" stroke="#e9c36a" stroke-width="10"/><circle r="590" fill="#0a3a2a" stroke="#e9c36a" stroke-width="6"/></g>`,
    bj: () => `<defs>${lueur('l', '#5b95f0', .8)}${grad('a', [0, '#123a80'], [1, '#050f28'])}<pattern id="p" width="150" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><g font-size="46" font-family="Georgia,serif" fill="#f4e2be" opacity=".13"><text x="14" y="50">♠</text><text x="90" y="50">♥</text><text x="52" y="124">♣</text><text x="128" y="124">♦</text></g></pattern></defs>${fond('a')}<rect width="1600" height="1000" fill="url(#p)"/><ellipse cx="800" cy="60" rx="820" ry="560" fill="url(#l)"/>`,
    mn: () => `<defs>${grad('a', [0, '#39415a'], [1, '#0a0c14'])}${lueur('e', '#4ae2b2', .8)}${lueur('l', '#ffc36a', .7)}</defs>${fond('a')}${relief(44, 560, 190, 130, '#262d40')}<g transform="translate(0 1000) scale(1 -1)">${relief(15, 860, 80, 70, '#1a1f2e')}</g>${relief(23, 830, 80, 80, '#151926')}${[[150, 850, 1.2], [1430, 830, 1.5], [1290, 900, .8], [320, 920, .7]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><circle r="170" cy="-50" fill="url(#e)" opacity=".6"/><path d="M-34 20 L-52 -70 L-30 -110 L-12 -64 L-6 20Z" fill="#2bb58c"/><path d="M-12 20 L-20 -120 L4 -168 L30 -118 L24 20Z" fill="#6ff0c8"/><path d="M4 -168 L30 -118 L24 20 L8 20Z" fill="#38c99c"/><path d="M26 20 L38 -60 L60 -84 L68 -44 L50 20Z" fill="#249a78"/></g>`).join('')}<circle cx="800" cy="70" r="330" fill="url(#l)" opacity=".5"/>`,
    pk: () => `<defs>${grad('a', [0, '#0d0733'], [.6, '#4b1c96'], [.72, '#f04fb0'], [.721, '#120638'], [1, '#090322'])}${grad('s', [0, '#ffe36e'], [1, '#ff4fa8'])}${lueur('g', '#ff62c0', .8)}</defs>${fond('a')}${etoiles(19, 120, 600)}<circle cx="800" cy="640" r="420" fill="url(#g)" opacity=".7"/><clipPath id="c"><rect width="1600" height="720"/></clipPath><g clip-path="url(#c)"><circle cx="800" cy="600" r="210" fill="url(#s)"/>${rep(6, i => `<rect x="560" y="${590 + i * 24}" width="480" height="${4 + i * 2.4}" fill="#8a2ba0"/>`)}</g><g stroke="#ff7ad0" stroke-width="2" opacity=".75">${rep(33, i => `<path d="M${800 + (i - 16) * 34} 720 L${800 + (i - 16) * 260} 1000"/>`)}${rep(9, i => `<path d="M0 ${720 + i * i * 3.6 + 3} H1600"/>`)}</g>`,
    dc: () => `<defs>${lueur('l', '#7ff4f2', .55)}<pattern id="p" width="104" height="180" patternUnits="userSpaceOnUse">${[[0, 0], [52, 90], [-52, 90], [104, 0], [0, 180], [104, 180]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0 0 L52 -30 L104 0 L52 30Z" fill="#1b8f98"/><path d="M0 0 L52 30 V90 L0 60Z" fill="#0c5a64"/><path d="M104 0 L52 30 V90 L104 60Z" fill="#073f48"/></g>`).join('')}</pattern>${grad('t', [0, '#031c23', .15], [1, '#031c23', .85])}</defs><rect width="1600" height="1000" fill="url(#p)"/>${fond('t')}<ellipse cx="800" cy="0" rx="900" ry="560" fill="url(#l)"/>`,
    hl: () => `<defs>${grad('a', [0, '#3a48a8'], [1, '#0b0e30'])}${lueur('l', '#a4b8ff', .6)}</defs>${fond('a')}<ellipse cx="800" cy="0" rx="860" ry="520" fill="url(#l)"/><g transform="translate(800 1240)">${rep(9, i => `<g transform="rotate(${(i - 4) * 15})"><rect x="-130" y="-700" width="260" height="380" rx="26" fill="${i % 2 ? '#2c388a' : '#3543a0'}" stroke="#9eb4ff" stroke-opacity=".5" stroke-width="3"/><text y="-480" text-anchor="middle" font-size="130" font-family="Georgia,serif" fill="#9eb4ff" opacity=".4">${'♠♥♣♦'[i % 4]}</text></g>`)}</g>`,
    cf: () => `<defs>${lueur('l', '#ffce60', .75)}${grad('a', [0, '#5e2f8c'], [1, '#14071f'])}</defs>${fond('a')}<g transform="translate(800 420)">${rep(18, i => `<path d="M0 0 L-70 -1300 L70 -1300Z" fill="#ffce60" opacity=".09" transform="rotate(${i * 20})"/>`)}<circle r="640" fill="url(#l)"/></g>${(() => { const r = alea(77); return rep(70, i => { const x = r() * 1600, b = 1000 - Math.abs(800 - x) * -.12 - r() * 90; return `<ellipse cx="${x.toFixed(0)}" cy="${b.toFixed(0)}" rx="44" ry="15" fill="#e8a92e" stroke="#8a5a10" stroke-width="4"/><ellipse cx="${x.toFixed(0)}" cy="${(b - 5).toFixed(0)}" rx="38" ry="11" fill="#ffd873"/>`; }); })()}`,
    sl: () => `<defs>${grad('a', [0, '#120726'], [.6, '#4a2670'], [1, '#c77a6a'])}${lueur('m', '#ffeec4')}</defs>${fond('a')}${etoiles(13, 150, 560)}<circle cx="1180" cy="270" r="380" fill="url(#m)" opacity=".5"/><circle cx="1180" cy="270" r="118" fill="#fff4d6"/><g fill="#e8d3a4" opacity=".55"><circle cx="1150" cy="240" r="20"/><circle cx="1214" cy="296" r="28"/><circle cx="1196" cy="212" r="10"/></g>${nuage(1120, 350, 1.6, '#2a1444', .7)}${relief(61, 730, 60, 240, '#38205a', 1)}<path d="M240 740V560l22-42 22 42v40h34V500l28-58 28 58v100h34v-60l22-42 22 42v200Z" fill="#251241"/><g fill="#ffc85a"><rect x="338" y="520" width="16" height="26" rx="8"/><rect x="256" y="590" width="12" height="20" rx="6"/><rect x="428" y="576" width="12" height="20" rx="6"/></g>${sapins(41, 880, 190, 80, '#160929')}`,
    // Supernova : nuit indigo, nébuleuses et braises
    ph: () => `<defs>${grad('a', [0, '#0d0724'], [.5, '#2a1040'], [1, '#5a1c2c'])}${lueur('n', '#ff7a3c', .55)}${lueur('v', '#7a3cff', .5)}${lueur('l', '#ffcf7a', .8)}</defs>${fond('a')}<ellipse cx="250" cy="300" rx="620" ry="330" fill="url(#v)"/><ellipse cx="1400" cy="820" rx="760" ry="420" fill="url(#n)"/>${etoiles(23, 260, 1000)}${etoiles(29, 40, 900, '#ffd9a0')}<g fill="none" stroke="#ffcf8a" stroke-opacity=".16" stroke-width="1.5">${rep(6, i => `<ellipse cx="800" cy="500" rx="${520 + i * 130}" ry="${190 + i * 74}" transform="rotate(-14 800 500)"/>`)}</g>${[[120, 640, 30], [1500, 210, 44], [1390, 640, 16], [300, 150, 14]].map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q * 3}" fill="url(#l)" opacity=".35"/><circle cx="${x}" cy="${y}" r="${q}" fill="#b8543a"/><path d="M${x - q} ${y}a${q} ${q} 0 0 0 ${q * 2} 0a${q} ${q * .55} 0 0 1 ${-q * 2} 0" fill="#3a1230" opacity=".8"/>`).join('')}`,
    // Épicé : satin drapé et bougies
    epice: n => { const T = [['#e58aa8', '#7a2a4e', '#2f0c1e'], ['#d8587e', '#6e1638', '#280613'], ['#c42f58', '#5e0c28', '#1e020c'], ['#b01c30', '#4c0614', '#170106'], ['#c22a12', '#4a0606', '#120001']][n - 1]; return `<defs><linearGradient id="d" x2="1">${rep(9, i => `<stop offset="${i / 8}" stop-color="${i % 2 ? T[1] : T[0]}"/>`)}</linearGradient>${grad('o', [0, T[2], .25], [.55, T[2], .5], [1, T[2], .96])}${lueur('b', '#ffb066', .85)}</defs><rect width="1600" height="1000" fill="${T[1]}"/>${rep(8, i => `<path d="M${i * 210 - 60} -20 C${i * 210 + 60} 300 ${i * 210 - 120} 620 ${i * 210 + 20} 1020 H${i * 210 + 250} C${i * 210 + 90} 640 ${i * 210 + 290} 320 ${i * 210 + 160} -20Z" fill="url(#d)" opacity=".62"/>`)}<rect width="1600" height="1000" fill="url(#o)"/>${rep(n + 1, i => { const x = (i % 2 ? 1480 : 120) + (i % 2 ? -1 : 1) * Math.floor(i / 2) * 84, h = 120 + (i * 53) % 90; return `<g transform="translate(${x} 1000)"><circle class="flamme" cy="${-h - 34}" r="190" fill="url(#b)"/><rect x="-22" y="${-h}" width="44" height="${h}" rx="7" fill="#f6dcc8"/><rect x="4" y="${-h}" width="18" height="${h}" fill="#c98f80" opacity=".5"/><path d="M0 ${-h - 66} C24 ${-h - 34} 14 ${-h - 6} 0 ${-h - 6} S-24 ${-h - 34} 0 ${-h - 66}Z" fill="#ffd98a"/><path d="M0 ${-h - 42} C10 ${-h - 24} 7 ${-h - 9} 0 ${-h - 9} S-10 ${-h - 24} 0 ${-h - 42}Z" fill="#fff"/></g>`; })}`; }
  };

  const ciel = document.createElement('div'); ciel.id = 'ciel'; ciel.setAttribute('aria-hidden', 'true');
  ciel.innerHTML = '<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice"></svg><canvas></canvas>';
  document.body.prepend(ciel);
  const svg = ciel.firstChild, cv = ciel.lastChild, cx = cv.getContext('2d');

  // particules : peu nombreuses, dessinées à 30 images/s, arrêtées quand l'onglet est caché
  const PART = {
    salon: { n: 16, c: '#ffe3a6', vy: -.12, r: [.8, 2], a: .5 }, crash: { n: 10, c: '#ffe6c8', vy: -.1, vx: -.5, r: [.8, 1.8], a: .6 },
    ice: { n: 60, c: '#ffffff', vy: .9, vx: .25, r: [1, 3.2], a: .85 }, jm: { n: 16, c: '#ffd98a', vy: -.15, r: [1, 2], a: .5 },
    cr: { n: 14, c: '#fff6c9', vy: -.12, vx: .3, r: [1, 2.2], a: .7 }, ar: { n: 26, c: '#eaff9c', vy: -.12, r: [1.2, 2.4], a: .9, luit: 1 },
    rl: { n: 12, c: '#f2d48a', vy: -.1, r: [.8, 1.8], a: .5 }, bj: { n: 12, c: '#dfe9ff', vy: -.1, r: [.8, 1.8], a: .5 },
    mn: { n: 20, c: '#7dffd8', vy: -.1, r: [1, 2.2], a: .8, luit: 1 }, pk: { n: 18, c: '#ffa0e0', vy: -.35, r: [1, 2], a: .8 },
    dc: { n: 14, c: '#b8ffff', vy: -.2, r: [1, 2], a: .5 }, hl: { n: 14, c: '#d5deff', vy: -.12, r: [1, 2], a: .5 },
    cf: { n: 24, c: '#ffdf8a', vy: .35, r: [1, 2.4], a: .8, luit: 1 }, sl: { n: 20, c: '#ffe0a0', vy: -.15, vx: .2, r: [1, 2], a: .7, luit: 1 },
    ph: { n: 30, c: '#ffb45a', vy: -.4, vx: .15, r: [.8, 2.4], a: .9, luit: 1 },
    epice: { n: 24, c: '#ffb27a', vy: -.55, r: [1, 2.6], a: .9, luit: 1 }
  };
  let pts = [], P = PART.salon, W = 0, H = 0, dernier = 0;
  const R = Math.random, neuf = (partout) => ({ x: R() * W, y: partout ? R() * H : P.vy < 0 ? H + 6 : -6, r: P.r[0] + R() * (P.r[1] - P.r[0]), k: .5 + R(), f: R() * 7 });
  const taille = () => { W = innerWidth; H = innerHeight; cv.width = W; cv.height = H; };
  const semer = () => { pts = Array.from({ length: Math.round(P.n * (W < 700 ? .6 : 1)) }, () => neuf(true)); };
  function image(t) {
    if (Leger.actif()) { tourne = false; return; } // mode léger : décor fixe, plus aucune boucle
    requestAnimationFrame(image);
    if (t - dernier < 32 || document.hidden || calme.matches) return;
    dernier = t; cx.clearRect(0, 0, W, H); cx.fillStyle = P.c;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; p.y += P.vy * p.k * 2; p.x += ((P.vx || 0) * p.k + Math.sin(t / 1400 + p.f) * .3) * 2;
      if (p.y < -8 || p.y > H + 8 || p.x < -8 || p.x > W + 8) pts[i] = neuf(false);
      cx.globalAlpha = P.a * (P.luit ? .35 + .65 * Math.abs(Math.sin(t / 900 + p.f)) : .7);
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.2832); cx.fill();
    }
  }
  addEventListener('resize', () => { taille(); semer(); });
  let tourne = false; const lance = () => { if (!tourne && !Leger.actif()) { tourne = true; requestAnimationFrame(image); } };
  taille(); lance(); Bus.sur('leger', lance);

  let pose = '';
  function decor() {
    const lv = +root.dataset.chaud || 0, m = root.dataset.monde || 'salon', cle = lv ? 'epice' + lv : m;
    if (cle === pose) return; pose = cle;
    svg.innerHTML = lv ? DECOR.epice(lv) : (DECOR[m] || DECOR.salon)(); P = PART[lv ? 'epice' : m] || PART.salon; semer();
    const th = document.querySelector('meta[name="theme-color"]'); if (th) requestAnimationFrame(() => { th.content = getComputedStyle(root).backgroundColor; });
  }
  function monde() { root.dataset.monde = MONDE[S.view] || (Jeux.parId(S.view) ? S.view : 'salon'); root.classList.toggle('en-jeu', S.view !== 'hub'); decor(); }
  window.mondeEpice = n => { const f = () => { if (n) root.dataset.chaud = n; else delete root.dataset.chaud; root.classList.toggle('spicy', n > 0); decor(); }; passer(f); };

  // ---------- 2. PASSAGES ----------
  const vt = typeof document.startViewTransition === 'function';
  root.classList.toggle('vt', vt);
  let enCours = null;
  function passer(change, avant, apres) {
    if (!vt || calme.matches || document.hidden || Leger.actif()) return change();
    if (enCours) enCours.skipTransition();
    if (avant) avant.style.viewTransitionName = 'jeu';
    let cible = null;
    const t = enCours = document.startViewTransition(() => {
      if (avant) avant.style.viewTransitionName = '';
      change();
      cible = apres && apres(); if (cible) cible.style.viewTransitionName = 'jeu';
    });
    t.ready.catch(() => {}); // passage interrompu par un autre : normal
    t.finished.catch(() => {}).then(() => { if (cible) cible.style.viewTransitionName = ''; if (enCours === t) enCours = null; });
  }
  const tuile = nom => document.querySelector(`.app-tile[data-nom="${CSS.escape(nom)}"]`) || [...document.querySelectorAll('.app-tile')].find(t => (t.getAttribute('onclick') || '').includes(`'${nom}'`));
  const scene = () => document.querySelector('.cz-game:not(.hidden) .cz-stage');
  let dernierJeu = null;
  const versJeu = switchGame, versHub = returnToHub;
  switchGame = function (nom) {
    startAudio(); // tout de suite, dans le clic : sinon le navigateur bloque le son
    dernierJeu = nom; const t = tuile(nom), ic = t && t.offsetParent ? t.querySelector('.app-icon') : null;
    passer(() => { versJeu(nom); monde(); scrollTo(0, 0); }, ic, scene);
  };
  returnToHub = function () {
    passer(() => { versHub(); monde(); scrollTo(0, 0); }, scene(), () => { const t = tuile(dernierJeu); return t && t.querySelector('.app-icon'); });
  };

  // ---------- 3. DÉTAILS VIVANTS ----------
  // pastille des sélecteurs
  window.moSegs = racine => racine.querySelectorAll('.cz-seg').forEach(seg => {
    const placer = () => { const on = seg.querySelector(':scope > .on, :scope > [aria-pressed="true"]'); if (!on || !on.offsetWidth) return;
      const st = seg.style; st.setProperty('--gx', on.offsetLeft + 'px'); st.setProperty('--gy', on.offsetTop + 'px'); st.setProperty('--gw', on.offsetWidth + 'px'); st.setProperty('--gh', on.offsetHeight + 'px');
      if (!seg.classList.contains('pret')) requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.add('pret'))); };
    seg.classList.add('glisse'); placer();
    new MutationObserver(placer).observe(seg, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    new ResizeObserver(placer).observe(seg);
  });
  moSegs(document);
  // solde : les chiffres défilent, et le gain s'affiche à côté
  let vu = null, but = null, anim = 0;
  const ecrire = v => document.querySelectorAll('.playerBalance').forEach(e => { e.textContent = v; });
  window.soldeVers = v => {
    if (v === but) return; const de = vu === null ? v : vu, d = v - (but === null ? v : but); but = v;
    cancelAnimationFrame(anim);
    if (de === v || document.hidden || calme.matches || Leger.actif()) { vu = v; return ecrire(v); }
    const pill = document.querySelector('.cz-game:not(.hidden) .cz-tb-bal');
    if (pill && d) { const s = document.createElement('span'); s.className = 'mo-delta ' + (d > 0 ? 'plus' : 'moins'); s.textContent = (d > 0 ? '+' : '−') + Math.abs(Math.round(d * 100) / 100).toLocaleString('fr-FR'); pill.querySelectorAll('.mo-delta').forEach(x => x.remove()); pill.appendChild(s); s.onanimationend = () => s.remove();
      if (d > 0) { pill.classList.remove('saute'); void pill.offsetWidth; pill.classList.add('saute'); } }
    const t0 = performance.now(), ent = Number.isInteger(v), pas = t => { const k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 3); vu = k === 1 ? v : ent ? Math.round(de + (v - de) * e) : Math.round((de + (v - de) * e) * 100) / 100; ecrire(vu); if (k < 1) anim = requestAnimationFrame(pas); };
    anim = requestAnimationFrame(pas);
  };
  // panneau latéral sur téléphone : on le tire vers le bas pour le fermer
  const pan = $('chartPanel'); let y0 = null, dy = 0;
  pan.addEventListener('touchstart', e => { const r = pan.getBoundingClientRect(); y0 = innerWidth <= 700 && e.touches[0].clientY - r.top < 64 && !e.target.closest('button') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  pan.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); pan.classList.add('tire'); pan.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const lacher = () => { if (y0 === null) return; y0 = null; pan.classList.remove('tire'); pan.style.transform = ''; if (dy > 110) document.querySelector('.ch-x').click(); };
  pan.addEventListener('touchend', lacher); pan.addEventListener('touchcancel', lacher);

  // ---------- 4. ORDINATEUR : deux colonnes ----------
  window.moColonnes = jeu => {
    const debut = jeu.querySelector(':scope > .cz-controls, :scope > #betPanels'); if (!debut) return;
    const enfants = [...jeu.children].filter(e => !e.classList.contains('cz-topbar')), i = enfants.indexOf(debut);
    const g = document.createElement('div'), d = document.createElement('div'); g.className = 'mo-scene'; d.className = 'mo-cote';
    g.append(...enfants.slice(0, i)); d.append(...enfants.slice(i)); jeu.append(g, d); // sur téléphone ces deux boîtes sont « transparentes » (display: contents)
  };
  document.querySelectorAll('.cz-game').forEach(moColonnes);
  const grille = document.querySelector('.app-grid');
  CATALOGUE.filter(j => !j.ecran && j.pret).forEach(j => {
    const t = document.createElement('div'); t.className = 'app-tile'; t.dataset.nom = j.nom; t.title = j.titre; t.setAttribute('role', 'button'); t.tabIndex = 0;
    t.innerHTML = `<div class="app-icon"><img src="/img/${j.id}/tuile.webp" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit"></div><span class="app-name">${j.titre}</span>`;
    t.onclick = () => switchGame(j.nom); t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchGame(j.nom); } }; grille.append(t);
  });
  const une = tuile('Crash Out'), large = tuile('Machine à sous'); if (une) une.classList.add('une'); if (large) large.classList.add('large');
  const hero = tuile('Supernova'); if (hero) hero.classList.add('hero');

  monde();
})();

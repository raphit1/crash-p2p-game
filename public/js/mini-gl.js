'use strict';
/* =====================================================================
   MINI-GL.JS — le strict nécessaire pour dessiner en WebGL 2 (Just Mixed et Arrows X)
     const G = MiniGL.cree(canvas)            → contexte, ou null si le téléphone ne sait pas faire
     G.programme(vs, fs)                      → { p, u: {nom: emplacement} }, à activer avec G.gl.useProgram(x.p)
     G.maille(sommets, taille, indices, attributs)   sommets entrelacés ; attributs = [[emplacement, nombre, décalage], …]
     G.texture(image, {repete, lisse})        G.cible(l, h, echantillons) → surface de dessin anticrénelée
     MiniGL.image(url)                        → Promise d'une image prête à dessiner
   ===================================================================== */
const MiniGL = (() => {
  const image = url => { const i = new Image(); i.decoding = 'async'; i.src = url; return i.decode ? i.decode().then(() => i) : new Promise((ok, ko) => { i.onload = () => ok(i); i.onerror = ko; }); };
  function cree(cv, o = {}) {
    let gl = null; try { gl = cv.getContext('webgl2', Object.assign({ alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }, o)); } catch (e) {} if (!gl) return null;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, '#version 300 es\n' + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); return x; };
    return {
      gl,
      programme(vs, fs) {
        const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
        const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nom = a.name.replace('[0]', ''); u[nom] = gl.getUniformLocation(p, a.name); } return { p, u };
      },
      maille(v, taille, ind, attr, mode) {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, mode || gl.STATIC_DRAW);
        attr.forEach(([l, n, d]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, taille * 4, d * 4); });
        if (ind) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ind, gl.STATIC_DRAW); } gl.bindVertexArray(null);
        return { vao, b, n: ind ? ind.length : v.length / taille, trace(k) { gl.bindVertexArray(vao); if (ind) gl.drawElements(gl.TRIANGLES, k || ind.length, gl.UNSIGNED_SHORT, 0); else gl.drawArrays(gl.TRIANGLES, 0, k || v.length / taille); } };
      },
      texture(im, { repete = false, lisse = true } = {}) {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); if (lisse) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lisse ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repete ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repete === true ? gl.REPEAT : gl.CLAMP_TO_EDGE); return t;
      },
      cible(l, h, n = 4) { // dessin anticrénelé, puis copié dans une texture
        const fb = gl.createFramebuffer(), rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(), ft = gl.createFramebuffer(), t = gl.createTexture(); n = Math.min(n, gl.getParameter(gl.MAX_SAMPLES));
        gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, l, h); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, l, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
        gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, l, h); ['MIN', 'MAG'].forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}_FILTER`], gl.LINEAR)); ['S', 'T'].forEach(k => gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_WRAP_' + k], gl.CLAMP_TO_EDGE));
        gl.bindFramebuffer(gl.FRAMEBUFFER, ft); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { l, h, t, debut() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, l, h); }, fin() { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, ft); gl.blitFramebuffer(0, 0, l, h, 0, 0, l, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }, detruit() { gl.deleteFramebuffer(fb); gl.deleteFramebuffer(ft); gl.deleteRenderbuffer(rc); gl.deleteRenderbuffer(rd); gl.deleteTexture(t); } };
      }
    };
  }
  return { cree, image };
})();

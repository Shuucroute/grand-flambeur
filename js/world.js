// Le décor : la rue de nuit, la façade du casino, l'intérieur, le salon VIP
// Les meubles de jeu (tables, machines à sous, roue de la fortune) sont construits par js/table3d/.
// Ici : murs, sols, éclairage, décor, guichet, bar, garde-robe, grattage, Fusée, PNJ, petits boulots du dehors.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeAvatar } from './avatar.js';
import { TX, MAT, SERIF, SANS, rng, fbm, paint, canvas, toTex, normalFrom, textTex, mergeByMaterial, mergeVC } from './materials.js';
import { rnd } from './util.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const PI = Math.PI;

export function buildWorld(scene) {
  const W = { solids: [], stations: [], cars: [], litter: [], pigeons: [], poops: [], npcs: [], spin: [], bulbs: [], lights: {} };
  const S = new THREE.Group(); // décor statique : fusionné par matériau à la fin
  const addSolid = (x, z, w, d, tag) => { const s = { x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, tag }; W.solids.push(s); return s; };
  const station = (x, z, r, label, id, extra) => W.stations.push({ x, z, r, label, id, ...(extra || {}) });
  const npc = (x, z, name, rot = PI, color = '#151515', hat = 'none') => { const a = makeAvatar(scene, { color, name, npc: true, hat }); a.position.set(x, 0, z); a.rotation.y = rot; W.npcs.push(a); return a; };

  // ---------- petits constructeurs ----------
  const put = (geo, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
    if (o.s) m.scale.set(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]));
    m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false;
    (o.parent || (o.dyn ? scene : S)).add(m); return m;
  };
  const box = (w, h, d, mat, x, y, z, o) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
  const cyl = (rt, rb, h, mat, x, y, z, seg = 24, o) => put(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o);
  const lathe = (pts, mat, x, y, z, seg = 32, o) => put(new THREE.LatheGeometry(pts.map(p => V2(p[0], p[1])), seg), mat, x, y, z, o);
  const floor = (w, d, mat, x, z, y = 0, o = {}) => put(new THREE.PlaneGeometry(w, d), mat, x, y, z, { rx: -PI / 2, cast: false, ...o });
  const glow = MAT.glow;

  // Étiquettes de petits boulots (sprites sobres) et plaques murales
  const jobLabel = (text, x, y, z, k = 1) => {
    const t = textTex(512, 96, (c, w, h) => {
      c.font = `600 40px ${SANS}`; const tw = Math.min(440, c.measureText(text).width), bw = tw + 56, bx = (w - bw) / 2;
      c.beginPath(); c.roundRect ? c.roundRect(bx, 12, bw, 72, 36) : c.rect(bx, 12, bw, 72); c.fillStyle = 'rgba(14,12,13,.74)'; c.fill();
      c.lineWidth = 2; c.strokeStyle = 'rgba(201,162,74,.8)'; c.stroke();
      c.fillStyle = '#f1e6cf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, 50, 440);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(2.7 * k, .506 * k, 1); s.position.set(x, y, z); s.renderOrder = 5; scene.add(s); return s;
  };
  const plaque = (text, w, h, x, y, z, ry = 0, o = {}) => {
    const t = textTex(Math.round(w * 200), Math.round(h * 200), (c, cw, ch) => {
      c.fillStyle = o.bg || '#120d0c'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#c9a24a'; c.lineWidth = Math.max(4, ch * .05); c.strokeRect(c.lineWidth, c.lineWidth, cw - 2 * c.lineWidth, ch - 2 * c.lineWidth);
      c.lineWidth = 1.5; c.strokeRect(ch * .14, ch * .14, cw - ch * .28, ch - ch * .28);
      c.font = `${o.italic ? 'italic ' : ''}700 ${Math.round(ch * (o.size || .5))}px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const g = c.createLinearGradient(0, ch * .25, 0, ch * .75); g.addColorStop(0, '#f0d58e'); g.addColorStop(1, '#b08a3e');
      c.fillStyle = g; c.fillText(text, cw / 2, ch * .54, cw * .86);
    });
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color(o.lum ?? .45, o.lum ?? .45, o.lum ?? .45), roughness: .35, metalness: .2 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; scene.add(p);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + .08, h + .08, .05), MAT.brassDark()); back.position.set(0, 0, -.03); p.add(back);
    return p;
  };

  // =====================================================================
  // CIEL, BROUILLARD, LUMIÈRES
  // =====================================================================
  scene.background = new THREE.Color(0x0b0d1a);
  scene.fog = new THREE.FogExp2(0x12131f, .0105);
  {
    const g = new THREE.SphereGeometry(320, 48, 24), pos = g.attributes.position, col = [];
    const zen = new THREE.Color(0x03040b), mid = new THREE.Color(0x0d1230), hor = new THREE.Color(0x2a2236), glowc = new THREE.Color(0x4a2c2c), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 320;
      if (y > .25) c.copy(mid).lerp(zen, Math.min(1, (y - .25) / .6)); else if (y > .02) c.copy(hor).lerp(mid, (y - .02) / .23); else c.copy(glowc).lerp(hor, Math.max(0, (y + .1) / .12));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; scene.add(sky);
    // étoiles
    const n = 1400, p = new Float32Array(n * 3), cc = new Float32Array(n * 3), R = rng(42);
    for (let i = 0; i < n; i++) {
      const a = R() * PI * 2, e = .12 + Math.pow(R(), .7) * 1.35, r = 300;
      p.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
      const k = .35 + R() * .9, w = R(); cc.set([k * (w < .2 ? .8 : 1), k * .95, k * (w > .8 ? .8 : 1.05)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    // lune avec halo
    const mt = toTex(paint(256, 256, (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; if (d < .36) { const n = fbm(u, v, 6, 4); const b = 230 - n * 50; return [b, b - 6, b - 22]; } const h = Math.max(0, 1 - (d - .36) / .64); return [h * h * 70, h * h * 72, h * h * 90]; }), { srgb: true });
    mt.wrapS = mt.wrapT = THREE.ClampToEdgeWrapping;
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, color: new THREE.Color(1.6, 1.6, 1.6), blending: THREE.AdditiveBlending, fog: false, depthWrite: false }));
    moon.position.set(-110, 150, 200); moon.scale.set(70, 70, 1); scene.add(moon);
  }
  scene.add(new THREE.HemisphereLight(0x5a6088, 0x2a1814, .7));
  const moonL = new THREE.DirectionalLight(0xaabbff, .32); moonL.position.set(-30, 60, 50); scene.add(moonL);
  // Lumière principale de la salle (venant du plafond) : seule lumière ombrée de l'intérieur
  {
    const key = new THREE.SpotLight(0xffe0b8, 2.4, 0, .74, .55, 0); key.position.set(0, 27, -15); key.target.position.set(0, 0, -15);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 12; key.shadow.camera.far = 40; key.shadow.bias = -.0004; key.shadow.normalBias = .03; key.shadow.radius = 3;
    scene.add(key, key.target); W.lights.key = key;
    // Entrée : lumière sous la marquise (ombrée)
    const ent = new THREE.SpotLight(0xffd2a0, 60, 16, .95, .7, 1.6); ent.position.set(0, 5.3, 3.2); ent.target.position.set(0, 0, 4.4);
    ent.castShadow = true; ent.shadow.mapSize.set(1024, 1024); ent.shadow.camera.near = 1; ent.shadow.camera.far = 16; ent.shadow.bias = -.0006; ent.shadow.normalBias = .03; ent.shadow.radius = 4;
    scene.add(ent, ent.target); W.lights.entrance = ent;
    // Façade éclairée par le bas
    for (const s of [-1, 1]) {
      const up = new THREE.SpotLight(0xffc890, 90, 22, .62, .9, 1.7); up.position.set(s * 11.5, .4, 5); up.target.position.set(s * 11.5, 9, .3);
      scene.add(up, up.target);
    }
  }

  // =====================================================================
  // SOLS DEHORS : trottoirs, chaussée mouillée, passages piétons
  // =====================================================================
  {
    const as = TX.asphalt(), pv = TX.paving();
    const asph = (rx, rz, rough = 1) => {
      const m = new THREE.MeshStandardMaterial({ map: as.map.clone(), roughnessMap: as.rough.clone(), normalMap: as.normal.clone(), normalScale: new THREE.Vector2(.5, .5), roughness: rough, metalness: 0, envMapIntensity: .8 });
      m.map.repeat.set(rx, rz); m.normalMap.repeat.set(rx, rz); m.roughnessMap.repeat.set(rx / 3.3, rz / 3.3); [m.map, m.roughnessMap, m.normalMap].forEach(t => { t.needsUpdate = true; }); return m;
    };
    floor(420, 420, asph(70, 70), 0, 0, -.03, { recv: true });
    floor(240, 9.4, asph(40, 1.6), 0, 14, .001);
    const paveMat = (rx, rz) => { const m = new THREE.MeshStandardMaterial({ map: pv.map.clone(), normalMap: pv.normal.clone(), roughnessMap: pv.rough.clone(), roughness: 1, normalScale: new THREE.Vector2(.7, .7) }); for (const t of [m.map, m.normalMap, m.roughnessMap]) { t.repeat.set(rx, rz); t.needsUpdate = true; } return m; };
    floor(240, 9.0, paveMat(100, 3.75), 0, 4.8, 0);
    floor(240, 5.2, paveMat(100, 2.17), 0, 21.4, 0);
    // bordures en granit
    for (const z of [9.38, 18.62]) box(240, .1, .26, MAT.granite(), 0, .03, z, { cast: false });
    // peinture : ligne médiane, places de parking, passage piéton
    const paint1 = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2 });
    for (let x = -118; x < 120; x += 6) if (Math.abs(x) > 4) floor(3, .14, paint1, x, 14, .006);
    for (let z = 10; z <= 18.2; z += .9) floor(4.4, .48, paint1, 0, z, .006);
    for (const z of [10.35, 17.65]) for (let x = -40; x <= 40; x += 6) if (Math.abs(x) > 4) floor(.12, .7, paint1, x, z, .006);
    // pelouses (avec leurs cacas) et leur bordure de pierre
    const grass = new THREE.MeshStandardMaterial({ map: toTex(paint(256, 256, (u, v) => { const n = fbm(u, v, 8, 4), g = fbm(u, v, 32, 2); return [24 + n * 16, 38 + n * 28 + g * 14, 20 + n * 10]; }), { rep: [3, 1.2] }), roughness: .95 });
    for (const s of [-1, 1]) {
      floor(10, 4, grass, s * 22, 3.5, .015);
      for (const [w, d, x, z] of [[10.3, .15, s * 22, 1.43], [10.3, .15, s * 22, 5.57], [.15, 4.3, s * 22 - 5.07, 3.5], [.15, 4.3, s * 22 + 5.07, 3.5]]) box(w, .12, d, MAT.stonePlain(), x, .06, z);
    }
  }

  // =====================================================================
  // IMMEUBLES DE LA RUE (façades peintes en canvas + rez-de-chaussée en volume)
  // =====================================================================
  const STY = { stone: '#bcae92', ochre: '#9b7d52', rose: '#8f6156', grey: '#727782', brick: null };
  function facade(wm, hm, style, seed) {
    const ppm = 18, Wp = Math.round(wm * ppm), Hp = Math.round(hm * ppm), R = rng(seed);
    const col = canvas(Wp, Hp), em = canvas(Wp, Hp), ht = canvas(Wp, Hp);
    const c = col.getContext('2d'), e = em.getContext('2d'), h = ht.getContext('2d');
    if (style === 'brick') { const p = c.createPattern(TX.brick().map.image, 'repeat'); p.setTransform(new DOMMatrix().scale(36 / 256)); c.fillStyle = p; } else c.fillStyle = STY[style];
    c.fillRect(0, 0, Wp, Hp);
    c.globalAlpha = .35; c.globalCompositeOperation = 'multiply'; c.drawImage(TX.stone().map.image, 0, 0, Wp, Hp); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    e.fillStyle = '#000'; e.fillRect(0, 0, Wp, Hp); h.fillStyle = '#808080'; h.fillRect(0, 0, Wp, Hp);
    const Y = m => Hp - m * ppm, X = m => m * ppm;
    const trim = style === 'brick' ? '#cfc2a6' : style === 'grey' ? '#9aa0aa' : '#d8cbb0';
    // rez-de-chaussée (sous les boutiques) et bandeau
    c.fillStyle = '#1a1614'; c.fillRect(0, Y(4.6), Wp, 4.6 * ppm);
    c.fillStyle = trim; c.fillRect(0, Y(4.85), Wp, .25 * ppm); h.fillStyle = '#c0c0c0'; h.fillRect(0, Y(4.85), Wp, .25 * ppm);
    const nF = Math.max(1, Math.floor((hm - 4.6 - 1.4) / 3.1)), nW = Math.max(2, Math.round(wm / 2.8)), sp = wm / nW;
    const mansard = style === 'stone' && hm > 14;
    for (let f = 0; f < nF; f++) {
      const fb = 4.85 + f * 3.1, top = f === nF - 1 && mansard;
      c.fillStyle = trim; c.fillRect(0, Y(fb + .12), Wp, .12 * ppm); h.fillStyle = '#b0b0b0'; h.fillRect(0, Y(fb + .12), Wp, .12 * ppm);
      if (top) { c.fillStyle = '#373b44'; c.fillRect(0, Y(fb + 3.1), Wp, 3.1 * ppm); }
      for (let i = 0; i < nW; i++) {
        const cx = (i + .5) * sp, ww = top ? .9 : 1.15, wh = top ? 1.4 : 1.95, wb = fb + (top ? .9 : .75);
        const x0 = X(cx - ww / 2), y0 = Y(wb + wh), pw = ww * ppm, ph = wh * ppm;
        // encadrement
        c.fillStyle = top ? '#4a4e58' : trim; c.fillRect(x0 - 3, y0 - 4, pw + 6, ph + 6); h.fillStyle = '#c8c8c8'; h.fillRect(x0 - 3, y0 - 4, pw + 6, ph + 6);
        if (!top && style !== 'brick') { c.fillStyle = trim; c.fillRect(x0 - 6, y0 - 9, pw + 12, 5); }
        const lit = R() < .38, warm = R();
        if (lit) {
          const g = c.createLinearGradient(0, y0, 0, y0 + ph); g.addColorStop(0, warm < .8 ? '#f0b866' : '#c8d8ff'); g.addColorStop(1, warm < .8 ? '#a8602a' : '#6a7aa8');
          c.fillStyle = g; c.fillRect(x0, y0, pw, ph);
          const k = .35 + R() * .65; e.fillStyle = warm < .8 ? `rgba(255,190,110,${k})` : `rgba(160,190,255,${k * .7})`; e.fillRect(x0, y0, pw, ph);
          // rideaux
          c.fillStyle = 'rgba(120,40,30,.55)'; c.fillRect(x0, y0, pw * .22, ph); c.fillRect(x0 + pw * .78, y0, pw * .22, ph);
          e.fillStyle = 'rgba(0,0,0,.6)'; e.fillRect(x0, y0, pw * .22, ph); e.fillRect(x0 + pw * .78, y0, pw * .22, ph);
        } else {
          const g = c.createLinearGradient(0, y0, 0, y0 + ph); g.addColorStop(0, '#2a3248'); g.addColorStop(1, '#0c0f18'); c.fillStyle = g; c.fillRect(x0, y0, pw, ph);
        }
        h.fillStyle = '#303030'; h.fillRect(x0, y0, pw, ph);
        c.strokeStyle = '#1b1a1c'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0 + pw / 2, y0); c.lineTo(x0 + pw / 2, y0 + ph); c.moveTo(x0, y0 + ph * .38); c.lineTo(x0 + pw, y0 + ph * .38); c.stroke();
        // volets (façades enduites)
        if ((style === 'ochre' || style === 'rose') && !top) { c.fillStyle = style === 'ochre' ? '#4a5a48' : '#5a6870'; for (const sx of [x0 - pw * .5 - 3, x0 + pw + 3]) { c.fillRect(sx, y0, pw * .5, ph); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; for (let yy = y0 + 3; yy < y0 + ph; yy += 4) { c.beginPath(); c.moveTo(sx, yy); c.lineTo(sx + pw * .5, yy); c.stroke(); } } }
        // balcons en fer forgé
        if (!top && (f === 0 || (style === 'stone' && f === nF - 2))) {
          const by = Y(wb + .02), bh = .9 * ppm, bx0 = style === 'stone' ? 0 : x0 - 6, bx1 = style === 'stone' ? Wp : x0 + pw + 6;
          c.strokeStyle = '#121214'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx0, by - bh); c.lineTo(bx1, by - bh); c.moveTo(bx0, by); c.lineTo(bx1, by); c.stroke();
          c.lineWidth = 1.2; for (let xx = bx0; xx < bx1; xx += 5) { c.beginPath(); c.moveTo(xx, by - bh); c.lineTo(xx, by); c.stroke(); }
          for (let xx = bx0 + 10; xx < bx1; xx += 20) { c.beginPath(); c.arc(xx, by - bh * .5, 5, 0, 7); c.stroke(); }
          e.fillStyle = '#000'; for (let xx = bx0; xx < bx1; xx += 5) e.fillRect(xx, by - bh, 1.2, bh);
        }
      }
    }
    // corniche
    c.fillStyle = trim; c.fillRect(0, 0, Wp, .5 * ppm); h.fillStyle = '#e0e0e0'; h.fillRect(0, 0, Wp, .5 * ppm);
    const map = toTex(col), emissiveMap = toTex(em); map.wrapS = map.wrapT = emissiveMap.wrapS = emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: new THREE.Color(1.5, 1.5, 1.5), normalMap: normalFrom(ht, 2.5), roughness: .85 });
  }
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: .9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: .8 });
  const awnings = {};
  const awningMat = c => awnings[c] || (awnings[c] = new THREE.MeshStandardMaterial({ map: toTex(paint(64, 64, (u) => (Math.floor(u * 4) % 2 ? hexRGB(c) : [226, 214, 190])), { rep: [6, 1] }), roughness: .85, side: THREE.DoubleSide }));
  function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  const frameMats = {};
  function shop(g, w, name, kind) {
    // g : groupe local, façade en z = 0, vers +z
    const frame = { boulangerie: '#2a3a5a', tabac: '#5a1018', pharmacie: '#1c3a2a', hotel: '#1a1a1c', brasserie: '#4a1a14', bijouterie: '#121212', gages: '#2a2418', fleuriste: '#2a4430', cafe: '#3a2a18', banque: '#1a2028' }[kind] || '#222';
    const fm = frameMats[frame] || (frameMats[frame] = new THREE.MeshStandardMaterial({ color: frame, roughness: .4 }));
    const add = (geo, m, x, y, z, o = {}) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); if (o.rx) k.rotation.x = o.rx; k.castShadow = o.cast !== false; k.receiveShadow = true; g.add(k); return k; };
    const sw = Math.min(w - 2, 9);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(.35, 4.2, .25), fm, s * (sw / 2 + .17), 2.1, .12);
    add(new THREE.BoxGeometry(sw + .7, .75, .3), fm, 0, 3.95, .15);
    add(new THREE.BoxGeometry(sw, .55, .18), fm, 0, .28, .09);
    // enseigne
    const sign = textTex(1024, 96, (c, cw, ch) => { c.fillStyle = frame; c.fillRect(0, 0, cw, ch); c.font = `${kind === 'hotel' ? 'italic ' : ''}700 64px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; const gr = c.createLinearGradient(0, 20, 0, 80); gr.addColorStop(0, '#f2dca0'); gr.addColorStop(1, '#b89048'); c.fillStyle = gr; c.fillText(name, cw / 2, ch / 2 + 3, cw * .9); });
    add(new THREE.PlaneGeometry(sw + .5, .6), new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: new THREE.Color(.7, .7, .7), roughness: .4 }), 0, 3.95, .305, { cast: false });
    // vitrine éclairée
    const vit = textTex(512, 160, (c, cw, ch) => {
      const warm = kind === 'pharmacie' ? ['#d8f0e0', '#7aa890'] : kind === 'bijouterie' ? ['#fff2d8', '#a88a5a'] : ['#ffd8a0', '#9a5a2a'];
      const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, warm[0]); g.addColorStop(1, warm[1]); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      const R = rng(name.length * 77);
      c.fillStyle = 'rgba(40,24,16,.55)'; for (const y of [.35, .62, .88]) c.fillRect(0, ch * y, cw, 4);
      for (let i = 0; i < 46; i++) { const x = R() * cw, y = [.35, .62, .88][i % 3] * ch; c.fillStyle = `hsla(${kind === 'fleuriste' ? R() * 360 : 20 + R() * 30},${kind === 'fleuriste' ? 70 : 45}%,${25 + R() * 30}%,.9)`; const s = 8 + R() * 16; if (kind === 'boulangerie') { c.beginPath(); c.ellipse(x, y - s * .4, s, s * .45, 0, 0, 7); c.fill(); } else c.fillRect(x, y - s, s * .8, s); }
      c.fillStyle = 'rgba(20,14,10,.85)'; c.fillRect(cw * .78, ch * .12, cw * .16, ch * .88); c.fillStyle = 'rgba(255,220,160,.25)'; c.fillRect(cw * .8, ch * .16, cw * .12, ch * .4);
      c.strokeStyle = 'rgba(20,14,10,.9)'; c.lineWidth = 5; c.strokeRect(2, 2, cw - 4, ch - 4); c.beginPath(); c.moveTo(cw * .39, 0); c.lineTo(cw * .39, ch); c.stroke();
    });
    add(new THREE.PlaneGeometry(sw, 3), new THREE.MeshBasicMaterial({ map: vit, color: new THREE.Color(1.15, 1.15, 1.15) }), 0, 2.05, .03, { cast: false });
    // store banne
    if (['boulangerie', 'brasserie', 'fleuriste', 'cafe', 'tabac'].includes(kind)) {
      const am = awningMat({ boulangerie: '#2a4a7a', brasserie: '#7a1a20', fleuriste: '#2a5a3a', cafe: '#6a3a1a', tabac: '#7a1a20' }[kind]);
      const aw = add(new THREE.PlaneGeometry(sw + .6, 1.7), am, 0, 3.25, .8, { rx: -PI / 2 + .55 });
      aw.receiveShadow = true;
      add(new THREE.PlaneGeometry(sw + .6, .32), am, 0, 2.72, 1.53);
    }
    if (kind === 'pharmacie') {
      const cr = new THREE.Group(); cr.position.set(sw / 2 - .3, 5.0, .75); g.add(cr);
      const gm = glow(0x2aff7a, 2.6);
      cr.add(new THREE.Mesh(new THREE.BoxGeometry(.16, .9, .3), gm), new THREE.Mesh(new THREE.BoxGeometry(.16, .3, .9), gm));
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .5), MAT.iron()); arm.position.z = -.6; cr.add(arm);
    }
    if (kind === 'tabac') {
      const t = new THREE.Group(); t.position.set(-sw / 2 + .2, 4.95, .7); g.add(t);
      const lo = new THREE.Mesh(new THREE.OctahedronGeometry(.5, 0), new THREE.MeshStandardMaterial({ color: 0xb01a20, emissive: 0x9a1018, emissiveIntensity: 1.6, roughness: .4 }));
      lo.scale.set(.32, 1.2, 1); t.add(lo);
      const tt = textTex(256, 64, (c, cw, ch) => { c.fillStyle = '#fff'; c.font = `800 44px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TABAC', cw / 2, ch / 2 + 2); });
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, .2), new THREE.MeshBasicMaterial({ map: tt, transparent: true, color: new THREE.Color(1.4, 1.4, 1.4) })); p.position.x = s * .17; p.rotation.y = s * PI / 2; t.add(p); }
    }
    if (kind === 'hotel') {
      const bl = new THREE.Group(); bl.position.set(sw / 2 + .1, 7, .9); g.add(bl);
      bl.add(new THREE.Mesh(new THREE.BoxGeometry(.25, 3.4, 1), MAT.lacquer()));
      const ht = textTex(128, 512, (c, cw, ch) => { c.font = `700 84px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe2a8'; c.shadowColor = '#ff9a4a'; c.shadowBlur = 14; [...'HÔTEL'].forEach((l, i) => c.fillText(l, cw / 2, 60 + i * 98)); });
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.8, 3.2), new THREE.MeshBasicMaterial({ map: ht, transparent: true, color: new THREE.Color(2.2, 2, 1.8) })); p.position.x = s * .13; p.rotation.y = s * PI / 2; bl.add(p); }
    }
  }
  function building(x0, x1, zf, dir, hm, style, shopName, kind, seed) {
    const w = x1 - x0, depth = 14, mat = facade(w, hm, style, seed);
    box(w, hm, depth, sideMat, (x0 + x1) / 2, hm / 2, zf - dir * (depth / 2 + .01), { cast: false });
    put(new THREE.PlaneGeometry(w, hm), mat, (x0 + x1) / 2, hm / 2, zf, { ry: dir > 0 ? 0 : PI, cast: false });
    // corniche saillante
    box(w + .1, .35, .5, MAT.stonePlain(), (x0 + x1) / 2, hm - .2, zf + dir * .2, { cast: false });
    if (shopName) {
      const g = new THREE.Group(); g.position.set((x0 + x1) / 2, 0, zf); g.rotation.y = dir > 0 ? 0 : PI; S.add(g);
      shop(g, w, shopName, kind);
    }
  }
  [[-38, -20.7, 15, 'stone', 'Bijouterie Ferrand', 'bijouterie'], [-58, -38, 18, 'brick', 'Hôtel Bellevue', 'hotel'], [-80, -58, 15, 'rose', 'Prêt sur gages', 'gages'], [-110, -80, 16, 'grey'],
    [20.7, 38, 13.5, 'ochre', 'Tabac · Presse', 'tabac'], [38, 58, 18, 'stone', 'Café du Commerce', 'cafe'], [58, 80, 15, 'brick', 'Banque Populaire du Port', 'banque'], [80, 110, 16, 'stone']]
    .forEach(([a, b, h, st, n, k], i) => building(a, b, 0, 1, h, st, n, k, 100 + i));
  [[-110, -86, 15, 'grey'], [-86, -64, 18, 'stone', 'Hôtel du Théâtre', 'hotel'], [-64, -44, 14, 'brick', 'Fleuriste', 'fleuriste'], [-44, -26, 16, 'ochre', 'Boulangerie', 'boulangerie'],
    [-26, -8, 19, 'stone', 'Brasserie du Port', 'brasserie'], [-8, 8, 13, 'grey', 'Pharmacie', 'pharmacie'], [8, 26, 17, 'rose', 'Café des Sports', 'cafe'], [26, 44, 15, 'brick', 'Tabac', 'tabac'],
    [44, 66, 19, 'stone', 'Bijouterie', 'bijouterie'], [66, 88, 14, 'ochre'], [88, 110, 16, 'grey']]
    .forEach(([a, b, h, st, n, k], i) => building(a, b, 24, -1, h, st, n, k, 200 + i));
  // ville au loin (silhouette)
  {
    const sk = canvas(2048, 256), c = sk.getContext('2d'), R = rng(9);
    let x = 0; while (x < 2048) { const w = 30 + R() * 90, h = 50 + R() * 170; c.fillStyle = `rgb(${10 + R() * 8},${11 + R() * 8},${20 + R() * 10})`; c.fillRect(x, 256 - h, w, h); for (let k = 0; k < w * h / 260; k++) if (R() < .3) { c.fillStyle = R() < .8 ? 'rgba(255,190,110,.8)' : 'rgba(170,200,255,.7)'; c.fillRect(x + 3 + R() * (w - 6), 256 - h + 4 + R() * (h - 8), 2, 3); } x += w + R() * 6; }
    const t = toTex(sk); t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(3, 1);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 60, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, alphaTest: .02, fog: false, color: new THREE.Color(.55, .55, .6), depthWrite: false }));
    ring.position.y = 28; ring.renderOrder = -9; scene.add(ring);
    // les pixels transparents : on rend le haut du canvas transparent
    const img = c.getImageData(0, 0, 2048, 256); for (let i = 3; i < img.data.length; i += 4) if (img.data[i - 3] + img.data[i - 2] + img.data[i - 1] === 0) img.data[i] = 0; c.putImageData(img, 0, 0); t.needsUpdate = true;
  }

  // =====================================================================
  // CASINO : MURS (collisions d'origine)
  // =====================================================================
  const core = MAT.plaster();
  box(17, 7, .6, core, -11.5, 3.5, 0); addSolid(-11.5, 0, 17, .6);
  box(17, 7, .6, core, 11.5, 3.5, 0); addSolid(11.5, 0, 17, .6);
  box(6, 2.2, .6, core, 0, 5.9, 0);
  box(.6, 7, 30, core, -20, 3.5, -15); addSolid(-20, -15, .6, 30);
  box(.6, 7, 30, core, 20, 3.5, -15); addSolid(20, -15, .6, 30);
  box(40.6, 7, .6, core, 0, 3.5, -30); addSolid(0, -30, 40.6, .6);
  { const roof = box(40.6, .3, 30.6, roofMat, 0, 7.3, -15, { cast: false }); void roof; }

  // =====================================================================
  // FAÇADE DU CASINO
  // =====================================================================
  {
    const st = MAT.stone(), sp = MAT.stonePlain(), gr = MAT.granite(), br = MAT.brass();
    // soubassement en granit et parement en pierre de taille
    for (const s of [-1, 1]) {
      box(16.9, .9, .4, gr, s * 11.95, .45, .5);
      box(16.9, 6.7, .22, st, s * 11.95, 4.25, .41);
    }
    box(6.8, 2.6, .22, st, 0, 6.3, .41);
    // attique et couronnement central
    box(41, 4.2, .7, st, 0, 9.7, .05);
    box(41.4, .4, 1.1, sp, 0, 7.75, .3); box(41.2, .18, .9, sp, 0, 7.45, .3);
    box(41.4, .45, 1.0, sp, 0, 11.95, .2);
    for (let x = -20; x <= 20; x += .55) if (Math.abs(x) > 9.4) lathe([[0, 0], [.1, 0], [.07, .12], [.1, .32], [.06, .5], [.1, .62], [0, .62]], sp, x, 12.18, .35, 10);
    box(41.4, .14, .5, sp, 0, 12.86, .35);
    // fronton central (au-dessus de l'entrée)
    box(19, 3.2, .8, st, 0, 13.2, .1); box(19.4, .4, 1.1, sp, 0, 14.95, .2);
    { const sh = new THREE.Shape(); sh.moveTo(-9.7, 0); sh.lineTo(9.7, 0); sh.lineTo(0, 2.1); sh.closePath();
      put(new THREE.ExtrudeGeometry(sh, { depth: .9, bevelEnabled: false }), sp, 0, 15.15, -.3);
      const inn = new THREE.Shape(); inn.moveTo(-8.4, 0); inn.lineTo(8.4, 0); inn.lineTo(0, 1.6); inn.closePath();
      put(new THREE.ExtrudeGeometry(inn, { depth: .2, bevelEnabled: false }), st, 0, 15.3, .55); }
    // pilastres avec chapiteaux
    for (const x of [-20.1, -17.6, -11.5, -5.3, 5.3, 11.5, 17.6, 20.1]) {
      box(.95, 6.4, .3, sp, x, 4.35, .6); box(1.15, .5, .4, gr, x, .95, .62);
      box(1.2, .22, .45, sp, x, 7.25, .62); box(1.1, .16, .4, br, x, 7.05, .6);
    }
    // fenêtres cintrées éclairées
    const winTex = textTex(256, 448, (c, w, h) => {
      c.save(); c.beginPath(); c.moveTo(0, h); c.lineTo(0, w / 2); c.arc(w / 2, w / 2, w / 2, PI, 0); c.lineTo(w, h); c.closePath(); c.clip();
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe0a8'); g.addColorStop(.5, '#f0a860'); g.addColorStop(1, '#8a3a1c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      // lustre intérieur deviné
      const rg = c.createRadialGradient(w / 2, h * .28, 2, w / 2, h * .28, 70); rg.addColorStop(0, 'rgba(255,250,230,1)'); rg.addColorStop(1, 'rgba(255,220,160,0)'); c.fillStyle = rg; c.fillRect(0, 0, w, h);
      // rideaux
      for (const s of [0, 1]) { const x0 = s ? w * .74 : 0; const cg = c.createLinearGradient(x0, 0, x0 + w * .26, 0); for (let k = 0; k <= 6; k++) cg.addColorStop(k / 6, k % 2 ? '#5a0f1a' : '#8a1e2c'); c.fillStyle = cg; c.fillRect(x0, 0, w * .26, h); }
      c.strokeStyle = '#3a2a14'; c.lineWidth = 7; for (const x of [w / 3, 2 * w / 3]) { c.beginPath(); c.moveTo(x, w / 2); c.lineTo(x, h); c.stroke(); }
      for (let y = w / 2; y < h; y += h / 5.5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      for (let k = 1; k < 6; k++) { const a = PI + k * PI / 6; c.beginPath(); c.moveTo(w / 2, w / 2); c.lineTo(w / 2 + Math.cos(a) * w, w / 2 + Math.sin(a) * w); c.stroke(); }
      c.restore();
    });
    const winM = new THREE.MeshBasicMaterial({ map: winTex, alphaTest: .5, color: new THREE.Color(1.25, 1.2, 1.15) });
    for (const x of [-14.55, -8.4, 8.4, 14.55]) {
      put(new THREE.PlaneGeometry(2.5, 4.375), winM, x, 3.6, .53, { cast: false });
      const ar = put(new THREE.TorusGeometry(1.33, .13, 8, 24, PI), sp, x, 4.54, .6); void ar;
      for (const s of [-1, 1]) box(.26, 3.15, .2, sp, x + s * 1.33, 2.98, .6);
      box(3.1, .18, .45, sp, x, 1.32, .66);
      box(.36, .5, .3, sp, x, 5.85, .66); // clé de voûte
      // jardinière de buis
      box(2.6, .45, .5, MAT.iron(), x, 1.0, 1.1);
    }
    // encadrement de porte en marbre noir et laiton
    for (const s of [-1, 1]) { box(.5, 5.2, .6, MAT.marbleDark(), s * 3.25, 2.6, .5); box(.56, .12, .64, br, s * 3.25, 5.2, .5); box(.56, .12, .64, br, s * 3.25, .06, .5); }
    box(7.1, .5, .66, MAT.marbleDark(), 0, 5.35, .5);
    box(6, .08, .1, MAT.brass(), 0, 4.8, .3);
    // portes vitrées ouvertes (cadres en laiton)
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 2.95, 0, -.32); g.rotation.y = s * .22; S.add(g);
      const lw = 1.45, fr = (w, h, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.06, h, w), br); m.position.set(0, y, z); m.castShadow = true; g.add(m); };
      fr(lw, .1, 4.72, -lw / 2); fr(lw, .24, .12, -lw / 2); fr(.08, 4.76, 2.38, -.04); fr(.08, 4.76, 2.38, -lw + .04); fr(lw, .05, 1.05, -lw / 2);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(lw - .12, 4.4), MAT.glass()); gl.position.set(0, 2.42, -lw / 2); gl.rotation.y = PI / 2; gl.castShadow = false; g.add(gl);
    }
    // tapis rouge, barres de laiton
    const carpetRed = new THREE.MeshStandardMaterial({ color: 0x7a0d18, roughness: .9, map: TX.velvet().map });
    floor(3.2, 8.7, carpetRed, 0, 4.85, .012);
    for (const s of [-1, 1]) box(.05, .03, 8.7, br, s * 1.62, .02, 4.85, { cast: false });
    // poteaux et cordons de velours
    const rope = MAT.velvet(0x6a0d1c);
    for (const s of [-1, 1]) {
      const zs = [2.6, 4.45, 6.3, 8.15];
      for (const z of zs) { lathe([[0, 0], [.17, 0], [.17, .03], [.06, .06], [.035, .12], [.03, .9], [.05, .93], [.055, .98], [0, 1.02]], br, s * 2.2, 0, z, 16); }
      for (let i = 0; i < zs.length - 1; i++) {
        const a = new THREE.Vector3(s * 2.2, .92, zs[i]), b = new THREE.Vector3(s * 2.2, .92, zs[i + 1]), m = a.clone().lerp(b, .5); m.y = .62;
        put(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 16, .025, 6), rope, 0, 0, 0);
      }
      addSolid(s * 2.2, 5.38, .2, 5.7);
    }
    // palmiers en pot (pots en pierre)
    const palm = (x, z, sc = 1, potMat = sp) => {
      lathe([[0, 0], [.42, 0], [.5, .1], [.46, .2], [.55, .85], [.6, .9], [.6, .98], [0, .98]].map(([a, b]) => [a * sc, b * sc]), potMat, x, 0, z, 24);
      cyl(.06 * sc, .1 * sc, 1.8 * sc, MAT.leather(0x4a3424), x, 1.8 * sc, z, 8);
      const leaf = new THREE.MeshStandardMaterial({ color: 0x24452a, roughness: .7, side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * PI * 2 + (i % 2) * .2, sh = new THREE.Shape(); sh.moveTo(0, 0);
        sh.quadraticCurveTo(.5 * sc, .22 * sc, 1.3 * sc, 0); sh.quadraticCurveTo(.5 * sc, -.22 * sc, 0, 0);
        const g = new THREE.ShapeGeometry(sh, 8), p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const lx = p.getX(k), ly = p.getY(k); p.setZ(k, -lx * lx * .32 / sc + Math.abs(ly) * .4); }
        g.rotateX(-PI / 2); g.rotateZ(.45 + (i % 3) * .18); g.computeVertexNormals();
        put(g, leaf, x, 2.62 * sc, z, { ry: a });
      }
      addSolid(x, z, .9 * sc + .1, .9 * sc + .1);
    };
    palm(-7.5, 1.3); palm(7.5, 1.3);
    // appliques-lanternes de part et d'autre de la porte
    for (const s of [-1, 1]) {
      const x = s * 4.25;
      box(.22, .4, .1, MAT.iron(), x, 3.3, .58); box(.06, .06, .35, MAT.iron(), x, 3.5, .78);
      lathe([[0, 0], [.13, 0], [.15, .05], [.13, .45], [.17, .5], [0, .62]], MAT.iron(), x, 3.05, .98, 8);
      cyl(.11, .11, .36, glow(0xffc070, 3.2), x, 3.28, .98, 12, { cast: false });
    }
    // marquise lumineuse
    const mq = MAT.lacquer();
    box(10.4, .55, 4.0, mq, 0, 5.75, 2.45);
    box(10.6, .1, 4.1, br, 0, 6.06, 2.45); box(10.6, .1, 4.1, br, 0, 5.46, 2.45);
    floor(9.8, 3.6, glow(0xffd8a8, 1.15), 0, 2.45, 5.4, { rx: PI / 2, cast: false });
    // bandeau de la marquise
    const fasc = textTex(1600, 96, (c, w, h) => { c.fillStyle = '#0b090a'; c.fillRect(0, 0, w, h); c.font = `600 54px ${SERIF}`; c.letterSpacing = '14px'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8c878'; c.fillText('JEUX  ·  BAR  ·  SALON PRIVÉ', w / 2, h / 2 + 3); });
    put(new THREE.PlaneGeometry(9.8, .5), new THREE.MeshBasicMaterial({ map: fasc, color: new THREE.Color(1.6, 1.5, 1.4) }), 0, 5.75, 4.46, { cast: false });
    for (const s of [-1, 1]) { cyl(.1, .12, 5.4, br, s * 4.75, 2.7, 4.05, 16); lathe([[0, 0], [.22, 0], [.2, .12], [.12, .2], [0, .2]], br, s * 4.75, 0, 4.05, 16); addSolid(s * 4.75, 4.05, .32, .32); }
    // ampoules de la marquise (chenillard) : une seule géométrie instanciée
    const bp = [];
    for (let x = -5.05; x <= 5.06; x += .3) { bp.push([x, 5.4, 4.5]); bp.push([x, 6.1, 4.5]); }
    for (const s of [-1, 1]) for (let z = .7; z <= 4.3; z += .3) bp.push([s * 5.25, 5.4, z]);
    const bim = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), bp.length);
    const on = new THREE.Color(3.2, 2.5, 1.5), off = new THREE.Color(.25, .16, .1), mtx = new THREE.Matrix4();
    bp.forEach((p, i) => { mtx.makeTranslation(p[0], p[1], p[2]); bim.setMatrixAt(i, mtx); bim.setColorAt(i, on); });
    scene.add(bim);
    const order = bp.map((p, i) => i).sort((a, b) => (bp[a][2] > 4.4 ? bp[a][0] : -6 - bp[a][2]) - (bp[b][2] > 4.4 ? bp[b][0] : -6 - bp[b][2]));
    order.forEach((idx, k) => { let vis = true; W.bulbs.push({ get visible() { return vis; }, set visible(v) { if (v === vis) return; vis = v; bim.setColorAt(idx, v ? on : off); bim.instanceColor.needsUpdate = true; } }); void k; });
    // grande enseigne néon
    const neon = textTex(2048, 360, (c, w, h) => {
      const txt = 'Le Grand Flambeur'; c.font = `italic 700 200px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round'; c.shadowColor = 'rgba(255,70,90,1)'; c.shadowBlur = 38; c.strokeStyle = 'rgba(255,90,110,.95)'; c.lineWidth = 14; c.strokeText(txt, w / 2, h / 2 + 10);
      c.shadowBlur = 10; c.lineWidth = 6; c.strokeStyle = '#ffd0d8'; c.strokeText(txt, w / 2, h / 2 + 10);
      c.shadowBlur = 0; c.lineWidth = 2; c.strokeStyle = '#fff6f0'; c.strokeText(txt, w / 2, h / 2 + 10);
    });
    const nm = new THREE.MeshBasicMaterial({ map: neon, transparent: true, depthWrite: false, color: new THREE.Color(2.6, 2.2, 2.2), toneMapped: true });
    put(new THREE.PlaneGeometry(17, 3), nm, 0, 13.25, .56, { cast: false });
    box(17.4, 3.2, .06, MAT.lacquer(), 0, 13.25, .5, { cast: false });
    box(17.6, .08, .1, br, 0, 14.88, .52); box(17.6, .08, .1, br, 0, 11.62, .52);
    // lettres « CASINO » en drapeau (coin droit)
    const blade = new THREE.Group(); blade.position.set(18.85, 7.6, 1.25); scene.add(blade);
    blade.add(new THREE.Mesh(new THREE.BoxGeometry(.3, 6.2, 1.5), MAT.lacquer()));
    const bt = textTex(160, 620, (c, w, h) => { c.font = `700 92px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffb050'; c.shadowBlur = 16; c.fillStyle = '#fff0cc'; [...'CASINO'].forEach((l, i) => c.fillText(l, w / 2, 58 + i * 101)); });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 5.7), new THREE.MeshBasicMaterial({ map: bt, transparent: true, color: new THREE.Color(2.4, 2.1, 1.7) })); p.position.x = s * .16; p.rotation.y = s * PI / 2; blade.add(p); }
    const bulbB = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 6, 4), glow(0xffd8a0, 2.8), 40); let bi = 0;
    for (const s of [-1, 1]) for (let k = 0; k < 20; k++) { const y = -2.95 + k * .31; mtx.makeTranslation(s * .16, y, .66); bulbB.setMatrixAt(bi++, mtx); }
    blade.add(bulbB);
    for (const y of [-2.2, 2.2]) { const a = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, 1.3), MAT.iron()); a.position.set(0, y, -.9); blade.add(a); }
  }
  // tenir la porte : repère au sol
  { const mk = new THREE.Mesh(new THREE.RingGeometry(.42, .5, 40), MAT.brass()); mk.rotation.x = -PI / 2; mk.position.set(4.3, .014, 1.3); scene.add(mk); }
  jobLabel('Tenir la porte', 4.3, 2.9, 1.5, .9);

  // =====================================================================
  // INTÉRIEUR
  // =====================================================================
  // moquette, marbre d'entrée, tapis VIP
  {
    const cm = new THREE.MeshStandardMaterial({ map: TX.carpet().map.clone(), roughness: .95 }); cm.map.repeat.set(39.4 / 2.6, 29.4 / 2.6); cm.map.needsUpdate = true; cm.color.setRGB(.85, .8, .8);
    floor(39.4, 29.4, cm, 0, -15, .01);
    const mm = new THREE.MeshStandardMaterial({ map: TX.marble('cream').map.clone(), roughness: .12 }); mm.map.repeat.set(3, 2.4); mm.map.needsUpdate = true;
    floor(7.6, 4.6, mm, 0, -2.6, .016);
    for (const [w, d, x, z] of [[7.6, .08, 0, -4.88], [.08, 4.6, -3.78, -2.6], [.08, 4.6, 3.78, -2.6]]) floor(w, d, MAT.brass(), x, z, .019);
    const ins = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.15, 48), MAT.brass()); ins.rotation.x = -PI / 2; ins.position.set(0, .02, -2.6); scene.add(ins);
    const star = new THREE.Mesh(new THREE.CircleGeometry(1.0, 8), MAT.marbleDark()); star.rotation.x = -PI / 2; star.rotation.z = PI / 8; star.position.set(0, .018, -2.6); scene.add(star);
    const bm = new THREE.MeshStandardMaterial({ map: TX.marble('cream').map.clone(), roughness: .12 }); bm.map.repeat.set(3, 2.4); bm.map.needsUpdate = true;
    floor(8.2, 5.7, bm, -15.6, -26.85, .016);
    const vr = new THREE.MeshStandardMaterial({ map: TX.vipRug().map.clone(), roughness: .9 }); vr.map.repeat.set(5, 8); vr.map.needsUpdate = true;
    floor(7.4, 12.4, vr, 15.95, -23.45, .018);
  }
  // murs intérieurs : lambris, papier peint, frise, corniche lumineuse
  {
    const runs = [ // [x, z, longueur, rotation] (face visible vers l'intérieur)
      [-19.7, -15, 29.4, PI / 2], [19.7, -15, 29.4, -PI / 2], [0, -29.7, 39.4, 0], [-11.45, -.3, 16.5, PI], [11.45, -.3, 16.5, PI]];
    for (const [x, z, L, r] of runs) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; S.add(g);
      const add = (w, h, d, m, px, py, pz, cast = false) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(px, py, pz); k.castShadow = cast; k.receiveShadow = true; g.add(k); };
      add(L, 1.15, .06, MAT.panel(), 0, .58, .03);
      add(L, .18, .1, MAT.woodDark(), 0, .09, .05);
      add(L, .07, .1, MAT.brass(), 0, 1.18, .05);
      add(L, 4.7, .02, MAT.damask(), 0, 3.55, .01);
      add(L, .45, .12, MAT.woodDark(), 0, 6.1, .06);
      add(L, .06, .14, MAT.brass(), 0, 5.86, .07);
      add(L, .5, .3, MAT.woodDark(), 0, 6.75, .15);
      add(L - .4, .06, .06, glow(0xffb070, 2.2), 0, 6.45, .26);
    }
    // pilastres intérieurs
    const pil = (x, z, r) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; S.add(g);
      for (const [w, h, d, m, y] of [[.7, 1.25, .18, MAT.woodDark(), .62], [.55, 4.6, .14, MAT.marbleDark(), 3.5], [.75, .25, .22, MAT.brass(), 5.9], [.68, .14, .2, MAT.woodDark(), 1.3]]) { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(0, y, d / 2 + .04); k.castShadow = false; k.receiveShadow = true; g.add(k); }
    };
    for (const z of [-6.5, -15.5, -20.5]) pil(-19.7, z, PI / 2);
    for (const z of [-5.5, -8.5, -13.4, -16.9, -27.3]) pil(19.7, z, -PI / 2);
    for (const x of [-11.5, 5.5, 11.2]) pil(x, -29.7, 0);
    for (const x of [-16.5, -7, 7, 16.5]) pil(x, -.3, PI);
  }
  // plafond à caissons, poutres
  {
    const cf = TX.coffer(), m = new THREE.MeshStandardMaterial({ map: cf.map.clone(), normalMap: cf.normal.clone(), roughness: .6 });
    m.map.repeat.set(39.4 / 2.5, 29.4 / 2.5); m.normalMap.repeat.copy(m.map.repeat); m.map.needsUpdate = m.normalMap.needsUpdate = true;
    floor(39.4, 29.4, m, 0, -15, 6.99, { rx: PI / 2, cast: false });
    for (let x = -15; x <= 15; x += 5) box(.4, .32, 29.4, MAT.woodDark(), x, 6.84, -15, { cast: false });
    for (let z = -25; z <= -5; z += 5) box(39.4, .32, .4, MAT.woodDark(), 0, 6.84, z, { cast: false });
  }
  // colonnes (marbre vert, chapiteaux en laiton)
  for (const [x, z] of [[-4.5, -6], [4.5, -6], [-4.5, -19], [4.5, -19]]) {
    box(1.05, .3, 1.05, MAT.marbleDark(), x, .15, z); box(.95, .12, .95, MAT.brass(), x, .36, z);
    lathe([[0, 0], [.42, 0], [.44, .06], [.4, .14], [.38, .2]], MAT.marbleDark(), x, .42, z, 32);
    cyl(.36, .4, 5.6, MAT.marbleDark(), x, 3.2, z, 32);
    for (const y of [1.25, 1.32]) cyl(.405, .405, .04, MAT.brass(), x, y, z, 32, { cast: false });
    lathe([[.36, 0], [.38, .05], [.44, .25], [.55, .45], [.6, .55], [0, .55]], MAT.brass(), x, 6.0, z, 32);
    box(1.3, .3, 1.3, MAT.woodDark(), x, 6.7, z);
    addSolid(x, z, 1, 1);
  }
  // lustres en cristal (une lumière ponctuelle par grand lustre)
  {
    const crystal = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0, metalness: .3, emissive: 0x8a6a48, envMapIntensity: 4 });
    const candle = glow(0xffd8a0, 2.2);
    const cGeo = new THREE.OctahedronGeometry(.045, 0);
    const chand = (x, z, k = 1, light = true) => {
      const y = 5.05;
      cyl(.02, .02, 7 - y - .6 * k, MAT.brass(), x, (7 + y + .6 * k) / 2, z, 6, { cast: false });
      lathe([[0, -.35], [.12, -.3], [.22, -.1], [.18, .05], [.06, .25], [.08, .5], [0, .55]].map(([a, b]) => [a * k, b * k]), MAT.brass(), x, y, z, 24, { cast: false });
      for (const [r, h, n] of [[.95, 0, 14], [.6, .38, 10], [.3, .7, 6]]) {
        const R = r * k, Y = y + h * k;
        put(new THREE.TorusGeometry(R, .025 * k, 6, 40), MAT.brass(), x, Y, z, { rx: PI / 2, cast: false });
        for (let i = 0; i < n; i++) {
          const a = i / n * PI * 2, cx = x + Math.cos(a) * R, cz = z + Math.sin(a) * R;
          cyl(.025 * k, .03 * k, .12 * k, MAT.brass(), cx, Y + .07 * k, cz, 8, { cast: false });
          put(new THREE.SphereGeometry(.03 * k, 8, 6), candle, cx, Y + .16 * k, cz, { s: [1, 1.5, 1], cast: false });
          for (let d = 1; d <= 3; d++) put(cGeo, crystal, x + Math.cos(a + .2) * R, Y - d * .1 * k, z + Math.sin(a + .2) * R, { s: [k, k * 1.6, k], cast: false });
        }
      }
      for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; put(cGeo, crystal, x + Math.cos(a) * .2 * k, y - .45 * k - (i % 3) * .07, z + Math.sin(a) * .2 * k, { s: [k, 1.8 * k, k], cast: false }); }
      if (light) { const l = new THREE.PointLight(0xffcf98, 22 * k, 16, 1.7); l.position.set(x, y - .2, z); scene.add(l); }
    };
    chand(-9, -14); chand(-1, -11.5); chand(8, -12); chand(-3, -22.8, 1.1); chand(16, -23.3, .8);
  }
  // appliques murales
  {
    const shade = new THREE.MeshStandardMaterial({ color: 0xf2e2c4, emissive: 0xffb070, emissiveIntensity: 1.4, roughness: .8, side: THREE.DoubleSide });
    const sconce = (x, z, r) => {
      const g = new THREE.Group(); g.position.set(x, 3.7, z); g.rotation.y = r; S.add(g);
      const a = (geo, m, px, py, pz) => { const k = new THREE.Mesh(geo, m); k.position.set(px, py, pz); k.castShadow = false; g.add(k); };
      a(new THREE.BoxGeometry(.18, .4, .04), MAT.brass(), 0, 0, .05);
      for (const s of [-1, 1]) {
        a(new THREE.CylinderGeometry(.015, .015, .3), MAT.brass(), s * .13, .05, .18);
        a(new THREE.CylinderGeometry(.07, .12, .16, 16, 1, true), shade, s * .22, .24, .26);
      }
    };
    for (const z of [-9.5, -18.2, -24]) sconce(-19.67, z, PI / 2);
    for (const z of [-15.1]) sconce(19.67, z, -PI / 2);
    for (const x of [-8.5, 8.3]) sconce(x, -29.67, 0);
    for (const x of [-11.8, 11.8]) sconce(x, -.33, PI);
  }

  // ---- plantes d'intérieur (palmiers en jardinière de laiton) ----
  for (const [x, z] of [[-18.8, -1.2], [18.8, -1.2]]) {
    lathe([[0, 0], [.36, 0], [.4, .05], [.44, .8], [.48, .84], [0, .84]], MAT.brass(), x, 0, z, 24);
    const leaf = new THREE.MeshStandardMaterial({ color: 0x2a5230, roughness: .6, side: THREE.DoubleSide });
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * PI * 2, sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.4, .16, 1.05, 0); sh.quadraticCurveTo(.4, -.16, 0, 0);
      const g = new THREE.ShapeGeometry(sh, 6), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const lx = p.getX(k), ly = p.getY(k); p.setZ(k, -lx * lx * .4 + Math.abs(ly) * .4); }
      g.rotateX(-PI / 2); g.rotateZ(.5 + (i % 3) * .2); g.computeVertexNormals();
      put(g, leaf, x, .9 + (i % 4) * .18, z, { ry: a });
    }
    cyl(.04, .06, 1.2, MAT.leather(0x4a3424), x, 1.2, z, 6);
    addSolid(x, z, .9, .9);
  }

  // =====================================================================
  // GUICHET (caisse grillagée)
  // =====================================================================
  {
    const x0 = -14;
    box(6.4, 1.1, 1.1, MAT.panel(), x0, .55, -6); addSolid(x0, -6, 6.4, 1.2);
    box(6.5, .14, 1.0, MAT.brassDark(), x0, .07, -5.95);
    box(6.6, .08, 1.35, MAT.marbleDark(), x0, 1.14, -6);
    box(6.4, .05, .1, MAT.brass(), x0, 1.2, -5.36);
    // grille en laiton avec trois guichets cintrés
    const rod = new THREE.CylinderGeometry(.012, .012, 1, 6);
    for (let x = x0 - 3.15; x <= x0 + 3.16; x += .11) {
      const nearW = [-2.1, 0, 2.1].some(c => Math.abs(x - (x0 + c)) < .45);
      const yb = nearW ? 2.25 : 1.18, h = 3.3 - yb;
      put(rod, MAT.brass(), x, yb + h / 2, -6.25, { s: [1, h, 1], cast: false });
    }
    for (const c of [-2.1, 0, 2.1]) {
      put(new THREE.TorusGeometry(.45, .025, 6, 20, PI), MAT.brass(), x0 + c, 2.0, -6.25, { cast: false });
      box(.9, .05, .3, MAT.brass(), x0 + c, 1.2, -6.15);
      box(.04, .8, .04, MAT.brass(), x0 + c - .45, 1.6, -6.25); box(.04, .8, .04, MAT.brass(), x0 + c + .45, 1.6, -6.25);
    }
    box(6.5, .08, .1, MAT.brass(), x0, 3.3, -6.25);
    box(6.6, .55, .25, MAT.woodDark(), x0, 3.62, -6.25);
    plaque('Caisse', 2.2, .42, x0, 3.62, -6.1, 0, { size: .62 });
    // côtés de la cage, fond lambrissé, coffre-fort
    for (const s of [-1, 1]) { box(.12, 3.9, 3.1, MAT.panel(), x0 + s * 3.22, 1.95, -7.65); addSolid(x0 + s * 3.22, -7.65, .15, 3.1); }
    box(6.4, 3.9, .3, MAT.panel(), x0, 1.95, -9.2); addSolid(x0, -9.2, 6.4, .3);
    const vd = new THREE.Group(); vd.position.set(x0 + 1.6, 1.55, -9.02); S.add(vd);
    const vm = (geo, m, x, y, z, rx = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.rotation.x = rx; k.castShadow = false; vd.add(k); };
    vm(new THREE.CylinderGeometry(.95, .95, .12, 40), MAT.chrome(), 0, 0, .06, PI / 2);
    vm(new THREE.TorusGeometry(.95, .07, 10, 40), MAT.brass(), 0, 0, .12);
    vm(new THREE.CylinderGeometry(.18, .18, .12, 20), MAT.brass(), 0, 0, .2, PI / 2);
    for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .7, 8), MAT.brass()); k.rotation.z = i / 6 * PI; k.position.z = .26; vd.add(k); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; vm(new THREE.SphereGeometry(.04, 8, 6), MAT.brass(), Math.cos(a) * .8, Math.sin(a) * .8, .14); }
    // casiers derrière la caisse
    box(2.2, 1.0, .45, MAT.wood(), x0 - 1.6, 1.4, -8.8);
    for (let k = 0; k < 8; k++) box(.24, .12, .02, MAT.brass(), x0 - 2.45 + (k % 4) * .55, 1.2 + Math.floor(k / 4) * .4, -8.57);
    npc(x0, -7.4, 'Guichetier', PI, '#2a2a36');
    station(-14, -4.6, 2.4, 'échanger tes billets au guichet', 'guichet');
  }

  // =====================================================================
  // GARDE-ROBE (près de l'entrée) et CLASSEMENT
  // =====================================================================
  {
    box(.4, 2.6, 2.4, MAT.panel(), -19.5, 1.3, -2.6); addSolid(-19.5, -2.6, .4, 2.4);
    box(.5, .2, 2.6, MAT.woodDark(), -19.45, 2.7, -2.6);
    put(new THREE.PlaneGeometry(1.5, 2.0), MAT.mirror(), -19.28, 1.45, -2.6, { ry: PI / 2, cast: false });
    for (const [w, h, y, z] of [[.06, 2.12, 1.45, -3.38], [.06, 2.12, 1.45, -1.82], [.06, .06, 2.48, -2.6], [.06, .06, .42, -2.6]]) box(.06, h, w === .06 && h === .06 ? 1.62 : .06, MAT.brass(), -19.26, y, z);
    // portant à manteaux
    const rx = -18.9;
    for (const z of [-.6, -4.6]) { lathe([[0, 0], [.2, 0], [.04, .08], [.03, 1.9], [0, 1.9]], MAT.brass(), rx, 0, z, 12); }
    put(new THREE.CylinderGeometry(.02, .02, 4.1, 8), MAT.brass(), rx, 1.85, -2.6, { rx: PI / 2, cast: false });
    const coat = [0x1a1c24, 0x3a2418, 0x5a1a24, 0x24322a, 0x2a2a2e];
    for (let i = 0; i < 5; i++) {
      const z = (i < 2 ? -.95 - i * .4 : -4.25 + (i - 2) * .4), cm = T2(coat[i]);
      put(new THREE.CapsuleGeometry(.2, .7, 4, 10), cm, rx, 1.25, z, { s: [.55, 1, 1] });
      put(new THREE.TorusGeometry(.06, .01, 6, 12, PI), MAT.chrome(), rx, 1.8, z, { ry: PI / 2, cast: false });
    }
    plaque('Garde-robe', 1.6, .32, -19.55, 3.0, -2.6, PI / 2, { italic: true, size: .6 });
    station(-18.2, -2.6, 2, 'ouvrir la garde-robe (tenue, chapeau, progression)', 'wardrobe');
  }
  function T2(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: .85 }); }
  W.boardCanvas = canvas(512, 640);
  W.boardTex = new THREE.CanvasTexture(W.boardCanvas); W.boardTex.colorSpace = THREE.SRGBColorSpace; W.boardTex.anisotropy = 8;
  {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshBasicMaterial({ map: W.boardTex, color: new THREE.Color(1.05, 1.05, 1.05) })); bm.position.set(19.62, 3, -3); bm.rotation.y = -PI / 2; scene.add(bm);
    box(.12, 4.3, 3.5, MAT.woodDark(), 19.7, 3, -3);
    for (const [h, d, y, z] of [[.1, 3.5, 5.12, -3], [.1, 3.5, .88, -3], [4.3, .1, 3, -4.72], [4.3, .1, 3, -1.28]]) box(.1, h, d, MAT.brass(), 19.6, y, z);
    drawBoard(W, []);
  }

  // =====================================================================
  // TICKETS À GRATTER (kiosque)
  // =====================================================================
  {
    const x = -19.1, z = -11;
    box(1.6, .95, 1, MAT.panel(), x, .475, z); addSolid(x, z, 1.6, 1);
    box(1.7, .06, 1.1, MAT.marbleDark(), x, .98, z);
    box(1.4, .5, .8, MAT.glass(), x, 1.26, z, { cast: false });
    const tk = textTex(256, 128, (c, w, h) => { c.fillStyle = '#1a1210'; c.fillRect(0, 0, w, h); const cols = ['#c9a24a', '#8e2538', '#2a5a6a', '#d8c8a0', '#5a3a7a']; for (let i = 0; i < 10; i++) { c.fillStyle = cols[i % 5]; c.fillRect(10 + (i % 5) * 48, 12 + Math.floor(i / 5) * 58, 40, 50); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(16 + (i % 5) * 48, 30 + Math.floor(i / 5) * 58, 28, 14); } });
    put(new THREE.PlaneGeometry(1.3, .65), new THREE.MeshStandardMaterial({ map: tk, roughness: .5 }), x, 1.015, z, { rx: -PI / 2, cast: false });
    // présentoir lumineux
    box(.12, 2.2, 1.1, MAT.woodDark(), x - .7, 1.1, z);
    const sg = textTex(512, 160, (c, w, h) => { c.fillStyle = '#0d0a0a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a24a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.font = `italic 700 76px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd890'; c.shadowColor = '#ff9a40'; c.shadowBlur = 16; c.fillText('Grattage', w / 2, h / 2 + 4); });
    put(new THREE.PlaneGeometry(1.5, .47), new THREE.MeshBasicMaterial({ map: sg, color: new THREE.Color(1.5, 1.45, 1.4) }), x - .63, 2.55, z, { ry: PI / 2, cast: false });
    station(-17.6, -11, 1.8, 'acheter un ticket à gratter', 'scratch');
  }

  // =====================================================================
  // CROUPIERS (les tables elles-mêmes sont construites par js/table3d/)
  // =====================================================================
  npc(-9, -16.6, 'Croupier'); station(-9, -14, 4, 'jouer à la roulette', 'roulette'); addSolid(-9, -14, 5.9, 3.6);
  npc(-1, -14.2, 'Croupière', PI, '#151515'); station(-1, -11.5, 3.6, 'jouer au blackjack', 'blackjack'); addSolid(-1, -11.5, 4.2, 4.2);
  npc(8, -14.9, 'Croupier'); station(8, -12, 4.4, 's\'asseoir au poker', 'poker'); addSolid(8, -12, 6.4, 4.4);
  [-4, -7, -10].forEach(z => { addSolid(19.1, z, 1.4, 1.4); station(17.6, z, 1.6, 'jouer à la machine à sous', 'slots'); });
  addSolid(-1, -27.6, 3, 2); station(-1, -25.8, 2.6, 'lancer la roue de la fortune', 'fortune');
  npc(-9, -25, 'Croupier'); addSolid(-9, -23, 3.8, 2.6); station(-9, -23, 3, 'jouer aux dés', 'dice');
  npc(3.5, -23.8, 'Croupière'); addSolid(3.5, -22, 2.2, 2.2); station(3.5, -22, 2.6, 'jouer au plus ou moins', 'hilo');

  // =====================================================================
  // BAR
  // =====================================================================
  {
    const bx = -15.5, bz = -27;
    // comptoir : façade capitonnée en cuir, dessus en bois et marbre, repose-pieds en laiton
    box(7, 1.0, 1.0, MAT.wood(), bx, .5, bz + .05); addSolid(bx, bz, 7, 1.2);
    for (let i = 0; i < 7; i++) box(.92, .66, .06, MAT.leather(0x3a0e12), bx - 3 + i, .55, bz + .57);
    box(7.3, .07, 1.3, MAT.wood(), bx, 1.04, bz + .05); box(7.3, .04, 1.1, MAT.marbleDark(), bx, 1.095, bz);
    put(new THREE.CylinderGeometry(.03, .03, 7, 10), MAT.brass(), bx, .22, bz + .82, { rz: PI / 2, cast: false });
    for (let i = 0; i < 6; i++) box(.04, .2, .26, MAT.brass(), bx - 3 + i * 1.2, .2, bz + .7, { cast: false });
    // pompes à bière
    for (const k of [-.6, 0, .6]) { cyl(.025, .03, .38, MAT.chrome(), bx + 1.6 + k * .5, 1.31, bz - .2, 10); cyl(.02, .03, .2, MAT.lacquer(), bx + 1.6 + k * .5, 1.6, bz - .2, 8); }
    // tabourets
    for (const x of [-18.6, -17.4, -13.6, -12.4]) {
      lathe([[0, 0], [.24, 0], [.24, .03], [.05, .06], [.04, .7], [.06, .72], [0, .72]], MAT.brass(), x, 0, bz + 1.05, 16);
      put(new THREE.TorusGeometry(.17, .015, 6, 20), MAT.brass(), x, .3, bz + 1.05, { rx: PI / 2, cast: false });
      lathe([[0, 0], [.2, 0], [.22, .04], [.21, .1], [.15, .13], [0, .13]], MAT.leather(0x3a0e12), x, .72, bz + 1.05, 20);
    }
    // arrière-bar : meuble en bois, étagères rétroéclairées, bouteilles, miroir
    box(7, 3.5, .4, MAT.wood(), bx, 1.75, -29.5); addSolid(bx, -29.5, 7, .4);
    box(7.2, .3, .6, MAT.woodDark(), bx, 3.6, -29.45);
    box(6.4, 1.9, .02, glow(0xffa860, 1.15), bx, 2.35, -29.28, { cast: false });
    put(new THREE.PlaneGeometry(6.4, .6), MAT.mirror(), bx, 1.1, -29.28, { cast: false });
    for (const y of [1.55, 2.2, 2.85]) { box(6.5, .04, .36, MAT.glass(), bx, y, -29.12, { cast: false }); box(6.5, .02, .02, glow(0xffd0a0, 2.4), bx, y - .03, -28.95, { cast: false }); }
    for (const s of [-1, 1]) box(.25, 3.3, .5, MAT.woodDark(), bx + s * 3.3, 1.75, -29.25);
    const bottleCols = [0x2a5a2a, 0x6a3a10, 0x8a6a20, 0x3a1a1a, 0xc8c0b0, 0x1a2a4a, 0x7a1a20];
    const bmats = bottleCols.map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .05, metalness: 0, clearcoat: 1, envMapIntensity: 2 }));
    const bgeo = new THREE.LatheGeometry([[0, 0], [.05, 0], [.055, .02], [.055, .2], [.045, .25], [.018, .3], [.018, .38], [.022, .4], [0, .4]].map(p => V2(p[0], p[1])), 12);
    const R = rng(77);
    for (const y of [1.57, 2.22, 2.87]) for (let x = bx - 3.05; x < bx + 3.1; x += .16 + R() * .06) { const s = .8 + R() * .45; put(bgeo, bmats[Math.floor(R() * bmats.length)], x, y, -29.15 + R() * .1, { s: [1, s, 1], cast: false }); }
    // enseigne néon « Bar »
    const bt = textTex(512, 200, (c, w, h) => { c.font = `italic 700 150px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffa040'; c.shadowBlur = 24; c.strokeStyle = '#ffc070'; c.lineWidth = 8; c.strokeText('Bar', w / 2, h / 2); c.shadowBlur = 4; c.lineWidth = 3; c.strokeStyle = '#fff4e0'; c.strokeText('Bar', w / 2, h / 2); });
    put(new THREE.PlaneGeometry(2.2, .86), new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, color: new THREE.Color(2.4, 2.1, 1.8) }), bx, 4.35, -29.62, { cast: false });
    npc(bx, -28.4, 'Barman', PI, '#e8e2d6');
    station(-15.5, -25.6, 2.4, 'commander au bar', 'bar');
  }

  // =====================================================================
  // SALON VIP
  // =====================================================================
  {
    const br = MAT.brass(), rope = MAT.velvet(0x4a0a26);
    const post = (x, z) => lathe([[0, 0], [.2, 0], [.2, .04], [.07, .07], [.04, .14], [.035, .95], [.06, .98], [.065, 1.04], [0, 1.1]], br, x, 0, z, 16);
    const ropeTo = (x1, z1, x2, z2) => { const a = new THREE.Vector3(x1, .98, z1), b = new THREE.Vector3(x2, .98, z2), m = a.clone().lerp(b, .5); m.y = .66; put(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 20, .028, 6), rope, 0, 0, 0); };
    for (const [x, z] of [[12, -17], [14, -17], [16, -17], [17.9, -17], [19.7, -17], [12, -21], [12, -23.25], [12, -25.5], [12, -27.6], [12, -29.7]]) post(x, z);
    ropeTo(12, -17, 14, -17); ropeTo(14, -17, 16, -17); ropeTo(16, -17, 17.9, -17); ropeTo(17.9, -17, 19.7, -17);
    ropeTo(12, -21, 12, -23.25); ropeTo(12, -23.25, 12, -25.5); ropeTo(12, -25.5, 12, -27.6); ropeTo(12, -27.6, 12, -29.7);
    addSolid(15.85, -17, 7.7, .3); addSolid(12, -23.3, .3, 4.6); addSolid(12, -27.6, .3, 4.2);
    W.vipGate = addSolid(12, -19, .3, 3.8, 'vip');
    // arche d'entrée en laiton et enseigne
    for (const s of [-1, 1]) { box(.3, 3.4, .3, MAT.marbleDark(), 12, 1.7, -19 + s * 2.05); box(.36, .1, .36, br, 12, 3.42, -19 + s * 2.05); }
    put(new THREE.TorusGeometry(2.05, .1, 10, 40, PI), br, 12, 3.45, -19, { ry: PI / 2 });
    plaque('Salon privé', 2.2, .42, 12.1, 4.15, -19, PI / 2, { italic: true, size: .6 });
    plaque('Salon privé', 2.2, .42, 11.9, 4.15, -19, -PI / 2, { italic: true, size: .6 });
    // tentures de velours
    const drape = (w, h, x, z, r) => {
      const g = new THREE.PlaneGeometry(w, h, Math.round(w * 14), 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * .06 + Math.sin(p.getX(i) * 23) * .015);
      g.computeVertexNormals(); put(g, MAT.velvet(0x4a0a1e), x, h / 2 + .05, z, { ry: r, cast: false });
    };
    drape(7.2, 6.4, 15.95, -29.55, 0);
    drape(1.6, 6.4, 19.55, -18.2, -PI / 2); drape(1.4, 6.4, 19.55, -27.0, -PI / 2);
    // canapés Chesterfield en velours
    const sofa = (x, z) => {
      const v = MAT.velvet(0x420818);
      put(new THREE.BoxGeometry(1.0, .3, 2.2), v, x + .05, .32, z);
      put(new THREE.CapsuleGeometry(.14, 1.95, 4, 10), v, x + .25, .52, z, { rx: PI / 2 });
      put(new THREE.BoxGeometry(.32, .78, 2.4), v, x - .44, .62, z);
      put(new THREE.CapsuleGeometry(.17, 2.1, 4, 12), v, x - .44, 1.02, z, { rx: PI / 2 });
      for (const s of [-1, 1]) { put(new THREE.BoxGeometry(1.15, .45, .26), v, x, .48, z + s * 1.12); put(new THREE.CapsuleGeometry(.14, .9, 4, 10), v, x, .72, z + s * 1.12, { rz: PI / 2 }); }
      box(1.1, .16, 2.3, MAT.woodDark(), x, .12, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(.03, .02, .08, br, x + sx * .5, .04, z + sz * 1.1, 8);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) put(new THREE.SphereGeometry(.018, 6, 4), br, x - .27, .65 + j * .22, z - .9 + i * .45, { cast: false });
      addSolid(x, z, 1.2, 2.4);
    };
    sofa(13.6, -27.5); sofa(13.6, -23);
    // guéridons avec flûtes de champagne
    for (const z of [-25.25, -20.6]) {
      lathe([[0, 0], [.22, 0], [.22, .03], [.04, .06], [.03, .55], [0, .55]], br, 13.7, 0, z, 16);
      cyl(.32, .32, .04, MAT.marbleDark(), 13.7, .57, z, 28);
      for (const d of [-.08, .1]) { lathe([[0, 0], [.035, 0], [.006, .01], [.005, .1], [.022, .13], [.028, .24], [0, .24]], MAT.glass(), 13.7 + d, .59, z + d * .6, 10, { cast: false }); }
    }
    // lampadaire
    lathe([[0, 0], [.18, 0], [.04, .05], [.02, 1.6], [0, 1.6]], br, 13.1, 0, -29, 12);
    lathe([[.12, 0], [.24, -.0], [.18, .3], [.1, .3]], new THREE.MeshStandardMaterial({ color: 0xf2e2c4, emissive: 0xffb070, emissiveIntensity: 1.6, side: THREE.DoubleSide }), 13.1, 1.45, -29, 16, { cast: false });
    npc(11.2, -19, 'Videur', -PI / 2, '#101014');
    station(10.5, -19, 1.6, 'parler au videur du salon VIP', 'vipgate');
    // machines à sous VIP : collisions (le meuble est construit par js/table3d/)
    addSolid(19.1, -21, 1.4, 1.4); station(17.6, -21, 1.6, 'jouer à la machine VIP (mises x10)', 'slotsvip', { vip: 1 });
    addSolid(19.1, -24, 1.4, 1.4); station(17.6, -24, 1.6, 'jouer à la machine VIP (mises x10)', 'slotsvip', { vip: 1 });
    // la Fusée : borne art déco avec écran et maquette chromée
    const fx = 16, fz = -28.4;
    box(2, .9, 1.7, MAT.lacquer(), fx, .45, fz); addSolid(fx, fz, 2, 2);
    box(2.1, .06, 1.8, br, fx, .93, fz); box(2.04, .12, 1.74, br, fx, .06, fz);
    box(1.6, 1.4, .25, MAT.lacquer(), fx, 1.65, fz - .55);
    const scr = textTex(512, 400, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a0d24'); g.addColorStop(1, '#1a0a1e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(120,140,220,.25)'; c.lineWidth = 1; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.strokeStyle = '#ffb060'; c.lineWidth = 6; c.shadowColor = '#ff8a30'; c.shadowBlur = 12; c.beginPath(); for (let x = 0; x <= w * .8; x += 4) { const t = x / (w * .8); c.lineTo(30 + x, h - 40 - Math.pow(t, 2.2) * (h - 140)); } c.stroke();
      c.shadowBlur = 0; c.font = `700 92px ${SERIF}`; c.textAlign = 'center'; c.fillStyle = '#ffe0a0'; c.fillText('× 2,47', w / 2, 110);
      c.font = `600 28px ${SANS}`; c.fillStyle = '#b8b0d8'; c.fillText('LA FUSÉE', w / 2, 150);
    });
    put(new THREE.PlaneGeometry(1.36, 1.06), new THREE.MeshBasicMaterial({ map: scr, color: new THREE.Color(1.25, 1.25, 1.25) }), fx, 1.67, fz - .42, { cast: false });
    for (const [w, h, x, y] of [[1.66, .06, 0, 2.37], [1.66, .06, 0, .97], [.06, 1.4, -.8, 1.67], [.06, 1.4, .8, 1.67]]) box(w, h, .3, br, fx + x, y, fz - .55);
    const rk = new THREE.Group(); rk.position.set(fx, 2.42, fz - .55); scene.add(rk);
    const rkm = (geo, m, y = 0) => { const k = new THREE.Mesh(geo, m); k.position.y = y; k.castShadow = true; rk.add(k); return k; };
    rkm(new THREE.CylinderGeometry(.3, .36, .14, 24), br, .07);
    const body = new THREE.Group(); body.position.y = .2; rk.add(body);
    const bdy = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.13, 0], [.16, .1], [.17, .4], [.15, .7], [.1, .88], [0, 1.0]].map(p => V2(p[0], p[1])), 28), MAT.chrome()); bdy.castShadow = true; body.add(bdy);
    const win = new THREE.Mesh(new THREE.SphereGeometry(.055, 16, 10), new THREE.MeshStandardMaterial({ color: 0x8ab8ff, emissive: 0x2a5aaa, roughness: .1 })); win.position.set(0, .55, .15); win.scale.z = .4; body.add(win);
    const finM = new THREE.MeshStandardMaterial({ color: 0x8e1a28, metalness: .4, roughness: .3 });
    for (let i = 0; i < 3; i++) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(.18, -.06); sh.lineTo(.2, -.22); sh.lineTo(0, .22); sh.closePath(); const f = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .02, bevelEnabled: false }), finM); f.position.y = .2; f.rotation.y = i / 3 * PI * 2; f.translateX(.13); f.translateZ(-.01); body.add(f); }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.05, .14, 16), finM); tip.position.y = 1.02; body.add(tip);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.08, .22, 12), glow(0xff8a30, 3)); flame.rotation.x = PI; flame.position.y = -.08; body.add(flame);
    W.spin.push([body, .5]);
    plaque('La Fusée', 1.5, .3, fx, 3.65, fz - .52, 0, { italic: true, size: .62 });
  }

  // =====================================================================
  // DEHORS : lampadaires, mobilier urbain, petits boulots
  // =====================================================================
  const lamp = (x, z, light) => {
    const ir = MAT.iron();
    lathe([[0, 0], [.28, 0], [.28, .1], [.2, .16], [.17, .55], [.1, .65], [.08, .7]], ir, x, 0, z, 12);
    lathe([[.08, 0], [.065, 3.4], [.09, 3.45], [.06, 3.55], [.05, 3.9], [0, 3.9]], ir, x, .7, z, 10);
    // lanterne
    lathe([[0, 0], [.06, 0], [.14, .12], [.2, .45], [.18, .5], [0, .5]], glow(0xffd090, 2.4), x, 4.6, z, 8, { cast: false });
    lathe([[.22, 0], [.24, .02], [.12, .2], [.05, .3], [.03, .42], [0, .45]], ir, x, 5.08, z, 8);
    lathe([[0, 0], [.08, 0], [.14, .14], [0, .14]], ir, x, 4.48, z, 8);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; box(.015, .5, .015, ir, x + Math.cos(a) * .17, 4.85, z + Math.sin(a) * .17, { cast: false }); }
    if (light) { const l = new THREE.PointLight(0xffc88a, 20, 15, 1.8); l.position.set(x, 4.75, z); scene.add(l); }
  };
  for (const x of [-30, -14, 14, 30]) { lamp(x, 8.6, true); addSolid(x, 8.6, .3, .3); }
  for (const x of [-50, 50]) { lamp(x, 8.6, false); }
  for (const x of [-38, -20, 0, 20, 38]) { lamp(x, 19.4, false); }
  // bornes anti-stationnement le long de la bordure
  for (let x = -40; x <= 40; x += 2.6) if (Math.abs(x) > 3.5 && ![-30, -14, 14, 30].some(l => Math.abs(l - x) < 1)) lathe([[0, 0], [.07, 0], [.07, .7], [.08, .72], [.06, .8], [0, .84]], MAT.iron(), x, 0, 9.05, 8);
  // arbres d'alignement (trottoir d'en face) et dans les squares
  const leafM = new THREE.MeshStandardMaterial({ color: 0x1e3420, roughness: .85, flatShading: true });
  const tree = (x, z, sc = 1, solid = true) => {
    cyl(.11 * sc, .16 * sc, 3.2 * sc, MAT.leather(0x3a3028), x, 1.6 * sc, z, 8);
    const R = rng(Math.round(x * 13 + z * 7));
    for (let i = 0; i < 7; i++) {
      const g = new THREE.IcosahedronGeometry((.9 + R() * .6) * sc, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3().fromBufferAttribute(p, k), n = 1 + (fbm((v.x + 9) / 18, (v.y + v.z + 9) / 18, 8, 2) - .5) * .5; p.setXYZ(k, v.x * n, v.y * n, v.z * n); }
      g.computeVertexNormals();
      put(g, leafM, x + (R() - .5) * 1.6 * sc, (3.3 + R() * 1.4) * sc, z + (R() - .5) * 1.6 * sc);
    }
    box(1.1, .02, 1.1, MAT.iron(), x, .012, z, { cast: false });
    if (solid) addSolid(x, z, .4, .4);
  };
  for (const x of [-30, -10, 10, 30]) tree(x + 3, 21.6);
  tree(-25.5, 4.9, .9); tree(25.5, 2.2, .9);
  // bancs
  const bench = (x, z, r) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; S.add(g);
    const a = (w, h, d, m, px, py, pz, rx = 0) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(px, py, pz); k.rotation.x = rx; k.castShadow = true; k.receiveShadow = true; g.add(k); };
    for (let i = 0; i < 4; i++) a(1.8, .04, .1, MAT.wood(), 0, .45, -.18 + i * .12);
    for (let i = 0; i < 3; i++) a(1.8, .1, .04, MAT.wood(), 0, .62 + i * .13, .26, -.15);
    for (const s of [-1, 1]) { a(.05, .45, .5, MAT.iron(), s * .8, .22, 0); a(.05, .5, .05, MAT.iron(), s * .8, .7, .25, -.15); }
  };
  bench(-36, 1.4, 0); bench(36, 1.4, 0); bench(-16, 20.4, PI);
  // poubelles (cerceau vert et sac transparent)
  for (const [x, z] of [[-11.5, 8.4], [11.5, 8.4], [-26, 19.6]]) {
    cyl(.03, .03, .9, MAT.iron(), x, .45, z, 6);
    put(new THREE.TorusGeometry(.24, .02, 6, 20), new THREE.MeshStandardMaterial({ color: 0x2a4a32, roughness: .5 }), x, .88, z + .25, { rx: PI / 2 });
    put(new THREE.CylinderGeometry(.24, .2, .7, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xa8b0a0, roughness: .3, transparent: true, opacity: .55, side: THREE.DoubleSide }), x, .55, z + .25, { cast: false });
  }
  // colonne Morris avec affiches
  {
    const x = 22, z = 21.6;
    const post = textTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#d8d0b8'; c.fillRect(0, 0, w, h);
      const ads = [['Ce soir', 'Grand tournoi de poker', '#7a1020'], ['Le Grand Flambeur', 'Ouvert toute la nuit', '#14100c'], ['Matelas', 'Soldes -70 %', '#c9a24a'], ['Cirque d\'hiver', 'Dernières dates', '#1a3a5a']];
      ads.forEach(([t, s, col], i) => { const x0 = i * w / 4 + 8, ww = w / 4 - 16; c.fillStyle = col; c.fillRect(x0, 20, ww, h - 40); c.fillStyle = i === 2 ? '#1a1210' : '#f2e6c8'; c.textAlign = 'center'; c.font = `italic 700 40px ${SERIF}`; c.fillText(t, x0 + ww / 2, 150, ww - 20); c.font = `600 26px ${SANS}`; c.fillText(s, x0 + ww / 2, 220, ww - 20); c.strokeStyle = c.fillStyle; c.lineWidth = 2; c.strokeRect(x0 + 14, 34, ww - 28, h - 68); });
    });
    post.wrapS = THREE.RepeatWrapping;
    put(new THREE.CylinderGeometry(.62, .62, 2.6, 32, 1, true), new THREE.MeshStandardMaterial({ map: post, roughness: .8 }), x, 1.75, z);
    cyl(.7, .72, .45, new THREE.MeshStandardMaterial({ color: 0x1e3a2a, roughness: .5 }), x, .22, z, 24);
    lathe([[.7, 0], [.76, .06], [.7, .14], [.5, .4], [.18, .6], [.06, .8], [0, .85]], new THREE.MeshStandardMaterial({ color: 0x1e3a2a, roughness: .5 }), x, 3.05, z, 24);
    addSolid(x, z, 1.4, 1.4);
  }
  // kiosque à journaux
  {
    const x = -20, z = 21.4, gm = new THREE.MeshStandardMaterial({ color: 0x1e3a2a, roughness: .5 });
    cyl(1.0, 1.0, 2.4, gm, x, 1.2, z, 8); cyl(1.35, 1.2, .2, gm, x, 2.5, z, 8);
    lathe([[1.3, 0], [1.1, .3], [.5, .9], [.1, 1.2], [0, 1.3]], gm, x, 2.6, z, 8);
    const kt = textTex(512, 128, (c, w, h) => { c.fillStyle = '#1e3a2a'; c.fillRect(0, 0, w, h); c.font = `700 64px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8d8a8'; c.fillText('JOURNAUX', w / 2, h / 2); });
    put(new THREE.PlaneGeometry(1.6, .4), new THREE.MeshStandardMaterial({ map: kt, emissiveMap: kt, emissive: 0x666666 }), x, 2.15, z - 1.0, { ry: PI, cast: false });
    const mg = textTex(512, 256, (c, w, h) => { const R = rng(3); for (let i = 0; i < 24; i++) { c.fillStyle = `hsl(${R() * 360},45%,${30 + R() * 30}%)`; c.fillRect((i % 8) * 64 + 3, Math.floor(i / 8) * 85 + 3, 58, 79); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect((i % 8) * 64 + 8, Math.floor(i / 8) * 85 + 10, 48, 10); } });
    put(new THREE.PlaneGeometry(1.5, .8), new THREE.MeshStandardMaterial({ map: mg, emissiveMap: mg, emissive: 0x555555 }), x, 1.35, z - 1.02, { ry: PI, cast: false });
    addSolid(x, z, 2.2, 2.2);
  }

  // ---- panneau des petits boulots ----
  {
    const jb = textTex(768, 576, (x, w, h) => {
      x.fillStyle = '#efe4cc'; x.fillRect(0, 0, w, h);
      const R = rng(5); for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(120,90,50,${R() * .06})`; x.fillRect(R() * w, R() * h, 2, 2); }
      x.fillStyle = '#2a1410'; x.font = `italic 700 62px ${SERIF}`; x.textAlign = 'center'; x.fillText('Petits boulots', w / 2, 84);
      x.strokeStyle = '#8c6e2c'; x.lineWidth = 2; x.beginPath(); x.moveTo(140, 108); x.lineTo(w - 140, 108); x.stroke();
      x.font = `600 32px ${SANS}`; x.textAlign = 'left';
      [['Ramasser les déchets', '3 $'], ['Chasser un pigeon', '2 $'], ['Faire la statue', '2 $ / s'], ['Laver une voiture', '25 $ · niv. 2'], ['Ramasser un caca', '1 $ · niv. 3'], ['Tourner la pancarte', '1 $ / tour · niv. 4'], ['Tenir la porte', '8 $ · niv. 5']]
        .forEach(([t, p], i) => { const y = 166 + i * 56; x.fillStyle = '#2a1410'; x.fillText(t, 56, y); x.textAlign = 'right'; x.fillStyle = '#7a1a20'; x.fillText(p, w - 56, y); x.textAlign = 'left'; x.strokeStyle = 'rgba(42,20,16,.18)'; x.setLineDash([3, 6]); x.beginPath(); x.moveTo(56, y + 14); x.lineTo(w - 56, y + 14); x.stroke(); x.setLineDash([]); });
    });
    const x = -8, z = 6;
    for (const s of [-1, 1]) box(.14, 2.9, .14, MAT.wood(), x + s * 1.55, 1.45, z);
    box(3.3, 2.4, .1, MAT.woodDark(), x, 2.05, z - .02);
    put(new THREE.PlaneGeometry(3, 2.25), new THREE.MeshStandardMaterial({ map: jb, roughness: .85, emissiveMap: jb, emissive: new THREE.Color(.12, .11, .1) }), x, 2.05, z + .04, { cast: false });
    const roofG = new THREE.Shape(); roofG.moveTo(-1.8, 0); roofG.lineTo(1.8, 0); roofG.lineTo(0, .45); roofG.closePath();
    put(new THREE.ExtrudeGeometry(roofG, { depth: .5, bevelEnabled: false }), MAT.woodDark(), x, 3.28, z - .25);
    box(.3, .1, .14, MAT.iron(), x, 3.22, z + .25); cyl(.06, .1, .12, glow(0xffd8a0, 3), x, 3.15, z + .32, 10, { cast: false });
    addSolid(-8, 6, 2.8, .3);
  }

  // ---- voitures à laver ----
  {
    const prof = new THREE.Shape();
    const wr = .42;
    prof.moveTo(-2.2, .32); prof.lineTo(-1.35 - wr - .04, .32); prof.absarc(-1.35, .36, wr + .05, PI, 0, true); prof.lineTo(1.35 - wr - .05, .32);
    prof.absarc(1.35, .36, wr + .05, PI, 0, true); prof.lineTo(2.2, .32);
    prof.bezierCurveTo(2.3, .4, 2.3, .72, 2.18, .8); prof.lineTo(1.0, .95); prof.lineTo(-1.8, 1.0);
    prof.lineTo(-2.15, .95); prof.bezierCurveTo(-2.28, .85, -2.3, .45, -2.2, .32);
    const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: 1.62, bevelEnabled: true, bevelThickness: .1, bevelSize: .06, bevelSegments: 4, curveSegments: 10 }); bodyGeo.translate(0, 0, -.81);
    const gl = new THREE.Shape(); gl.moveTo(.95, .96); gl.bezierCurveTo(.45, 1.22, .15, 1.36, -.1, 1.37); gl.lineTo(-.98, 1.37); gl.bezierCurveTo(-1.28, 1.34, -1.55, 1.15, -1.8, .99); gl.closePath();
    const glassGeo = new THREE.ExtrudeGeometry(gl, { depth: 1.36, bevelEnabled: true, bevelThickness: .08, bevelSize: .03, bevelSegments: 3, curveSegments: 10 }); glassGeo.translate(0, 0, -.68);
    const rf = new THREE.Shape(); rf.moveTo(.02, 1.37); rf.lineTo(-1.0, 1.37); rf.lineTo(-1.0, 1.415); rf.lineTo(0, 1.415); rf.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(rf, { depth: 1.36, bevelEnabled: true, bevelThickness: .085, bevelSize: .035, bevelSegments: 3 }); roofGeo.translate(0, 0, -.68);
    const pillar = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), gg = new THREE.BoxGeometry(L, .06, .05); gg.rotateZ(Math.atan2(y1 - y0, x1 - x0)); gg.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); return gg; };
    const pillars = [pillar(.95, .97, -.05, 1.4), pillar(-1.0, 1.4, -1.8, 1.0), pillar(-.5, .98, -.5, 1.4)];
    const glassM = new THREE.MeshStandardMaterial({ color: 0x0a0e14, roughness: .04, metalness: .3, envMapIntensity: 1.8 });
    const tireM = new THREE.MeshStandardMaterial({ color: 0x111112, roughness: .85 });
    const rimGeo = new THREE.CylinderGeometry(.24, .24, .06, 20);
    const tireGeo = new THREE.TorusGeometry(.29, .1, 10, 24);
    const plateTex = textTex(256, 56, (c, w, h) => { c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a3a9a'; c.fillRect(0, 0, 26, h); c.fillRect(w - 26, 0, 26, h); c.fillStyle = '#111'; c.font = `700 38px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GF-777-AA', w / 2, h / 2 + 2); });
    const plateM = new THREE.MeshStandardMaterial({ map: plateTex, roughness: .4 });
    const head = glow(0xfff0d0, 1.2), tail = new THREE.MeshStandardMaterial({ color: 0x5a0a0a, emissive: 0xaa1010, emissiveIntensity: .8, roughness: .2 });
    [[-20, 11.6, 0x6e0f1c, 0], [-6, 11.6, 0x16243e, 0], [20, 11.6, 0x1c3326, PI], [8, 16.4, 0xcfc4a8, PI]].forEach(([x, z, c, r]) => {
      const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color: c, metalness: .55, roughness: .32, clearcoat: 1, clearcoatRoughness: .06 });
      const add = (geo, m, px, py, pz, o = {}) => { const k = new THREE.Mesh(geo, m); k.position.set(px, py, pz); if (o.rx) k.rotation.x = o.rx; if (o.ry) k.rotation.y = o.ry; if (o.rz) k.rotation.z = o.rz; k.castShadow = o.cast !== false; k.receiveShadow = true; g.add(k); return k; };
      add(bodyGeo, mat, 0, 0, 0); add(glassGeo, glassM, 0, 0, 0); add(roofGeo, mat, 0, 0, 0);
      for (const pg of pillars) for (const sz of [-1, 1]) add(pg, mat, 0, 0, sz * .76);
      for (const [wx, wz] of [[-1.35, .78], [1.35, .78], [-1.35, -.78], [1.35, -.78]]) { add(tireGeo, tireM, wx, .38, wz); add(rimGeo, MAT.chrome(), wx, .38, wz + Math.sign(wz) * .02, { rx: PI / 2 }); }
      for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.05, .1, .34), head, 2.27, .74, s * .58, { cast: false }); add(new THREE.BoxGeometry(.05, .12, .32), tail, -2.29, .78, s * .6, { cast: false }); add(new THREE.BoxGeometry(.18, .07, .1), mat, .55, 1.02, s * .93); }
      add(new THREE.BoxGeometry(.04, .2, .9), MAT.iron(), 2.3, .5, 0); add(new THREE.BoxGeometry(.06, .02, 1.0), MAT.chrome(), 2.31, .62, 0);
      add(new THREE.PlaneGeometry(.52, .12), plateM, 2.335, .4, 0, { ry: PI / 2, cast: false }); add(new THREE.PlaneGeometry(.52, .12), plateM, -2.34, .55, 0, { ry: -PI / 2, cast: false });
      add(new THREE.BoxGeometry(4.5, .12, 1.7), MAT.iron(), 0, .3, 0);
      mergeByMaterial(g); g.position.set(x, 0, z); g.rotation.y = r; scene.add(g); addSolid(x, z, 4.2, 1.9);
      W.cars.push({ x, z, mat, base: new THREE.Color(c), dirt: 1, prog: 0, cleanUntil: 0 });
    });
    jobLabel('Lavage de voitures', -13, 2.6, 11.6);
  }

  // ---- déchets ----
  {
    const can = new THREE.CylinderGeometry(.045, .045, .14, 14);
    const canM = [0x9a1a20, 0x1a4a8a, 0xc8c8c0, 0x2a6a3a].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: .7, roughness: .3 }));
    const paperG = new THREE.IcosahedronGeometry(.08, 1); { const p = paperG.attributes.position, R = rng(4); for (let i = 0; i < p.count; i++) { const k = .75 + R() * .45; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } paperG.computeVertexNormals(); }
    const paperM = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: .9, flatShading: true });
    const cup = new THREE.CylinderGeometry(.045, .035, .12, 12), cupM = new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: .6 });
    const bagM = new THREE.MeshStandardMaterial({ color: 0xa8845a, roughness: .9 });
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group(), k = i % 4; let m;
      if (k === 0) { m = new THREE.Mesh(can, canM[i % canM.length]); m.rotation.z = PI / 2; m.position.y = -.035; }
      else if (k === 1) { m = new THREE.Mesh(paperG, paperM); m.position.y = -.01; }
      else if (k === 2) { m = new THREE.Mesh(cup, cupM); m.rotation.z = PI / 2; m.position.y = -.04; }
      else { m = new THREE.Mesh(new THREE.BoxGeometry(.18, .08, .26), bagM); m.position.y = -.04; m.rotation.x = .2; }
      m.castShadow = true; g.add(m); scene.add(g); W.litter.push({ m: g, back: 0 });
    }
  }
  // ---- cacas (sur les pelouses) ----
  {
    const pm = new THREE.MeshStandardMaterial({ color: 0x4a2c14, roughness: .28 });
    const parts = [[.16, .07, .0], [.12, .06, .085], [.075, .05, .16]];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      parts.forEach(([r, t, y]) => { const s = new THREE.Mesh(new THREE.TorusGeometry(r - t, t, 10, 20), pm); s.rotation.x = PI / 2; s.position.y = y + t; s.castShadow = true; g.add(s); });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), pm); tip.position.y = .23; tip.scale.y = 1.3; g.add(tip);
      const d = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), pm); d.position.y = .07; d.scale.set(1.5, .9, 1.5); g.add(d);
      mergeByMaterial(g); scene.add(g); W.poops.push({ g, back: 0 });
    }
  }
  // ---- pigeons ----
  {
    const grey = new THREE.MeshStandardMaterial({ color: 0x7a7f8a, roughness: .7 }), dark = new THREE.MeshStandardMaterial({ color: 0x4a4e5a, roughness: .7 });
    const neck = new THREE.MeshStandardMaterial({ color: 0x3a5a52, roughness: .35, metalness: .4 });
    const beak = new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: .5 }), eye = new THREE.MeshStandardMaterial({ color: 0xd87a20, roughness: .2 }), leg = new THREE.MeshStandardMaterial({ color: 0xb85a5a, roughness: .6 });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(), a = (geo, m, x, y, z, s, r) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); if (s) k.scale.set(...s); if (r) k.rotation.set(...r); k.castShadow = true; g.add(k); return k; };
      a(new THREE.SphereGeometry(.11, 14, 10), grey, 0, .17, 0, [.85, .8, 1.35]);
      a(new THREE.SphereGeometry(.07, 12, 8), neck, 0, .24, -.1, [1, 1.1, 1]);
      a(new THREE.SphereGeometry(.055, 12, 8), dark, 0, .3, -.14);
      a(new THREE.ConeGeometry(.013, .05, 6), beak, 0, .29, -.2, null, [-PI / 2, 0, 0]);
      for (const s of [-1, 1]) {
        a(new THREE.SphereGeometry(.009, 6, 4), eye, s * .035, .31, -.175);
        a(new THREE.SphereGeometry(.08, 10, 8), dark, s * .075, .19, .03, [.35, .6, 1.3], [0, 0, s * .2]);
        a(new THREE.CylinderGeometry(.006, .006, .09, 4), leg, s * .03, .05, 0);
      }
      a(new THREE.BoxGeometry(.1, .015, .14), dark, 0, .16, .17, null, [-.25, 0, 0]);
      mergeVC(g, { roughness: .6 }); scene.add(g); W.pigeons.push({ g, st: 'ground', vy: 0, vx: 0, vz: 0, back: 0, hop: rnd(0, 2) });
    }
    jobLabel('Chasser les pigeons', 30, 2.4, 4.5);
  }
  // ---- statue (socle en pierre vide : c'est toi la statue) ----
  {
    W.statue = { x: -30, z: 4 };
    lathe([[0, 0], [1.2, 0], [1.2, .12], [1.12, .16], [1.08, .38], [1.14, .42], [1.14, .5], [0, .5]], MAT.stonePlain(), -30, 0, 4, 40);
    const pl = textTex(256, 96, (c, w, h) => { c.fillStyle = '#b08a3e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6a4a1a'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#2a1a08'; c.font = `italic 700 34px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Statue vivante', w / 2, h / 2 + 2); });
    put(new THREE.PlaneGeometry(.7, .26), new THREE.MeshStandardMaterial({ map: pl, metalness: .8, roughness: .35 }), -30, .27, 5.105, { cast: false });
    // chapeau à pourboires
    const hm = new THREE.MeshStandardMaterial({ color: 0x141214, roughness: .8 });
    lathe([[0, .2], [.11, .2], [.12, .02], [.2, .01], [.2, 0], [.11, -.0], [0, 0]], hm, -28.4, .01, 5.3, 20);
    for (let i = 0; i < 5; i++) cyl(.02, .02, .006, MAT.gold(), -28.4 + (i - 2) * .025, .2 + i * .002, 5.3 + (i % 2) * .02, 12, { cast: false });
    jobLabel('Faire la statue', -30, 2.7, 4);
  }
  // ---- pancarte à faire tourner (sur un refuge au milieu de la chaussée) ----
  {
    W.sign = { x: 33, z: 15.8 };
    box(3.2, .14, 2, MAT.stonePlain(), 33, .07, 15.8);
    const arrow = new THREE.Shape(); arrow.moveTo(-.9, -.32); arrow.lineTo(.5, -.32); arrow.lineTo(.5, -.5); arrow.lineTo(1.0, 0); arrow.lineTo(.5, .5); arrow.lineTo(.5, .32); arrow.lineTo(-.9, .32); arrow.closePath();
    const ag = new THREE.ShapeGeometry(arrow); { const p = ag.attributes.position, uv = ag.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + .9) / 1.9, (p.getY(i) + .5) / 1); }
    const st = textTex(512, 256, (c, w, h) => { c.fillStyle = '#e8c45a'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a1020'; c.font = `800 92px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SOLDES', w * .43, h * .4); c.font = `700 40px ${SANS}`; c.fillStyle = '#1a1210'; c.fillText('Matelas −70 %', w * .43, h * .7); });
    W.signMesh = new THREE.Group(); W.signMesh.position.set(33, .14, 15.8); scene.add(W.signMesh);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 2.4, 10), MAT.chrome()); pole.position.y = 1.2; pole.castShadow = true; W.signMesh.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.3, .34, .1, 20), MAT.iron()); base.position.y = .05; W.signMesh.add(base);
    for (const s of [0, 1]) { const b = new THREE.Mesh(ag, new THREE.MeshStandardMaterial({ map: st, roughness: .6, emissiveMap: st, emissive: new THREE.Color(.15, .14, .12) })); b.position.set(0, 2.15, s ? -.012 : .012); b.rotation.y = s ? PI : 0; if (s) b.scale.x = -1; b.castShadow = true; W.signMesh.add(b); }
    jobLabel('Tourner la pancarte', 33, 3.6, 17.2);
  }

  // ---------- fusion du décor statique ----------
  bake(S, scene);
  return W;
}

// Fusionne tous les maillages du groupe par matériau (UV recalculés en coordonnées monde quand le matériau le demande)
function bake(root, scene) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {}; g.clearGroups();
    g.applyMatrix4(o.matrixWorld);
    const s = o.material.userData.wuv; if (s) worldUV(g, s);
    const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    if (!buckets.has(key)) buckets.set(key, { m: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] });
    buckets.get(key).list.push(g);
  });
  for (const b of buckets.values()) {
    const geo = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    if (!geo) continue;
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, b.m); m.castShadow = b.cast; m.receiveShadow = b.recv; m.matrixAutoUpdate = false; scene.add(m);
    b.list.forEach(g => g !== geo && g.dispose());
  }
}
function worldUV(g, s) {
  const p = g.attributes.position, uv = g.attributes.uv, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      if (ay >= ax && ay >= az) uv.setXY(i + k, v.x * s, v.z * s);
      else if (ax >= az) uv.setXY(i + k, v.z * s, v.y * s);
      else uv.setXY(i + k, v.x * s, v.y * s);
    }
  }
  uv.needsUpdate = true;
}

export function drawBoard(W, rows) {
  const x = W.boardCanvas.getContext('2d'), w = 512, h = 640;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#13110f'); g.addColorStop(1, '#0a0908'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#c9a24a'; x.lineWidth = 3; x.strokeRect(14, 14, w - 28, h - 28);
  x.lineWidth = 1; x.strokeStyle = 'rgba(201,162,74,.45)'; x.strokeRect(22, 22, w - 44, h - 44);
  x.fillStyle = '#e8cf8e'; x.font = `italic 700 46px ${SERIF}`; x.textAlign = 'center'; x.fillText('Les plus riches', w / 2, 82);
  x.fillStyle = 'rgba(201,162,74,.6)'; x.fillRect(150, 100, w - 300, 1.5);
  x.font = `600 25px ${SANS}`;
  rows.slice(0, 11).forEach((r, i) => {
    const y = 148 + i * 43;
    if (i % 2 === 0) { x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(30, y - 28, w - 60, 40); }
    x.textAlign = 'right'; x.fillStyle = i < 3 ? '#e0c27a' : '#8c8478'; x.fillText(String(i + 1), 72, y);
    x.textAlign = 'left'; x.fillStyle = i < 3 ? '#f4ead2' : '#d8d0c2'; x.fillText(String(r.n || '?').slice(0, 14), 90, y);
    x.textAlign = 'right'; x.fillStyle = i < 3 ? '#e0c27a' : '#b8afa2'; x.fillText(Math.floor(r.f || 0).toLocaleString('fr-FR'), w - 44, y);
  });
  if (!rows.length) { x.textAlign = 'center'; x.fillStyle = '#8c8478'; x.fillText('Personne pour l\'instant', w / 2, 160); }
  W.boardTex.needsUpdate = true;
}

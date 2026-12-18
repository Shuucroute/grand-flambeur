// Rendu : moteur WebGL, ombres douces, tone mapping, reflets (PMREM), post-traitement et qualité adaptative
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Niveaux de qualité : 0 bas, 1 moyen, 2 haut, 3 très haut
const LEVELS = [
  { name: 'bas', pr: .6, samples: 0, bloom: false, shadow: 512, composer: false, noShadow: true },
  { name: 'moyen', pr: 1, samples: 0, bloom: true, shadow: 1024, composer: true },
  { name: 'haut', pr: 1.25, samples: 4, bloom: true, shadow: 2048, composer: true },
  { name: 'très haut', pr: 2, samples: 4, bloom: true, shadow: 2048, composer: true },
];

// Environnement de reflets : une salle sombre aux murs bordeaux avec des panneaux lumineux chauds (lustres, enseignes)
function envScene() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0x2a1a18, side: THREE.BackSide }));
  room.position.y = 3; s.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x2a0e10 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.99; s.add(floor);
  const light = (w, h, c, k, x, y, z, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
  };
  light(6, 2.4, 0xffd6a0, 6, 0, 6.9, 0, Math.PI / 2);
  light(2, 2, 0xffc98a, 9, -6, 6.9, -5, Math.PI / 2);
  light(2, 2, 0xffc98a, 9, 6, 6.9, 5, Math.PI / 2);
  light(8, 1.2, 0xff9a6a, 2.2, 0, 2.5, -9.9);
  light(3, 4, 0x8aa8ff, 1.1, 9.9, 2.5, 0, 0, -Math.PI / 2);
  light(4, 1.5, 0xffe2b0, 3, -9.9, 3, 2, 0, Math.PI / 2);
  light(5, 1, 0xffb070, 2.5, 0, 1.5, 9.9, 0, Math.PI);
  return s;
}

export function initRender(canvas) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 400);
  const pmrem = new THREE.PMREMGenerator(R);
  scene.environment = pmrem.fromScene(envScene(), .035).texture;
  pmrem.dispose();

  let saved = null; try { saved = localStorage.getItem('gf_quality'); } catch { /* rien */ }
  const urlQ = new URLSearchParams(location.search).get('q');
  const fixed = urlQ != null ? +urlQ : saved != null ? +saved : null;
  let q = Number.isInteger(fixed) && fixed >= 0 && fixed <= 3 ? fixed : 2;
  let auto = fixed == null;
  // Rendu logiciel (pas de carte graphique) : on démarre directement en qualité basse
  if (auto) { try { const gl = R.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|software/i.test(name)) q = 0; } catch { /* rien */ } }

  let composer = null, bloom = null, rt = null;
  const size = () => [Math.max(1, innerWidth), Math.max(1, innerHeight)];
  function build() {
    const L = LEVELS[q], [w, h] = size();
    if (R.shadowMap.enabled === !!L.noShadow) { R.shadowMap.enabled = !L.noShadow; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
    R.setPixelRatio(q === 0 ? L.pr : Math.min(L.pr, Math.max(1, devicePixelRatio || 1)));
    R.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    scene.traverse(o => { if (o.isLight && o.castShadow && o.shadow.mapSize.x !== L.shadow) { o.shadow.mapSize.set(L.shadow, L.shadow); o.shadow.map?.dispose(); o.shadow.map = null; } });
    if (composer) { composer.dispose?.(); rt?.dispose(); composer = null; bloom = null; }
    if (!L.composer) return;
    const p = R.getPixelRatio();
    rt = new THREE.WebGLRenderTarget(w * p, h * p, { type: THREE.HalfFloatType, samples: L.samples });
    composer = new EffectComposer(R, rt);
    composer.addPass(new RenderPass(scene, cam));
    if (L.bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .5, .45, 1.15); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
  }
  build();
  addEventListener('resize', () => {
    const [w, h] = size(); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(R.getPixelRatio()); composer.setSize(w, h); }
  });

  // Qualité adaptative : si l'image prend trop de temps (moyenne sur ~2 s), on baisse d'un cran
  let acc = 0, n = 0, wait = 0, lastT = 0;
  function watch(t) {
    if (!auto) return;
    if (lastT) { const d = t - lastT; if (d < 250) { acc += d; n++; } }
    lastT = t;
    if (t < wait || n < 10) return;
    const avg = acc / n;
    if (avg > 120 && q > 0) { acc = 0; n = 0; q = 0; build(); wait = t + 2500; console.info('[rendu] machine très lente : qualité', LEVELS[q].name); return; }
    if (n < 120) return;
    acc = 0; n = 0;
    if (avg > 25 && q > 0) { q--; build(); wait = t + 2500; console.info('[rendu] qualité abaissée :', LEVELS[q].name, '(' + avg.toFixed(1) + ' ms/image)'); }
  }

  R.info.autoReset = false;
  const render = (dt, t) => {
    watch(t ?? performance.now()); R.info.reset();
    if (composer) composer.render(dt); else R.render(scene, cam);
  };
  render.setQuality = (lvl, keep = true) => {
    q = Math.max(0, Math.min(3, lvl | 0)); auto = false; build();
    try { if (keep) localStorage.setItem('gf_quality', String(q)); } catch { /* rien */ }
  };
  render.autoQuality = () => { auto = true; try { localStorage.removeItem('gf_quality'); } catch { /* rien */ } };
  Object.defineProperty(render, 'quality', { get: () => q });
  Object.defineProperty(render, 'qualityName', { get: () => LEVELS[q].name });
  render.levels = LEVELS.map(l => l.name);
  render.stats = () => ({ quality: q, auto, calls: R.info.render.calls, triangles: R.info.render.triangles, textures: R.info.memory.textures });
  render.rebuild = build;
  return { R, scene, cam, render };
}

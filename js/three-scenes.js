// Leichte 3D-Szenen mit Three.js: Hantel (Home) und Laufschuh (Joggen).
// Nur einfache Grundformen, kleine Auflösung, Rendering pausiert wenn
// unsichtbar – und bei "Bewegung reduzieren" wird nur ein Standbild gezeigt.
import { reducedMotion } from './ui.js';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
let threePromise = null;
const loadThree = () => (threePromise ||= import(THREE_URL));

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// Gemeinsames Grundgerüst: Renderer, Licht, Grösse, Sichtbarkeit, Loop.
function mount(canvas, build) {
  let disposed = false;
  let cleanup = () => {};

  loadThree().then((THREE) => {
    if (disposed || !canvas.isConnected) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch { return; } // kein WebGL → einfach ohne 3D
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0, 0, 5);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1f2a, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.PointLight(new THREE.Color(css('--run') || '#38d4ff'), 8, 12);
    rim.position.set(-3, -1.5, 2);
    scene.add(rim);

    const ctx = build(THREE, scene);
    const still = reducedMotion();
    let visible = true;
    let raf = 0;
    const clock = new THREE.Clock();

    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      ctx.layout?.(camera);
      if (still || !raf) renderer.render(scene, camera);
    };

    const frame = () => {
      raf = 0;
      if (disposed || !visible || document.hidden) return;
      ctx.animate(clock.getElapsedTime(), clock.getDelta());
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!still && !raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); });
    io.observe(canvas);
    const onVis = () => start();
    document.addEventListener('visibilitychange', onVis);

    ctx.animate(still ? 0 : 0, 0); // Startpose
    resize();
    renderer.render(scene, camera);
    start();
    requestAnimationFrame(() => canvas.classList.add('is-ready'));

    cleanup = () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((o) => {
        o.geometry?.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m?.dispose());
      });
      renderer.dispose();
    };
  }).catch(() => { /* CDN nicht erreichbar → ohne 3D weiter */ });

  return () => { disposed = true; cleanup(); };
}

// ---------------------------------------------------------------- Hantel
export function mountDumbbell(canvas) {
  return mount(canvas, (THREE, scene) => {
    const accent = new THREE.Color(css('--accent') || '#c8ff2e');
    const steel = new THREE.MeshStandardMaterial({ color: 0xd5dae2, metalness: 0.9, roughness: 0.28 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x5b6270, metalness: 0.7, roughness: 0.55 });
    const plateLime = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.15, roughness: 0.45 });
    const plateDark = new THREE.MeshStandardMaterial({ color: 0x232833, metalness: 0.3, roughness: 0.5 });

    const group = new THREE.Group();
    const cyl = (r, len, mat, x, seg = 40) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
      m.rotation.z = Math.PI / 2;
      m.position.x = x;
      group.add(m);
      return m;
    };
    cyl(0.085, 2.3, steel, 0, 24);        // Stange
    cyl(0.1, 0.95, grip, 0, 24);          // Griff
    for (const s of [-1, 1]) {
      cyl(0.17, 0.08, steel, s * 0.56);   // Verschluss
      cyl(0.62, 0.16, plateLime, s * 0.7);
      cyl(0.5, 0.13, plateDark, s * 0.85);
      cyl(0.38, 0.1, plateLime, s * 0.97);
      cyl(0.12, 0.08, steel, s * 1.12);   // Endkappe
    }
    // Rand-Ringe an den grossen Scheiben für etwas Tiefe
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 10, 48), plateDark);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = s * 0.7;
      group.add(ring);
    }

    const pivot = new THREE.Group();
    pivot.add(group);
    pivot.rotation.z = 0.38;
    scene.add(pivot);

    return {
      layout(camera) {
        const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        const halfW = halfH * camera.aspect;
        const scale = Math.min(0.85, halfW * 0.36);
        pivot.scale.setScalar(scale);
        pivot.position.x = Math.max(0, halfW - 1.25 * scale - 0.15);
      },
      animate(t) {
        group.rotation.x = 0.35 + t * 0.45;          // langsame Drehung um die Stange
        pivot.rotation.y = -0.5 + Math.sin(t * 0.35) * 0.35;
        pivot.position.y = Math.sin(t * 0.9) * 0.06;
      },
    };
  });
}

// ---------------------------------------------------------------- Laufschuh
export function mountShoe(canvas) {
  return mount(canvas, (THREE, scene) => {
    const run = new THREE.Color(css('--run') || '#38d4ff');
    const accent = new THREE.Color(css('--accent') || '#c8ff2e');
    const upperMat = new THREE.MeshStandardMaterial({ color: run, roughness: 0.55, metalness: 0.05 });
    const midMat = new THREE.MeshStandardMaterial({ color: 0xeef1f5, roughness: 0.6 });
    const outMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.8 });
    const laceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const tabMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45 });

    const extrude = (shape, depth, bevel, mat, z) => {
      const g = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 18,
      });
      const m = new THREE.Mesh(g, mat);
      m.position.z = z;
      return m;
    };

    const shoe = new THREE.Group();
    const W = 0.9; // Breite

    // Laufsohle (dunkel)
    const out = new THREE.Shape();
    out.moveTo(-1.35, 0); out.lineTo(1.3, 0);
    out.quadraticCurveTo(1.58, 0.02, 1.6, 0.16);
    out.lineTo(-1.5, 0.14);
    out.quadraticCurveTo(-1.5, 0.02, -1.35, 0);
    shoe.add(extrude(out, W, 0.04, outMat, 0));

    // Zwischensohle (hell, hinten dicker)
    const mid = new THREE.Shape();
    mid.moveTo(-1.5, 0.12); mid.lineTo(1.6, 0.14);
    mid.quadraticCurveTo(1.66, 0.3, 1.45, 0.34);
    mid.lineTo(-1.32, 0.48);
    mid.quadraticCurveTo(-1.6, 0.42, -1.5, 0.12);
    shoe.add(extrude(mid, W, 0.05, midMat, 0));

    // Obermaterial
    const up = new THREE.Shape();
    up.moveTo(-1.36, 0.42);
    up.lineTo(-1.42, 1.02);
    up.quadraticCurveTo(-1.36, 1.2, -1.12, 1.16);
    up.quadraticCurveTo(-0.78, 1.0, -0.5, 1.06);
    up.lineTo(-0.36, 1.3);
    up.quadraticCurveTo(-0.2, 1.4, -0.04, 1.2);
    up.quadraticCurveTo(0.55, 0.96, 1.08, 0.66);
    up.quadraticCurveTo(1.52, 0.46, 1.42, 0.32);
    up.lineTo(-1.36, 0.42);
    shoe.add(extrude(up, W - 0.2, 0.12, upperMat, 0.1));

    // Schnürung
    for (let i = 0; i < 5; i++) {
      const x = -0.18 + i * 0.2;
      const y = 1.17 - i * 0.085 - i * i * 0.006;
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.62), laceMat);
      lace.position.set(x, y + 0.1, W / 2);
      lace.rotation.z = -0.45;
      shoe.add(lace);
    }
    // Fersenlasche in Akzentfarbe
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.34), tabMat);
    tab.position.set(-1.5, 1.0, W / 2);
    tab.rotation.z = 0.1;
    shoe.add(tab);
    // Seitlicher Streifen
    const stripe = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.9, 0.55, 0), new THREE.Vector3(-0.2, 0.62, 0), new THREE.Vector3(0.35, 1.0, 0)), 24, 0.035, 8),
      tabMat);
    const s1 = stripe.clone(); s1.position.z = W + 0.04;
    const s2 = stripe; s2.position.z = -0.04;
    shoe.add(s1, s2);

    shoe.position.set(-0.05, -0.68, -W / 2);
    const pivot = new THREE.Group();
    pivot.add(shoe);
    scene.add(pivot);

    return {
      layout(camera) {
        const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        const halfW = halfH * camera.aspect;
        const scale = Math.min(0.62, halfW * 0.28);
        pivot.scale.setScalar(scale);
        pivot.position.x = Math.max(0, halfW - 1.7 * scale - 0.2);
      },
      animate(t) {
        pivot.rotation.y = -0.6 + t * 0.4;
        pivot.rotation.x = 0.22;
        pivot.position.y = -0.12 + Math.sin(t * 1.6) * 0.05;
      },
    };
  });
}

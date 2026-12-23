import * as THREE from 'three';
import { OrbitControls } from '/3d/vendor/OrbitControls.js';

/* =====================================================================
   Villa AICHA (F6, R+1) — programme As Salam Sa Keur, KATOS Construction.
   Unités du plan : centimètres. x = largeur (0 = nu intérieur du mur gauche),
   y = profondeur (0 = fond de la parcelle, 1500 = rue), h = hauteur.
   En 3D : X = x/100, Y = h/100, Z = y/100.
   Cotes relevées sur les plans du rez-de-chaussée et de l'étage de la brochure.
   ===================================================================== */
const M = v => v / 100;
const H = 300;          // hauteur sous plafond
const E = 324;          // niveau du plancher de l'étage (18 marches de 18 cm)
const EYE = 160;
const STEP = 45;        // marche franchissable max

const canvas = document.getElementById('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { document.getElementById('err').style.display = 'grid'; throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bcd6ee');
scene.fog = new THREE.Fog('#bcd6ee', 45, 120);
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
camera.rotation.order = 'YXZ';

const hemi = new THREE.HemisphereLight('#ffffff', '#b8a98a', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
sun.position.set(-9, 18, 4); sun.target.position.set(4.85, 0, 7.5);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 55 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const amb = new THREE.AmbientLight('#ffffff', 0); scene.add(amb);

/* ---------- textures ---------- */
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const marbleTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#efece6'; g.fillRect(0, 0, s, s); const r = rnd(7);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(150,140,125,${0.05 + r() * 0.1})`; g.lineWidth = 0.6 + r() * 1.6;
    g.beginPath(); let x = r() * s, y = r() * s; g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - .3) * 120; y += (r() - .5) * 90; g.lineTo(x, y); } g.stroke();
  }
  g.strokeStyle = 'rgba(120,115,108,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
});
const paveTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#d8d1c4'; g.fillRect(0, 0, s, s); const r = rnd(3);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 200 + r() * 25 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 16})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
});
const grassTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#6f9a45'; g.fillRect(0, 0, s, s); const r = rnd(11);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${40 + r() * 60 | 0},${100 + r() * 70 | 0},${30 + r() * 30 | 0},.5)`; g.fillRect(r() * s, r() * s, 2, 4); }
});
const sandTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#d9c8a2'; g.fillRect(0, 0, s, s); const r = rnd(5);
  for (let i = 0; i < 3000; i++) { const v = 180 + r() * 60 | 0; g.fillStyle = `rgba(${v},${v - 18},${v - 50},.35)`; g.fillRect(r() * s, r() * s, 2, 2); }
});
const asphaltTex = canvasTex(256, (g, s) => {
  g.fillStyle = '#4a4c50'; g.fillRect(0, 0, s, s); const r = rnd(9);
  for (let i = 0; i < 4000; i++) { const v = 55 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.6)`; g.fillRect(r() * s, r() * s, 2, 2); }
});

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const MAT = {
  white: mat('#f3f1ec'), cream: mat('#ece3cf'), red: mat('#c9261c', { roughness: .7 }), fascia: mat('#3b3633'),
  roofTop: mat('#9a9893'), plotWall: mat('#ddd2bf'), wood: mat('#6e3d22', { roughness: .6 }), slat: mat('#9a5a2c', { roughness: .6 }),
  frontDoor: mat('#2b2b2e', { roughness: .45 }), frame: mat('#1d1f22', { roughness: .5 }),
  glass: new THREE.MeshStandardMaterial({ color: '#9fc3d8', roughness: .05, metalness: .1, transparent: true, opacity: .3, depthWrite: false }),
  marble: mat('#ffffff', { map: marbleTex, roughness: .35 }), pave: mat('#ffffff', { map: paveTex }),
  grass: mat('#ffffff', { map: grassTex }), sand: mat('#ffffff', { map: sandTex, roughness: 1 }),
  asphalt: mat('#ffffff', { map: asphaltTex, roughness: .95 }), curb: mat('#bdb8ae'), stairs: mat('#ece9e3', { roughness: .4 }),
  sofa: mat('#e9e5dc'), sofaDark: mat('#3c3f45'), cushion: mat('#e0a72e'), linen: mat('#f6f4ef'), teal: mat('#2f5f66'),
  bedwood: mat('#6b4a33', { roughness: .6 }), cab: mat('#d4a83a', { roughness: .5 }), top: mat('#f1efea', { roughness: .3 }),
  black: mat('#16171a', { roughness: .4 }), porcelain: mat('#fbfbfb', { roughness: .2 }), rug: mat('#b9b2a6', { roughness: 1 }),
  steel: mat('#9aa0a6', { roughness: .35, metalness: .6 }), trunk: mat('#8a6a48'), leaf: mat('#3f7a36', { side: THREE.DoubleSide }),
  hedge: mat('#3d6b33'), lid: mat('#bdb6a8')
};

/* ---------- groupes : ce qui s'affiche selon le niveau choisi ---------- */
const G = { site: new THREE.Group(), rdc: new THREE.Group(), slab: new THREE.Group(), etg: new THREE.Group(), roof: new THREE.Group() };
Object.values(G).forEach(g => scene.add(g));
let cur = G.site;
const solids = [];   // {x1,x2,y1,y2,h1,h2} en cm
const floors = [];   // surfaces où l'on peut marcher

function box(x1, x2, y1, y2, h1, h2, m, o = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(M(x2 - x1), M(h2 - h1), M(y2 - y1)), m);
  mesh.position.set(M((x1 + x2) / 2), M((h1 + h2) / 2), M((y1 + y2) / 2));
  mesh.castShadow = o.cast !== false; mesh.receiveShadow = true;
  (o.parent || cur).add(mesh);
  if (o.solid) solids.push({ x1, x2, y1, y2, h1, h2 });
  if (o.walk) floors.push(mesh);
  return mesh;
}
function slab(x1, x2, y1, y2, h, m, tile = 60, walk = true) {
  const w = x2 - x1, d = y2 - y1;
  const g = new THREE.PlaneGeometry(M(w), M(d)); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile + x1 / tile, uv.getY(i) * d / tile - y1 / tile);
  const mesh = new THREE.Mesh(g, m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(M((x1 + x2) / 2), M(h), M((y1 + y2) / 2));
  mesh.receiveShadow = true; cur.add(mesh);
  if (walk) floors.push(mesh);
  return mesh;
}

/* murs ; ops : [début, fin, 'd' porte | 'w' fenêtre | 'g' baie vitrée] ; out : face extérieure */
const FACE = { '+x': 0, '-x': 1, '+z': 4, '-z': 5 };
function wall(x1, x2, y1, y2, o = {}) {
  const b = o.base || 0, top = b + (o.h ?? H);
  const mats = Array(6).fill(MAT.white);
  if (o.out) for (const f of [].concat(o.out)) mats[FACE[f]] = MAT[o.ext || 'cream'];
  if (o.all) mats.fill(MAT[o.all]);
  const along = (x2 - x1) >= (y2 - y1);
  const s1 = along ? x1 : y1, s2 = along ? x2 : y2;
  const piece = (a, c, h1, h2, solid) => {
    if (c - a < 0.5 || h2 - h1 < 0.5) return;
    if (along) box(a, c, y1, y2, h1, h2, mats, { solid }); else box(x1, x2, a, c, h1, h2, mats, { solid });
  };
  const ops = (o.ops || []).slice().sort((p, q) => p[0] - q[0]);
  let at = s1;
  for (const [a, c, t] of ops) {
    piece(at, a, b, top, true);
    if (t === 'd') piece(a, c, b + 212, top, false);
    else {
      const sill = t === 'g' ? 2 : 95;
      piece(a, c, b, b + sill, true); piece(a, c, b + 215, top, false);
      const mid = along ? (y1 + y2) / 2 : (x1 + x2) / 2;
      const fr = (p, q, h1, h2) => along ? box(p, q, mid - 3, mid + 3, h1, h2, MAT.frame, { cast: false }) : box(mid - 3, mid + 3, p, q, h1, h2, MAT.frame, { cast: false });
      fr(a, c, b + sill, b + sill + 5); fr(a, c, b + 210, b + 215); fr(a, a + 5, b + sill, b + 215); fr(c - 5, c, b + sill, b + 215);
      fr((a + c) / 2 - 2, (a + c) / 2 + 2, b + sill + 5, b + 210);
      const gl = along ? box(a + 5, c - 5, mid - .5, mid + .5, b + sill + 5, b + 210, MAT.glass, { cast: false })
                       : box(mid - .5, mid + .5, a + 5, c - 5, b + sill + 5, b + 210, MAT.glass, { cast: false });
      gl.receiveShadow = false;
      if (t === 'g') solids.push(along ? { x1: a, x2: c, y1, y2, h1: b, h2: top } : { x1, x2, y1: a, y2: c, h1: b, h2: top });
    }
    at = c;
  }
  piece(at, s2, b, top, true);
}
/* mur en biais (salle de bain du RDC) ; ops en fractions de la longueur */
function diag(ax, ay, bx, by, t, o = {}) {
  const b = o.base || 0, top = b + H, len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
  const seg = (f1, f2, h1, h2, m, solid) => {
    const l = (f2 - f1) * len, cx = ax + (bx - ax) * (f1 + f2) / 2, cy = ay + (by - ay) * (f1 + f2) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(M(l), M(h2 - h1), M(m === MAT.glass ? 1 : t)), m);
    mesh.position.set(M(cx), M((h1 + h2) / 2), M(cy)); mesh.rotation.y = -ang;
    mesh.castShadow = m !== MAT.glass; mesh.receiveShadow = true; cur.add(mesh);
    if (solid) for (let k = 0; k <= Math.ceil(l / 8); k++) {
      const f = f1 + (f2 - f1) * k / Math.ceil(l / 8), px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
      solids.push({ x1: px - t / 2, x2: px + t / 2, y1: py - t / 2, y2: py + t / 2, h1, h2 });
    }
  };
  const mats = o.out ? MAT.cream : MAT.white;
  const [w1, w2] = o.win || [0.4, 0.75];
  seg(0, w1, b, top, mats, true); seg(w2, 1, b, top, mats, true);
  seg(w1, w2, b, b + 95, mats, true); seg(w1, w2, b + 215, top, mats, false);
  seg(w1, w2, b + 95, b + 215, MAT.glass, false);
}
function leaf(hx, hy, w, deg, base = 0, m = MAT.wood) {
  const g = new THREE.BoxGeometry(M(w), M(208), M(4)); g.translate(M(w / 2), M(104), 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(M(hx), M(base), M(hy)); mesh.rotation.y = -deg * Math.PI / 180;
  mesh.castShadow = mesh.receiveShadow = true; cur.add(mesh);
  const k = new THREE.Mesh(new THREE.BoxGeometry(M(12), M(2.5), M(7)), MAT.steel); k.position.set(M(w - 8), M(100), 0); mesh.add(k);
}
function bed(x1, x2, y1, y2, head, base = 0, sheet = MAT.linen) {
  // head : côté de la tête de lit '+x' '-x' '+z' '-z'
  box(x1, x2, y1, y2, base, base + 30, MAT.bedwood, { solid: true });
  box(x1 + 4, x2 - 4, y1 + 4, y2 - 4, base + 30, base + 52, sheet);
  const hb = { '+x': [x2 - 8, x2, y1, y2], '-x': [x1, x1 + 8, y1, y2], '+z': [x1, x2, y2 - 8, y2], '-z': [x1, x2, y1, y1 + 8] }[head];
  box(hb[0], hb[1], hb[2], hb[3], base + 30, base + 115, MAT.bedwood);
  const along = head === '+x' || head === '-x';
  const pw = 45, gap = 12;
  if (along) {
    const px = head === '+x' ? [x2 - 45, x2 - 12] : [x1 + 12, x1 + 45], my = (y1 + y2) / 2;
    box(px[0], px[1], my - gap - pw, my - gap, base + 52, base + 64, MAT.cushion); box(px[0], px[1], my + gap, my + gap + pw, base + 52, base + 64, MAT.cushion);
  } else {
    const py = head === '+z' ? [y2 - 45, y2 - 12] : [y1 + 12, y1 + 45], mx = (x1 + x2) / 2;
    box(mx - gap - pw, mx - gap, py[0], py[1], base + 52, base + 64, MAT.cushion); box(mx + gap, mx + gap + pw, py[0], py[1], base + 52, base + 64, MAT.cushion);
  }
}
function wc(x, y, rot, base = 0) {
  const g = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(.38, .4, .55), MAT.porcelain); b1.position.set(0, .2, .05);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .18), MAT.porcelain); b2.position.set(0, .6, -.2);
  g.add(b1, b2); g.position.set(M(x), M(base), M(y)); g.rotation.y = rot * Math.PI / 180; cur.add(g);
}
function sink(x1, x2, y1, y2, base = 0) { box(x1, x2, y1, y2, base, base + 85, MAT.porcelain); }
function shower(x1, x2, y1, y2, base = 0) { box(x1, x2, y1, y2, base, base + 4, MAT.porcelain); box(x1, x2, y1, y1 + 1, base, base + 200, MAT.glass, { cast: false }); }
function sofaL(rects, base = 0, m = MAT.sofa) { for (const [a, b, c, d] of rects) { box(a, b, c, d, base, base + 42, m, { solid: true }); } }
function palm(x, y, hgt = 4, lean = 0.1) {
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(.09, .16, hgt, 8), MAT.trunk); tr.position.y = hgt / 2; tr.castShadow = true; g.add(tr);
  const top = new THREE.Group(); top.position.y = hgt; g.add(top);
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(.42, 1.75), MAT.leaf); f.geometry.translate(0, .875, 0);
    const p = new THREE.Group(); p.rotation.y = i / 9 * Math.PI * 2; f.rotation.x = 1.05 + (i % 3) * .18; f.castShadow = true; p.add(f); top.add(p);
  }
  g.rotation.z = lean; g.position.set(M(x), 0, M(y)); G.site.add(g);
  solids.push({ x1: x - 20, x2: x + 20, y1: y - 20, y2: y + 20, h1: 0, h2: 400 });
}

/* ================= PARCELLE ================= */
cur = G.site;
const ground = slab(-60, 1050, -300, 3000, -1, MAT.sand, 300, false); ground.scale.set(6, 1, 1); ground.position.x = M(495);
slab(-15, 985, 15, 200, 0.4, MAT.pave, 60);          // cour arrière
slab(663, 985, 200, 474, 0.4, MAT.pave, 60);
slab(0, 110, 200, 555, 0.4, MAT.pave, 60);           // passage latéral
slab(-15, 300, 15, 110, 0.7, MAT.grass, 120);        // jardin du fond
slab(-15, 985, 1351, 1500, 0.4, MAT.pave, 60);       // cour avant
slab(820, 970, 1420, 1500, 0.7, MAT.grass, 120);
slab(-60, 1050, 1500, 1540, 0.5, MAT.curb, 40);
box(-60, 1050, 1536, 1544, 0, 14, MAT.curb);
slab(-500, 1500, 1536, 2244, 0.2, MAT.asphalt, 200);
for (let x = -480; x < 1500; x += 300) box(x, x + 150, 1890, 1898, 0, 1.2, MAT.top, { cast: false });
const PW = { h: 220, all: 'plotWall' };
wall(-15, 985, 0, 15, PW); wall(-15, 0, 15, 555, PW); wall(970, 985, 15, 458, PW);
wall(-15, 0, 1351, 1500, PW); wall(970, 985, 1351, 1500, PW);
box(728, 932, 99, 359, 0, 8, MAT.lid);                // fosse septique (dalle)
for (let x = 5; x < 290; x += 30) box(x, x + 24, 1460, 1490, 0, 55 + (x % 60), MAT.hedge);
palm(900, 1440, 4.6, -.06); palm(60, 60, 4.2, .1); palm(200, 80, 3.4, -.12);

/* ================= REZ-DE-CHAUSSÉE ================= */
cur = G.rdc;
[[110, 440, 215, 570], [0, 663, 555, 1351], [648, 970, 473, 1351], [440, 663, 215, 570]].forEach(r => slab(...r, 1.5, MAT.marble, 60));
slab(505, 648, 1203, 1351, 1.6, MAT.pave, 40);       // porche

wall(110, 663, 200, 215, { ops: [[140, 290, 'w']], out: '-z' });          // fond chambre 1 + escalier
wall(110, 125, 215, 555, { out: '-x' });                                   // chambre 1 / passage
wall(425, 440, 215, 555);                                                  // chambre 1 / escalier
wall(648, 663, 215, 521, { out: '+x' });                                   // escalier / cour
wall(-15, 440, 555, 570, { ops: [[14, 100, 'w'], [330, 415, 'd']], out: '-z' }); // cuisine (fenêtre) + porte ch.1
wall(-15, 0, 570, 1351, { out: '-x' });                                    // pignon gauche
wall(300, 315, 570, 650);                                                  // cuisine / famille
wall(300, 315, 794, 898);
wall(-15, 213, 867, 882);                                                  // cuisine / salon (plan de travail)
wall(300, 505, 883, 898);                                                  // salon / famille
wall(490, 505, 898, 1336, { ops: [[905, 1050, 'd']] });                    // salon / famille (passage)
wall(-15, 505, 1336, 1351, { ops: [[153, 350, 'w']], out: '+z' });       // façade salon
wall(490, 663, 1188, 1203, { ops: [[530, 620, 'd']], out: '+z' });       // porte d'entrée
wall(648, 663, 638, 1203, { ops: [[992, 1083, 'd']] });                    // famille / chambre 2
wall(648, 985, 638, 653, { ops: [[700, 790, 'w']] });                      // chambre 2 / dégagement
wall(800, 815, 473, 609, { ops: [[503, 588, 'd']] });                      // toilette visiteur
wall(815, 985, 594, 609);
box(815, 970, 609, 638, 0, H, MAT.white, { solid: true });
wall(648, 985, 458, 473, { ops: [[680, 780, 'd'], [875, 932, 'w']], out: '-z' }); // façade arrière droite
wall(663, 985, 1110, 1125, { ops: [[885, 965, 'd']] });                    // chambre 2 / SDB
wall(970, 985, 473, 1351, { out: '+x' });                                  // pignon droit
wall(820, 985, 1336, 1351, { out: '+z' });                                 // SDB façade
diag(656, 1200, 830, 1343, 15, { out: true, win: [0.38, 0.72] });          // SDB en biais
box(660, 680, 1315, 1335, 0, H, MAT.cream, { solid: true });               // poteau BA

leaf(330, 562, 85, -90);            // chambre 1
leaf(530, 1195, 90, -90, 0, MAT.frontDoor); // entrée
leaf(656, 1083, 91, 0);             // chambre 2
leaf(807, 588, 85, 0);              // toilette
leaf(885, 1118, 80, 90);            // SDB
leaf(680, 465, 100, -90);           // porte de service

// escalier : 1→9 côté droit vers le fond, 10→13 tournantes, 14→18 côté gauche vers l'avant
const ST = [];
for (let i = 1; i <= 9; i++) ST.push([545, 648, 521 - i * 23, 521 - (i - 1) * 23, i * 18]);
ST.push([545, 648, 215, 314, 180], [492, 545, 215, 314, 198], [440, 492, 215, 314, 216], [440, 545, 314, 338, 234]);
for (let i = 14; i <= 17; i++) ST.push([440, 545, 338 + (i - 14) * 24, 362 + (i - 14) * 24, i * 18]);
ST.push([440, 545, 434, 518, 324]);
for (const [a, b, c, d, h] of ST) box(a, b, c, d, Math.max(0, h - 22), h, MAT.stairs, { walk: true, solid: false });
// limon plein sous les marches (on ne passe pas dessous)
solids.push({ x1: 440, x2: 538, y1: 338, y2: 518, h1: 0, h2: 200 });
for (const [a, b, c, d, h] of ST.slice(0, 9)) solids.push({ x1: a, x2: b, y1: c, y2: d, h1: 0, h2: h - 50 });
box(538, 545, 314, 521, 0, 180, MAT.white, { solid: true });  // muret entre les volées
box(543, 546, 330, 521, 180, 270, MAT.frame, { cast: false });

// mobilier RDC
bed(125, 325, 280, 440, '-x');
box(125, 165, 240, 275, 0, 50, MAT.bedwood);
box(0, 60, 570, 867, 0, 86, MAT.cab, { solid: true }); box(0, 62, 570, 867, 86, 90, MAT.top);
box(60, 200, 570, 630, 0, 86, MAT.cab, { solid: true }); box(60, 200, 570, 632, 86, 90, MAT.top);
box(15, 50, 680, 740, 90, 91, MAT.black, { cast: false });
box(0, 32, 570, 867, 150, 220, MAT.cab);
const tbl = new THREE.Mesh(new THREE.CylinderGeometry(M(55), M(55), M(3), 32), MAT.top);
tbl.position.set(M(470), M(75), M(820)); tbl.castShadow = true; cur.add(tbl);
box(466, 474, 816, 824, 0, 74, MAT.black); solids.push({ x1: 405, x2: 535, y1: 755, y2: 885, h1: 0, h2: 90 });
for (const [cx, cy] of [[470, 745], [470, 895], [395, 820], [545, 820]]) box(cx - 20, cx + 20, cy - 20, cy + 20, 0, 45, MAT.bedwood);
box(130, 460, 990, 1300, 0, 1, MAT.rug, { cast: false });
sofaL([[330, 405, 1000, 1240], [200, 405, 1240, 1320]]);
box(395, 405, 1000, 1320, 42, 85, MAT.sofa); box(200, 405, 1310, 1320, 42, 85, MAT.sofa);
box(345, 385, 1040, 1080, 42, 70, MAT.cushion); box(240, 280, 1255, 1295, 42, 70, MAT.cushion);
box(0, 8, 1050, 1210, 100, 175, MAT.black); box(0, 40, 1040, 1220, 0, 45, MAT.bedwood, { solid: true });
const arm = new THREE.Mesh(new THREE.CylinderGeometry(M(35), M(30), M(40), 20), MAT.sofaDark); arm.position.set(M(65), M(20), M(1275)); cur.add(arm);
bed(770, 970, 830, 1000, '+x');
box(930, 970, 790, 826, 0, 50, MAT.bedwood); box(930, 970, 1004, 1040, 0, 50, MAT.bedwood);
box(663, 723, 660, 820, 0, 220, MAT.white, { solid: true });
wc(890, 1295, 180); sink(930, 970, 1200, 1260); shower(860, 970, 1130, 1190);
wc(935, 520, 90); sink(830, 870, 480, 520);

/* ================= PLANCHER DE L'ÉTAGE (plafond du RDC) ================= */
cur = G.slab;
const SL = [[110, 440, 200, 555], [440, 648, 200, 215], [440, 648, 518, 555], [648, 663, 200, 555],
  [-15, 663, 555, 1351], [648, 985, 458, 1351], [-15, 680, 1351, 1448]];
for (const [a, b, c, d] of SL) {
  const m = box(a, b, c, d, H, E, [MAT.cream, MAT.cream, MAT.white, MAT.white, MAT.cream, MAT.cream], { walk: true, cast: false });
}
for (const [a, b, c, d] of [[110, 440, 215, 555], [440, 545, 518, 555], [-15, 663, 555, 1351], [648, 985, 458, 1351]]) slab(a, b, c, d, E + 0.8, MAT.marble, 60, false);
slab(-15, 680, 1351, 1448, E + 0.8, MAT.pave, 40, false);
slab(505, 648, 1201, 1351, E + 0.9, MAT.pave, 40, false);
slab(0, 135, 1201, 1336, E + 0.9, MAT.pave, 40, false);

/* ================= ÉTAGE ================= */
cur = G.etg;
const B = { base: E };
wall(110, 663, 200, 215, { ...B, ops: [[140, 410, 'g']], out: '-z' });   // séjour : grande baie sur la cour
wall(110, 125, 215, 555, { ...B, out: '-x' });
wall(425, 440, 215, 570, B);                                               // séjour / escalier
wall(648, 663, 215, 518, { ...B, out: '+x' });
wall(-15, 316, 555, 570, { ...B, ops: [[5, 105, 'w']], out: '-z' });
wall(-15, 0, 570, 1201, { ...B, out: '-x' });
wall(300, 315, 570, 902, { ...B, ops: [[774, 867, 'd']] });                // chambre 1 étage
wall(-15, 663, 886, 902, { ...B, ops: [[21, 99, 'd'], [340, 427, 'd']] });
wall(135, 150, 902, 1336, B);                                               // toilette / suite
wall(-15, 135, 1190, 1201, { ...B, ops: [[10, 125, 'w']], out: '+z' });
wall(135, 505, 1336, 1351, { ...B, ops: [[160, 470, 'g']], out: '+z' });  // suite → balcon
wall(490, 505, 1201, 1336, B);
wall(490, 985, 1185, 1201, { ...B, ops: [[512, 599, 'd'], [809, 893, 'd']] });
wall(648, 663, 639, 1185, { ...B, ops: [[663, 751, 'd'], [1014, 1166, 'd']] });
wall(663, 985, 978, 995, B);
wall(648, 815, 639, 656, { ...B, ops: [[680, 782, 'w']] });
wall(800, 815, 459, 613, B);
wall(815, 985, 599, 613, { ...B, ops: [[881, 963, 'd']] });
wall(648, 985, 459, 473, { ...B, ops: [[680, 785, 'w'], [855, 915, 'w']], out: '-z' });
wall(970, 985, 473, 1351, { ...B, out: '+x' });
wall(648, 663, 1201, 1336, { ...B, ops: [[1210, 1330, 'g']] });             // toilette de la suite, vitrée côté terrasse
wall(648, 985, 1336, 1351, { ...B, ops: [[760, 880, 'w']], out: '+z' });
// garde-corps
box(545, 648, 516, 520, E, E + 100, MAT.glass, { cast: false, solid: true }); box(545, 648, 515, 521, E + 98, E + 104, MAT.frame);
box(-15, 680, 1440, 1448, E, E + 105, MAT.glass, { cast: false, solid: true }); box(-15, 680, 1439, 1449, E + 100, E + 106, MAT.frame);
box(-15, 0, 1201, 1351, E, E + 100, MAT.cream, { solid: true });            // acrotère toit-terrasse
box(-15, 135, 1201, 1205, E, E + 100, MAT.cream);
box(0, 135, 1336, 1351, E, E + 100, MAT.cream, { solid: true });
// portes
leaf(307, 774, 93, 180, E);         // chambre 3
leaf(21, 894, 78, 90, E);           // toilette chambre 3
leaf(427, 894, 87, 90, E);          // suite
leaf(656, 663, 88, 0, E);           // chambre 4
leaf(512, 1193, 87, 90, E);              // terrasse
leaf(963, 606, 82, 90, E);          // toilette chambre 4
// cadre rouge de la façade et lames de bois
box(-15, 680, 1351, 1460, 624, 660, MAT.red); box(-15, 5, 1351, 1460, H, 660, MAT.red, { solid: true }); box(660, 680, 1351, 1460, H, 660, MAT.red, { solid: true });
box(-15, 680, 1446, 1460, H, E, MAT.red);
for (let x = 20; x < 120; x += 18) box(x, x + 9, 1452, 1462, E + 110, 655, MAT.slat);
box(900, 940, 1351, 1358, 0, 660, MAT.red);
// mobilier étage
sofaL([[350, 422, 236, 487], [275, 422, 420, 487]], E);
box(412, 422, 236, 487, E + 42, E + 85, MAT.sofa); box(275, 422, 480, 487, E + 42, E + 85, MAT.sofa);
box(125, 133, 300, 440, E + 100, E + 175, MAT.black);
const tb2 = new THREE.Mesh(new THREE.CylinderGeometry(M(40), M(40), M(3), 28), MAT.top); tb2.position.set(M(250), M(E + 70), M(340)); cur.add(tb2);
bed(0, 200, 650, 810, '-x', E);
bed(150, 360, 1010, 1180, '-x', E, MAT.teal);
box(150, 200, 965, 1005, E, E + 50, MAT.bedwood); box(150, 200, 1185, 1225, E, E + 50, MAT.bedwood);
bed(770, 970, 730, 900, '+x', E);
box(930, 970, 995, 1185, E, E + 220, MAT.white, { solid: true }); box(700, 930, 995, 1030, E, E + 220, MAT.white, { solid: true });
wc(30, 1040, 90, E); sink(0, 40, 920, 980, E); shower(0, 90, 1100, 1185, E);
wc(700, 1300, 90, E); sink(930, 970, 1240, 1300, E); shower(800, 880, 1250, 1336, E);
wc(830, 520, 180, E); sink(930, 970, 480, 520, E);
for (const cx of [545, 605]) box(cx - 22, cx + 22, 1280, 1320, E, E + 45, MAT.bedwood);

/* ================= TOITURE ================= */
cur = G.roof;
for (const [a, b, c, d] of [[110, 663, 200, 555], [-15, 663, 555, 1201], [135, 663, 1201, 1351], [648, 985, 459, 1351]])
  box(a, b, c, d, E + H, E + H + 22, [MAT.cream, MAT.cream, MAT.roofTop, MAT.white, MAT.cream, MAT.cream], { cast: false });
// acrotère
for (const [a, b, c, d] of [[110, 985, 200, 212], [110, 122, 200, 555], [-15, 122, 555, 567], [-15, -3, 555, 1201], [-15, 135, 1189, 1201], [123, 135, 1201, 1351], [648, 985, 1339, 1351], [973, 985, 459, 1351], [648, 985, 459, 471]])
  box(a, b, c, d, E + H + 22, E + H + 60, MAT.cream, { cast: false });

/* ================= PIÈCES & ÉTAPES ================= */
const ROOMS = [
  { id: 'famille', lvl: 0, name: 'Espace famille', m2: '18,04 m²', rects: [[315, 648, 570, 898], [505, 648, 898, 1188], [440, 648, 521, 570]], lab: [575, 1000] },
  { id: 'salon', lvl: 0, name: 'Salon', m2: '21,07 m²', rects: [[0, 490, 898, 1336]], lab: [200, 1120] },
  { id: 'cuisine', lvl: 0, name: 'Cuisine ouverte', m2: '9,00 m²', rects: [[0, 300, 570, 867]], lab: [160, 740] },
  { id: 'chambre1', lvl: 0, name: 'Chambre 1', m2: '10,05 m²', rects: [[125, 425, 215, 555]], lab: [270, 300] },
  { id: 'chambre2', lvl: 0, name: 'Chambre 2', m2: '14,78 m²', rects: [[663, 970, 653, 1110]], lab: [830, 760] },
  { id: 'sdb', lvl: 0, name: 'Salle de bain', m2: '5,19 m²', rects: [[663, 970, 1125, 1336]], lab: [880, 1220] },
  { id: 'toilette', lvl: 0, name: 'Toilette visiteur', m2: '3,08 m²', rects: [[815, 970, 473, 594], [663, 800, 473, 638]], lab: [880, 530] },
  { id: 'escalier', lvl: 0, name: 'Escalier', m2: '18 marches', rects: [[440, 648, 215, 521]], lab: [545, 330], hide: true },
  { id: 'cour', lvl: 0, name: 'Cour arrière', m2: 'Fosse septique', out: true, rects: [[0, 970, 15, 200], [663, 970, 200, 458], [0, 110, 200, 555]], lab: [400, 110] },
  { id: 'avant', lvl: 0, name: 'Cour avant', m2: 'Entrée', out: true, rects: [[0, 970, 1351, 1500], [505, 648, 1203, 1351]], lab: [560, 1430] },
  { id: 'hall', lvl: 1, name: 'Hall', m2: '10,90 m²', rects: [[315, 648, 555, 886], [440, 648, 518, 555], [663, 800, 473, 639]], lab: [500, 700] },
  { id: 'sejour', lvl: 1, name: 'Séjour', m2: 'Coin TV', rects: [[125, 425, 215, 555]], lab: [270, 330] },
  { id: 'chambreE1', lvl: 1, name: 'Chambre 3', m2: '9,37 m²', rects: [[0, 300, 570, 886]], lab: [170, 720] },
  { id: 'suite', lvl: 1, name: 'Suite parentale', m2: '19,08 m²', rects: [[150, 648, 902, 1185], [150, 490, 1185, 1336]], lab: [400, 1060] },
  { id: 'dressing', lvl: 1, name: 'Dressing', m2: '5,83 m²', rects: [[663, 970, 995, 1185]], lab: [800, 1090] },
  { id: 'chambreE2', lvl: 1, name: 'Chambre 4', m2: '10,56 m²', rects: [[663, 970, 656, 978], [815, 970, 613, 656]], lab: [800, 800] },
  { id: 'toiletteE1', lvl: 1, name: 'Toilette', m2: '3,82 m²', rects: [[0, 135, 902, 1190]], lab: [68, 1050] },
  { id: 'toiletteSuite', lvl: 1, name: 'Toilette suite', m2: '4,10 m²', rects: [[663, 970, 1201, 1336]], lab: [830, 1270] },
  { id: 'toiletteE2', lvl: 1, name: 'Toilette ch. 4', m2: '', rects: [[815, 970, 473, 599]], lab: [890, 530], hide: true },
  { id: 'terrasse', lvl: 1, name: 'Terrasse', m2: '9,56 m²', out: true, rects: [[505, 648, 1201, 1351], [-15, 680, 1351, 1448]], lab: [575, 1300] },
];
const STOPS = [
  { room: 'rue', name: 'Façade', sub: 'Depuis la rue', p: [480, 2050, 0], yaw: 2, pitch: 10 },
  { room: 'avant', name: 'Entrée', sub: 'Cour avant', p: [575, 1440, 0], yaw: 0, pitch: 2 },
  { room: 'famille', name: 'Espace famille', sub: '18,04 m²', p: [575, 1130, 0], yaw: 15 },
  { room: 'salon', name: 'Salon', sub: '21,07 m²', p: [440, 960, 0], yaw: 133 },
  { room: 'cuisine', name: 'Cuisine', sub: '9,00 m²', p: [250, 780, 0], yaw: 54 },
  { room: 'chambre1', name: 'Chambre 1', sub: '10,05 m²', p: [380, 500, 0], yaw: 39 },
  { room: 'chambre2', name: 'Chambre 2', sub: '14,78 m²', p: [700, 1060, 0], yaw: -35 },
  { room: 'sdb', name: 'Salle de bain', sub: '5,19 m²', p: [880, 1160, 0], yaw: 180 },
  { room: 'hall', name: 'Étage · Hall', sub: '10,90 m²', p: [490, 640, E], yaw: 180 },
  { room: 'sejour', name: 'Séjour étage', sub: 'Coin TV', p: [380, 530, E], yaw: 39 },
  { room: 'suite', name: 'Suite parentale', sub: '19,08 m² + dressing', p: [570, 960, E], yaw: 134 },
  { room: 'dressing', name: 'Dressing', sub: '5,83 m²', p: [690, 1160, E], yaw: -75 },
  { room: 'chambreE1', name: 'Chambre 3', sub: '9,37 m²', p: [260, 850, E], yaw: 42 },
  { room: 'chambreE2', name: 'Chambre 4', sub: '10,56 m²', p: [700, 700, E], yaw: -132 },
  { room: 'terrasse', name: 'Terrasse', sub: '9,56 m²', p: [570, 1300, E], yaw: 180, pitch: -6 },
  { room: 'cour', name: 'Cour arrière', sub: 'Fosse septique', p: [850, 420, 0], yaw: 47, pitch: 4 },
];
const lvlOf = z => (z > 160 ? 1 : 0);
const roomAt = (x, y, lvl) => {
  for (const r of ROOMS) if (r.lvl === lvl) for (const [a, b, c, d] of r.rects) if (x >= a && x <= b && y >= c && y <= d) return r;
  return null;
};

/* ---------- étiquettes ---------- */
const labelsEl = document.getElementById('labels');
const labels = ROOMS.filter(r => !r.hide).map(r => {
  const el = document.createElement('div');
  el.className = 'lab' + (r.out ? ' out' : '');
  el.innerHTML = `${r.name}<span>${r.m2}</span>`;
  el.addEventListener('click', () => { const i = STOPS.findIndex(s => s.room === r.id); if (i >= 0) goStop(i); });
  labelsEl.appendChild(el);
  return { r, el, v: new THREE.Vector3(M(r.lab[0]), M((r.lvl ? E : 0) + 110), M(r.lab[1])) };
});

/* ---------- plan 2D (un par niveau) ---------- */
const plan = document.getElementById('plan');
const ns = 'http://www.w3.org/2000/svg';
const svgEl = (t, a, p = plan) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
const planLvl = [svgEl('g', {}), svgEl('g', {})];
const roomShapes = {};
for (const L of [0, 1]) {
  svgEl('rect', { x: -15, y: 0, width: 1000, height: 1500, fill: 'rgba(255,255,255,.04)', stroke: 'rgba(195,203,230,.35)', 'stroke-width': 6 }, planLvl[L]);
  for (const r of ROOMS.filter(r => r.lvl === L)) {
    const g = svgEl('g', { class: 'room' + (r.out ? ' ext' : '') }, planLvl[L]);
    for (const [a, b, c, d] of r.rects) svgEl('rect', { x: a, y: c, width: b - a, height: d - c }, g);
    g.addEventListener('click', () => { const i = STOPS.findIndex(s => s.room === r.id); if (i >= 0) goStop(i); });
    roomShapes[r.id] = g;
  }
  const lo = L ? E : 0;
  for (const s of solids) if (s.h1 <= lo + 10 && s.h2 >= lo + 200 && ((s.x2 - s.x1) < 20 || (s.y2 - s.y1) < 20)) svgEl('rect', { x: s.x1, y: s.y1, width: s.x2 - s.x1, height: s.y2 - s.y1, fill: '#e9edf8' }, planLvl[L]);
  for (const r of ROOMS) if (r.lvl === L && !r.out && !r.hide) svgEl('text', { x: r.lab[0], y: r.lab[1] + 15 }, planLvl[L]).textContent = r.name.split(' ')[0];
}
const lvlTag = svgEl('text', { x: 985, y: -2, 'text-anchor': 'end', style: 'font-size:52px;fill:#ffb87a;font-weight:800' });
const me = svgEl('g', { visibility: 'hidden' });
svgEl('path', { d: 'M0 0 L-70 -150 A165 165 0 0 1 70 -150 Z', fill: 'rgba(242,108,13,.35)' }, me);
svgEl('circle', { r: 30, fill: '#f26c0d', stroke: '#fff', 'stroke-width': 8 }, me);
function showPlan(L) {
  planLvl[0].style.display = L ? 'none' : ''; planLvl[1].style.display = L ? '' : 'none';
  lvlTag.textContent = L ? 'ÉTAGE' : 'REZ-DE-CHAUSSÉE';
}
showPlan(0);
const mapBox = document.getElementById('map');
document.getElementById('mapToggle').addEventListener('click', e => {
  mapBox.classList.toggle('small'); e.target.textContent = mapBox.classList.contains('small') ? 'Afficher' : 'Réduire';
});
if (innerWidth < 640) { mapBox.classList.add('small'); document.getElementById('mapToggle').textContent = 'Afficher'; }

const stopsEl = document.getElementById('stops');
const stopBtns = STOPS.map((s, i) => {
  const b = document.createElement('button'); b.className = 'glass'; b.innerHTML = `${s.name}<small>${s.sub}</small>`;
  b.addEventListener('click', () => goStop(i)); stopsEl.appendChild(b); return b;
});

/* ================= CONTRÔLES ================= */
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(4.85, 1.5, 7.6); orbit.enableDamping = true; orbit.dampingFactor = 0.08;
orbit.minDistance = 5; orbit.maxDistance = 40; orbit.maxPolarAngle = 1.38; orbit.screenSpacePanning = false;
orbit.addEventListener('start', () => hideHint());

let mode = 'over', view = 'rdc';
const fp = { x: 575, y: 1440, z: 0, yaw: 0, pitch: 0, tween: null, walk: null };
const fadeEl = document.getElementById('fade'), hereEl = document.getElementById('here'), hintEl = document.getElementById('hint');
const btnOver = document.getElementById('mOver'), btnVisit = document.getElementById('mVisit');
const lvlBtns = [...document.querySelectorAll('#levels button')];
const levelsEl = document.getElementById('levels');

const fine = matchMedia('(pointer:fine)').matches;
const HINTS = {
  over: '<b>Vue d’ensemble.</b> Choisissez <b>Maison</b>, <b>RDC</b> ou <b>Étage</b>. Faites tourner avec un doigt ou la souris, zoomez en pinçant ou à la molette. Touchez une pièce pour y entrer' + (fine ? ', ou appuyez sur une flèche du clavier.' : '.'),
  visit: fine
    ? '<b>Visite au clavier</b><br>↑ / Z : avancer · ↓ / S : reculer<br>← → : tourner · Q / D : pas de côté<br>Maj : plus vite · l’escalier se monte en marchant<br>Souris : cliquez-glissez pour regarder, cliquez le sol pour y aller.'
    : '<b>Visite intérieure.</b> Glissez pour regarder autour de vous. Touchez le sol pour avancer, l’escalier se monte en marchant.'
};
const hintSeen = {};
function showHint() { if (hintSeen[mode]) { hintEl.style.display = 'none'; return; } hintEl.style.display = ''; hintEl.innerHTML = HINTS[mode] + '<br><button type="button">Compris</button>'; hintEl.querySelector('button').onclick = hideHint; }
function hideHint() { hintSeen[mode] = true; hintEl.style.display = 'none'; }

function fade(fn) { fadeEl.classList.remove('off'); setTimeout(() => { fn(); requestAnimationFrame(() => fadeEl.classList.add('off')); }, 330); }
function setFov() { camera.fov = mode === 'visit' ? (camera.aspect < 1 ? 92 : 72) : (camera.aspect < 1 ? 58 : 50); camera.updateProjectionMatrix(); }
function applyView() {
  const v = mode === 'visit';
  G.slab.visible = v || view !== 'rdc';
  G.etg.visible = v || view !== 'rdc';
  G.roof.visible = v || view === 'maison';
  labelsEl.style.display = v || view === 'maison' ? 'none' : '';
  for (const l of labels) l.show = (view === 'rdc' ? l.r.lvl === 0 : l.r.lvl === 1);
  lvlBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
  orbit.target.y = view === 'etage' ? M(E) + 0.6 : view === 'rdc' ? 0.6 : 2.6;
  if (!v) showPlan(view === 'etage' ? 1 : 0);
}
function applyMode() {
  const v = mode === 'visit';
  btnOver.setAttribute('aria-pressed', String(!v)); btnVisit.setAttribute('aria-pressed', String(v));
  orbit.enabled = !v; levelsEl.style.display = v ? 'none' : '';
  me.setAttribute('visibility', v ? 'visible' : 'hidden'); hereEl.style.opacity = v ? 1 : 0;
  setFov();
  hemi.intensity = v ? 1.55 : 1.25; amb.intensity = v ? 0.5 : 0; sun.intensity = v ? 1.6 : 2.4;
  lastLvl = -1; lastRoom = undefined;
  applyView(); showHint();
}
function setOverview(anim, v = view) {
  const go = () => {
    mode = 'over'; view = v;
    const k = camera.aspect < 1;
    const ty = view === 'etage' ? M(E) : view === 'maison' ? 2 : 0;
    if (view === 'maison') camera.position.set(4.85 + (k ? 7 : 11), ty + (k ? 9 : 6), 7.6 + (k ? 22 : 17));
    else camera.position.set(4.85 + (k ? 4.5 : 8.5), ty + (k ? 21 : 15.5), 7.6 + (k ? 12.5 : 14));
    stopBtns.forEach(b => b.removeAttribute('aria-current'));
    applyMode(); orbit.update();
  };
  anim ? fade(go) : go();
}
lvlBtns.forEach(b => b.addEventListener('click', () => { if (mode === 'over' && b.dataset.v !== view) setOverview(true, b.dataset.v); }));
const D2R = Math.PI / 180;
function goStop(i) {
  const s = STOPS[i];
  stopBtns.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  if (stopBtns[i].scrollIntoView) stopBtns[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  const t = { x: s.p[0], y: s.p[1], z: s.p[2], yaw: s.yaw * D2R, pitch: (s.pitch || 0) * D2R };
  fp.walk = null;
  if (mode !== 'visit' || Math.abs(t.z - fp.z) > 50) {
    fade(() => { mode = 'visit'; Object.assign(fp, t); fp.tween = null; applyMode(); });
  } else {
    let dy = t.yaw - fp.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    fp.tween = { t: 0, from: { x: fp.x, y: fp.y, z: fp.z, yaw: fp.yaw, pitch: fp.pitch }, to: { ...t, yaw: fp.yaw + dy } };
  }
}
btnOver.addEventListener('click', () => { if (mode !== 'over') setOverview(true); });
btnVisit.addEventListener('click', () => { if (mode !== 'visit') goStop(1); });

/* ---------- déplacements : sol par lancer de rayon, murs par boîtes ---------- */
const RAD = 24;
const down = new THREE.Raycaster(); down.far = M(STEP + 60);
const DOWN = new THREE.Vector3(0, -1, 0), o3 = new THREE.Vector3();
function groundAt(x, y, z) {
  o3.set(M(x), M(z + STEP), M(y)); down.set(o3, DOWN);
  const h = down.intersectObjects(floors, false);
  for (const hit of h) if (hit.object.visible !== false) return hit.point.y * 100;
  return null;
}
function blocked(x, y, z) {
  if (x < -200 || x > 1200 || y < 10 || y > 2150) return true;
  for (const s of solids) if (x > s.x1 - RAD && x < s.x2 + RAD && y > s.y1 - RAD && y < s.y2 + RAD && s.h2 > z + 8 && s.h1 < z + 175) return true;
  return false;
}
function stepTo(nx, ny) {
  const g = groundAt(nx, ny, fp.z);
  if (g === null || Math.abs(g - fp.z) > STEP) return false;
  if (blocked(nx, ny, g)) return false;
  fp.x = nx; fp.y = ny; fp.z = g; return true;
}
function tryMove(dx, dy) {
  if (blocked(fp.x, fp.y, fp.z)) { const g = groundAt(fp.x + dx, fp.y + dy, fp.z); fp.x += dx; fp.y += dy; if (g !== null) fp.z = g; return true; }
  const a = stepTo(fp.x + dx, fp.y), b = stepTo(fp.x, fp.y + dy);
  return a || b;
}

const ptr = { id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: false };
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'visit') return; canvas.setPointerCapture(e.pointerId);
  Object.assign(ptr, { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
});
canvas.addEventListener('pointermove', e => {
  if (mode !== 'visit' || ptr.id !== e.pointerId) return;
  const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.x = e.clientX; ptr.y = e.clientY;
  if (Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy) > 6) { ptr.moved = true; hideHint(); }
  const k = 0.0042 * (72 / camera.fov);
  fp.yaw += dx * k; fp.pitch = Math.max(-1.0, Math.min(0.9, fp.pitch + dy * k)); fp.tween = null;
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pickables = () => [G.site, G.rdc, G.slab, G.etg, G.roof].filter(g => g.visible);
canvas.addEventListener('pointerup', e => {
  if (mode !== 'visit' || ptr.id !== e.pointerId) return; ptr.id = null;
  if (ptr.moved || performance.now() - ptr.t > 450) return;
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(pickables(), true);
  if (!hits.length || !floors.includes(hits[0].object)) return;
  const p = hits[0].point; fp.tween = null; fp.walk = { x: p.x * 100, y: p.z * 100 }; hideHint();
});
canvas.addEventListener('pointercancel', () => { ptr.id = null; });

const keys = new Set();
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'shift') { keys.add(k); return; }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'z', 'q', 's', 'd', 'w', 'a'].includes(k)) {
    keys.add(k); e.preventDefault(); if (mode !== 'visit') goStop(1);
  }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

/* ================= BOUCLE ================= */
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; setFov(); }
addEventListener('resize', resize); resize();
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const tmp = new THREE.Vector3();
let last = performance.now(), lastRoom = null, lastLvl = -1;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (mode === 'over') {
    orbit.update();
    const w = innerWidth, h = innerHeight;
    for (const l of labels) {
      if (!l.show) { l.el.style.visibility = 'hidden'; continue; }
      tmp.copy(l.v).project(camera);
      if (tmp.z > 1) { l.el.style.visibility = 'hidden'; continue; }
      l.el.style.visibility = '';
      l.el.style.transform = `translate(${(tmp.x * .5 + .5) * w}px,${(-tmp.y * .5 + .5) * h}px) translate(-50%,-50%)`;
    }
  } else {
    if (fp.tween) {
      const tw = fp.tween; tw.t = Math.min(1, tw.t + dt); const k = ease(tw.t);
      for (const key of ['x', 'y', 'z', 'yaw', 'pitch']) fp[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * k;
      if (tw.t >= 1) fp.tween = null;
    }
    const fwd = (keys.has('arrowup') || keys.has('z') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') || keys.has('s') ? 1 : 0);
    const side = (keys.has('d') ? 1 : 0) - (keys.has('q') || keys.has('a') ? 1 : 0);
    const turn = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
    if (turn) { fp.yaw -= turn * 1.8 * dt; fp.tween = null; }
    if (fwd || side) {
      fp.tween = null; fp.walk = null;
      const sp = (keys.has('shift') ? 280 : 150) * dt, fx = -Math.sin(fp.yaw), fy = -Math.cos(fp.yaw);
      tryMove((fx * fwd + Math.cos(fp.yaw) * side) * sp, (fy * fwd - Math.sin(fp.yaw) * side) * sp);
    }
    if (fp.walk) {
      const dx = fp.walk.x - fp.x, dy = fp.walk.y - fp.y, d = Math.hypot(dx, dy);
      if (d < 8) fp.walk = null;
      else {
        if (!tryMove(dx / d * Math.min(d, 190 * dt), dy / d * Math.min(d, 190 * dt))) fp.walk = null;
        const want = Math.atan2(-dx, -dy); let dd = want - fp.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
        if (d > 60) fp.yaw += dd * Math.min(1, dt * 2.2);
      }
    }
    camera.position.set(M(fp.x), M(fp.z + EYE), M(fp.y));
    camera.rotation.set(fp.pitch, fp.yaw, 0);
    const L = lvlOf(fp.z);
    if (L !== lastLvl) { lastLvl = L; showPlan(L); }
    me.setAttribute('transform', `translate(${fp.x} ${fp.y}) rotate(${-fp.yaw / D2R})`);
    const r = roomAt(fp.x, fp.y, L);
    const id = r ? r.id : (fp.y > 1500 ? 'rue' : null);
    if (id !== lastRoom) {
      lastRoom = id;
      for (const k in roomShapes) roomShapes[k].classList.toggle('on', k === id);
      hereEl.innerHTML = r ? `${r.name}<b>${r.out || !r.m2 ? '' : r.m2}</b>` : (id === 'rue' ? 'Devant la villa' : 'Villa AICHA');
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
setOverview(false, 'rdc');
requestAnimationFrame(t => { last = t; frame(t); });
setTimeout(() => { document.getElementById('load').classList.add('gone'); fadeEl.classList.add('off'); }, 150);
const hs = location.hash.slice(1);
if (hs) { const i = STOPS.findIndex(s => s.room === hs); if (i >= 0) setTimeout(() => goStop(i), 400); }
window.__villa = { goStop, setOverview, fp, STOPS, blocked, groundAt };

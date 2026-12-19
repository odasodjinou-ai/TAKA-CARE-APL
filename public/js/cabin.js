// Vol en cabine : le joueur est assis côté hublot. Il peut tourner la tête (glisser),
// regarder par la fenêtre (nuages, relief, monuments naturels survolés), et l'hôtesse
// passe servir un repas. Scène indépendante du monde : elle est rendue à la place de
// la ville pendant la croisière.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Character } from './character.js';

const std = (color, roughness = 0.7, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// Repères géographiques visibles depuis le hublot, selon la région survolée
const SIGHTS = {
  AF: [
    { kind: 'kili', name: 'Mont Kilimandjaro', info: '5 895 m, toit de l\'Afrique' },
    { kind: 'dunes', name: 'Désert du Sahara', info: 'le plus grand désert chaud du monde' },
  ],
  EU: [{ kind: 'alps', name: 'Massif du Mont-Blanc', info: '4 806 m, dans les Alpes' }],
  ME: [{ kind: 'dunes', name: 'Désert d\'Arabie', info: 'mer de dunes à perte de vue' }],
  AS: [{ kind: 'himalaya', name: 'Himalaya et Everest', info: '8 849 m, plus haut sommet du monde' }],
  NA: [{ kind: 'canyon', name: 'Grand Canyon', info: 'gorges de 1 800 m de profondeur' }],
  SA: [{ kind: 'andes', name: 'Cordillère des Andes', info: 'l\'Aconcagua culmine à 6 961 m' }],
  OC: [{ kind: 'uluru', name: 'Uluru', info: 'monolithe sacré de grès rouge' }],
};

// Repas servis à bord (selon le pays de destination)
const MEALS = {
  AF: ['Riz au gras, poulet braisé et jus de bissap', 'Attiéké poisson et jus de gingembre', 'Pâte rouge, poulet et ananas frais'],
  EU: ['Poulet rôti, gratin et tarte aux pommes', 'Pâtes au pesto, salade et tiramisu'],
  ME: ['Houmous, falafels et thé à la menthe', 'Riz kabsa à l\'agneau et dattes'],
  AS: ['Riz sauté aux légumes et thé vert', 'Nouilles au poulet et fruits frais'],
  NA: ['Burger maison, salade et cookie', 'Tacos au poulet et jus d\'orange'],
  SA: ['Riz, haricots noirs et jus de maracuja', 'Empanadas et salade de fruits'],
  OC: ['Poisson grillé, patate douce et fruits tropicaux'],
};

function softCloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const px = 30 + Math.random() * 68;
    const py = 40 + Math.random() * 48;
    const r = 18 + Math.random() * 26;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function groundTexture(biome) {
  const pal = {
    desert: ['#d9b77e', '#c99a5e', '#e6c995'],
    savanna: ['#b8a25a', '#8f8a43', '#c9b26c'],
    tropical: ['#3f7d3a', '#2f6b34', '#5c8f3e'],
    temperate: ['#6f8f4a', '#8aa35a', '#5d7a3c'],
    mediterranean: ['#9a9a5a', '#b5a36d', '#7d8b4a'],
    snow: ['#e5e7eb', '#cbd5e1', '#f8fafc'],
  }[biome] ?? ['#6f8f4a', '#8aa35a', '#5d7a3c'];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = pal[0];
  x.fillRect(0, 0, 256, 256);
  // Parcelles, forêts, routes et rivières vues d'avion
  for (let i = 0; i < 160; i++) {
    x.fillStyle = pal[1 + (i % 2)];
    x.globalAlpha = 0.5;
    x.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 30, 8 + Math.random() * 30);
  }
  x.globalAlpha = 0.8;
  x.strokeStyle = '#3b82f6';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, 60);
  for (let i = 0; i <= 256; i += 16) x.lineTo(i, 60 + Math.sin(i / 30) * 22);
  x.stroke();
  x.strokeStyle = '#d6d3d1';
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(40, 0);
  x.lineTo(200, 256);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 40);
  return t;
}

/** Relief vu d'avion : montagnes enneigées, dunes, canyon, monolithe. */
function buildSight(kind) {
  const g = new THREE.Group();
  const mountain = (r, h, x, z, snow = 0.62, color = '#6b5e4e') => {
    const geo = new THREE.ConeGeometry(r, h, 48, 12);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(color);
    const white = new THREE.Color('#f8fafc');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + h / 2) / h;
      const n = Math.sin(pos.getX(i) * 0.013) * Math.cos(pos.getZ(i) * 0.011);
      if (t < 0.98) {
        pos.setX(i, pos.getX(i) * (1 + n * 0.18));
        pos.setZ(i, pos.getZ(i) * (1 + n * 0.18));
        pos.setY(i, y + n * h * 0.04);
      }
      c.copy(base).lerp(white, THREE.MathUtils.smoothstep(t + n * 0.05, snow, snow + 0.08));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    m.position.set(x, h / 2, z);
    g.add(m);
  };
  if (kind === 'kili') {
    mountain(2600, 1450, 0, 0, 0.8, '#5d5145'); // Kibo et son sommet plat enneigé
    mountain(1200, 900, 2300, 1500, 0.85, '#5d5145'); // Mawenzi
  } else if (kind === 'alps' || kind === 'himalaya' || kind === 'andes') {
    const n = kind === 'himalaya' ? 9 : 7;
    for (let i = 0; i < n; i++) mountain(700 + Math.random() * 600, (kind === 'himalaya' ? 1300 : 950) + Math.random() * 350, (i - n / 2) * 900, (Math.random() - 0.5) * 1400, 0.5, '#4b5563');
  } else if (kind === 'dunes') {
    const mat = new THREE.MeshStandardMaterial({ color: '#e0b878', roughness: 1, flatShading: true });
    for (let i = 0; i < 40; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      d.scale.set(300 + Math.random() * 300, 60 + Math.random() * 60, 120);
      d.position.set((Math.random() - 0.5) * 5000, 0, (Math.random() - 0.5) * 5000);
      d.rotation.y = 0.4;
      g.add(d);
    }
  } else if (kind === 'canyon') {
    const mat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(700, 350 + Math.random() * 120, 420), mat);
        m.position.set(s * (520 + Math.random() * 80), 180, (i - 13) * 400);
        g.add(m);
      }
    }
    const river = new THREE.Mesh(new THREE.PlaneGeometry(120, 11000).rotateX(-Math.PI / 2), std('#1d4ed8', 0.3));
    river.position.y = 2;
    g.add(river);
  } else if (kind === 'uluru') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#b4431f', roughness: 1, flatShading: true }));
    m.scale.set(1300, 380, 600);
    g.add(m);
  }
  return g;
}

/** Petit « écran de divertissement » au dos du siège : carte du vol. */
function makeScreen() {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 200;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, tex };
}

export class Cabin {
  /**
   * @param {{from:object, to:object, hour:number, skin:object}} opts pays (objets de countries.js)
   */
  constructor({ from, to, hour, skin }) {
    this.from = from;
    this.to = to;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 30000);
    this.yaw = 0; // 0 = face au hublot
    this.pitch = -0.12;
    this.time = 0;
    this.disposables = [];
    this.events = []; // messages à afficher (repas, monument…)
    this.served = false;
    this.sightShown = false;
    const day = hour >= 6.5 && hour <= 18.5;
    this.day = day;

    // --- Extérieur -------------------------------------------------------------------------
    const sky = new Sky();
    sky.scale.setScalar(20000);
    const u = sky.material.uniforms;
    u.turbidity.value = 3;
    u.rayleigh.value = day ? 1.2 : 0.2;
    u.mieCoefficient.value = 0.003;
    u.mieDirectionalG.value = 0.85;
    const phi = (hour / 24) * Math.PI * 2 - Math.PI / 2;
    this.sunDir = new THREE.Vector3(Math.cos(phi) * 0.6, Math.sin(phi), -0.5).normalize();
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    this.scene.fog = new THREE.Fog(day ? '#cfe3f5' : '#0b1324', 3000, 16000);
    this.scene.background = day ? null : new THREE.Color('#050a18');
    if (!day) sky.visible = false;

    const sun = new THREE.DirectionalLight(day ? '#fff4e0' : '#8aa0d8', day ? 2.6 : 0.4);
    sun.position.copy(this.sunDir).multiplyScalar(1000);
    this.scene.add(sun, new THREE.HemisphereLight(day ? '#cfe8ff' : '#334155', '#6b5e4e', day ? 0.9 : 0.25));

    // Sol, très loin en contrebas
    this.groundTex = groundTexture(to.biome);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 1 }));
    this.ground.position.y = -1600;
    this.scene.add(this.ground);
    // Mer de nuages et cumulus épars
    const cloudTex = softCloudTexture();
    this.clouds = [];
    const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: day ? 0.95 : 0.35, color: day ? '#ffffff' : '#94a3b8', fog: true });
    for (let i = 0; i < 150; i++) {
      const s = new THREE.Sprite(cloudMat);
      const side = i % 3 === 0 ? 1 : -1; // surtout côté hublot (gauche, -x)
      const size = 250 + Math.random() * 650;
      s.scale.set(size, size * 0.55, 1);
      s.position.set(side * (180 + Math.random() * 5000), -1350 + Math.random() * 1200 + (i % 7 === 0 ? 700 : 0), -9000 + Math.random() * 18000);
      this.scene.add(s);
      this.clouds.push(s);
    }
    // Monument naturel survolé (région de destination, à défaut de départ)
    const choices = SIGHTS[to.region] ?? SIGHTS[from.region] ?? SIGHTS.AF;
    this.sightInfo = choices[Math.floor(Math.random() * choices.length)];
    this.sight = buildSight(this.sightInfo.kind);
    this.sight.position.set(-3600, -1600, -16000);
    this.scene.add(this.sight);
    // Aile de l'avion (visible par le hublot)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(-16, 5.5);
    wingShape.lineTo(-16, 7.2);
    wingShape.lineTo(0, 5.2);
    wingShape.closePath();
    const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(wingShape, { depth: 0.35, bevelEnabled: false }).rotateX(Math.PI / 2), std('#e5e7eb', 0.35, 0.6));
    wing.position.set(-1.9, -0.4, 1.6);
    const engineMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.0, 4.2, 24).rotateX(Math.PI / 2), std('#d1d5db', 0.3, 0.7));
    engineMesh.position.set(-7, -1.6, 1.2);
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 1.4), std('#0ea5e9', 0.4));
    winglet.position.set(-17.8, 0.6, 7.6);
    this.wing = new THREE.Group();
    this.wing.add(wing, engineMesh, winglet);
    this.scene.add(this.wing);

    // --- Cabine ----------------------------------------------------------------------------
    this.buildCabin(skin);
    this.camera.position.set(-1.25, 1.17, this.myRow + 0.05);
    this.applyLook();
  }

  buildCabin(skin) {
    const parts = new Map();
    const put = (mat, geo) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.deleteAttribute('uv1');
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!parts.has(mat)) parts.set(mat, []);
      parts.get(mat).push(g);
    };
    const wallMat = std('#ece7df', 0.6, 0, { side: THREE.DoubleSide });
    const carpet = std('#334155', 1);
    const seatMat = std('#1e3a8a', 0.9);
    const headrest = std('#e2e8f0', 0.8);
    const plastic = std('#cbd5e1', 0.5);
    const darkPlastic = std('#475569', 0.5);
    const L = 26;
    const rowPitch = 0.86;
    const rows = [];
    for (let z = -L / 2 + 2; z <= L / 2 - 2; z += rowPitch) rows.push(z);
    // Le joueur est assis au rang z ≈ 0
    const myRow = rows.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
    this.myRow = myRow;

    // Plancher (allée en moquette)
    put(carpet, new THREE.BoxGeometry(3.7, 0.05, L).translate(0, -0.025, 0));
    // Parois latérales percées de hublots (un par rang)
    for (const side of [-1, 1]) {
      const s = new THREE.Shape();
      s.moveTo(-L / 2, 0);
      s.lineTo(L / 2, 0);
      s.lineTo(L / 2, 2.0);
      s.lineTo(-L / 2, 2.0);
      s.closePath();
      for (const z of rows) {
        const hole = new THREE.Path();
        const w = 0.13;
        const h = 0.19;
        const cy = 1.2;
        const zc = z + 0.1;
        hole.moveTo(zc - w, cy - h + w);
        hole.absarc(zc, cy - h + w, w, Math.PI, 0, false);
        hole.lineTo(zc + w, cy + h - w);
        hole.absarc(zc, cy + h - w, w, 0, Math.PI, false);
        hole.closePath();
        s.holes.push(hole);
      }
      const geo = new THREE.ShapeGeometry(s, 8).rotateY(Math.PI / 2); // forme (z,y) -> plan x = cte
      geo.scale(1, 1, -1); // la rotation inverse l'axe z
      put(wallMat, geo.translate(side * 1.82, 0, 0));
      // Encadrements des hublots
      for (const z of rows) put(plastic, new THREE.TorusGeometry(0.15, 0.018, 6, 24).scale(1, 1.42, 1).rotateY(Math.PI / 2).translate(side * 1.8, 1.2, z + 0.1));
      // Coffres à bagages
      put(plastic, new THREE.BoxGeometry(0.75, 0.45, L).rotateZ(side * 0.25).translate(side * 1.42, 2.15, 0));
      put(darkPlastic, new THREE.BoxGeometry(0.02, 0.04, L).translate(side * 1.06, 1.95, 0));
    }
    // Plafond voûté avec bandeau lumineux
    put(wallMat, new THREE.CylinderGeometry(1.85, 1.85, L, 24, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.45, 1).translate(0, 2.0, 0));
    const lightStrip = std('#fffbeb', 0.4, 0, { emissive: this.day ? '#fff7d6' : '#93c5fd', emissiveIntensity: this.day ? 0.7 : 0.4 });
    for (const sx of [-0.5, 0.5]) put(lightStrip, new THREE.BoxGeometry(0.08, 0.02, L).translate(sx, 2.66, 0));
    // Cloisons avant/arrière
    put(wallMat, new THREE.BoxGeometry(3.7, 2.8, 0.1).translate(0, 1.4, -L / 2));
    put(wallMat, new THREE.BoxGeometry(3.7, 2.8, 0.1).translate(0, 1.4, L / 2));
    put(std('#0ea5e9', 0.5), new THREE.BoxGeometry(1.2, 2.0, 0.12).translate(0, 1.0, -L / 2 + 0.02)); // rideau galley

    // Sièges 3 + 3
    const seatXs = [-1.38, -0.9, -0.42, 0.42, 0.9, 1.38];
    for (const z of rows) {
      for (const x of seatXs) {
        put(seatMat, new THREE.BoxGeometry(0.46, 0.14, 0.48).translate(x, 0.45, z + 0.02)); // assise
        put(seatMat, new THREE.BoxGeometry(0.46, 0.72, 0.1).rotateX(-0.12).translate(x, 0.86, z + 0.3)); // dossier
        put(headrest, new THREE.BoxGeometry(0.4, 0.16, 0.11).rotateX(-0.12).translate(x, 1.18, z + 0.33));
        put(darkPlastic, new THREE.BoxGeometry(0.42, 0.38, 0.1).translate(x, 0.2, z));
        // Écran au dos du siège (vu par le rang de derrière)
        put(std('#0f172a', 0.3), new THREE.BoxGeometry(0.22, 0.14, 0.01).rotateX(-0.12).translate(x, 0.98, z + 0.36));
      }
      for (const x of [-1.62, -0.66, -0.18, 0.18, 0.66, 1.62]) put(darkPlastic, new THREE.BoxGeometry(0.05, 0.06, 0.46).translate(x, 0.62, z + 0.05)); // accoudoirs
    }
    const cabin = new THREE.Group();
    for (const [mat, geos] of parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.receiveShadow = true;
      cabin.add(mesh);
    }
    this.scene.add(cabin);

    // Éclairage intérieur
    const amb = new THREE.PointLight(this.day ? '#fff7e6' : '#bfdbfe', this.day ? 4 : 2.5, 9, 1.4);
    amb.position.set(0, 2.4, myRow);
    const amb2 = new THREE.PointLight(this.day ? '#fff7e6' : '#bfdbfe', this.day ? 3 : 2, 9, 1.4);
    amb2.position.set(0, 2.4, myRow - 4);
    this.scene.add(amb, amb2, new THREE.AmbientLight('#ffffff', this.day ? 1.1 : 0.45));

    // Écran personnel (dos du siège devant le joueur) : carte du vol
    this.screen = makeScreen();
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), new THREE.MeshBasicMaterial({ map: this.screen.tex }));
    scr.position.set(-1.38, 0.985, myRow - rowPitch + 0.372);
    scr.rotation.x = -0.12;
    this.scene.add(scr);
    // Tablette (dépliée au moment du repas)
    this.tray = new THREE.Group();
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.28), std('#94a3b8', 0.5));
    this.tray.add(table);
    this.meal = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.2), std('#f8fafc', 0.4));
    plate.position.y = 0.022;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.035, 16), std('#f8fafc', 0.3));
    dish.position.set(-0.05, 0.05, 0);
    const food = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8).scale(1, 0.45, 1), std('#d97706', 0.8));
    food.position.set(-0.05, 0.07, 0);
    const rice = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 6).scale(1, 0.5, 1), std('#fef3c7', 0.9));
    rice.position.set(-0.08, 0.07, 0.02);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.08, 14), std('#dc2626', 0.5, 0, { transparent: true, opacity: 0.85 }));
    cup.position.set(0.09, 0.075, 0.04);
    const bread = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.05, 4, 8).rotateZ(Math.PI / 2), std('#c2793d', 0.8));
    bread.position.set(0.08, 0.05, -0.05);
    this.meal.add(plate, dish, food, rice, cup, bread);
    this.meal.visible = false;
    this.tray.add(this.meal);
    this.tray.position.set(-1.38, 0.74, myRow - 0.3);
    this.tray.visible = false;
    this.scene.add(this.tray);

    // Passagers
    const tones = ['#3b2414', '#5c3a21', '#7a4a2a', '#a0673a', '#c68642', '#e0b48f', '#f1d1b5'];
    const tops = ['tshirt', 'hoodie', 'jacket', 'suit', 'boubou'];
    const colors = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#0f766e', '#f8fafc', '#111827', '#db2777'];
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    this.people = [];
    const seat = (x, z, s) => {
      const c = new Character(s);
      c.sit(true);
      for (const A of c.arms) {
        A.root.rotation.x = -0.45; // mains posées sur les genoux
        A.joint.rotation.x = -0.9;
      }
      c.group.position.set(x, 0.52 - 0.92 + 0.04, z + 0.1);
      c.group.rotation.y = Math.PI; // face à l'avant (-z)
      this.scene.add(c.group);
      this.people.push(c);
      return c;
    };
    for (const z of rows) {
      if (Math.abs(z - myRow) > 7 || z > myRow + 2.5) continue;
      for (const x of seatXs) {
        if (z === myRow && x === -1.38) continue; // c'est la place du joueur
        if (Math.random() < 0.45) continue;
        const body = Math.random() < 0.5 ? 'f' : 'm';
        seat(x, z, {
          tone: pick(tones),
          hair: body === 'f' ? pick(['long', 'braids', 'afro']) : pick(['short', 'afro', 'bald']),
          hairColor: pick(['#120c08', '#1b120c', '#3b2414', '#6b3f1f']),
          top: pick(tops),
          topColor: pick(colors),
          pants: pick(['#1f2937', '#1e3a8a', '#44403c']),
          hat: 'none',
          body,
          beard: body === 'm' && Math.random() < 0.3 ? 'stubble' : 'none',
        });
      }
    }
    // Le joueur lui-même (on voit ses jambes en regardant vers le bas)
    this.me = seat(-1.38, myRow, { ...skin });
    // Vue subjective : on ne garde que les jambes (le reste masquerait la caméra)
    this.me.head.visible = false;
    this.me.torso.visible = false;
    this.me.topSlot.visible = false;
    for (const A of this.me.arms) A.root.visible = false;
    for (const o of this.me.body.children) if (o.isMesh && o.position.y > 1.0) o.visible = false; // cou
    // Hôtesse / steward avec son chariot
    this.crew = new Character({ tone: '#5c3a21', hair: 'braids', hairColor: '#120c08', top: 'suit', topColor: '#0c4a6e', pants: '#0c4a6e', hat: 'none', body: 'f', beard: 'none' });
    this.crew.group.position.set(0.1, 0, -L / 2 + 1);
    this.scene.add(this.crew.group);
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.75), std('#cbd5e1', 0.35, 0.6));
    cart.position.set(0, 0.52, 0.65);
    this.crew.group.add(cart);
    this.crewState = { phase: 'wait', z: -L / 2 + 1 };
  }

  /** Tourne la tête (glisser à la souris ou au doigt). */
  look(dx, dy) {
    this.yaw = THREE.MathUtils.clamp(this.yaw - dx * 0.005, -1.75, 1.75);
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.9, 0.6);
    this.applyLook();
  }

  /** Revient face au hublot. */
  window() {
    this.yaw = 0;
    this.pitch = -0.12;
    this.applyLook();
  }

  applyLook() {
    // yaw 0 : regard vers -x (le hublot) ; on se penche un peu vers la fenêtre quand on la regarde
    const lean = Math.max(0, Math.cos(this.yaw)) ** 2 * 0.27;
    this.camera.position.x = -1.25 - lean;
    const dir = new THREE.Vector3(-Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.sin(this.yaw) * Math.cos(this.pitch));
    this.camera.lookAt(this.camera.position.clone().add(dir));
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /**
   * @param {number} dt
   * @param {number} p avancement du vol (0..1)
   * @param {number} remaining secondes restantes
   */
  update(dt, p, remaining) {
    this.time += dt;
    const speed = 240; // m/s de défilement apparent
    const descent = THREE.MathUtils.smoothstep(p, 0.86, 1);
    // Nuages et sol défilent vers l'arrière
    for (const c of this.clouds) {
      c.position.z += speed * dt * (0.8 + (c.position.y > 0 ? 0.3 : 0));
      if (c.position.z > 9000) c.position.z -= 18000;
    }
    this.groundTex.offset.y -= (speed * dt) / 1500;
    this.ground.position.y = -1600 + descent * 1250; // en descente, le sol se rapproche
    // Le relief remarquable passe devant le hublot vers 55 % du vol
    this.sight.position.z = -16000 + THREE.MathUtils.clamp((p - 0.25) / 0.6, 0, 1) * 32000;
    this.sight.position.y = this.ground.position.y;
    if (!this.sightShown && this.sight.position.z > -7000) {
      this.sightShown = true;
      this.events.push(`🏔️ Regarde par le hublot : ${this.sightInfo.name} — ${this.sightInfo.info} !`);
    }
    // Légère turbulence
    const bump = Math.sin(this.time * 1.7) * 0.004 + Math.sin(this.time * 4.3) * 0.002;
    this.camera.position.y = 1.17 + bump;
    this.wing.rotation.z = Math.sin(this.time * 1.3) * 0.01;
    this.wing.rotation.x = descent * 0.04;

    // Service du repas : l'hôtesse avance dans l'allée, s'arrête au rang du joueur, sert, repart
    const cs = this.crewState;
    if (cs.phase === 'wait' && p > 0.18) cs.phase = 'come';
    if (cs.phase === 'come') {
      cs.z += dt * 0.7;
      if (cs.z >= this.myRow + 0.05) {
        cs.phase = 'serve';
        cs.t = 0;
      }
    } else if (cs.phase === 'serve') {
      cs.t += dt;
      this.crew.arms[0].root.rotation.x = -1.1 * Math.min(1, cs.t);
      if (cs.t > 1.2 && !this.served) {
        this.served = true;
        this.tray.visible = true;
        this.meal.visible = true;
        const list = MEALS[this.to.region] ?? MEALS.AF;
        this.events.push(`🍽️ L'hôtesse te sert : ${list[Math.floor(Math.random() * list.length)]}. Bon appétit !`);
      }
      if (cs.t > 3) {
        this.crew.arms[0].root.rotation.x = 0;
        cs.phase = 'leave';
      }
    } else if (cs.phase === 'leave') {
      cs.z += dt * 0.7;
    }
    if (descent > 0.2) {
      this.tray.visible = false; // tablettes relevées pour l'atterrissage
    }
    this.crew.group.position.z = cs.z;
    this.crew.animate(dt, cs.phase === 'come' || cs.phase === 'leave' ? 0.7 : 0);
    this.crew.group.rotation.y = 0; // regarde vers l'arrière de l'avion (elle avance vers +z)
    for (const c of this.people) c.animate(dt, 0);

    // Écran du siège : carte du vol
    this.screenTimer = (this.screenTimer ?? 0) - dt;
    if (this.screenTimer <= 0) {
      this.screenTimer = 0.5;
      this.drawScreen(p, remaining, descent);
    }
  }

  drawScreen(p, remaining, descent) {
    const { canvas: c, tex } = this.screen;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, '#0c4a6e');
    g.addColorStop(1, '#082f49');
    x.fillStyle = g;
    x.fillRect(0, 0, 320, 200);
    x.fillStyle = '#e0f2fe';
    x.font = 'bold 18px system-ui, sans-serif';
    x.fillText(`${this.from.name} → ${this.to.name}`, 14, 28, 292);
    // Trajectoire
    x.strokeStyle = 'rgba(255,255,255,0.4)';
    x.setLineDash([6, 6]);
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(30, 120);
    x.quadraticCurveTo(160, 50, 290, 120);
    x.stroke();
    x.setLineDash([]);
    const t = p;
    const px = (1 - t) * (1 - t) * 30 + 2 * (1 - t) * t * 160 + t * t * 290;
    const py = (1 - t) * (1 - t) * 120 + 2 * (1 - t) * t * 50 + t * t * 120;
    x.fillStyle = '#fbbf24';
    x.font = '26px system-ui, sans-serif';
    x.fillText('✈', px - 12, py + 9);
    x.fillStyle = '#bae6fd';
    x.font = '14px system-ui, sans-serif';
    const alt = Math.round(10668 * (1 - descent * 0.85));
    x.fillText(`Altitude ${alt.toLocaleString('fr-FR')} m   ·   ${Math.round(870 - descent * 450)} km/h`, 14, 160);
    x.fillText(descent > 0 ? 'Descente — attachez vos ceintures' : `Arrivée dans ${Math.max(0, Math.ceil(remaining))} s`, 14, 184);
    tex.needsUpdate = true;
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o.isMesh || o.isSprite) {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          m?.map?.dispose();
          m?.dispose();
        }
      }
    });
    this.groundTex.dispose();
  }
}

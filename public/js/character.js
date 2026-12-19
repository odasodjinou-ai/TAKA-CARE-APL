// Personnage humanoïde procédural aux proportions réalistes (≈ 1,75 m), entièrement
// personnalisable : torse modelé (poitrine, taille, hanches), bras et jambes articulés
// (épaules, coudes, poignets, hanches, genoux), mains, visage (yeux, sourcils, nez,
// bouche, oreilles), vêtements par zones, et une marche naturelle.
import * as THREE from 'three';

const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

// Dimensions (mètres)
const D = {
  hipY: 0.92, // articulation des hanches
  hipX: 0.09,
  thigh: 0.44,
  shin: 0.43,
  shoulderY: 1.385,
  shoulderX: 0.178,
  upperArm: 0.29,
  forearm: 0.26,
  headY: 1.62,
};

/** Segment de membre effilé (cylindre + rotules arrondies), pendu vers le bas depuis son origine. */
function taperGeo(rTop, rBottom, len) {
  const pts = [];
  const seg = 10;
  // Profil de révolution : demi-sphère en haut, cône effilé, demi-sphère en bas
  for (let i = 0; i <= seg; i++) {
    const a = (Math.PI / 2) * (i / seg);
    pts.push(new THREE.Vector2(Math.sin(a) * rTop, Math.cos(a) * rTop));
  }
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI / 2 + (Math.PI / 2) * (i / seg);
    pts.push(new THREE.Vector2(Math.sin(a) * rBottom, -len + Math.cos(a) * rBottom));
  }
  return new THREE.LatheGeometry(pts, 16);
}

// Torse : profil de révolution (bassin → taille → poitrine → épaules), aplati d'avant en arrière
const TORSO_F = [
  [0.0, 0.0],
  [0.16, 0.02], // bassin plus large
  [0.172, 0.1],
  [0.13, 0.22], // taille marquée
  [0.142, 0.31],
  [0.165, 0.38], // poitrine
  [0.158, 0.44],
  [0.14, 0.5], // épaules plus étroites
  [0.068, 0.545],
  [0.0, 0.55],
];
function torsoGeo(female = false) {
  if (female) {
    const g = new THREE.LatheGeometry(TORSO_F.map(([r, y]) => new THREE.Vector2(r, y)), 24);
    g.scale(1, 1, 0.64);
    // Poitrine : on avance légèrement les sommets de l'avant entre 0,33 et 0,45 m
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const z = p.getZ(i);
      if (z > 0 && y > 0.3 && y < 0.47) p.setZ(i, z * (1 + 0.28 * Math.sin(((y - 0.3) / 0.17) * Math.PI)));
    }
    g.computeVertexNormals();
    return g;
  }
  const prof = [
    [0.0, 0.0],
    [0.15, 0.02], // bassin
    [0.165, 0.09],
    [0.145, 0.2], // taille
    [0.16, 0.3],
    [0.185, 0.4], // poitrine
    [0.19, 0.46],
    [0.16, 0.52], // épaules
    [0.075, 0.56], // base du cou
    [0.0, 0.565],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, 24);
  g.scale(1, 1, 0.62);
  return g;
}

function handGeo() {
  // Paume + doigts réunis (moufle) + pouce
  const palm = new THREE.SphereGeometry(1, 12, 10).scale(0.042, 0.06, 0.022).translate(0, -0.055, 0);
  const fingers = new THREE.CapsuleGeometry(0.02, 0.05, 4, 8).scale(1.9, 1, 0.9).translate(0, -0.125, 0.002);
  const thumb = new THREE.CapsuleGeometry(0.011, 0.035, 4, 6).rotateZ(0.5).translate(0.038, -0.07, 0.012);
  return [palm, fingers, thumb];
}

// Géométries partagées par tous les personnages
const G = {
  torso: torsoGeo(),
  torsoF: torsoGeo(true),
  thigh: taperGeo(0.072, 0.05, D.thigh),
  shin: taperGeo(0.05, 0.036, D.shin),
  upperArm: taperGeo(0.047, 0.037, D.upperArm),
  forearm: taperGeo(0.036, 0.028, D.forearm),
  hand: handGeo(),
  neck: new THREE.CylinderGeometry(0.045, 0.055, 0.12, 12),
  head: new THREE.SphereGeometry(0.1, 24, 18),
  jaw: new THREE.SphereGeometry(0.085, 18, 12),
  ear: new THREE.SphereGeometry(0.022, 10, 8).scale(0.5, 1.2, 1),
  sclera: new THREE.SphereGeometry(0.016, 12, 10),
  iris: new THREE.SphereGeometry(0.0095, 10, 8),
  brow: new THREE.BoxGeometry(0.032, 0.006, 0.008),
  nose: new THREE.ConeGeometry(0.014, 0.04, 8).rotateX(-Math.PI / 2 + 0.35),
  lips: new THREE.CapsuleGeometry(0.006, 0.026, 3, 8).rotateZ(Math.PI / 2),
  shoe: new THREE.BoxGeometry(0.095, 0.075, 0.25),
  sole: new THREE.BoxGeometry(0.1, 0.02, 0.26),
  hairCap: new THREE.SphereGeometry(0.106, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
};

const SHARED_GEOS = new Set([...Object.values(G).flat()]);

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** Membre à deux segments : articulation haute (épaule/hanche) → articulation basse (coude/genou). */
function limb(upperGeo, lowerGeo, upperLen, upperMat, lowerMat) {
  const root = new THREE.Group();
  const upper = addMesh(root, upperGeo, upperMat);
  const joint = new THREE.Group();
  joint.position.y = -upperLen;
  root.add(joint);
  const lower = addMesh(joint, lowerGeo, lowerMat);
  return { root, upper, joint, lower };
}

export class Character {
  constructor(skin) {
    this.group = new THREE.Group();
    this.phase = 0;
    this.breath = Math.random() * 10;
    this.mats = {
      skin: std(skin.tone, 0.55),
      top: std(skin.topColor, 0.85),
      pants: std(skin.pants, 0.9),
      hair: std(skin.hairColor, 0.6),
      shoe: std('#1c1917', 0.45),
      sole: std('#e7e5e4', 0.8),
      white: std('#f8fafc', 0.6),
      eye: std('#2b1a0e', 0.2),
      lips: std('#7a3b2e', 0.6),
    };
    const m = this.mats;
    const body = new THREE.Group(); // tout ce qui bouge avec le bassin
    this.body = body;
    this.group.add(body);

    // --- Torse
    this.torso = addMesh(body, G.torso, m.top, 0, D.hipY - 0.04, 0);
    // Ceinture / haut du pantalon
    this.belt = addMesh(body, new THREE.CylinderGeometry(0.152, 0.158, 0.1, 22).scale(1, 1, 0.64), m.pants, 0, D.hipY + 0.01, 0);

    // --- Jambes
    this.legs = [-1, 1].map((sx) => {
      const L = limb(G.thigh, G.shin, D.thigh, m.pants, m.pants);
      L.root.position.set(sx * D.hipX, D.hipY, 0);
      const foot = new THREE.Group();
      foot.position.y = -D.shin;
      L.joint.add(foot);
      addMesh(foot, G.shoe, m.shoe, 0, -0.012, 0.06);
      addMesh(foot, G.sole, m.sole, 0, -0.048, 0.06);
      L.foot = foot;
      body.add(L.root);
      return L;
    });

    // --- Bras
    this.arms = [-1, 1].map((sx) => {
      const A = limb(G.upperArm, G.forearm, D.upperArm, m.top, m.skin);
      A.root.position.set(sx * D.shoulderX, D.shoulderY, 0);
      A.root.rotation.z = sx * 0.09; // bras légèrement écartés du corps
      const hand = new THREE.Group();
      hand.position.y = -D.forearm;
      A.joint.add(hand);
      for (const g of G.hand) addMesh(hand, g, m.skin);
      hand.rotation.y = sx * 0.3;
      A.hand = hand;
      body.add(A.root);
      return A;
    });

    // --- Cou et tête
    addMesh(body, G.neck, m.skin, 0, D.shoulderY + 0.07, 0);
    const head = new THREE.Group();
    head.position.y = D.headY;
    this.head = head;
    body.add(head);
    const skull = addMesh(head, G.head, m.skin);
    skull.scale.set(0.92, 1.12, 1);
    // Menton (à l'intérieur du crâne, il n'en dépasse que vers le bas et l'avant)
    const chin = addMesh(head, G.jaw, m.skin, 0, -0.062, 0.03);
    chin.scale.set(0.55, 0.55, 0.62);
    for (const sx of [-1, 1]) {
      addMesh(head, G.ear, m.skin, sx * 0.092, 0.0, -0.005);
      addMesh(head, G.sclera, m.white, sx * 0.034, 0.018, 0.084);
      addMesh(head, G.iris, m.eye, sx * 0.034, 0.018, 0.096);
      const brow = addMesh(head, G.brow, m.hair, sx * 0.035, 0.044, 0.092);
      brow.rotation.z = sx * -0.12;
    }
    addMesh(head, G.nose, m.skin, 0, -0.005, 0.1);
    addMesh(head, G.lips, m.lips, 0, -0.055, 0.086);

    this.hairSlot = new THREE.Group();
    this.hatSlot = new THREE.Group();
    this.topSlot = new THREE.Group();
    this.beardSlot = new THREE.Group();
    head.add(this.hairSlot, this.hatSlot, this.beardSlot);
    body.add(this.topSlot);

    this.setSkin(skin);
    this.pose(0, 0, false, 0);
  }

  setSkin(skin) {
    const m = this.mats;
    m.skin.color.set(skin.tone);
    m.top.color.set(skin.topColor);
    m.pants.color.set(skin.pants);
    m.hair.color.set(skin.hairColor);
    this.skin = { ...skin };
    // Manches longues pour le sweat, la veste, le costume et le boubou ; courtes pour le t-shirt
    const longSleeves = ['hoodie', 'jacket', 'suit', 'boubou'].includes(skin.top);
    for (const a of this.arms) a.lower.material = longSleeves ? m.top : m.skin;
    // Silhouette : femme = épaules plus étroites, taille marquée, membres plus fins, un peu plus petite
    const female = skin.body === 'f';
    this.torso.geometry = female ? G.torsoF : G.torso;
    this.arms.forEach((a, i) => {
      a.root.position.x = (i ? 1 : -1) * (female ? 0.158 : D.shoulderX);
      a.root.position.y = female ? D.shoulderY - 0.02 : D.shoulderY;
      a.root.scale.set(female ? 0.86 : 1, 1, female ? 0.86 : 1);
    });
    this.legs.forEach((l, i) => {
      l.root.position.x = (i ? 1 : -1) * (female ? 0.095 : D.hipX);
      l.root.scale.set(female ? 0.92 : 1, 1, female ? 0.92 : 1);
    });
    this.group.scale.setScalar(female ? 0.95 : 1);
    this.rebuild(this.beardSlot, buildBeard(skin.beard ?? 'none', m));
    this.rebuild(this.hairSlot, buildHair(skin.hair, m));
    this.rebuild(this.hatSlot, buildHat(skin.hat));
    this.rebuild(this.topSlot, buildTop(skin.top, m));
  }

  rebuild(slot, children) {
    for (const c of [...slot.children]) {
      slot.remove(c);
      c.traverse((o) => {
        if (!o.isMesh) return;
        if (!SHARED_GEOS.has(o.geometry)) o.geometry.dispose();
        if (!Object.values(this.mats).includes(o.material)) o.material.dispose();
      });
    }
    for (const c of children) {
      c.traverse((o) => o.isMesh && (o.castShadow = true));
      slot.add(c);
    }
  }

  /** Applique une pose de marche : t = phase, amp = amplitude, run = 0..1 */
  pose(t, amp, airborne, run) {
    const s = Math.sin(t);
    const [L, R] = this.legs;
    const [AL, AR] = this.arms;
    if (airborne) {
      L.root.rotation.x = -0.55;
      L.joint.rotation.x = 0.9;
      R.root.rotation.x = 0.25;
      R.joint.rotation.x = 0.5;
    } else {
      // Cuisses en opposition ; le genou plie quand la jambe revient vers l'avant
      L.root.rotation.x = -s * amp;
      R.root.rotation.x = s * amp;
      L.joint.rotation.x = Math.max(0, Math.cos(t)) * amp * 1.4 + 0.03;
      R.joint.rotation.x = Math.max(0, -Math.cos(t)) * amp * 1.4 + 0.03;
    }
    // Pieds parallèles au sol
    L.foot.rotation.x = -(L.root.rotation.x + L.joint.rotation.x) * 0.6;
    R.foot.rotation.x = -(R.root.rotation.x + R.joint.rotation.x) * 0.6;
    // Bras opposés aux jambes, coudes un peu pliés (davantage en courant)
    AL.root.rotation.x = s * amp * 0.85;
    AR.root.rotation.x = -s * amp * 0.85;
    AL.joint.rotation.x = -(0.15 + run * 1.1 + Math.max(0, -s) * amp * 0.5);
    AR.joint.rotation.x = -(0.15 + run * 1.1 + Math.max(0, s) * amp * 0.5);
    // Torse : léger balancement et inclinaison vers l'avant en courant
    this.body.rotation.y = s * amp * 0.12;
    this.body.rotation.x = run * 0.12;
  }

  /** Pose assise (conduite d'une moto). */
  sit(on) {
    this.sitting = on;
    if (!on) return this.pose(0, 0, false, 0);
    for (const L of this.legs) {
      L.root.rotation.x = -1.4;
      L.joint.rotation.x = 1.5;
      L.foot.rotation.x = -0.1;
    }
    for (const A of this.arms) {
      A.root.rotation.x = -0.95;
      A.joint.rotation.x = -0.45;
    }
    this.body.position.y = 0;
    this.body.rotation.set(0, 0, 0);
  }

  /**
   * @param {number} dt secondes
   * @param {number} speed vitesse horizontale (m/s)
   * @param {boolean} airborne en l'air ?
   */
  animate(dt, speed, airborne = false) {
    if (this.sitting) return;
    const moving = speed > 0.3;
    const run = THREE.MathUtils.clamp((speed - 4.5) / 3.5, 0, 1);
    // Cadence : ~1,8 pas/s en marchant, ~2,8 en courant
    this.phase += dt * (moving ? 5.5 + speed * 0.75 : 0);
    const amp = airborne ? 0.6 : Math.min(0.85, speed * 0.13);
    this.pose(this.phase, moving ? amp : 0, airborne, run);
    // Rebond du bassin à chaque pas ; respiration au repos
    this.breath += dt;
    if (moving && !airborne) this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.035 * (1 + run) - 0.01;
    else {
      this.body.position.y = 0;
      const b = Math.sin(this.breath * 1.6);
      this.torso.scale.set(1 + b * 0.012, 1, 1 + b * 0.02);
      this.arms[0].root.rotation.z = -0.09 - b * 0.015;
      this.arms[1].root.rotation.z = 0.09 + b * 0.015;
    }
    this.head.rotation.x = -this.body.rotation.x * 0.6;
  }

  dispose() {
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      if (!SHARED_GEOS.has(o.geometry)) o.geometry.dispose();
      if (!Object.values(this.mats).includes(o.material)) o.material.dispose?.();
    });
    Object.values(this.mats).forEach((mat) => mat.dispose());
  }
}

// --- Coiffures (repère de la tête : rayon ≈ 0,1 m) ------------------------------------------
function buildHair(style, m) {
  const out = [];
  const cap = (sy = 1.12) => {
    const c = new THREE.Mesh(G.hairCap, m.hair);
    c.position.set(0, 0.01, -0.012);
    c.scale.set(0.96, sy, 1.02);
    c.rotation.x = -0.42; // ligne des cheveux au-dessus du front, plus basse à l'arrière
    return c;
  };
  switch (style) {
    case 'short':
      out.push(cap());
      break;
    case 'long': {
      out.push(cap());
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 4, 12), m.hair);
      back.position.set(0, -0.1, -0.065);
      back.scale.set(1.15, 1, 0.55);
      out.push(back);
      break;
    }
    case 'afro': {
      const a = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 3), m.hair);
      a.position.set(0, 0.065, -0.05); // en arrière du visage
      a.scale.set(1.02, 0.92, 0.85);
      out.push(a);
      break;
    }
    case 'braids': {
      out.push(cap(1.08));
      for (let i = 0; i < 9; i++) {
        const ang = Math.PI * (0.62 + (i / 8) * 0.76);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.3, 6), m.hair);
        b.position.set(Math.cos(ang) * 0.088, -0.11, Math.sin(ang) * 0.088 - 0.03);
        out.push(b);
      }
      break;
    }
    case 'mohawk': {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.07, 0.19), m.hair);
      h.position.set(0, 0.12, -0.03);
      out.push(h);
      break;
    }
    default:
      break; // rasé
  }
  return out;
}

// --- Barbes ----------------------------------------------------------------------------------------
function buildBeard(style, m) {
  if (style === 'none') return [];
  const out = [];
  const shell = (opacity) => {
    // Coque qui épouse le bas du visage (mâchoire et menton)
    const mat = opacity < 1 ? new THREE.MeshStandardMaterial({ color: m.hair.color, roughness: 0.9, transparent: true, opacity }) : m.hair;
    // phi 0,1π → 0,9π : moitié avant ; theta : du dessous des lèvres jusqu'au menton
    const g = new THREE.SphereGeometry(0.1, 24, 12, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.64, Math.PI * 0.34);
    const b = new THREE.Mesh(g, mat);
    b.scale.set(0.97, 1.14, 1.05);
    b.position.set(0, -0.004, 0.004);
    return b;
  };
  const mustache = () => {
    const mu = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.04, 3, 8).rotateZ(Math.PI / 2), m.hair);
    mu.position.set(0, -0.038, 0.09);
    return mu;
  };
  if (style === 'stubble') out.push(shell(0.55));
  if (style === 'full') out.push(shell(1), mustache());
  if (style === 'goatee') {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8).scale(1, 1.3, 0.7), m.hair);
    g.position.set(0, -0.085, 0.07);
    out.push(g, mustache());
  }
  return out;
}

// --- Chapeaux (construits pour une tête de rayon 0,15 puis réduits) ------------------------------
function buildHat(style) {
  const out = [];
  const g = new THREE.Group();
  g.scale.setScalar(0.69);
  g.position.y = 0.005;
  switch (style) {
    case 'cap': {
      const mat = std('#ef4444', 0.7);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      top.position.y = 0.04;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.16), mat);
      brim.position.set(0, 0.05, 0.19);
      g.add(top, brim);
      break;
    }
    case 'beanie': {
      const mat = std('#f97316', 0.95);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.172, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      top.position.y = 0.035;
      top.scale.y = 1.15;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.025, 8, 24), mat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.04;
      g.add(top, rim);
      break;
    }
    case 'cowboy': {
      const mat = std('#7c4a1e', 0.8);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 28), mat);
      brim.position.y = 0.09;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.18, 20), mat);
      crown.position.y = 0.18;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.035, 20), std('#1c1917'));
      band.position.y = 0.115;
      g.add(brim, crown, band);
      break;
    }
    case 'crown': {
      const gold = std('#facc15', 0.25, { metalness: 1 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 20, 1, true), gold);
      ring.position.y = 0.16;
      g.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), gold);
        spike.position.set(Math.cos(a) * 0.15, 0.24, Math.sin(a) * 0.15);
        g.add(spike);
      }
      break;
    }
    default:
      return out;
  }
  out.push(g);
  return out;
}

// --- Vêtements : détails par-dessus le torse --------------------------------------------------
function buildTop(style, m) {
  const out = [];
  const y0 = D.hipY - 0.04; // base du torse
  switch (style) {
    case 'tshirt': {
      // Encolure et ourlet des manches
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 18), m.top);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = y0 + 0.545;
      out.push(collar);
      break;
    }
    case 'hoodie': {
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 18, Math.PI * 1.25), m.top);
      hood.position.set(0, y0 + 0.57, -0.055);
      hood.rotation.set(Math.PI / 2 - 0.35, 0, Math.PI * 0.875);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.02), m.top);
      pocket.position.set(0, y0 + 0.2, 0.1);
      out.push(hood, pocket);
      for (const sx of [-1, 1]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5), std('#f8fafc'));
        cord.position.set(sx * 0.025, y0 + 0.45, 0.113);
        out.push(cord);
      }
      break;
    }
    case 'jacket':
    case 'suit': {
      // Chemise visible dans l'ouverture + revers
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.01), m.white);
      shirt.position.set(0, y0 + 0.4, 0.117);
      out.push(shirt);
      for (const sx of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.012), m.top);
        lapel.position.set(sx * 0.05, y0 + 0.43, 0.118);
        lapel.rotation.z = sx * 0.25;
        out.push(lapel);
      }
      if (style === 'suit') {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.22, 0.012), std('#991b1b', 0.6));
        tie.position.set(0, y0 + 0.4, 0.124);
        out.push(tie);
      }
      break;
    }
    case 'boubou': {
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.27, 0.95, 24, 1, true).scale(1, 1, 0.72), m.top);
      robe.position.y = y0 + 0.02;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 20), std('#eab308', 0.3, { metalness: 0.8 }));
      trim.position.set(0, y0 + 0.52, 0.06);
      trim.rotation.x = -0.6;
      const emb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.01), std('#eab308', 0.3, { metalness: 0.8 }));
      emb.position.set(0, y0 + 0.36, 0.118);
      out.push(robe, trim, emb);
      break;
    }
    default:
      break;
  }
  return out;
}

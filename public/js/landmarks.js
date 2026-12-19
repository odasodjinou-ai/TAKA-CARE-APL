// Rendu des monuments iconiques (reproductions stylisées, construites en primitives).
// Chaque monument est centré en (0,0), posé au sol, et « regarde » vers +z.
// Les géométries d'un même matériau sont fusionnées : un monument = quelques draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Character } from './character.js';

const std = (color, roughness = 0.8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** Accumule des géométries par matériau, puis les fusionne. */
class Kit {
  constructor() {
    this.parts = new Map();
    this.group = new THREE.Group();
  }

  add(mat, geo) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv1');
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }

  box(mat, w, h, d, x, y, z, ry = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z));
  }

  cyl(mat, rt, rb, h, x, y, z, seg = 16) {
    return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z));
  }

  /** Poutre entre deux points. */
  beam(mat, a, b, t) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.BoxGeometry(t, t, dir.length());
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    return this.add(mat, g.applyMatrix4(m));
  }

  build() {
    for (const [mat, geos] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    return this.group;
  }
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Statue géante à partir d'un personnage, coulée dans un seul matériau (bronze, pierre…). */
function statue(skin, mat, scale, posefn) {
  const c = new Character({ tone: '#000', hair: 'short', hairColor: '#000', top: 'tshirt', topColor: '#000', pants: '#000', hat: 'none', body: 'm', beard: 'none', ...skin });
  posefn?.(c);
  c.group.traverse((o) => {
    if (o.isMesh) {
      o.material = mat;
      o.castShadow = true;
    }
  });
  c.group.scale.setScalar(scale);
  return c.group;
}

// --- Monuments ---------------------------------------------------------------------------------
const B = {
  eiffel() {
    const k = new Kit();
    const iron = std('#6e5442', 0.65, 0.55);
    const legTop = 24;
    // Quatre piliers en treillis qui se rejoignent au 2e étage
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (const o of [-1.2, 1.2]) {
        k.beam(iron, V(sx * 11 + o * (sz === sx ? 1 : -1) * 0.5, 0, sz * 11 + o * 0.5), V(sx * 3.4, legTop, sz * 3.4), 0.55);
      }
      for (let y = 3; y < legTop; y += 3) {
        const t = y / legTop;
        const r = 11 + (3.4 - 11) * t;
        const r2 = 11 + (3.4 - 11) * Math.min(1, (y + 3) / legTop);
        k.beam(iron, V(sx * r, y, sz * r), V(sx * r2, y + 3, sz * r2 * 0.92), 0.22);
      }
    }
    // Arches entre les piliers
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.TorusGeometry(7.2, 0.4, 6, 24, Math.PI).translate(0, 0, 0).rotateY((i * Math.PI) / 2);
      k.add(iron, arch.translate(i === 1 ? 7.6 : i === 3 ? -7.6 : 0, 0.6, i === 0 ? 7.6 : i === 2 ? -7.6 : 0));
    }
    // Plateformes
    k.box(iron, 17, 1.1, 17, 0, 14, 0);
    k.box(std('#3f3028', 0.8), 17.4, 0.4, 17.4, 0, 14.7, 0);
    k.box(iron, 8.4, 0.9, 8.4, 0, legTop, 0);
    // Flèche : quatre arêtes et croisillons
    const top = 60;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam(iron, V(sx * 3.4, legTop, sz * 3.4), V(sx * 0.6, top, sz * 0.6), 0.4);
    for (let y = legTop + 3; y < top; y += 3.2) {
      const r = 3.4 + (0.6 - 3.4) * ((y - legTop) / (top - legTop));
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const [x1, z1] = [Math.cos(a) * r - Math.sin(a) * r, Math.sin(a) * r + Math.cos(a) * r];
        const [x2, z2] = [Math.cos(a + Math.PI / 2) * r - Math.sin(a + Math.PI / 2) * r, Math.sin(a + Math.PI / 2) * r + Math.cos(a + Math.PI / 2) * r];
        k.beam(iron, V(x1, y, z1), V(x2, y + 1.6, z2), 0.16);
      }
    }
    k.box(iron, 2, 1.6, 2, 0, top, 0);
    k.cyl(iron, 0.12, 0.25, 6, 0, top + 3.8, 0, 8);
    return k.build();
  },

  arc() {
    const k = new Kit();
    const stone = std('#ddd2bb', 0.85);
    const dark = std('#4b4033', 0.9);
    for (const sx of [-1, 1]) {
      k.box(stone, 5, 12, 10, sx * 5.5, 6, 0);
      k.box(stone, 5.4, 0.5, 10.4, sx * 5.5, 2, 0); // soubassement
      // Bas-reliefs (panneaux en saillie)
      for (const sz of [-1, 1]) k.box(stone, 3.2, 4, 0.4, sx * 5.5, 6, sz * 5.1);
    }
    // Voûte
    k.add(stone, new THREE.CylinderGeometry(3, 3, 10, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 12, 0));
    k.box(stone, 16, 3.2, 10, 0, 14.4, 0); // entablement
    k.box(stone, 16.6, 0.6, 10.6, 0, 16.2, 0); // corniche
    k.box(stone, 15.6, 1.6, 9.6, 0, 17.2, 0); // attique
    k.box(dark, 5.8, 11.6, 9.6, 0, 5.8, 0); // ombre sous la voûte
    return k.build();
  },

  amazone() {
    // Cotonou : guerrière Agojie en bronze sur un haut socle
    const k = new Kit();
    const bronze = std('#7a5a33', 0.42, 0.75);
    const stone = std('#cfc7b8', 0.85);
    k.cyl(stone, 5.5, 6, 1.2, 0, 0.6, 0, 32);
    k.cyl(stone, 3.6, 4.2, 9, 0, 5.7, 0, 32);
    k.cyl(stone, 4.1, 4.1, 0.6, 0, 10.5, 0, 32);
    const g = k.build();
    const s = statue({ body: 'f', hair: 'braids', top: 'boubou' }, bronze, 9.5, (c) => {
      c.arms[1].root.rotation.x = -2.6; // bras levé, coutelas au poing
      c.arms[1].joint.rotation.x = -0.3;
      c.arms[0].root.rotation.x = -0.5;
      c.arms[0].joint.rotation.x = -1.0;
      c.legs[0].root.rotation.x = -0.25;
      c.legs[1].root.rotation.x = 0.2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.09).translate(0, -0.3, 0.02), bronze);
      c.arms[1].hand.add(blade);
    });
    s.position.y = 10.8;
    g.add(s);
    return g;
  },

  nonretour() {
    // Ouidah : arche commémorative ocre ornée de silhouettes en bronze
    const k = new Kit();
    const ochre = std('#c49a6c', 0.9);
    const bronze = std('#5b4630', 0.5, 0.6);
    k.box(ochre, 18, 0.6, 8, 0, 0.3, 0);
    for (const sx of [-1, 1]) k.box(ochre, 6, 9, 6, sx * 6, 4.8, 0);
    k.box(ochre, 18, 2.4, 6.4, 0, 10.4, 0);
    k.box(ochre, 12, 1.4, 5.2, 0, 12.3, 0);
    k.box(ochre, 6, 1, 4, 0, 13.5, 0);
    // Silhouettes enchaînées en relief sur les deux faces
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = -8 + i * 0.9 + (i > 2 ? 10.3 : 0);
        k.box(bronze, 0.35, 1.5, 0.2, x, 6.2, sz * 3.1);
        k.add(bronze, new THREE.SphereGeometry(0.22, 8, 6).translate(x, 7.2, sz * 3.1));
      }
      k.box(bronze, 10, 0.2, 0.2, 0, 11, sz * 3.25); // frise
    }
    return k.build();
  },

  liberty() {
    const k = new Kit();
    const granite = std('#a8a091', 0.9);
    const copper = std('#5fa58f', 0.5, 0.35);
    k.cyl(granite, 6.5, 7, 2, 0, 1, 0, 11); // fort étoilé (stylisé)
    k.box(granite, 6.4, 9, 6.4, 0, 6.5, 0);
    k.box(granite, 7.2, 0.8, 7.2, 0, 11.3, 0);
    const g = k.build();
    const s = statue({ top: 'boubou', hair: 'long' }, copper, 11, (c) => {
      c.arms[1].root.rotation.x = -3.0; // torche levée
      c.arms[1].root.rotation.z = 0.15;
      c.arms[0].root.rotation.x = -0.9; // tablette
      c.arms[0].joint.rotation.x = -1.2;
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.2, 8).translate(0, -0.12, 0), copper);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 1.5, 1).translate(0, -0.26, 0), std('#fbbf24', 0.3, 0.6, { emissive: '#f59e0b', emissiveIntensity: 0.6 }));
      c.arms[1].hand.add(torch, flame);
      const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.13).translate(0, -0.05, 0.04), copper);
      c.arms[0].hand.add(tablet);
      for (let i = 0; i < 7; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.09, 5).translate(0, 0.045, 0), copper);
        const a = -1.2 + (i / 6) * 2.4;
        spike.position.set(Math.sin(a) * 0.09, 0.08, Math.cos(a) * 0.09);
        spike.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
        c.head.add(spike);
      }
    });
    s.position.y = 11.7;
    g.add(s);
    return g;
  },

  pyramids() {
    const k = new Kit();
    const sand = std('#d9b77e', 0.95);
    const p = (r, h, x, z) => k.add(sand, new THREE.ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4).translate(x, h / 2, z));
    p(13.5, 19, -3, -3);
    p(7, 10, 10, 10);
    p(4, 6, 12, -11);
    return k.build();
  },

  clocktower() {
    const k = new Kit();
    const stone = std('#c9b48a', 0.85);
    const dark = std('#3f3a33', 0.8);
    const gold = std('#d4a537', 0.35, 0.9);
    k.box(stone, 7.6, 2, 7.6, 0, 1, 0);
    k.box(stone, 7, 28, 7, 0, 16, 0);
    // Panneaux verticaux (néo-gothique)
    for (let i = 0; i < 4; i++) {
      for (const o of [-2, 0, 2]) k.add(dark, new THREE.BoxGeometry(0.9, 20, 0.2).translate(o, 14, 3.55).rotateY((i * Math.PI) / 2));
    }
    k.box(stone, 8.2, 6, 8.2, 0, 32, 0); // horloge
    k.box(stone, 6.4, 4, 6.4, 0, 37, 0); // beffroi
    k.add(dark, new THREE.ConeGeometry(4.8, 9, 4).rotateY(Math.PI / 4).translate(0, 43.5, 0));
    k.cyl(gold, 0.08, 0.2, 2.4, 0, 49, 0, 6);
    const g = k.build();
    // Cadrans
    const face = clockTexture();
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4, emissive: '#fff7d6', emissiveIntensity: 0.15 }));
      const a = (i * Math.PI) / 2;
      f.position.set(Math.sin(a) * 4.12, 32, Math.cos(a) * 4.12);
      f.rotation.y = a;
      g.add(f);
    }
    return g;
  },

  colosseum() {
    const k = new Kit();
    const stone = std('#cdb48f', 0.95);
    const dark = std('#3b2f25', 0.95);
    const n = 44;
    const wallMat = new THREE.MeshStandardMaterial({ color: '#cdb48f', roughness: 0.95, side: THREE.DoubleSide });
    for (let tier = 0; tier < 3; tier++) {
      const h = 4.4;
      const y = tier * h;
      const wall = new THREE.CylinderGeometry(1, 1, h, n, 1, true, tier === 2 ? 0.9 : 0, tier === 2 ? Math.PI * 2 - 1.8 : Math.PI * 2);
      wall.scale(15, 1, 12.5);
      k.add(wallMat, wall.translate(0, y + h / 2, 0));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        if (tier === 2 && (a < 0.9 || a > Math.PI * 2 - 0.9)) continue;
        // Arcades (ouvertures sombres) entre des pilastres
        const x = Math.sin(a) * 15.05;
        const z = Math.cos(a) * 12.55;
        const ry = Math.atan2(Math.sin(a) * 12.5, Math.cos(a) * 15);
        k.box(dark, 1.1, 2.8, 0.1, x, y + 1.9, z, ry);
        k.box(stone, 0.3, h, 0.35, Math.sin(a + Math.PI / n) * 15.15, y + h / 2, Math.cos(a + Math.PI / n) * 12.65, ry);
      }
      k.add(stone, new THREE.TorusGeometry(1, 0.025, 4, n).rotateX(Math.PI / 2).scale(15.2, 8, 12.7).translate(0, y + h, 0));
    }
    // Arène et gradins intérieurs
    k.add(std('#d8c29a', 1), new THREE.CylinderGeometry(1, 1, 0.3, 40).scale(8, 1, 6).translate(0, 0.15, 0));
    k.add(stone, new THREE.CylinderGeometry(1, 0.62, 8, 40, 1, true).scale(14, 1, 11.5).translate(0, 4, 0));
    return k.build();
  },

  torii() {
    const k = new Kit();
    const red = std('#c2362b', 0.6);
    const black = std('#1c1917', 0.6);
    for (const sx of [-1, 1]) {
      k.cyl(red, 0.45, 0.55, 9.5, sx * 4.4, 4.75, 0, 16);
      k.cyl(black, 0.62, 0.62, 0.8, sx * 4.4, 0.4, 0, 16);
    }
    k.box(red, 11, 0.6, 0.6, 0, 7.6, 0); // nuki
    k.box(red, 0.7, 1.6, 0.4, 0, 8.6, 0);
    // Kasagi incurvé
    const shape = new THREE.Shape();
    shape.moveTo(-6.8, 0.5);
    shape.quadraticCurveTo(0, -0.2, 6.8, 0.5);
    shape.lineTo(6.6, 1.3);
    shape.quadraticCurveTo(0, 0.6, -6.6, 1.3);
    shape.closePath();
    k.add(red, new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false }).translate(0, 8.9, -0.6));
    k.add(black, new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false }).scale(1.02, 0.4, 1).translate(0, 9.9, -0.7));
    return k.build();
  },

  pagoda() {
    const k = new Kit();
    const red = std('#9f2a22', 0.7);
    const roof = std('#2f3b35', 0.6, 0.2);
    const gold = std('#d4a537', 0.35, 0.9);
    k.box(std('#b9ae9c', 0.9), 14, 1, 14, 0, 0.5, 0);
    let y = 1;
    for (let i = 0; i < 5; i++) {
      const w = 9 - i * 1.25;
      const h = 3.3 - i * 0.2;
      k.box(red, w, h, w, 0, y + h / 2, 0);
      y += h;
      // Toit débordant aux coins relevés
      const r = (w / 2 + 2.2) * Math.SQRT2;
      k.add(roof, new THREE.ConeGeometry(r, 1.8, 4, 1, true).rotateY(Math.PI / 4).translate(0, y + 0.5, 0));
      k.add(roof, new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.3, 4).rotateY(Math.PI / 4).translate(0, y + 0.1, 0));
      y += 1.2;
    }
    k.cyl(gold, 0.15, 0.35, 5, 0, y + 2.5, 0, 8);
    for (let i = 0; i < 5; i++) k.add(gold, new THREE.TorusGeometry(0.4 - i * 0.05, 0.08, 6, 12).rotateX(Math.PI / 2).translate(0, y + 1 + i * 0.7, 0));
    return k.build();
  },

  christ() {
    const k = new Kit();
    const rock = std('#5f6b4c', 1);
    const stone = std('#e7e2d6', 0.8);
    k.add(rock, new THREE.ConeGeometry(9, 9, 9).translate(0, 4.5, 0));
    k.box(stone, 3.6, 6, 3.6, 0, 11, 0);
    const g = k.build();
    const s = statue({ top: 'boubou', hair: 'long' }, stone, 9, (c) => {
      for (const a of c.arms) a.root.rotation.z = Math.sign(a.root.position.x) * Math.PI * 0.48; // bras ouverts
    });
    s.position.y = 14;
    g.add(s);
    return g;
  },

  renaissance() {
    const k = new Kit();
    const bronze = std('#5b4630', 0.45, 0.75);
    const rock = std('#7d6a55', 1);
    k.add(rock, new THREE.ConeGeometry(8, 7, 10).translate(0, 3.5, 0));
    k.box(std('#9ca3af', 0.8), 5, 3, 4, 0, 8, 0);
    const g = k.build();
    const man = statue({ top: 'tshirt' }, bronze, 10, (c) => {
      c.arms[0].root.rotation.x = -2.9; // il montre l'horizon
      c.arms[1].root.rotation.z = 0.5;
      c.legs[0].root.rotation.x = -0.3;
    });
    man.position.set(0.6, 9.5, 0);
    const woman = statue({ body: 'f', top: 'boubou', hair: 'long' }, bronze, 8.6, (c) => {
      c.arms[1].root.rotation.x = -0.6;
      c.arms[1].root.rotation.z = 0.4;
    });
    woman.position.set(-2.2, 9.5, 0.4);
    woman.rotation.y = 0.4;
    g.add(man, woman);
    return g;
  },

  basilica() {
    const k = new Kit();
    const cream = std('#efe9dc', 0.7);
    const dome = std('#7f9bb0', 0.35, 0.5);
    const gold = std('#d4a537', 0.35, 0.9);
    k.cyl(cream, 15, 15.5, 1.2, 0, 0.6, 0, 48);
    // Colonnade circulaire
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      k.cyl(cream, 0.42, 0.48, 10, Math.sin(a) * 13.5, 6.2, Math.cos(a) * 13.5, 10);
    }
    k.add(cream, new THREE.TorusGeometry(13.5, 0.6, 6, 48).rotateX(Math.PI / 2).translate(0, 11.3, 0));
    k.cyl(cream, 10, 10, 11, 0, 6.7, 0, 40);
    k.cyl(cream, 9.4, 9.8, 4, 0, 14.2, 0, 40);
    k.add(dome, new THREE.SphereGeometry(9.4, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1).translate(0, 16.2, 0));
    k.cyl(cream, 1.6, 1.8, 4, 0, 29.5, 0, 16);
    k.add(gold, new THREE.SphereGeometry(1.2, 16, 10).translate(0, 32.2, 0));
    k.box(gold, 0.3, 3, 0.3, 0, 34.6, 0);
    k.box(gold, 1.6, 0.3, 0.3, 0, 35.2, 0);
    return k.build();
  },

  minaret() {
    const k = new Kit();
    const sand = std('#c98b5a', 0.9);
    const deco = std('#7c4a2a', 0.9);
    const gold = std('#e0b43c', 0.3, 0.9);
    k.box(sand, 8, 28, 8, 0, 14, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      for (const y of [8, 15, 22]) k.add(deco, new THREE.BoxGeometry(1.6, 3.2, 0.2).translate(0, y, 4.02).rotateY(a));
      k.add(std('#2f7d6d', 0.6), new THREE.BoxGeometry(7, 1, 0.15).translate(0, 25.5, 4.03).rotateY(a)); // frise de faïence
    }
    k.box(sand, 8.6, 0.8, 8.6, 0, 28.3, 0);
    for (let i = -3; i <= 3; i += 1.5) for (const s of [-1, 1]) k.box(sand, 0.7, 1, 0.7, i, 29.2, s * 3.95).box(sand, 0.7, 1, 0.7, s * 3.95, 29.2, i);
    k.box(sand, 3.8, 6, 3.8, 0, 31.5, 0);
    k.add(deco, new THREE.ConeGeometry(2.6, 2.4, 4).rotateY(Math.PI / 4).translate(0, 35.7, 0));
    for (let i = 0; i < 3; i++) k.add(gold, new THREE.SphereGeometry(0.55 - i * 0.12, 12, 8).translate(0, 37.4 + i * 1.05, 0));
    return k.build();
  },

  tajmahal() {
    const k = new Kit();
    const marble = std('#f5f2ea', 0.35);
    const gold = std('#d4a537', 0.35, 0.9);
    const shade = std('#d8d1c2', 0.5);
    k.box(marble, 32, 1.6, 32, 0, 0.8, 0);
    k.box(marble, 18, 13, 18, 0, 8.1, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      k.add(shade, new THREE.BoxGeometry(6, 9, 0.3).translate(0, 7, 9.05).rotateY(a)); // iwan
      k.add(shade, new THREE.CylinderGeometry(3, 3, 0.3, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 11.5, 9.05).rotateY(a));
      const cx = Math.sin(a + Math.PI / 4) * 9.5;
      const cz = Math.cos(a + Math.PI / 4) * 9.5;
      k.cyl(marble, 2, 2, 2.4, cx * 0.75, 15.8, cz * 0.75, 12);
      k.add(marble, new THREE.SphereGeometry(2, 14, 10).scale(1, 1.2, 1).translate(cx * 0.75, 17.6, cz * 0.75));
      // Minarets
      const mx = Math.sin(a + Math.PI / 4) * 20;
      const mz = Math.cos(a + Math.PI / 4) * 20;
      const [fx, fz] = [Math.sign(mx) * 14.5, Math.sign(mz) * 14.5];
      k.cyl(marble, 0.7, 0.9, 20, fx, 11.6, fz, 12);
      for (const y of [8, 14, 20]) k.cyl(marble, 1.2, 1.2, 0.4, fx, y, fz, 12);
      k.add(marble, new THREE.SphereGeometry(1.1, 12, 8).translate(fx, 22.4, fz));
    }
    k.cyl(marble, 6, 6, 3.5, 0, 16.3, 0, 32);
    k.add(marble, new THREE.SphereGeometry(7, 32, 20).scale(1, 1.25, 1).translate(0, 21.5, 0));
    k.cyl(gold, 0.1, 0.3, 3, 0, 31.5, 0, 8);
    return k.build();
  },

  obelisk() {
    const k = new Kit();
    const stone = std('#e7e0cf', 0.7);
    k.box(stone, 8, 1, 8, 0, 0.5, 0);
    k.box(stone, 6, 1, 6, 0, 1.5, 0);
    k.add(stone, new THREE.CylinderGeometry(1.1 * Math.SQRT2, 1.8 * Math.SQRT2, 28, 4, 1).rotateY(Math.PI / 4).translate(0, 16, 0));
    k.add(std('#d4a537', 0.35, 0.9), new THREE.ConeGeometry(1.1 * Math.SQRT2, 2.6, 4).rotateY(Math.PI / 4).translate(0, 31.3, 0));
    return k.build();
  },

  cathedral() {
    const k = new Kit();
    const stone = std('#b7aea0', 0.9);
    const roof = std('#4b5563', 0.6, 0.3);
    const glass = std('#1e3a8a', 0.2, 0.3, { emissive: '#7c3aed', emissiveIntensity: 0.25 });
    k.box(stone, 13, 16, 24, 0, 8, -3);
    // Toit à deux pans
    const tri = new THREE.Shape([new THREE.Vector2(-7, 0), new THREE.Vector2(7, 0), new THREE.Vector2(0, 7)]);
    k.add(roof, new THREE.ExtrudeGeometry(tri, { depth: 24, bevelEnabled: false }).translate(0, 16, -15));
    // Contreforts et vitraux
    for (const sx of [-1, 1]) {
      for (let z = -13; z <= 7; z += 5) {
        k.box(stone, 1.2, 12, 1.2, sx * 7, 6, z);
        k.box(glass, 0.2, 7, 2.2, sx * 6.55, 8.5, z + 2.5);
      }
    }
    // Façade : deux tours et rosace
    for (const sx of [-1, 1]) {
      k.box(stone, 5.5, 26, 5.5, sx * 5, 13, 9);
      k.add(roof, new THREE.ConeGeometry(3.6, 9, 4).rotateY(Math.PI / 4).translate(sx * 5, 30.5, 9));
      k.box(std('#2b2622', 0.9), 1.4, 4, 0.2, sx * 5, 20, 11.8);
    }
    k.box(stone, 5, 18, 2, 0, 9, 10);
    k.add(glass, new THREE.CircleGeometry(1.9, 24).translate(0, 13, 11.05));
    k.box(std('#3f2d20', 0.8), 2.6, 5, 0.3, 0, 2.5, 11.05); // portail
    return k.build();
  },

  mosque() {
    const k = new Kit();
    const white = std('#f4efe3', 0.7);
    const dome = std('#1f7a5c', 0.4, 0.3);
    const gold = std('#e0b43c', 0.3, 0.9);
    k.box(white, 22, 9, 22, 0, 4.5, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      for (const o of [-6, 0, 6]) k.add(std('#7c5c3b', 0.9), new THREE.BoxGeometry(2, 4.5, 0.2).translate(o, 4.5, 11.05).rotateY(a));
    }
    k.cyl(white, 7.5, 7.5, 3, 0, 10.5, 0, 32);
    k.add(dome, new THREE.SphereGeometry(7.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1).translate(0, 12, 0));
    k.cyl(gold, 0.1, 0.2, 2.2, 0, 22.2, 0, 8);
    k.add(gold, new THREE.TorusGeometry(0.6, 0.12, 6, 16, Math.PI * 1.4).rotateZ(-Math.PI * 0.2).translate(0, 24, 0));
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const x = sx * 12.5;
      const z = sz * 12.5;
      k.cyl(white, 0.9, 1.1, 24, x, 12, z, 12);
      for (const y of [14, 20]) k.cyl(white, 1.6, 1.6, 0.6, x, y, z, 12);
      k.add(dome, new THREE.ConeGeometry(1.2, 3.2, 12).translate(x, 25.6, z));
    }
    return k.build();
  },

  independence(country) {
    // Porte monumentale de la place de l'Indépendance, étoile et flamme du souvenir, drapeaux
    const k = new Kit();
    const stone = std('#e5e1d8', 0.8);
    const dark = std('#1c1917', 0.6);
    for (const sx of [-1, 1]) k.box(stone, 4, 13, 8, sx * 8, 6.5, 0);
    k.box(stone, 22, 3.6, 8.4, 0, 14.6, 0);
    for (const sx of [-1, 0, 1]) k.box(dark, 1.2, 1.4, 0.2, sx * 5, 14.6, 4.25);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.9 : 2.2;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    k.add(dark, new THREE.ExtrudeGeometry(star, { depth: 0.6, bevelEnabled: false }).translate(0, 19, -0.3));
    // Flamme
    k.cyl(stone, 1.4, 1.8, 1.4, 0, 0.7, 7, 16);
    k.add(std('#fb923c', 0.4, 0, { emissive: '#f97316', emissiveIntensity: 1.2 }), new THREE.ConeGeometry(0.7, 1.8, 10).translate(0, 2.3, 7));
    // Mâts
    for (const sx of [-1, 1]) k.cyl(std('#d1d5db', 0.3, 0.9), 0.1, 0.14, 14, sx * 12.5, 7, 3, 8);
    const g = k.build();
    const flagMat = new THREE.MeshStandardMaterial({ map: flagTexture(country), side: THREE.DoubleSide, roughness: 0.8 });
    for (const sx of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4, 8, 1), flagMat);
      f.position.set(sx * 12.5 + 1.8, 12.6, 3);
      f.userData.flag = true;
      g.add(f);
    }
    return g;
  },

  market() {
    // Grand marché : halle couverte et étals colorés sous parasols
    const k = new Kit();
    const metal = std('#9ca3af', 0.5, 0.6);
    const roof = std('#b45309', 0.8, 0.2);
    for (const sx of [-1, 1]) for (const z of [-9, -3, 3, 9]) k.cyl(metal, 0.18, 0.18, 6, sx * 7, 3, z, 8);
    const half = new THREE.BoxGeometry(8.4, 0.25, 22).rotateZ(0.32);
    k.add(roof, half.clone().translate(-3.9, 7.1, 0));
    k.add(roof, half.clone().rotateZ(-0.64).translate(3.9, 7.1, 0));
    const r = mulberry(7);
    const awnings = ['#dc2626', '#f59e0b', '#16a34a', '#2563eb', '#db2777', '#f8fafc'].map((c) => std(c, 0.85));
    const produce = ['#f97316', '#facc15', '#16a34a', '#dc2626', '#84cc16', '#7c2d12'].map((c) => std(c, 0.7));
    const wood = std('#8b5a2b', 0.9);
    // Étals sous la halle
    for (const sx of [-1, 1]) {
      for (let z = -9; z <= 9; z += 3) {
        k.box(wood, 2.4, 0.9, 2.2, sx * 4, 0.45, z);
        for (let i = 0; i < 6; i++) k.add(produce[Math.floor(r() * produce.length)], new THREE.SphereGeometry(0.22, 8, 6).translate(sx * 4 + (r() - 0.5) * 1.8, 1.05, z + (r() - 0.5) * 1.6));
      }
    }
    // Étals à parasol autour de la halle
    for (const [x, z] of [[-13, -11], [-13, -4], [-13, 4], [-13, 11], [13, -11], [13, -4], [13, 4], [13, 11]]) {
      k.box(wood, 2.2, 0.9, 2, x, 0.45, z);
      k.cyl(metal, 0.05, 0.05, 2.6, x, 1.3, z, 6);
      k.add(awnings[Math.floor(r() * awnings.length)], new THREE.ConeGeometry(1.8, 0.8, 8, 1, true).translate(x, 2.9, z));
      for (let i = 0; i < 5; i++) k.add(produce[Math.floor(r() * produce.length)], new THREE.SphereGeometry(0.2, 8, 6).translate(x + (r() - 0.5) * 1.6, 1.0, z + (r() - 0.5) * 1.4));
    }
    return k.build();
  },

  opera() {
    const k = new Kit();
    const white = std('#f8f7f2', 0.35);
    const base = std('#b89a7a', 0.9);
    k.box(base, 30, 3, 20, 0, 1.5, 0);
    const shell = (s, x, z, ry) => k.add(white, new THREE.SphereGeometry(s, 24, 12, 0, Math.PI, 0, Math.PI / 2).scale(0.45, 1.25, 1).rotateY(ry).translate(x, 3, z));
    shell(11, -6, 2, Math.PI / 2);
    shell(8.5, -6, -6, Math.PI / 2);
    shell(9, 6, 3, Math.PI / 2);
    shell(6.5, 6, -5, Math.PI / 2);
    return k.build();
  },

  needle() {
    const k = new Kit();
    const concrete = std('#d6d3d1', 0.8);
    const glass = std('#1e293b', 0.15, 0.6);
    k.cyl(concrete, 1.4, 3.2, 56, 0, 28, 0, 16);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.beam(concrete, V(Math.sin(a) * 5, 0, Math.cos(a) * 5), V(Math.sin(a) * 1.4, 30, Math.cos(a) * 1.4), 1.2);
    }
    k.cyl(concrete, 5.2, 4.4, 3, 0, 50, 0, 32);
    k.cyl(glass, 5, 5, 2.2, 0, 52.6, 0, 32);
    k.cyl(concrete, 4.6, 5.2, 1.2, 0, 54.3, 0, 32);
    k.cyl(std('#ef4444', 0.6), 0.25, 0.6, 22, 0, 66, 0, 8);
    return k.build();
  },

  spire() {
    const k = new Kit();
    const glass = std('#9fb7c9', 0.12, 0.85);
    const steel = std('#d1d5db', 0.3, 0.9);
    let y = 0;
    for (let i = 0; i < 8; i++) {
      const h = 11 - i * 0.5;
      const r = 6.5 - i * 0.65;
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * Math.PI * 2;
        k.add(glass, new THREE.BoxGeometry(r * 0.9, h, r * 1.6).translate(0, y + h / 2, r * 0.55).rotateY(a));
      }
      k.cyl(steel, r * 0.75, r * 0.75, 0.4, 0, y + h, 0, 12);
      y += h;
    }
    k.cyl(steel, 0.2, 1.2, 26, 0, y + 13, 0, 10);
    return k.build();
  },

  gate() {
    const k = new Kit();
    const sand = std('#d8c7a3', 0.85);
    const bronze = std('#4d6b5a', 0.5, 0.6);
    k.box(sand, 26, 1, 8, 0, 0.5, 0);
    for (let i = 0; i < 6; i++) k.cyl(sand, 0.65, 0.75, 11, -10 + i * 4, 6.5, 0, 16);
    for (const sx of [-1, 1]) k.box(sand, 2, 11, 8, sx * 12.4, 6.5, 0);
    k.box(sand, 26.4, 2.4, 8.4, 0, 13.2, 0);
    k.box(sand, 10, 1.6, 5, 0, 15.2, 0);
    // Quadrige stylisé
    k.box(bronze, 4, 1.3, 2.2, 0, 16.6, 0);
    for (let i = 0; i < 4; i++) k.box(bronze, 0.5, 1.6, 1.8, -1.5 + i, 17.4, 1.8);
    k.add(bronze, new THREE.SphereGeometry(0.4, 8, 6).translate(0, 18.8, -0.4));
    return k.build();
  },

  windmill() {
    const k = new Kit();
    const brick = std('#7c2d12', 0.9);
    const cap = std('#1f2937', 0.7);
    k.cyl(brick, 3, 4.4, 14, 0, 7, 0, 8);
    k.box(std('#e5e7eb', 0.8), 9, 0.3, 9, 0, 5, 0); // galerie
    k.add(cap, new THREE.ConeGeometry(3.4, 3.6, 8).translate(0, 15.8, 0));
    const g = k.build();
    // Ailes (animées)
    const sails = new Kit();
    const wood = std('#e7e5e4', 0.9);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      sails.add(wood, new THREE.BoxGeometry(0.3, 9, 0.15).translate(0, 4.8, 0).rotateZ(a));
      sails.add(std('#a8a29e', 0.9), new THREE.BoxGeometry(1.8, 7, 0.05).translate(0.9, 5.4, 0).rotateZ(a));
    }
    const s = sails.build();
    s.position.set(0, 14, 3.6);
    s.userData.spin = 0.8;
    g.add(s);
    return g;
  },
};

/** Petit générateur déterministe (le rendu du marché reste stable). */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clockTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f8f4e6';
  x.beginPath();
  x.arc(128, 128, 124, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#1f2937';
  x.lineWidth = 8;
  x.stroke();
  x.fillStyle = '#1f2937';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    x.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 10, 8, 20);
  }
  x.lineCap = 'round';
  x.lineWidth = 10;
  x.beginPath();
  x.moveTo(128, 128);
  x.lineTo(128 + 50, 128 - 30);
  x.moveTo(128, 128);
  x.lineTo(128 - 10, 128 - 90);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function flagTexture(country) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f8fafc';
  x.fillRect(0, 0, 192, 128);
  x.font = '150px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(country?.flag ?? '🏳️', 96, 72);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plaqueTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#1f2937';
  x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#d4a537';
  x.lineWidth = 6;
  x.strokeRect(8, 8, 496, 112);
  x.fillStyle = '#f5d98b';
  x.font = 'bold 44px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 256, 66, 470);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Construit un monument sur sa place pavée.
 * @param {{id:string, name:string, x:number, z:number}} lm
 * @param {{flag:string}} country
 * @param {number} face rotation (rad) pour orienter la façade vers la route la plus proche
 */
export function buildLandmark(lm, country, face = 0) {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);
  // Place pavée, massifs fleuris et bancs
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2), std('#d6cdb8', 0.95));
  plaza.position.y = 0.04;
  plaza.receiveShadow = true;
  g.add(plaza);
  const k = new Kit();
  const hedge = std('#3f7d3a', 1);
  const flowers = std('#e11d48', 0.9);
  const bench = std('#7c4a2a', 0.9);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    k.box(std('#a8a29e', 0.9), 6.4, 0.5, 6.4, sx * 18, 0.25, sz * 18);
    k.box(hedge, 6, 0.8, 6, sx * 18, 0.6, sz * 18);
    k.add(flowers, new THREE.SphereGeometry(0.5, 8, 6).scale(4, 0.5, 4).translate(sx * 18, 1.05, sz * 18));
    k.box(bench, 3, 0.15, 0.8, sx * 13.5, 0.55, sz * 20.5);
    k.box(bench, 3, 0.7, 0.12, sx * 13.5, 0.85, sz * 20.9);
  }
  const deco = k.build();
  g.add(deco);
  // Le monument lui-même
  const mon = B[lm.id]?.(country) ?? B.obelisk();
  mon.rotation.y = face;
  g.add(mon);
  // Plaque au nom du monument, au bord de la place
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 0.3), [
    std('#374151'), std('#374151'), std('#374151'), std('#374151'),
    new THREE.MeshStandardMaterial({ map: plaqueTexture(lm.name), roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ map: plaqueTexture(lm.name), roughness: 0.5 }),
  ]);
  plaque.position.set(Math.sin(face) * 20.5, 1.3, Math.cos(face) * 20.5);
  plaque.rotation.y = face;
  const post = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 0.6), std('#6b7280'));
  post.position.set(Math.sin(face) * 20.5, 0.3, Math.cos(face) * 20.5);
  post.rotation.y = face;
  g.add(plaque, post);
  // Éléments animés (ailes de moulin, drapeaux)
  g.userData.animated = [];
  g.traverse((o) => (o.userData.spin || o.userData.flag) && g.userData.animated.push(o));
  return g;
}

/** Anime les éléments mobiles des monuments. */
export function animateLandmark(g, dt, time) {
  for (const o of g.userData.animated ?? []) {
    if (o.userData.spin) o.rotation.z += o.userData.spin * dt;
    if (o.userData.flag) {
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + 1.8;
        p.setZ(i, Math.sin(time * 4 + x * 1.6) * 0.12 * x);
      }
      p.needsUpdate = true;
    }
  }
}

// Construction et rendu du monde 3D d'un pays : terrain, ville, routes,
// aéroport, végétation selon le biome, cycle jour/nuit, circulation.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getLayout, makeHeightFn, ROAD_LINES, WORLD, PLACES, AIRPORT, mulberry32 } from '/shared/layout.js';
import { COUNTRY_BY_CODE } from '/shared/countries.js';
import { createCar, createPlane, spinWheels, disposeCar, setLights } from './vehicles.js';
import { VEHICLES } from '/shared/vehicles.js';
import { LOTS, HOUSE_TIERS, RESIDENTIAL, DEFAULT_HOUSE_COLORS } from '/shared/houses.js';
import { formatMoney } from '/shared/catalog.js';
import { INTERSECTIONS, STOP_OFFSET, lightState, HIGHWAY, RIVER, BRIDGE, TOLL, APARTMENTS } from '/shared/city.js';
import { interiorLayout, ORIGIN } from '/shared/interiors.js';
import { Character } from './character.js';
import { buildLandmark, animateLandmark } from './landmarks.js';
import { createOfficer, directTraffic, addPoliceLivery, flashPolice } from './police.js';

const DAY_SECONDS = 24 * 60; // une journée = 24 minutes réelles

const GROUND = {
  temperate: ['#4f7d32', '#6b8f3a'],
  mediterranean: ['#8d8f4e', '#a59a62'],
  desert: ['#d2ae7c', '#c19468'],
  savanna: ['#b1a05a', '#9c8a48'],
  tropical: ['#3d8a35', '#2f7a2d'],
  snow: ['#e8eef5', '#cfd9e3'],
};

// --- Textures procédurales (canvas) -------------------------------------------
function canvasTexture(size, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseFill(ctx, size, base, spread, rand = Math.random) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * spread;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

const TEX = {};
function textures() {
  if (TEX.asphalt) return TEX;
  TEX.asphalt = canvasTexture(256, (ctx, s) => {
    noiseFill(ctx, s, '#3a3d42', 26);
    ctx.fillStyle = '#e5e7eb';
    for (let y = 0; y < s; y += 64) ctx.fillRect(s / 2 - 3, y, 6, 34); // ligne centrale pointillée
    ctx.fillStyle = '#d4d4d8';
    ctx.fillRect(8, 0, 4, s);
    ctx.fillRect(s - 12, 0, 4, s);
  });
  TEX.sidewalk = canvasTexture(128, (ctx, s) => {
    noiseFill(ctx, s, '#a8a29e', 18);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= s; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, s);
      ctx.moveTo(0, i);
      ctx.lineTo(s, i);
      ctx.stroke();
    }
  });
  TEX.concrete = canvasTexture(256, (ctx, s) => {
    noiseFill(ctx, s, '#8b8f96', 20);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i <= s; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, s);
      ctx.moveTo(0, i);
      ctx.lineTo(s, i);
      ctx.stroke();
    }
  });
  TEX.runway = canvasTexture(256, (ctx, s) => {
    noiseFill(ctx, s, '#2f3236', 22);
    ctx.fillStyle = '#f1f5f9';
    for (let y = 0; y < s; y += 128) ctx.fillRect(s / 2 - 4, y, 8, 70);
    ctx.fillRect(6, 0, 6, s);
    ctx.fillRect(s - 12, 0, 6, s);
  });
  TEX.grain = canvasTexture(256, (ctx, s) => noiseFill(ctx, s, '#808080', 70), { srgb: false });
  return TEX;
}

/** Façade : murs + fenêtres (map) et fenêtres allumées la nuit (emissiveMap). */
function facadeTextures(seed, style) {
  const rand = mulberry32(seed);
  const s = 128;
  const draw = (lit) =>
    canvasTexture(s, (ctx) => {
      ctx.fillStyle = lit ? '#000' : '#ffffff';
      ctx.fillRect(0, 0, s, s);
      if (!lit) noiseFill(ctx, s, '#f4f4f4', 14, rand);
      const cols = 4;
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = 8 + c * 30;
          const y = 8 + r * 30;
          if (lit) {
            if (rand() < 0.68) {
              ctx.fillStyle = rand() < 0.8 ? '#ffd38a' : '#bfe3ff';
              ctx.fillRect(x, y, style === 'glass' ? 26 : 18, 20);
            }
          } else {
            ctx.fillStyle = '#3b4f66';
            ctx.fillRect(x, y, style === 'glass' ? 26 : 18, 20);
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.fillRect(x, y, 6, 20);
          }
        }
      }
    });
  return { map: draw(false), emissive: draw(true) };
}

function signTexture(text, color, size = 72) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// --- Végétation instanciée par biome ------------------------------------------
function vegetationGeometries(biome) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b3a1e', roughness: 0.95 });
  const leaf = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true });
  switch (biome) {
    case 'desert': {
      const parts = [new THREE.CylinderGeometry(0.35, 0.4, 4.2, 10).translate(0, 2.1, 0)];
      parts.push(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 8).translate(0.75, 2.6, 0));
      parts.push(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 8).rotateZ(Math.PI / 2).translate(0.45, 1.9, 0));
      parts.push(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 8).translate(-0.7, 2.9, 0));
      parts.push(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 8).rotateZ(Math.PI / 2).translate(-0.42, 2.4, 0));
      return { trunk: null, foliage: [mergeGeometries(parts), leaf('#4d7c3a')] };
    }
    case 'tropical':
    case 'mediterranean': {
      const trunk = new THREE.CylinderGeometry(0.18, 0.3, 8, 8).translate(0, 4, 0);
      const fronds = [];
      for (let i = 0; i < 8; i++) {
        const f = new THREE.ConeGeometry(0.5, 4.2, 4).scale(1, 1, 0.15).rotateZ(Math.PI / 2 + 0.35).translate(2.0, 7.7, 0).rotateY((i / 8) * Math.PI * 2);
        fronds.push(f);
      }
      return { trunk: [trunk, trunkMat], foliage: [mergeGeometries(fronds), leaf(biome === 'tropical' ? '#2f8f3a' : '#5c7f2e')] };
    }
    case 'savanna': {
      const trunk = new THREE.CylinderGeometry(0.2, 0.35, 4.5, 7).translate(0, 2.25, 0);
      const canopy = new THREE.CylinderGeometry(3.6, 2.6, 1.0, 9).translate(0, 4.9, 0);
      return { trunk: [trunk, trunkMat], foliage: [canopy, leaf('#6b7f2a')] };
    }
    case 'snow': {
      const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2, 7).translate(0, 1, 0);
      const cones = mergeGeometries([
        new THREE.ConeGeometry(2.4, 3.5, 8).translate(0, 3, 0),
        new THREE.ConeGeometry(1.9, 3, 8).translate(0, 4.8, 0),
        new THREE.ConeGeometry(1.3, 2.6, 8).translate(0, 6.4, 0),
      ]);
      return { trunk: [trunk, trunkMat], foliage: [cones, leaf('#1f4d33')] };
    }
    default: {
      const trunk = new THREE.CylinderGeometry(0.22, 0.32, 3.2, 7).translate(0, 1.6, 0);
      const crown = mergeGeometries([
        new THREE.IcosahedronGeometry(2.2, 1).translate(0, 4.4, 0),
        new THREE.IcosahedronGeometry(1.6, 1).translate(1.1, 3.8, 0.5),
        new THREE.IcosahedronGeometry(1.5, 1).translate(-1, 4, -0.6),
      ]);
      return { trunk: [trunk, trunkMat], foliage: [crown, leaf('#3f7d2c')] };
    }
  }
}

export class World {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.trafficGroup = new THREE.Group(); // véhicules : matériaux partagés, libérés à part
    scene.add(this.trafficGroup);
    this.pedGroup = new THREE.Group(); // passants (libérés à part)
    scene.add(this.pedGroup);
    this.pedestrians = [];
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envTimer = 0;
    this.nightMaterials = [];
    this.traffic = [];
    this.code = null;

    // Ciel physique
    this.sky = new Sky();
    this.sky.scale.setScalar(10000);
    Object.assign(this.sky.material.uniforms, {});
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6;
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.8;
    scene.add(this.sky);
    this.skyScene = new THREE.Scene();
    this.skyForEnv = new Sky();
    this.skyForEnv.scale.setScalar(10000);
    this.skyForEnv.material = this.sky.material;
    this.skyScene.add(this.skyForEnv);

    // Lumières
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#5c4a32', 0.9);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4e0', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -70;
    sc.right = sc.top = 70;
    sc.near = 1;
    sc.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);
    this.sunDir = new THREE.Vector3();

    scene.fog = new THREE.Fog('#bcd3e6', 250, 1300);

    // Étoiles (visibles la nuit)
    const starGeo = new THREE.BufferGeometry();
    const pts = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3().randomDirection();
      if (v.y < 0.05) v.y = -v.y + 0.05;
      pts.push(...v.multiplyScalar(4000).toArray());
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, fog: false }));
    scene.add(this.stars);

    // Éclairage des intérieurs (placé une fois pour éviter de recompiler les shaders)
    this.interiorLight = new THREE.PointLight('#ffe8c4', 0, 18, 1.6);
    this.interiorLight.position.set(ORIGIN.x - 3, 2.7, ORIGIN.z);
    this.interiorLight2 = new THREE.PointLight('#ffe8c4', 0, 18, 1.6);
    this.interiorLight2.position.set(ORIGIN.x + 3, 2.7, ORIGIN.z);
    scene.add(this.interiorLight, this.interiorLight2);

    // Vrais éclairages de rue : un petit groupe de lumières déplacé sur les lampadaires
    // les plus proches du joueur (nombre fixe → pas de recompilation des shaders).
    this.streetLights = [];
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight('#ffcf8a', 0, 34, 1.2);
      scene.add(l);
      this.streetLights.push(l);
    }
    this.lampBulbs = [];
    this.streetLightTimer = 0;

    // Marqueurs d'interaction & de mission
    this.markerGeo = new THREE.TorusGeometry(2.2, 0.12, 8, 40).rotateX(Math.PI / 2);
    this.missionMarker = this.makeBeacon('#facc15');
    this.missionMarker.visible = false;
    scene.add(this.missionMarker);
  }

  makeBeacon(color) {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 60, 24, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    beam.position.y = 30;
    const ring = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color }));
    ring.position.y = 0.15;
    g.add(beam, ring);
    g.userData.ring = ring;
    return g;
  }

  /** Construit le pays demandé (détruit le précédent). */
  build(code) {
    this.clear();
    this.code = code;
    const country = COUNTRY_BY_CODE.get(code);
    const layout = getLayout(code);
    this.layout = layout;
    this.biome = country.biome;
    this.heightAt = makeHeightFn(layout.seed, layout.biome);
    const tex = textures();
    const add = (o) => {
      this.root.add(o);
      return o;
    };

    // --- Terrain ---
    const size = 1800;
    const seg = 180;
    const tg = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = tg.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const [c1, c2] = GROUND[layout.biome].map((c) => new THREE.Color(c));
    const rock = new THREE.Color(layout.biome === 'desert' ? '#a0714a' : '#7c7468');
    const snowC = new THREE.Color('#f8fafc');
    const sand = new THREE.Color('#d9c38f');
    const rand = mulberry32(layout.seed ^ 0xabcdef);
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);
      col.copy(c1).lerp(c2, rand());
      if (h > 25) col.lerp(rock, Math.min(1, (h - 25) / 30));
      if (h > 70 || (layout.biome === 'snow' && h > 20)) col.lerp(snowC, Math.min(1, (h - (layout.biome === 'snow' ? 20 : 70)) / 20));
      if (h < 0.5 && h > -0.01 && Math.max(Math.abs(x), Math.abs(z)) > 440) col.lerp(sand, 0.5);
      if (h < -0.01) col.copy(sand);
      colors.set([col.r, col.g, col.b], i * 3);
    }
    tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tg.computeVertexNormals();
    const grain = tex.grain.clone();
    grain.needsUpdate = true;
    grain.repeat.set(140, 140);
    const terrain = add(new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain })));
    terrain.receiveShadow = true;

    // Eau
    const water = add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: '#1d6f9c', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88, clearcoat: 1 }),
      ),
    );
    water.position.y = -1.6;

    // --- Routes ---
    const span = WORLD.roadStep * (WORLD.roadCount - 1) + WORLD.roadWidth + WORLD.sidewalk * 2;
    const roadMat = new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 0.85 });
    const walkMat = new THREE.MeshStandardMaterial({ map: tex.sidewalk, roughness: 0.9 });
    const strip = (cx, cz, w, len, alongX, mat, y, repeatDiv) => {
      const g = new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2);
      if (alongX) g.rotateY(Math.PI / 2);
      const m = mat.clone();
      m.map = mat.map.clone();
      m.map.needsUpdate = true;
      m.map.repeat.set(1, len / repeatDiv);
      const mesh = add(new THREE.Mesh(g, m));
      mesh.position.set(cx, y, cz);
      mesh.receiveShadow = true;
      return mesh;
    };
    for (const l of ROAD_LINES) {
      strip(l, 0, WORLD.roadWidth + WORLD.sidewalk * 2, span, false, walkMat, 0.03, 4);
      strip(0, l, WORLD.roadWidth + WORLD.sidewalk * 2, span, true, walkMat, 0.035, 4);
    }
    for (const l of ROAD_LINES) {
      strip(l, 0, WORLD.roadWidth, span, false, roadMat, 0.06, 14);
      strip(0, l, WORLD.roadWidth, span, true, roadMat, 0.065, 14);
    }
    strip(220, 0, WORLD.roadWidth, 80, true, roadMat, 0.06, 14);
    // Avenue du quartier résidentiel
    const avLen = RESIDENTIAL.toX - RESIDENTIAL.fromX;
    const avX = (RESIDENTIAL.toX + RESIDENTIAL.fromX) / 2;
    strip(avX, 0, WORLD.roadWidth + WORLD.sidewalk * 2, avLen, true, walkMat, 0.03, 4);
    strip(avX, 0, WORLD.roadWidth, avLen, true, roadMat, 0.06, 14);
    this.buildHouses(add, layout.biome);

    // --- Aéroport ---
    const concMat = new THREE.MeshStandardMaterial({ map: tex.concrete.clone(), roughness: 0.9 });
    concMat.map.repeat.set(14, 48);
    concMat.map.needsUpdate = true;
    const apron = add(new THREE.Mesh(new THREE.PlaneGeometry(130, 520).rotateX(-Math.PI / 2), concMat));
    apron.position.set(318, 0.04, 0);
    apron.receiveShadow = true;
    const rw = AIRPORT.runway;
    const rwMat = new THREE.MeshStandardMaterial({ map: tex.runway.clone(), roughness: 0.85 });
    rwMat.map.repeat.set(1, rw.d / 40);
    rwMat.map.needsUpdate = true;
    const runway = add(new THREE.Mesh(new THREE.PlaneGeometry(rw.w, rw.d).rotateX(-Math.PI / 2), rwMat));
    runway.position.set(rw.x, 0.07, rw.z);
    runway.receiveShadow = true;

    this.cinePlane = add(createPlane(PLACES.airport.color));
    this.cinePlane.position.set(AIRPORT.plane.x, 0, AIRPORT.plane.z);
    this.cinePlane.rotation.y = Math.PI; // face à -z
    this.cinePlaneHome = this.cinePlane.position.clone();
    const parked = [
      [303, 60, -Math.PI / 2, '#e11d48'],
      [303, -55, -Math.PI / 2, '#16a34a'],
    ];
    for (const [x, z, ry, c] of parked) {
      const p = add(createPlane(c));
      p.position.set(x, 0, z);
      p.rotation.y = ry;
    }

    // --- Bâtiments ---
    const nightMats = [];
    for (const b of layout.buildings) {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      let mesh;
      if (b.kind === 'building') {
        const { map, emissive } = facadeTextures(b.seed, b.h > 26 ? 'glass' : 'plain');
        const floors = Math.max(1, Math.round(b.h / 3.4));
        const sideMat = (w) => {
          const m = new THREE.MeshStandardMaterial({ color: b.color, map: map.clone(), emissiveMap: emissive.clone(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.8 });
          m.map.repeat.set(Math.max(1, Math.round(w / 6)), floors / 4);
          m.emissiveMap.repeat.copy(m.map.repeat);
          m.map.needsUpdate = m.emissiveMap.needsUpdate = true;
          nightMats.push(m);
          return m;
        };
        const roof = new THREE.MeshStandardMaterial({ color: layout.biome === 'snow' ? '#f1f5f9' : '#57534e', roughness: 0.95 });
        const sx = sideMat(b.d);
        const sz = sideMat(b.w);
        mesh = new THREE.Mesh(geo, [sx, sx, roof, roof, sz, sz]);
        // Petits équipements de toit
        if (b.h > 12) {
          const ac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.6), new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.5, metalness: 0.6 }));
          ac.position.set(b.w * 0.2, b.h / 2 + 0.6, -b.d * 0.15);
          ac.castShadow = true;
          mesh.add(ac);
        }
      } else if (b.kind === 'terminal') {
        mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#2f6f9f', roughness: 0.08, metalness: 0.7, clearcoat: 1 }));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 8, 1, b.d + 6), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.5 }));
        roof.position.y = b.h / 2 + 0.5;
        roof.castShadow = true;
        mesh.add(roof);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 30, 16), new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 }));
        tower.position.set(8, 15 - b.h / 2, -b.d / 2 - 10);
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(4, 3.2, 4, 16), new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.05, metalness: 0.5 }));
        cab.position.y = 17;
        tower.add(cab);
        tower.castShadow = true;
        mesh.add(tower);
        this.addSign(mesh, PLACES.airport, b, -1);
      } else if (b.kind === 'hangar') {
        mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.5, metalness: 0.6 }));
      } else {
        // Bâtiments spéciaux (emplois, boutique, concession, résidence)
        const place = PLACES[b.place];
        if (place.id === 'apartments') {
          // Tour d'appartements : façade fenêtrée, balcons, enseigne
          const { map, emissive } = facadeTextures(424242, 'plain');
          const side = new THREE.MeshStandardMaterial({ color: '#e9d5ff', map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.8 });
          side.map.repeat.set(6, 5);
          side.emissiveMap.repeat.set(6, 5);
          nightMats.push(side);
          mesh = new THREE.Mesh(geo, [side, side, new THREE.MeshStandardMaterial({ color: '#57534e' }), side, side, side]);
          const balcMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
          for (let fl = 1; fl <= APARTMENTS.floors; fl++) {
            for (let i = -1; i <= 1; i++) {
              const bal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 6), balcMat);
              bal.position.set(-b.w / 2 - 0.7, fl * 5.2 - b.h / 2, i * 10);
              bal.castShadow = true;
              mesh.add(bal);
              const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 6), balcMat);
              rail.position.set(-b.w / 2 - 1.35, fl * 5.2 - b.h / 2 + 0.5, i * 10);
              mesh.add(rail);
            }
          }
          const hall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3, 4), new THREE.MeshPhysicalMaterial({ color: '#1e3a5f', roughness: 0.05, metalness: 0.4 }));
          hall.position.set(-b.w / 2 - 0.1, 1.5 - b.h / 2, 0);
          mesh.add(hall);
          this.addSign(mesh, place, b, -1);
          // Caméra de l'entrée de la résidence
          const cam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
          cam.position.set(-b.w / 2 - 0.2, 4 - b.h / 2, 5);
          mesh.add(cam);
          mesh.position.set(b.x, b.h / 2, b.z);
          mesh.castShadow = mesh.receiveShadow = true;
          add(mesh);
          continue;
        }
        const wall = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
        const glassMat = new THREE.MeshPhysicalMaterial({ color: '#1e3a5f', roughness: 0.05, metalness: 0.4, clearcoat: 1 });
        mesh = new THREE.Mesh(geo, wall);
        const front = Math.sign(place.door.x - b.x);
        const vitrine = new THREE.Mesh(new THREE.BoxGeometry(0.3, b.h * 0.55, b.d * 0.8), glassMat);
        vitrine.position.set((front * b.w) / 2, -b.h * 0.12, 0);
        const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.4, 1.2, b.d + 0.4), new THREE.MeshStandardMaterial({ color: place.color, roughness: 0.4 }));
        band.position.y = b.h / 2 - 0.6;
        mesh.add(vitrine, band);
        this.addSign(mesh, place, b, front);
      }
      mesh.position.set(b.x, b.h / 2, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      add(mesh);
    }
    this.nightMaterials = nightMats;

    // Marqueurs au sol devant chaque lieu interactif
    for (const p of Object.values(PLACES)) {
      const m = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color: p.color }));
      m.position.set(p.door.x, 0.12, p.door.z);
      add(m);
    }

    // Parcs : pelouse, fontaine, bancs
    const grassMat = new THREE.MeshStandardMaterial({ color: layout.biome === 'desert' ? '#a3a35a' : '#4d8a33', roughness: 1 });
    for (const p of layout.parks) {
      const g = add(new THREE.Mesh(new THREE.PlaneGeometry(p.size, p.size).rotateX(-Math.PI / 2), grassMat));
      g.position.set(p.x, 0.02, p.z);
      g.receiveShadow = true;
      const basin = add(new THREE.Mesh(new THREE.CylinderGeometry(4, 4.3, 0.8, 32), new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.7 })));
      basin.position.set(p.x, 0.4, p.z);
      basin.castShadow = true;
      const w = add(new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.1, 32), new THREE.MeshPhysicalMaterial({ color: '#38bdf8', roughness: 0.05, clearcoat: 1 })));
      w.position.set(p.x, 0.75, p.z);
      const jet = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 2.6, 12), new THREE.MeshStandardMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.7 })));
      jet.position.set(p.x, 2, p.z);
    }

    // Lampadaires (instanciés) : rues, avenue résidentielle, nationale et pont
    const lampPositions = [];
    for (const l of ROAD_LINES) {
      for (let v = -170; v <= 170; v += 30) {
        lampPositions.push([l + 7.5, v + 15, -Math.PI / 2], [v + 15, l - 7.5, 0]);
      }
    }
    for (let z = -200; z >= HIGHWAY.fromZ + 10; z -= 30) if (Math.abs(z - TOLL.z) > 20) lampPositions.push([HIGHWAY.x + 7.5, z, -Math.PI / 2], [HIGHWAY.x - 7.5, z - 15, Math.PI / 2]);
    for (let x = -200; x >= RESIDENTIAL.fromX + 5; x -= 30) lampPositions.push([x, -7.5, 0]);
    const poleGeo = mergeGeometries([new THREE.CylinderGeometry(0.1, 0.14, 6, 6).translate(0, 3, 0), new THREE.BoxGeometry(0.1, 0.1, 1.4).translate(0, 6, 0.6)]);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.5, metalness: 0.7 }), lampPositions.length);
    const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffd58a', emissiveIntensity: 0 });
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6).translate(0, 5.85, 1.2), bulbMat, lampPositions.length);
    // Halo lumineux au sol (visible la nuit)
    const glowTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,214,140,0.9)');
      g.addColorStop(0.5, 'rgba(255,200,120,0.35)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2).translate(0, 0.12, 1.4), this.glowMat, lampPositions.length);
    const dummy = new THREE.Object3D();
    lampPositions.forEach(([x, z, ry], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      bulbs.setMatrixAt(i, dummy.matrix);
      glows.setMatrixAt(i, dummy.matrix);
    });
    poles.castShadow = true;
    add(poles);
    add(bulbs);
    add(glows);
    // Position monde de chaque ampoule (pour les vraies lumières et les halos)
    this.lampBulbs = lampPositions.map(([x, z, ry]) => new THREE.Vector3(x + Math.sin(ry) * 1.2, 5.7, z + Math.cos(ry) * 1.2));
    const haloTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,240,200,1)');
      g.addColorStop(0.25, 'rgba(255,210,140,0.55)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    this.haloMat = new THREE.PointsMaterial({ map: haloTex, size: 3.2, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(this.lampBulbs), this.haloMat));
    this.buildTrafficLights(add);
    this.buildHighway(add, strip, roadMat);
    this.lampMat = bulbMat;

    // Végétation
    const veg = vegetationGeometries(layout.biome);
    const trees = layout.trees;
    const fol = new THREE.InstancedMesh(veg.foliage[0], veg.foliage[1], trees.length);
    const trunk = veg.trunk ? new THREE.InstancedMesh(veg.trunk[0], veg.trunk[1], trees.length) : null;
    const tint = new THREE.Color();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, this.heightAt(t.x, t.z) - 0.1, t.z);
      dummy.rotation.set(0, t.r, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      fol.setMatrixAt(i, dummy.matrix);
      fol.setColorAt(i, tint.setHSL(0, 0, 0.8 + ((i * 37) % 40) / 100));
      trunk?.setMatrixAt(i, dummy.matrix);
    });
    fol.castShadow = true;
    add(fol);
    if (trunk) {
      trunk.castShadow = true;
      add(trunk);
    }

    // Circulation (voitures PNJ)
    const r2 = mulberry32(layout.seed ^ 0x5151);
    const palette = ['#f8fafc', '#111827', '#9ca3af', '#dc2626', '#2563eb', '#16a34a', '#facc15', '#7c3aed', '#0f766e', '#78350f'];
    // Trafic réaliste : surtout des citadines, berlines, SUV, taxis et motos ; quelques bus et camions
    const common = VEHICLES.filter((v) => v.currency === 'cauris' && !['bus', 'truck', 'super'].includes(v.body));
    const models = [...common.map((v) => v.id), 'savane-taxi', 'savane-taxi', 'savane-zem', 'savane-zem', 'savane-bus', 'liberty-box'];
    for (let i = 0; i < 18; i++) {
      const car = createCar(models[Math.floor(r2() * models.length)], palette[Math.floor(r2() * palette.length)]);
      this.trafficGroup.add(car);
      const line = ROAD_LINES[Math.floor(r2() * ROAD_LINES.length)];
      const alongX = r2() < 0.5;
      const dir = r2() < 0.5 ? 1 : -1;
      this.traffic.push({ car, line, alongX, dir, t: -190 + r2() * 380, speed: 9 + r2() * 6 });
    }
    // Patrouilles de police (gyrophares allumés)
    for (let i = 0; i < 3; i++) {
      const car = addPoliceLivery(createCar(i === 2 ? 'savane-brousse' : 'liberty-monarch', '#f8fafc'));
      this.trafficGroup.add(car);
      this.traffic.push({ car, line: ROAD_LINES[(i * 2 + 1) % ROAD_LINES.length], alongX: i % 2 === 0, dir: i === 1 ? -1 : 1, t: -150 + i * 110, speed: 10, police: true });
    }

    // Monuments iconiques du pays (façade tournée vers le centre-ville)
    this.landmarks = layout.landmarks.map((lm) => add(buildLandmark(lm, country, lm.z < 0 ? 0 : Math.PI)));
    this.buildPedestrians(mulberry32(layout.seed ^ 0x9e37));
    this.buildPolice(mulberry32(layout.seed ^ 0x7011));
    this.updateEnvironment(true);
  }

  /** Passants : marchent sur les trottoirs entre deux carrefours, avec des tenues variées. */
  buildPedestrians(r) {
    const pick = (a) => a[Math.floor(r() * a.length)];
    const tones = ['#3b2414', '#5c3a21', '#7a4a2a', '#a0673a', '#c68642', '#e0b48f', '#f1d1b5'];
    const tops = ['tshirt', 'tshirt', 'hoodie', 'jacket', 'suit', 'boubou'];
    const colors = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed', '#0f766e', '#f8fafc', '#111827', '#db2777', '#b45309'];
    const pants = ['#1f2937', '#1e3a8a', '#44403c', '#0f172a', '#78716c'];
    const starts = ROAD_LINES.slice(0, -1);
    for (let i = 0; i < 16; i++) {
      const body = r() < 0.5 ? 'f' : 'm';
      const skin = {
        tone: pick(tones),
        hair: body === 'f' ? pick(['long', 'braids', 'afro', 'long']) : pick(['short', 'afro', 'bald', 'short', 'braids']),
        hairColor: pick(['#120c08', '#1b120c', '#3b2414', '#6b3f1f']),
        top: pick(tops),
        topColor: pick(colors),
        pants: pick(pants),
        hat: r() < 0.15 ? pick(['cap', 'beanie']) : 'none',
        body,
        beard: body === 'm' && r() < 0.3 ? pick(['stubble', 'goatee', 'full']) : 'none',
      };
      const char = new Character(skin);
      char.group.traverse((o) => o.isMesh && (o.castShadow = false));
      this.pedGroup.add(char.group);
      // Tronçon de trottoir le long d'une route, entre deux carrefours
      const side = r() < 0.5 ? -1 : 1;
      const from = pick(starts) + 9;
      this.pedestrians.push({ char, alongX: r() < 0.5, off: pick(ROAD_LINES) + side * 6.4, from, to: from + 42, t: from + r() * 42, dir: r() < 0.5 ? 1 : -1, speed: 1.1 + r() * 0.5, pause: 0 });
    }
  }

  /** Place les vraies lumières de rue sur les lampadaires les plus proches (la nuit seulement). */
  updateStreetLights(dt, focus) {
    const night = this.nightLevel ?? 0;
    const on = night > 0.35 && this.lampBulbs.length;
    this.streetLightTimer -= dt;
    if (on && this.streetLightTimer <= 0) {
      this.streetLightTimer = 0.4;
      const near = this.lampBulbs
        .map((b) => [b, (b.x - focus.x) ** 2 + (b.z - focus.z) ** 2])
        .sort((a, b) => a[1] - b[1])
        .slice(0, this.streetLights.length);
      near.forEach(([b], i) => this.streetLights[i].position.copy(b));
    }
    for (const l of this.streetLights) l.intensity = on ? night * 80 : 0;
  }

  /** Agents de police : certains règlent la circulation aux carrefours, d'autres patrouillent à pied. */
  buildPolice(r) {
    const crossings = INTERSECTIONS.filter((it) => Math.abs(it.x) <= 120 && Math.abs(it.z) <= 120);
    for (let i = 0; i < 4 && crossings.length; i++) {
      const it = crossings.splice(Math.floor(r() * crossings.length), 1)[0];
      const char = createOfficer(r);
      this.pedGroup.add(char.group);
      const sx = r() < 0.5 ? -1 : 1;
      const sz = r() < 0.5 ? -1 : 1;
      const x = it.x + sx * 7.6;
      const z = it.z + sz * 7.6;
      // Regarde vers le centre du carrefour
      this.pedestrians.push({ char, fixed: { x, z, ry: Math.atan2(it.x - x, it.z - z) }, directing: i < 2 });
    }
    const starts = ROAD_LINES.slice(0, -1);
    for (let i = 0; i < 4; i++) {
      const char = createOfficer(r);
      this.pedGroup.add(char.group);
      const side = r() < 0.5 ? -1 : 1;
      const from = starts[Math.floor(r() * starts.length)] + 9;
      this.pedestrians.push({ char, alongX: r() < 0.5, off: ROAD_LINES[Math.floor(r() * ROAD_LINES.length)] + side * 6.4, from, to: from + 42, t: from + r() * 42, dir: r() < 0.5 ? 1 : -1, speed: 1.2, pause: 0 });
    }
  }

  /** Feux tricolores : 4 poteaux par carrefour, lampes instanciées dont la couleur suit le cycle partagé. */
  buildTrafficLights(add) {
    const poles = [];
    for (const it of INTERSECTIONS) {
      // [x, z, orientation, axe contrôlé]
      poles.push([it.x + 6.5, it.z + 6.5, 0, 'ns'], [it.x - 6.5, it.z - 6.5, Math.PI, 'ns'], [it.x - 6.5, it.z + 6.5, -Math.PI / 2, 'ew'], [it.x + 6.5, it.z - 6.5, Math.PI / 2, 'ew']);
    }
    const poleGeo = mergeGeometries([new THREE.CylinderGeometry(0.09, 0.11, 3.2, 6).translate(0, 1.6, 0), new THREE.BoxGeometry(0.42, 1.15, 0.3).translate(0, 3.6, 0)]);
    const poleMesh = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 }), poles.length);
    const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), poles.length * 3);
    const dummy = new THREE.Object3D();
    poles.forEach(([x, z, ry], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 3; k++) {
        const o = new THREE.Vector3(0, 3.95 - k * 0.35, 0.17).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        dummy.position.set(x + o.x, o.y, z + o.z);
        dummy.updateMatrix();
        lamps.setMatrixAt(i * 3 + k, dummy.matrix);
      }
    });
    poleMesh.castShadow = true;
    add(poleMesh);
    add(lamps);
    this.lights = { lamps, axes: poles.map((p) => p[3]), key: '' };
    this.updateTrafficLights(true);
  }

  updateTrafficLights(force = false) {
    const L = this.lights;
    if (!L) return;
    const ns = lightState('ns');
    const ew = lightState('ew');
    const key = ns + ew;
    if (key === L.key && !force) return;
    L.key = key;
    const OFF = new THREE.Color('#2a2a2a');
    const C = { red: new THREE.Color('#ff2020'), yellow: new THREE.Color('#ffb000'), green: new THREE.Color('#20ff60') };
    L.axes.forEach((axis, i) => {
      const st = axis === 'ns' ? ns : ew;
      ['red', 'yellow', 'green'].forEach((name, k) => L.lamps.setColorAt(i * 3 + k, st === name ? C[name] : OFF));
    });
    L.lamps.instanceColor.needsUpdate = true;
  }

  /** Nationale vers le nord, pont sur le fleuve, plateforme de péage avec barrières. */
  buildHighway(add, strip, roadMat) {
    const len = HIGHWAY.toZ - HIGHWAY.fromZ;
    strip(HIGHWAY.x, (HIGHWAY.toZ + HIGHWAY.fromZ) / 2, HIGHWAY.w, len, false, roadMat, 0.06, 14);
    const conc = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.85 });
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const red = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
    const box = (w, h, d, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      add(m);
      return m;
    };
    // Plateforme de péage
    box(TOLL.w, 0.06, TOLL.len, dark, HIGHWAY.x, 0.05, TOLL.z).castShadow = false;
    box(TOLL.w + 2, 0.6, 12, white, HIGHWAY.x, 6.3, TOLL.z); // auvent
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.6), new THREE.MeshBasicMaterial({ map: signTexture(`PÉAGE · ${formatMoney(TOLL.fee)}`, '#1d4ed8', 54), side: THREE.DoubleSide }));
    sign.position.set(HIGHWAY.x, 7.4, TOLL.z + 6.05);
    sign.rotation.y = 0;
    add(sign);
    for (const x of [-TOLL.w / 2 - 0.5, TOLL.w / 2 + 0.5]) box(0.5, 6, 0.5, white, x, 3, TOLL.z);
    for (const bx of TOLL.booths) {
      box(1.6, 0.25, 6, white, bx, 0.12, TOLL.z); // îlot
      box(1.5, 2.6, 3.2, white, bx, 1.4, TOLL.z); // cabine
      box(1.52, 1, 2.6, new THREE.MeshPhysicalMaterial({ color: '#1e3a5f', roughness: 0.05, metalness: 0.4 }), bx, 1.9, TOLL.z);
      box(0.3, 6, 0.3, white, bx, 3, TOLL.z + 2.6);
    }
    // Barrières (une par voie), animées dans update()
    this.barriers = TOLL.lanes.map((lx) => {
      const pivot = new THREE.Group();
      pivot.position.set(lx - 2.6, 1.05, TOLL.z - 1.8);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(5, 0.14, 0.14), red);
      arm.position.x = 2.5;
      for (let i = 0; i < 5; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 0.15), white);
        stripe.position.x = 0.5 + i;
        arm.add(stripe);
      }
      pivot.add(arm);
      add(pivot);
      return { pivot, lane: lx, open: 0, hold: 0 };
    });

    // Pont : tablier, garde-corps, piles
    const deck = box(BRIDGE.w, 0.6, BRIDGE.len, conc, BRIDGE.x, -0.27, BRIDGE.z);
    deck.receiveShadow = true;
    strip(BRIDGE.x, BRIDGE.z, HIGHWAY.w, BRIDGE.len, false, roadMat, 0.07, 14);
    for (const sx of [-1, 1]) {
      box(0.3, 1.1, BRIDGE.len, white, BRIDGE.x + sx * (BRIDGE.w / 2 - 0.15), 0.55, BRIDGE.z);
      for (const dz of [-RIVER.w / 4, RIVER.w / 4]) box(2, 5, 2, conc, BRIDGE.x + sx * 4, -2.8, BRIDGE.z + dz);
    }
    // Panneau à l'entrée de la nationale
    const n = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), new THREE.MeshBasicMaterial({ map: signTexture('N1 · NATIONALE', '#15803d', 60), side: THREE.DoubleSide }));
    n.position.set(HIGHWAY.x + 8, 4, -195);
    add(n);

    // Circulation sur la nationale (s'arrête au péage)
    this.highwayTraffic = [];
    const r = mulberry32(this.layout.seed ^ 0x7070);
    const models = ['sakura-corsa', 'hanbit-tusk', 'savane-gbaka', 'liberty-box', 'lumiere-cargo', 'dragonfly-mountain'];
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 ? 1 : -1; // -1 = vers le nord
      const car = createCar(models[i], ['#f8fafc', '#1f2937', '#b91c1c', '#0f766e', '#facc15', '#64748b'][i]);
      this.trafficGroup.add(car);
      this.highwayTraffic.push({ car, dir, lane: dir < 0 ? TOLL.lanes[i % 2 ? 2 : 3] : TOLL.lanes[i % 2 ? 1 : 0], z: HIGHWAY.toZ - r() * len, speed: 14 + r() * 5, wait: 0, paid: false });
    }
  }

  /** Construit un intérieur meublé (maison, appartement ou garage). */
  buildInterior(kind, { devices = {}, cars = [] } = {}) {
    this.clearInterior();
    const lay = interiorLayout(kind);
    const g = new THREE.Group();
    const mat = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
    const box = (w, h, d, m, x, y, z, rot = 0, parent = g) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.rotation.y = rot;
      o.castShadow = true;
      o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    const garage = kind === 'garage';
    const floor = garage ? mat('#6b7280', 0.9) : mat('#c8a27a', 0.6);
    const walls = garage ? mat('#d1d5db') : mat('#f5efe6');
    box(lay.w, 0.1, lay.d, floor, ORIGIN.x, -0.05, ORIGIN.z);
    box(lay.w, 0.1, lay.d, mat('#fafafa'), ORIGIN.x, lay.h, ORIGIN.z); // plafond
    const hw = lay.w / 2;
    const hd = lay.d / 2;
    box(lay.w, lay.h, 0.2, walls, ORIGIN.x, lay.h / 2, ORIGIN.z - hd - 0.1);
    box(0.2, lay.h, lay.d, walls, ORIGIN.x - hw - 0.1, lay.h / 2, ORIGIN.z);
    box(0.2, lay.h, lay.d, walls, ORIGIN.x + hw + 0.1, lay.h / 2, ORIGIN.z);
    box(hw - 0.7, lay.h, 0.2, walls, ORIGIN.x - (hw + 0.7) / 2, lay.h / 2, ORIGIN.z + hd + 0.1);
    box(hw - 0.7, lay.h, 0.2, walls, ORIGIN.x + (hw + 0.7) / 2, lay.h / 2, ORIGIN.z + hd + 0.1);
    box(1.4, 2.3, 0.1, garage ? mat('#e5e7eb') : mat('#6b3f1f', 0.7), ORIGIN.x, 1.15, ORIGIN.z + hd + 0.12); // porte
    // Interrupteur (lumières) à côté de la porte
    box(0.22, 0.3, 0.05, mat('#f8fafc'), lay.exit.x + 1.3, 1.3, ORIGIN.z + hd - 0.03);
    box(0.1, 0.1, 0.03, mat('#facc15', 0.4, { emissive: '#facc15', emissiveIntensity: 0.5 }), lay.exit.x + 1.3, 1.3, ORIGIN.z + hd - 0.07);
    // Plafonniers (s'allument avec les lumières)
    const ceilMat = mat('#fff7d6', 0.3, { emissive: '#ffe3a3', emissiveIntensity: 0 });
    for (const dx of [-lay.w / 4, lay.w / 4]) box(1.2, 0.08, 1.2, ceilMat, ORIGIN.x + dx, lay.h - 0.06, ORIGIN.z);

    for (const it of lay.items) {
      const c = it.color ?? '#8b5a2b';
      const rot = it.rot ?? 0;
      switch (it.type) {
        case 'wall':
          box(it.w, it.h, it.d, walls, it.x, it.h / 2, it.z);
          break;
        case 'bed':
          box(it.w, 0.45, it.d, mat('#5b3a1e'), it.x, 0.22, it.z, rot);
          box(it.w - 0.1, 0.25, it.d - 0.3, mat(c, 0.9), it.x, 0.55, it.z + 0.1, rot);
          box(it.w - 0.4, 0.18, 0.5, mat('#f8fafc', 0.9), it.x, 0.72, it.z - it.d / 2 + 0.4, rot);
          box(it.w, 1, 0.12, mat('#5b3a1e'), it.x, 0.5, it.z - it.d / 2, rot);
          break;
        case 'sofa': {
          const s = new THREE.Group();
          s.position.set(it.x, 0, it.z);
          s.rotation.y = rot;
          box(it.w, 0.45, it.d, mat(c, 0.9), 0, 0.25, 0, 0, s);
          box(it.w, 0.55, 0.25, mat(c, 0.9), 0, 0.7, -it.d / 2 + 0.12, 0, s);
          for (const sx of [-1, 1]) box(0.22, 0.6, it.d, mat(c, 0.9), sx * (it.w / 2 - 0.11), 0.45, 0, 0, s);
          g.add(s);
          break;
        }
        case 'table':
          box(it.w, 0.06, it.d, mat('#7c4a1e', 0.5), it.x, it.low ? 0.45 : 0.75, it.z);
          for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.06, it.low ? 0.45 : 0.75, 0.06, mat('#3f2a14'), it.x + sx * (it.w / 2 - 0.08), it.low ? 0.22 : 0.37, it.z + sz * (it.d / 2 - 0.08));
          break;
        case 'tv': {
          box(it.w, 0.5, 0.4, mat('#3f2a14'), it.x, 0.25, it.z);
          const screen = box(it.w, it.w * 0.56, 0.06, mat('#0b0b0b', 0.2, { emissive: '#2563eb', emissiveIntensity: 0 }), it.x, 1.5, it.z);
          screen.userData.tv = true;
          break;
        }
        case 'rug':
          box(it.w, 0.02, it.d, mat('#9f1239', 1), it.x, 0.01, it.z).castShadow = false;
          break;
        case 'counter':
          box(it.w, 0.9, it.d, mat('#e5e7eb', 0.4), it.x, 0.45, it.z);
          box(it.w + 0.05, 0.05, it.d + 0.05, mat('#1f2937', 0.2), it.x, 0.92, it.z);
          break;
        case 'fridge':
          box(it.w, 1.9, it.d, mat('#e2e8f0', 0.3, { metalness: 0.5 }), it.x, 0.95, it.z);
          break;
        case 'wardrobe':
          box(it.w, 2.1, it.d, mat('#6b3f1f'), it.x, 1.05, it.z);
          break;
        case 'shower':
          box(it.w, 0.1, it.d, mat('#f8fafc'), it.x, 0.05, it.z);
          box(it.w, 2, 0.05, new THREE.MeshPhysicalMaterial({ color: '#bae6fd', transparent: true, opacity: 0.35, roughness: 0.05 }), it.x, 1, it.z + it.d / 2);
          break;
        case 'plant':
          box(it.w * 0.7, 0.5, it.d * 0.7, mat('#9a3412'), it.x, 0.25, it.z);
          {
            const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(it.w * 0.7, 1), mat('#15803d', 0.9, { flatShading: true }));
            leaves.position.set(it.x, 1.05, it.z);
            g.add(leaves);
          }
          break;
        case 'lamp':
          box(0.06, 1.6, 0.06, mat('#1f2937'), it.x, 0.8, it.z);
          box(0.45, 0.35, 0.45, ceilMat, it.x, 1.7, it.z);
          break;
        case 'piano':
          box(it.w, 1, it.d, mat('#0a0a0a', 0.15, { metalness: 0.3 }), it.x, 0.5, it.z);
          box(it.w, 0.05, 0.3, mat('#f8fafc'), it.x, 0.78, it.z + it.d / 2 - 0.1);
          break;
        case 'aquarium':
          box(it.w, 0.7, it.d, mat('#1f2937'), it.x, 0.35, it.z);
          box(it.w, 0.9, it.d, new THREE.MeshPhysicalMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55, emissive: '#0ea5e9', emissiveIntensity: 0.4 }), it.x, 1.15, it.z);
          break;
        case 'bar':
          box(it.w, 1.1, it.d, mat('#292524', 0.4), it.x, 0.55, it.z);
          box(it.w + 0.1, 0.05, it.d + 0.1, mat('#e7e5e4', 0.2), it.x, 1.12, it.z);
          break;
        case 'workbench':
          box(it.w, 0.9, it.d, mat('#78350f'), it.x, 0.45, it.z);
          box(it.w, 1.2, 0.05, mat('#9ca3af'), it.x, 1.6, it.z - it.d / 2 + 0.03); // panneau à outils
          for (let i = 0; i < 5; i++) box(0.08, 0.4, 0.06, mat('#dc2626'), it.x - it.w / 2 + 0.4 + i * 0.55, 1.6, it.z - it.d / 2 + 0.08);
          break;
        case 'shelf':
          for (let k = 0; k < 4; k++) box(it.w, 0.05, it.d, mat('#475569'), it.x, 0.4 + k * 0.55, it.z);
          box(it.w * 0.3, 0.3, it.d * 0.6, mat('#f59e0b'), it.x - it.w * 0.2, 0.6, it.z);
          break;
        case 'tires':
          for (let k = 0; k < 3; k++) {
            const t = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.14, 8, 16).rotateX(Math.PI / 2), mat('#111111', 0.9));
            t.position.set(it.x, 0.14 + k * 0.28, it.z);
            g.add(t);
          }
          break;
        default:
          box(it.w, 1, it.d, mat(c), it.x, 0.5, it.z);
      }
    }
    // Véhicules garés (garage)
    cars.forEach((c, i) => {
      if (!c || !lay.slots[i]) return;
      const car = createCar(c.model, c.color);
      car.position.set(lay.slots[i].x, 0, lay.slots[i].z);
      g.add(car);
    });
    this.scene.add(g);
    this.interior = { group: g, layout: lay, ceilMat, kind };
    this.setInteriorDevices(devices);
    return lay;
  }

  setInteriorDevices(devices) {
    const I = this.interior;
    if (!I) return;
    const on = !!devices.lights;
    I.ceilMat.emissiveIntensity = on ? 2.2 : 0;
    this.interiorLight.intensity = on ? 22 : 3;
    this.interiorLight2.intensity = on ? 22 : 3;
    I.group.traverse((o) => o.userData?.tv && (o.material.emissiveIntensity = devices.music ? 0.9 : 0));
    I.music = !!devices.music;
  }

  clearInterior() {
    const I = this.interior;
    if (!I) return;
    this.scene.remove(I.group);
    for (const c of I.group.children.filter((o) => o.userData?.vehicle)) {
      I.group.remove(c);
      disposeCar(c);
    }
    I.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    this.interior = null;
    this.interiorLight.intensity = 0;
    this.interiorLight2.intensity = 0;
  }

  /** Construit les 14 maisons du quartier (une fois par pays). */
  buildHouses(add, biome) {
    this.houses = new Map();
    const lawn = new THREE.MeshStandardMaterial({ color: biome === 'desert' ? '#b9a66a' : biome === 'snow' ? '#e2e8f0' : '#5e9a3c', roughness: 1 });
    const hedge = new THREE.MeshStandardMaterial({ color: '#2f6b2a', roughness: 0.95 });
    const paving = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
    const asphalt = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.9 });
    const wood = new THREE.MeshStandardMaterial({ color: '#6b3f1f', roughness: 0.7 });
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4, metalness: 0.5 });
    const lens = new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.05, metalness: 0.9 });
    const led = new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ef4444', emissiveIntensity: 2 });
    const BTN_COLORS = { lights: '#facc15', music: '#a855f7', alarm: '#ef4444', garage: '#0ea5e9', pool: '#22d3ee' };
    const mesh = (geo, mat, x, y, z, group, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    for (const lot of LOTS) {
      const t = HOUSE_TIERS[lot.tier];
      const g = new THREE.Group();
      const f = -lot.side; // direction de la façade (vers l'avenue)
      const h = lot.house;
      const G = lot.garage;
      const W = RESIDENTIAL.lotW;
      // --- Terrain : pelouse, haies (ouvertes pour l'allée piétonne et l'allée du garage), allées
      mesh(new THREE.BoxGeometry(W - 1, 0.04, RESIDENTIAL.lotD), lawn, lot.x, 0.02, lot.z, g, false);
      mesh(new THREE.BoxGeometry(W - 1, 0.9, 0.5), hedge, lot.x, 0.45, lot.back, g);
      for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.5, 0.9, RESIDENTIAL.lotD), hedge, lot.x + sx * (W / 2 - 0.75), 0.45, lot.z, g);
      const gaps = [[G.x - 2, G.x + 2], [h.x - 1.6, h.x + 1.6]].sort((a, b) => a[0] - b[0]);
      let from = lot.x - W / 2 + 0.5;
      for (const [a, b] of [...gaps, [lot.x + W / 2 - 0.5, Infinity]]) {
        if (a - from > 0.3) mesh(new THREE.BoxGeometry(a - from, 0.9, 0.5), hedge, (a + from) / 2, 0.45, lot.front - f * 0.3, g);
        from = b;
      }
      const pathLen = Math.abs(h.frontZ - lot.front);
      mesh(new THREE.BoxGeometry(2.2, 0.05, pathLen), paving, h.x, 0.05, (h.frontZ + lot.front) / 2, g, false);
      const driveLen = Math.abs(G.doorFront - lot.front);
      mesh(new THREE.BoxGeometry(3.8, 0.05, driveLen), asphalt, G.x, 0.05, (G.doorFront + lot.front) / 2, g, false);

      // --- Maison
      const wallMat = new THREE.MeshStandardMaterial({ color: DEFAULT_HOUSE_COLORS.wall, roughness: 0.85 });
      const roofMat = new THREE.MeshStandardMaterial({ color: DEFAULT_HOUSE_COLORS.roof, roughness: 0.7 });
      // Vitres : s'éclairent quand les lumières sont allumées
      const winMat = new THREE.MeshPhysicalMaterial({ color: '#1e3a5f', roughness: 0.05, metalness: 0.4, clearcoat: 1, emissive: '#ffcf7a', emissiveIntensity: 0 });
      const lampMat = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffd58a', emissiveIntensity: 0 });
      const floorH = t.floors === 2 ? 3.2 : 3.4;
      const bodyH = h.bodyH;
      const frontZ = h.frontZ;
      mesh(new THREE.BoxGeometry(h.w, bodyH, h.d), wallMat, h.x, bodyH / 2, h.z, g);
      if (lot.tier === 'luxe') {
        mesh(new THREE.BoxGeometry(h.w + 1.6, 0.35, h.d + 1.6), roofMat, h.x, bodyH + 0.17, h.z, g);
        mesh(new THREE.BoxGeometry(h.w * 0.6, bodyH * 0.8, 0.12), winMat, h.x + h.w * 0.15, bodyH * 0.45, frontZ + f * 0.06, g);
      } else {
        const roofH = t.floors === 2 ? 2.6 : 2.3;
        const shape = new THREE.Shape([new THREE.Vector2(-h.w / 2 - 0.5, 0), new THREE.Vector2(h.w / 2 + 0.5, 0), new THREE.Vector2(0, roofH)]);
        const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: h.d + 0.8, bevelEnabled: false }).translate(0, 0, -(h.d + 0.8) / 2);
        mesh(roofGeo, roofMat, h.x, bodyH, h.z, g);
        mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), roofMat, h.x + h.w * 0.25, bodyH + 1.4, h.z, g);
        for (let fl = 0; fl < t.floors; fl++) {
          for (const wx of [-h.w * 0.3, h.w * 0.3]) {
            mesh(new THREE.BoxGeometry(1.4, 1.3, 0.12), winMat, h.x + wx, fl * floorH + 1.8, frontZ + f * 0.06, g);
            mesh(new THREE.BoxGeometry(1.6, 0.12, 0.25), white, h.x + wx, fl * floorH + 1.08, frontZ + f * 0.1, g);
          }
        }
        if (t.floors === 2) mesh(new THREE.BoxGeometry(h.w * 0.5, 0.15, 1.4), white, h.x, floorH, frontZ + f * 0.7, g);
      }
      mesh(new THREE.BoxGeometry(0.12, 1.3, 1.6), winMat, h.x + h.w / 2 + 0.06, 1.8, h.z, g);
      mesh(new THREE.BoxGeometry(1.2, 2.2, 0.15), wood, h.x, 1.1, frontZ + f * 0.08, g);
      mesh(new THREE.BoxGeometry(2.4, 0.3, 1.2), white, h.x, 0.15, frontZ + f * 0.6, g, false);
      mesh(new THREE.SphereGeometry(0.16, 12, 8), lampMat, h.x, 2.6, frontZ + f * 0.25, g); // applique d'entrée

      // --- Garage (ou abri voiture pour la maison)
      let garageDoor = null;
      const gBack = G.z - f * (G.d / 2);
      if (G.carport) {
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), white, G.x + dx * (G.w / 2 - 0.2), 1.3, G.z + dz * (G.d / 2 - 0.2), g);
        mesh(new THREE.BoxGeometry(G.w + 0.4, 0.18, G.d + 0.4), roofMat, G.x, 2.7, G.z, g);
      } else {
        mesh(new THREE.BoxGeometry(0.25, 3, G.d), wallMat, G.x - G.w / 2 + 0.12, 1.5, G.z, g);
        mesh(new THREE.BoxGeometry(0.25, 3, G.d), wallMat, G.x + G.w / 2 - 0.12, 1.5, G.z, g);
        mesh(new THREE.BoxGeometry(G.w, 3, 0.25), wallMat, G.x, 1.5, gBack + f * 0.12, g);
        mesh(new THREE.BoxGeometry(G.w + 0.4, 0.25, G.d + 0.4), roofMat, G.x, 3.1, G.z, g);
        mesh(new THREE.BoxGeometry(G.w - 0.5, 0.5, 0.25), wallMat, G.x, 2.75, G.doorFront - f * 0.12, g); // linteau
        garageDoor = mesh(new THREE.BoxGeometry(G.w - 0.5, 2.5, 0.12), white, G.x, 1.25, G.doorFront - f * 0.1, g);
        garageDoor.userData = { open: 0 };
      }
      const cars = new THREE.Group();
      g.add(cars);

      // --- Piscine + éclairage
      let poolMat = null;
      if (lot.pool) {
        poolMat = new THREE.MeshPhysicalMaterial({ color: '#22b8e6', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.9, emissive: '#22d3ee', emissiveIntensity: 0 });
        mesh(new THREE.BoxGeometry(8.4, 0.3, 4.4), white, lot.pool.x, 0.15, lot.pool.z, g, false);
        mesh(new THREE.BoxGeometry(7.6, 0.05, 3.6), poolMat, lot.pool.x, 0.31, lot.pool.z, g, false);
      }

      // --- Caméras de surveillance (nombre selon la taille de la maison)
      for (const cam of lot.cameras) {
        const c = new THREE.Group();
        c.position.set(...cam.pos);
        c.lookAt(new THREE.Vector3(...cam.look));
        mesh(new THREE.BoxGeometry(0.22, 0.18, 0.38), white, 0, 0, 0, c);
        mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12).rotateX(Math.PI / 2), lens, 0, 0, 0.2, c);
        mesh(new THREE.SphereGeometry(0.025, 6, 4), led, 0.07, 0.07, 0.17, c);
        g.add(c);
      }

      // --- Interrupteurs physiques (touche E)
      for (const b of lot.buttons) {
        const plate = mesh(new THREE.BoxGeometry(0.22, 0.3, 0.05), white, b.x, b.y, b.z, g, false);
        mesh(new THREE.BoxGeometry(0.1, 0.1, 0.03), new THREE.MeshStandardMaterial({ color: BTN_COLORS[b.device], emissive: BTN_COLORS[b.device], emissiveIntensity: 0.4 }), b.x, b.y, b.z + f * 0.04, g, false);
        if (b.device === 'pool') plate.position.y = b.y;
      }

      // --- Panneau « À vendre » / plaque de la famille
      const post = new THREE.Group();
      post.position.set(lot.x - 3.2, 0, lot.front + lot.side * 0.8);
      mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), wood, 0, 0.7, 0, post);
      const signMat = new THREE.MeshBasicMaterial();
      for (const back of [0, Math.PI]) {
        const sign = mesh(new THREE.PlaneGeometry(2.6, 0.9), signMat, 0, 1.8, 0, post);
        sign.rotation.y = back;
        sign.position.z = back ? -0.01 : 0.01;
      }
      g.add(post);
      add(g);
      this.houses.set(lot.id, { lot, wallMat, roofMat, signMat, winMat, lampMat, poolMat, garageDoor, cars, carsKey: '', owned: null });
    }
    this.updateHouses([]);
  }

  /** Applique l'état des maisons : propriétaire, couleurs, appareils connectés, véhicules garés. */
  updateHouses(list) {
    if (!this.houses) return;
    const byLot = new Map(list.map((h) => [h.lot, h]));
    for (const [id, hs] of this.houses) {
      const o = byLot.get(id) ?? null;
      hs.owned = o;
      const key = o ? `${o.family}|${o.wall}|${o.roof}` : 'libre';
      if (hs.key !== key) {
        hs.key = key;
        hs.wallMat.color.set(o?.wall ?? DEFAULT_HOUSE_COLORS.wall);
        hs.roofMat.color.set(o?.roof ?? DEFAULT_HOUSE_COLORS.roof);
        hs.signMat.map?.dispose();
        hs.signMat.map = o ? signTexture(`Famille ${o.family}`.slice(0, 22), '#14532d', 40) : signTexture(`À VENDRE · ${formatMoney(HOUSE_TIERS[hs.lot.tier].price)}`, '#b91c1c', 36);
        hs.signMat.needsUpdate = true;
      }
      const d = o?.devices ?? {};
      hs.winMat.emissiveIntensity = d.lights ? 0.7 : 0;
      hs.lampMat.emissiveIntensity = d.lights ? 3 : 0;
      if (hs.poolMat) hs.poolMat.emissiveIntensity = d.pool ? 1.2 : 0;
      if (hs.garageDoor) hs.garageDoor.userData.target = d.garage ? 1 : 0;
      // Véhicules garés (place 0 dans le garage, les suivantes dans l'allée)
      const carsKey = JSON.stringify(o?.garage ?? []);
      if (carsKey !== hs.carsKey) {
        hs.carsKey = carsKey;
        for (const c of [...hs.cars.children]) {
          hs.cars.remove(c);
          disposeCar(c);
        }
        (o?.garage ?? []).forEach((c, i) => {
          const spot = hs.lot.garage.slots[i];
          if (!c || !spot) return;
          const car = createCar(c.model, c.color);
          car.position.set(spot.x, 0, spot.z);
          car.rotation.y = hs.lot.side < 0 ? 0 : Math.PI; // capot vers l'avenue
          hs.cars.add(car);
        });
      }
    }
  }

  /** Maison la plus proche dont la musique joue (pour l'audio). */
  musicNear(pos) {
    let best = Infinity;
    for (const hs of this.houses?.values() ?? []) {
      if (!hs.owned?.devices?.music) continue;
      best = Math.min(best, Math.hypot(pos.x - hs.lot.house.x, pos.z - hs.lot.house.z));
    }
    return best;
  }

  addSign(mesh, place, b, front) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: signTexture(place.sign, place.color), side: THREE.DoubleSide }));
    sign.position.set((front * b.w) / 2 + front * 0.35, b.h / 2 - 2.2, 0);
    sign.rotation.y = (front * Math.PI) / 2;
    mesh.add(sign);
  }

  clear() {
    for (const p of this.pedestrians) {
      this.pedGroup.remove(p.char.group);
      p.char.dispose?.();
    }
    this.pedestrians = [];
    for (const hs of this.houses?.values() ?? []) {
      for (const c of [...hs.cars.children]) {
        hs.cars.remove(c);
        disposeCar(c);
      }
    }
    for (const c of [...this.trafficGroup.children]) {
      this.trafficGroup.remove(c);
      disposeCar(c);
    }
    for (const c of [...this.root.children]) {
      this.root.remove(c);
      c.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) {
          o.geometry?.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            m?.map?.dispose();
            m?.emissiveMap?.dispose();
            m?.dispose();
          }
        }
      });
    }
    this.traffic = [];
    this.nightMaterials = [];
    this.lampBulbs = [];
  }

  /** Heure du jour partagée entre tous les joueurs (dérivée de l'horloge). 0 = minuit. */
  static dayFraction() {
    if (World.hourOverride != null) return World.hourOverride / 24;
    return ((Date.now() / 1000) % DAY_SECONDS) / DAY_SECONDS;
  }

  static clockString() {
    const f = World.dayFraction() * 24;
    const h = Math.floor(f);
    const m = Math.floor((f - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  updateEnvironment(force = false) {
    const f = World.dayFraction();
    const phi = f * Math.PI * 2 - Math.PI / 2; // lever à 6h, coucher à 18h
    this.sunDir.set(Math.cos(phi) * 0.75, Math.sin(phi), 0.45).normalize();
    const elev = this.sunDir.y;
    const day = THREE.MathUtils.smoothstep(elev, -0.12, 0.2);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    // La nuit, on éclaire avec une « lune » froide opposée au soleil
    this.sun.color.set(day > 0.05 ? '#fff1dc' : '#9fb7ff');
    this.sun.intensity = 0.25 + day * 2.9;
    // Nuit plus lisible : ciel nocturne bleuté et exposition relevée (le jour ne change pas)
    this.hemi.intensity = 0.5 + day * 0.5;
    this.hemi.color.set(day > 0.3 ? '#cfe8ff' : '#8fa3d9');
    this.renderer.toneMappingExposure = 0.52 + day * 0.08;
    this.stars.material.opacity = 1 - day;
    const fogColor = new THREE.Color('#0b1324').lerp(new THREE.Color(elev < 0.25 ? '#f2b989' : '#bcd3e6'), day);
    this.scene.fog.color.copy(fogColor);
    const night = 1 - day;
    for (const m of this.nightMaterials) m.emissiveIntensity = night * 2.4;
    if (this.lampMat) this.lampMat.emissiveIntensity = night * 5;
    if (this.glowMat) this.glowMat.opacity = Math.min(1, Math.max(0, night - 0.2) * 1.5);
    if (this.haloMat) this.haloMat.opacity = Math.max(0, night - 0.2) * 1.1;
    this.nightLevel = night;
    this.night = night > 0.5;
    setLights(this.night);

    this.envTimer -= 1;
    if (force || this.envTimer <= 0) {
      this.envTimer = 600; // ~toutes les 10 s à 60 i/s
      this.scene.environment?.dispose();
      this.scene.environment = this.pmrem.fromScene(this.skyScene, 0.02).texture;
      this.scene.environmentIntensity = 0.25 + day * 0.75;
    }
  }

  /** @param {THREE.Vector3} focus position autour de laquelle centrer les ombres */
  update(dt, focus, time) {
    this.updateEnvironment();
    const lightDir = this.sunDir.y > -0.05 ? this.sunDir : this.sunDir.clone().negate().setY(Math.abs(this.sunDir.y) + 0.3);
    this.sun.position.copy(focus).addScaledVector(lightDir, 200);
    this.sun.target.position.copy(focus);
    this.stars.position.copy(focus);

    for (const lm of this.landmarks ?? []) if (Math.abs(lm.position.x - focus.x) < 250 && Math.abs(lm.position.z - focus.z) < 250) animateLandmark(lm, dt, time);

    // Passants (seuls ceux proches du joueur sont animés et affichés)
    for (const p of this.pedestrians) {
      const x = p.fixed ? p.fixed.x : p.alongX ? p.t : p.off;
      const z = p.fixed ? p.fixed.z : p.alongX ? p.off : p.t;
      const near = Math.abs(x - focus.x) < 120 && Math.abs(z - focus.z) < 120;
      p.char.group.visible = near;
      if (!near) continue;
      if (p.fixed) {
        p.char.animate(dt, 0, false);
        if (p.directing) directTraffic(p.char, time);
        p.char.group.position.set(x, 0, z);
        p.char.group.rotation.y = p.fixed.ry + Math.sin(time * 0.4 + x) * 0.5;
        continue;
      }
      if (p.pause > 0) {
        p.pause -= dt;
        p.char.animate(dt, 0, false);
      } else {
        p.t += p.speed * p.dir * dt;
        if (p.t > p.to || p.t < p.from) {
          p.dir *= -1; // demi-tour au bout du trottoir, petite pause
          p.t = THREE.MathUtils.clamp(p.t, p.from, p.to);
          p.pause = 1 + Math.random() * 2.5;
        }
        p.char.animate(dt, p.speed, false);
      }
      p.char.group.position.set(x, 0, z);
      p.char.group.rotation.y = p.alongX ? (p.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : p.dir > 0 ? 0 : Math.PI;
    }

    this.updateStreetLights(dt, focus);
    this.updateTrafficLights();
    for (const t of this.traffic) {
      // Arrêt au feu rouge / orange avant la ligne d'arrêt du prochain carrefour
      const axis = t.alongX ? 'ew' : 'ns';
      const lightOk = lightState(axis) === 'green';
      let blocked = false;
      if (!lightOk) {
        for (const c of ROAD_LINES.slice(1, -1)) {
          const stop = c - t.dir * STOP_OFFSET;
          const ahead = (stop - t.t) * t.dir;
          if (ahead > 0 && ahead < 2.5) blocked = true;
        }
      }
      // Distance de sécurité avec la voiture devant
      for (const o of this.traffic) {
        if (o === t || o.alongX !== t.alongX || o.line !== t.line || o.dir !== t.dir) continue;
        const gap = (o.t - t.t) * t.dir;
        if (gap > 0 && gap < 8) blocked = true;
      }
      t.v = THREE.MathUtils.lerp(t.v ?? t.speed, blocked ? 0 : t.speed, Math.min(1, dt * (blocked ? 6 : 1.5)));
      t.t += t.v * t.dir * dt;
      if (t.t > 190) t.t = -190;
      if (t.t < -190) t.t = 190;
      const lane = 2.5 * t.dir;
      if (t.alongX) t.car.position.set(t.t, 0, t.line + lane);
      else t.car.position.set(t.line - lane, 0, t.t);
      t.car.rotation.y = t.alongX ? (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : t.dir > 0 ? 0 : Math.PI;
      spinWheels(t.car, t.v * dt);
      if (t.police) flashPolice(t.car, time);
    }

    // Nationale : les véhicules marquent l'arrêt au péage, la barrière se lève
    for (const h of this.highwayTraffic ?? []) {
      const before = (h.z - TOLL.z) * h.dir < 0; // pas encore passé la ligne
      const dist = Math.abs(h.z - (TOLL.z - h.dir * 3));
      if (before && !h.paid && dist < 0.8) {
        h.wait += dt;
        if (h.wait > 1.6) h.paid = true;
      } else {
        const slow = before && !h.paid && dist < 12 ? Math.max(0.15, dist / 12) : 1;
        h.z += h.speed * slow * h.dir * dt;
      }
      if (h.z < HIGHWAY.fromZ + 5 || h.z > HIGHWAY.toZ - 2) {
        h.z = h.dir < 0 ? HIGHWAY.toZ - 3 : HIGHWAY.fromZ + 6;
        h.paid = false;
        h.wait = 0;
      }
      h.car.position.set(h.lane, 0, h.z);
      h.car.rotation.y = h.dir > 0 ? 0 : Math.PI;
      spinWheels(h.car, h.speed * dt);
    }
    for (const b of this.barriers ?? []) {
      const near = [...(this.highwayTraffic ?? []).filter((h) => h.paid || h.wait > 1.2).map((h) => h.car.position), ...(this.tollVehicles ?? [])].some((p) => Math.abs(p.x - b.lane) < 3 && Math.abs(p.z - TOLL.z) < 7);
      b.open = THREE.MathUtils.lerp(b.open, near ? 1 : 0, Math.min(1, dt * 4));
      b.pivot.rotation.z = b.open * 1.35;
    }

    for (const hs of this.houses?.values() ?? []) {
      const door = hs.garageDoor;
      if (!door) continue;
      const u = door.userData;
      const target = u.target ?? 0;
      if (Math.abs(u.open - target) < 0.001) continue;
      u.open += Math.sign(target - u.open) * Math.min(Math.abs(target - u.open), dt * 0.6); // porte motorisée
      door.scale.y = 1 - u.open * 0.92;
      door.position.y = 1.25 + u.open * 1.15; // la porte s'enroule vers le haut
    }
    if (this.missionMarker.visible) {
      this.missionMarker.userData.ring.scale.setScalar(1 + Math.sin(time * 4) * 0.1);
    }
  }

  setMissionTarget(target) {
    this.missionMarker.visible = !!target;
    if (target) this.missionMarker.position.set(target.x, 0, target.z);
  }
}

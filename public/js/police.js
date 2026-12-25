// Police : agents à pied (gilet haute visibilité, casquette) et voitures de patrouille (gyrophares).
import * as THREE from 'three';
import { Character } from './character.js';

const NAVY = '#1e293b';

/** Texture du gilet (UV de la silhouette tournée : u fait le tour, v monte ; u = 0,5 → dos). */
function vestTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4f531';
  ctx.fillRect(0, 0, 512, 256);
  // Bandes réfléchissantes (poitrine et taille)
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(0, 64, 512, 16);
  ctx.fillRect(0, 150, 512, 16);
  // « POLICE » dans le dos
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(170, 92, 172, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 256, 115);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Agent de police : uniforme bleu marine, gilet jaune fluo, casquette avec insigne. */
export function createOfficer(r = Math.random) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const body = r() < 0.35 ? 'f' : 'm';
  const char = new Character({
    tone: pick(['#3b2414', '#5c3a21', '#7a4a2a', '#a0673a', '#c68642', '#e0b48f']),
    hair: body === 'f' ? 'braids' : pick(['short', 'bald']),
    hairColor: '#120c08',
    top: 'jacket',
    topColor: '#1e3a8a',
    pants: NAVY,
    hat: 'cap',
    body,
    beard: 'none',
  });
  // Casquette bleu marine + insigne doré
  char.hatSlot.traverse((o) => {
    if (o.isMesh) o.material.color.set(NAVY);
  });
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.01), new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.3 }));
  badge.position.set(0, 0.1, 0.155);
  char.hatSlot.add(badge);
  // Gilet : une coque légèrement plus large que le torse
  const vest = new THREE.Mesh(char.torso.geometry.clone(), new THREE.MeshStandardMaterial({ map: vestTexture(), roughness: 0.6, emissive: '#d4f531', emissiveIntensity: 0.08 }));
  vest.position.copy(char.torso.position);
  vest.scale.set(1.06, 0.9, 1.08);
  vest.position.y += 0.06;
  char.torso.parent.add(vest);
  char.group.traverse((o) => o.isMesh && (o.castShadow = false));
  char.isOfficer = true;
  return char;
}

/** Pose « règle la circulation » : bras levé qui balance. */
export function directTraffic(char, time) {
  const w = Math.sin(time * 2.2);
  char.arms[1].root.rotation.set(-0.2, 0, 1.35 + w * 0.35);
  char.arms[1].joint.rotation.x = -0.3;
  char.arms[0].root.rotation.set(-1.2 - w * 0.25, 0, -0.15);
}

function doorTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 50, 256, 6);
  ctx.font = 'bold 40px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 128, 27);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Habille un véhicule en voiture de patrouille : rampe de gyrophares sur le toit et bandeau « POLICE ».
 * Les éléments sont rattachés au pivot de carrosserie (ils suivent roulis et tangage).
 */
export function addPoliceLivery(car) {
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car);
  const size = box.getSize(new THREE.Vector3());
  const parent = car.userData.body ?? car;
  const top = box.max.y - car.position.y;
  const bar = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.6, 0.08, 0.28), new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5 }));
  const red = new THREE.MeshBasicMaterial({ color: '#7f1d1d', toneMapped: false });
  const blue = new THREE.MeshBasicMaterial({ color: '#1e3a8a', toneMapped: false });
  const lensGeo = new THREE.BoxGeometry(size.x * 0.27, 0.13, 0.24);
  const l = new THREE.Mesh(lensGeo, red);
  l.position.set(-size.x * 0.15, 0.1, 0);
  const rr = new THREE.Mesh(lensGeo, blue);
  rr.position.set(size.x * 0.15, 0.1, 0);
  bar.add(base, l, rr);
  bar.position.set(0, top + 0.02, -size.z * 0.05);
  parent.add(bar);
  // Bandeaux de portières (les deux côtés)
  const doorMat = new THREE.MeshBasicMaterial({ map: doorTexture(), transparent: false });
  const doorGeo = new THREE.PlaneGeometry(size.z * 0.45, size.z * 0.11);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(doorGeo, doorMat);
    p.rotation.y = s * Math.PI / 2;
    p.position.set(s * (size.x / 2 + 0.02), top * 0.45, 0);
    parent.add(p);
  }
  car.userData.police = { red, blue, phase: Math.random() * 10 };
  return car;
}

const RED_ON = new THREE.Color('#ff2d2d');
const RED_OFF = new THREE.Color('#5b1010');
const BLUE_ON = new THREE.Color('#3b82f6');
const BLUE_OFF = new THREE.Color('#10205a');

/** Gyrophares : alternance rouge / bleu à double éclat. */
export function flashPolice(car, time) {
  const p = car.userData.police;
  if (!p) return;
  const t = (time + p.phase) % 1;
  const redOn = t < 0.5 && (t % 0.25) < 0.12;
  const blueOn = t >= 0.5 && (t % 0.25) < 0.12;
  p.red.color.copy(redOn ? RED_ON : RED_OFF);
  p.blue.color.copy(blueOn ? BLUE_ON : BLUE_OFF);
}

// Monuments iconiques. Chaque ville affiche, sur deux grandes places, des reproductions
// stylisées des monuments emblématiques de son pays (ou, à défaut, des lieux typiques
// de sa région : place de l'Indépendance, grand marché, cathédrale, mosquée, pagode…).
// Partagé client/serveur : la carte (collisions) et le rendu restent cohérents.

/** Deux blocs de la grille réservés aux monuments (centre de bloc, voir layout.js). */
export const LANDMARK_SITES = Object.freeze([
  { key: '90,-90', x: 90, z: -90 },
  { key: '-90,90', x: -90, z: 90 },
]);

/** Monuments : nom affiché, emprise au sol [largeur, profondeur] (collisions), hauteur indicative. */
export const LANDMARKS = Object.freeze({
  eiffel: { name: 'Tour Eiffel', size: [24, 24], h: 66 },
  arc: { name: 'Arc de Triomphe', size: [16, 10], h: 17 },
  amazone: { name: 'Statue de l\'Amazone', size: [12, 12], h: 30 },
  nonretour: { name: 'Porte du Non-Retour', size: [18, 8], h: 13 },
  liberty: { name: 'Statue de la Liberté', size: [12, 12], h: 34 },
  pyramids: { name: 'Pyramides', size: [34, 34], h: 26 },
  clocktower: { name: 'Tour de l\'Horloge', size: [8, 8], h: 40 },
  colosseum: { name: 'Colisée', size: [32, 26], h: 14 },
  torii: { name: 'Grand Torii', size: [14, 4], h: 11 },
  pagoda: { name: 'Pagode', size: [14, 14], h: 26 },
  christ: { name: 'Christ Rédempteur', size: [18, 18], h: 34 },
  renaissance: { name: 'Monument de la Renaissance', size: [16, 16], h: 32 },
  basilica: { name: 'Basilique', size: [30, 30], h: 36 },
  minaret: { name: 'Grand Minaret', size: [9, 9], h: 38 },
  tajmahal: { name: 'Mausolée de marbre', size: [32, 32], h: 30 },
  obelisk: { name: 'Obélisque', size: [8, 8], h: 34 },
  cathedral: { name: 'Cathédrale', size: [18, 32], h: 34 },
  mosque: { name: 'Grande Mosquée', size: [28, 28], h: 30 },
  independence: { name: 'Place de l\'Indépendance', size: [22, 10], h: 18 },
  market: { name: 'Grand Marché', size: [34, 30], h: 7 },
  opera: { name: 'Opéra', size: [30, 20], h: 16 },
  needle: { name: 'Tour panoramique', size: [10, 10], h: 80 },
  spire: { name: 'Gratte-ciel record', size: [14, 14], h: 110 },
  gate: { name: 'Porte monumentale', size: [26, 8], h: 16 },
  windmill: { name: 'Moulin à vent', size: [10, 10], h: 20 },
});

// Monuments propres à certains pays (site 1, site 2)
const BY_COUNTRY = {
  FR: ['eiffel', 'arc'],
  BJ: ['amazone', 'nonretour'],
  US: ['liberty', 'obelisk'],
  EG: ['pyramids', 'obelisk'],
  GB: ['clocktower', 'cathedral'],
  IT: ['colosseum', 'cathedral'],
  JP: ['pagoda', 'torii'],
  CN: ['pagoda', 'market'],
  BR: ['christ', 'cathedral'],
  SN: ['renaissance', 'market'],
  CI: ['basilica', 'market'],
  MA: ['minaret', 'market'],
  DZ: ['mosque', 'market'],
  TN: ['mosque', 'market'],
  IN: ['tajmahal', 'market'],
  AE: ['spire', 'mosque'],
  SA: ['spire', 'mosque'],
  QA: ['spire', 'mosque'],
  AU: ['opera', 'clocktower'],
  CA: ['needle', 'cathedral'],
  DE: ['gate', 'cathedral'],
  NL: ['windmill', 'cathedral'],
  ES: ['cathedral', 'arc'],
  BE: ['clocktower', 'cathedral'],
  CH: ['clocktower', 'cathedral'],
  RU: ['cathedral', 'needle'],
  TR: ['mosque', 'minaret'],
  NG: ['independence', 'market'],
  GH: ['independence', 'market'],
  TG: ['independence', 'market'],
  KE: ['independence', 'market'],
  TZ: ['independence', 'market'],
  CM: ['independence', 'market'],
  ML: ['mosque', 'market'],
  BF: ['independence', 'market'],
  NE: ['mosque', 'market'],
  MX: ['pyramids', 'cathedral'],
  PE: ['cathedral', 'market'],
  AR: ['obelisk', 'cathedral'],
  KR: ['pagoda', 'needle'],
  TH: ['pagoda', 'market'],
  VN: ['pagoda', 'market'],
  SG: ['spire', 'market'],
  MY: ['spire', 'mosque'],
  ID: ['mosque', 'market'],
  NZ: ['needle', 'clocktower'],
};

// Lieux typiques par région quand le pays n'a pas de monuments dédiés
const BY_REGION = {
  AF: ['independence', 'market'],
  EU: ['clocktower', 'cathedral'],
  ME: ['mosque', 'market'],
  AS: ['pagoda', 'market'],
  NA: ['obelisk', 'cathedral'],
  SA: ['cathedral', 'obelisk'],
  OC: ['clocktower', 'market'],
};

/**
 * Monuments d'un pays, avec leur position.
 * @param {{code:string, region:string, biome:string}} country
 */
export function landmarksFor(country) {
  let ids = BY_COUNTRY[country.code] ?? BY_REGION[country.region] ?? BY_REGION.EU;
  // Afrique du Nord / Sahel désertique : grande mosquée plutôt que place de l'Indépendance
  if (!BY_COUNTRY[country.code] && country.region === 'AF' && country.biome === 'desert') ids = ['mosque', 'market'];
  return LANDMARK_SITES.map((site, i) => ({ id: ids[i], ...LANDMARKS[ids[i]], x: site.x, z: site.z }));
}

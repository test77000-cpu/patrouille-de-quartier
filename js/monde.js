// Le quartier : sol, placement des modèles et obstacles.
import * as THREE from 'three';
import * as M from './modeles.js';
import * as B from './blender.js';

export const LIMITE = { x0: -52, x1: 52, z0: -52, z1: 50 };
/** Obstacles : rectangles {x0,x1,z0,z1,h} ou cercles {x,z,r,h}. mur=true pour les bâtiments. */
export const obstacles = [];

/** Portes d'immeuble : position au sol et direction vers l'extérieur (nx,nz). */
export const PORTES = [{ x: -27.4, z: 0, nx: 1, nz: 0 }, { x: 4, z: -30.4, nx: 0, nz: 1 }, { x: 29.4, z: -13, nx: -1, nz: 0 }];

/** La voiture au moteur allumé, en haut à droite de la place. Elle regarde vers le nord : la patrouille arrive par l'arrière gauche. */
export const VOITURE = { x: 21.4, z: -10, angle: Math.PI };

/** ordre : ordre conseillé des contrôles (liste et flèche).
 * siege : +1 = conducteur, -1 = passager (personne assise dans la voiture). */
export const HABITANTS = [
  { id: 'immeuble', ordre: 4, couteau: true, lieu: 'Devant le hall', x: -25.4, z: 3.6, angle: Math.PI / 2,
    look: { modele: 'immeuble', peau: '#c98f68', cheveux: '#211a18', haut: '#d9653b', bas: '#39424f', chaussures: '#f2f2f2', detail: '#f7ead9', coiffure: 'courts' },
    carte: { nom: 'MARCHAND', prenoms: 'Hugo, Nathan', sexe: 'M', nat: 'FRA', date: '14 03 1998', lieu: 'AMIENS', num: 'JEU000417', exp: '02 09 2031' } },
  { id: 'place', ordre: 1, sortie: 1 /* rentre chez elle, au bâtiment B */, lieu: 'Au milieu de la place', x: 0, z: -2, angle: 0,
    look: { modele: 'place', peau: '#e9bb98', cheveux: '#6d3f25', haut: '#2f8f83', bas: '#26304f', chaussures: '#e3323f', detail: '#ffffff', coiffure: 'longs' },
    carte: { nom: 'PEREIRA', prenoms: 'Léa, Camille', sexe: 'F', nat: 'FRA', date: '27 11 2001', lieu: 'NANTES', num: 'JEU000982', exp: '18 05 2033' } },
  { id: 'conducteur', ordre: 2, role: 'Conducteur', lieu: 'Conducteur de la voiture', x: 21, z: -10, siege: 1,
    look: { modele: 'conducteur', peau: '#efc6a6', cheveux: '#4a3324', haut: '#54606e', bas: '#26304f', chaussures: '#222222', detail: '#e8b93a', coiffure: 'courts' },
    carte: { nom: 'GARNIER', prenoms: 'Thomas, Yves', sexe: 'M', nat: 'FRA', date: '08 06 1987', lieu: 'ROUEN', num: 'JEU001533', exp: '21 01 2032' } },
  { id: 'passager', ordre: 3, role: 'Passager', lieu: 'Passager de la voiture', x: 21.8, z: -10, siege: -1,
    look: { modele: 'passager', peau: '#a8734f', cheveux: '#1d1715', haut: '#e8b93a', bas: '#39424f', chaussures: '#f2f2f2', detail: '#5a3d12', coiffure: 'courts' },
    carte: { nom: 'LEFEVRE', prenoms: 'Samuel, Adam', sexe: 'M', nat: 'FRA', date: '30 10 1995', lieu: 'DIJON', num: 'JEU002071', exp: '12 04 2030' } },
];

export function creerMonde(scene) {
  const pose = (o, x, z, ry = 0) => { o.position.set(x, 0, z); o.rotation.y = ry; scene.add(o); return o; };
  const rect = (x, z, l, p, h, mur = false) => obstacles.push({ x0: x - l / 2, x1: x + l / 2, z0: z - p / 2, z1: z + p / 2, h, mur });
  const rond = (x, z, r, h) => obstacles.push({ x, z, r, h });
  const dalle = (x, z, l, p, c, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, .1, p), M.mat(c)); m.position.set(x, y - .05, z); m.receiveShadow = true; scene.add(m); return m; };
  /** Sol texturé : t mètres par répétition du motif. */
  const revetir = (m, nom, l, p, t, relief) => { if (B.pret) m.material = B.sol(nom, l / t, p / t, relief); return m; };

  // Sols
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M.mat('#7fb562')); sol.rotation.x = -Math.PI / 2; sol.position.y = -.05; sol.receiveShadow = true; scene.add(sol); revetir(sol, 'herbe', 400, 400, 3.2, .8);
  revetir(dalle(0, 36, 400, 9, '#565b66', .0), 'bitume', 400, 9, 3);
  for (const z of [30.2, 41.8]) revetir(dalle(0, z, 400, 2.6, '#cfcac0', .06), 'dalle', 400, 2.6, 2.6);
  for (const z of [31.6, 40.4]) dalle(0, z, 400, .2, '#b9b4a9', .075);
  for (let x = -120; x < 120; x += 6) dalle(x, 36, 2.6, .16, '#ffffff', .012);
  for (let z = 32.4; z < 40; z += 1.1) dalle(0, z, 4, .55, '#ffffff', .014);
  // Place pavée et allées
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#e3cfae'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = ['#e9d8ba', '#dcc5a1', '#e5d1af', '#d8bf9b'][(i * 3 + j * 5 + i * j) % 4]; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
  const pave = new THREE.CanvasTexture(c); pave.colorSpace = THREE.SRGBColorSpace; pave.wrapS = pave.wrapT = THREE.RepeatWrapping; pave.repeat.set(9, 9); pave.anisotropy = 8;
  const place = dalle(0, 0, 38, 38, '#ffffff', .05); place.material = new THREE.MeshStandardMaterial({ map: pave, roughness: .9 }); revetir(place, 'pave', 38, 38, 2.4, .7);
  for (const [r0, r1, col] of [[5.4, 6, '#b8654a'], [3.4, 3.7, '#b8654a']]) { const a = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), M.mat(col)); a.rotation.x = -Math.PI / 2; a.position.set(0, .057, -2); a.receiveShadow = true; scene.add(a); }
  for (const [X, Z, l, p, y] of [[0, 24.5, 6, 11.2, .04], [-23, 0, 9, 50, .035], [3, -24.6, 46, 11.4, .03], [24, 3, 11, 50, .034]]) revetir(dalle(X, Z, l, p, '#d9d2c4', y), 'dalle', l, p, 3);

  // Bâtiments jouables
  pose(M.creerImmeuble({ l: 42, p: 12, n: 8, mur: '#ead9bd', accent: '#c96f4a', nom: 'BÂTIMENT A', graine: 11 }), -33.5, 0, Math.PI / 2); rect(-33.5, 0, 12, 42, 27, true);
  pose(M.creerImmeuble({ l: 45, p: 12, n: 7, mur: '#d9e2e3', accent: '#3d7f93', nom: 'BÂTIMENT B', graine: 23 }), 4, -36.5); rect(4, -36.5, 45, 12, 24, true);
  pose(M.creerImmeuble({ l: 15, p: 15, n: 13, mur: '#f0c9a6', accent: '#93485a', nom: 'BÂTIMENT C', graine: 5 }), 37, -13, -Math.PI / 2); rect(37, -13, 15, 15, 42, true);
  pose(M.creerCommerces([['BOULANGERIE', '#b8562f'], ['PHARMACIE', '#2f8f5b'], ['ÉPICERIE', '#34508f']]), 35, 12, -Math.PI / 2); rect(35, 12, 10.6, 21, 5, true);
  // Décor lointain, hors de la zone de jeu
  [[-44, 58, 24, 5, '#d9e2e3', '#93485a'], [-12, 59, 27, 6, '#ead9bd', '#3d7f93'], [20, 58, 24, 4, '#f0c9a6', '#c96f4a'], [48, 59, 21, 8, '#d9e2e3', '#3d7f93']]
    .forEach(([X, Z, l, n, mur, accent], i) => pose(M.creerImmeuble({ l, p: 12, n, mur, accent, graine: 31 + i, loin: true }), X, Z, Math.PI));
  [[-68, -30, 30, 10], [-66, 14, 27, 7], [68, -34, 30, 11], [66, 16, 27, 6]].forEach(([X, Z, l, n], i) => pose(M.creerImmeuble({ l, p: 12, n, mur: '#cfdbe2', accent: '#8596a8', graine: 51 + i, loin: true }), X, Z, X < 0 ? Math.PI / 2 : -Math.PI / 2));
  [[-42, -66, 27, 12], [-4, -72, 36, 9], [36, -68, 27, 13]].forEach(([X, Z, l, n], i) => pose(M.creerImmeuble({ l, p: 12, n, mur: '#cfdbe2', accent: '#8596a8', graine: 71 + i, loin: true }), X, Z));

  // Place
  for (const [X, Z] of [[-13, -13], [13, -13], [-13, 11], [13, 11]]) { pose(M.creerJardiniere(), X, Z); rect(X, Z, 3, 3, .8); }
  for (const [X, Z, a] of [[-9.5, -2, Math.PI / 2], [9.5, -2, -Math.PI / 2], [-5, -13, 0], [5, -13, 0]]) { pose(M.creerBanc(), X, Z, a); a ? rect(X, Z, .8, 2.1, .9) : rect(X, Z, 2.1, .8, .9); }
  for (const [X, Z, a] of [[-17.5, 17.5, 2.35], [17.5, 17.5, -2.35], [-17.5, -17.5, .8], [17.5, -17.5, -.8], [-21, 29.5, 0], [9, 29.5, 0], [34, 29.5, 0]]) { pose(M.creerLampadaire(), X, Z, a); rond(X, Z, .15, 5); }
  for (const [X, Z] of [[-9.5, .2], [9.5, .2], [-22, 29.6], [3.6, 17.6]]) { pose(M.creerPoubelle(), X, Z); rond(X, Z, .25, .9); }
  // Arbres
  for (const [X, Z, e] of [[-9, 24, 1.1], [-15, 26, .9], [10, 24, 1], [15.5, 26.5, 1.15], [-46, 25, 1.2], [-38, 26, 1], [-22, -23, 1], [31, -30, 1.1], [40, -34, 1.3], [46, -26, 1], [-44, -48, 1.2], [-34, -48, 1], [-47, 4, 1.1], [-46, -12, .9], [47, 4, 1.2], [-24, 45.5, 1], [32, 45.5, 1], [4.5, 45.8, .9], [-46, -24, 1.1]]) { pose(M.creerArbre(e), X, Z, X * 3); rond(X, Z, .35, 3); }
  // Terrain de basket et jeux d'enfants
  pose(M.creerTerrain(), -33, -34); rond(-40.7, -34, .15, 3); rond(-25.3, -34, .15, 3);
  pose(M.creerJeux(), 12, 23.5 - 47); rect(10.4, -23.5, 2, 2, 3); rect(12.6, -23.5, 2.6, 1, 1.2);
  // Véhicules
  [[-17, 33, '#d3453c'], [-25, 33, '#e9e9ec'], [18, 33, '#3c6fb0'], [26, 33, '#e8b93a'], [-12, 39.2, '#51616f'], [24, 39.2, '#2f8f83']].forEach(([X, Z, col]) => { pose(M.creerVoiture(col), X, Z, Z < 36 ? -Math.PI / 2 : Math.PI / 2); rect(X, Z, 4.3, 1.9, 1.6); });
}

/** Voiture occupée : renvoie le modèle et son obstacle. */
export function creerVoitureControlee(scene) {
  const m = M.creerVoitureOccupee('#4a8f6a'); m.position.set(VOITURE.x, 0, VOITURE.z); m.rotation.y = VOITURE.angle; scene.add(m);
  const o = { x0: VOITURE.x - .95, x1: VOITURE.x + .95, z0: VOITURE.z - 2.2, z1: VOITURE.z + 2.55, /* l'arrière est vers +z */ h: 1.8 }; obstacles.push(o);
  return { m, o, motif: null };
}

/** Voiture de gendarmerie, garée le long de la route. Ses obstacles sont trois cercles, qui la suivent quand elle roule. */
export function creerPatrouille(scene) {
  const x = -5.6, z = 39.3, m = M.creerVoiture('#1c3c86', true); m.position.set(x, 0, z); m.rotation.y = Math.PI / 2; scene.add(m);
  const gyro = []; m.traverse(o => { if (o.isMesh && o.material.name === 'gyro') { o.material = o.material.clone(); gyro.push(o.material); } });
  const lueur = new THREE.PointLight('#3b7bff', 0, 9); lueur.position.set(0, 2.3, -.3); m.add(lueur);
  const ronds = [-1, 0, 1].map(i => ({ x: x + i * 1.35, z, r: .95, h: 1.6 })); obstacles.push(...ronds);
  return { m, gyro, lueur, ronds };
}

/** Un disque de rayon r en (x,z) est-il libre ? */
export function libre(x, z, r) {
  for (const o of obstacles) {
    if (o.r !== undefined) { if (Math.hypot(x - o.x, z - o.z) < o.r + r) return false; }
    else if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return false;
  }
  return true;
}
/** Repousse un personnage hors des obstacles. Marge plus grande près des murs, pour laisser la place aux collègues devant. */
export function repousser(p, r, rMur) {
  for (const o of obstacles) {
    const m = o.mur ? rMur : r;
    if (o.r !== undefined) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1e-6, k = o.r + m;
      if (d < k) { p.x = o.x + dx / d * k; p.z = o.z + dz / d * k; }
    } else {
      const g = p.x - (o.x0 - m), d = o.x1 + m - p.x, h = p.z - (o.z0 - m), b = o.z1 + m - p.z, min = Math.min(g, d, h, b);
      if (min > 0) { if (min === g) p.x -= g; else if (min === d) p.x += d; else if (min === h) p.z -= h; else p.z += b; }
    }
  }
  p.x = Math.min(LIMITE.x1, Math.max(LIMITE.x0, p.x)); p.z = Math.min(LIMITE.z1, Math.max(LIMITE.z0, p.z));
}

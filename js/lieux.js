// Lieux de l'intervention : la brigade et la rue de la Paix, avec un petit immeuble où l'on entre (hall, escalier, premier étage).
import * as THREE from 'three';
import * as M from './modeles.js';
import * as B from './blender.js';

export const RUE = { x: 1000, z: 0 }, BRIGADE = { x: 1000, z: 900 };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
const poser = (g, geo, m, x, y, z, ombre = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = ombre; o.receiveShadow = true; g.add(o); return o; };
const pave = (g, m, x0, x1, y0, y1, z0, z1, ombre) => poser(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ombre);
const enseigne = (g, texte, fond, encre, l, h, x, y, z) => { const o = poser(g, new THREE.PlaneGeometry(l, h), std('#ffffff', { roughness: .6, map: M.texteTexture(texte, fond, encre, 512, Math.round(512 * h / l)) }), x, y, z, false); return o; };
const sol = (nom, l, p, t, c) => B.pret ? B.sol(nom, l / t, p / t, .7) : std(c);

/** Une rue bordée d'immeubles, le long de x ; le bâtiment principal est devant z = 0, tourné vers +z. */
function creerVoirie(g, graine) {
  const plat = (m, x, z, l, p, y) => { const o = pave(g, m, x - l / 2, x + l / 2, y - .1, y, z - p / 2, z + p / 2, false); return o; };
  const h = poser(g, new THREE.PlaneGeometry(300, 260), sol('herbe', 300, 260, 3.2, '#7fb562'), 0, -.06, 0, false); h.rotation.x = -Math.PI / 2;
  plat(sol('bitume', 260, 8, 3, '#565b66'), 0, 10.5, 260, 8, 0); plat(sol('dalle', 260, 6.4, 2.6, '#cfcac0'), 0, 3.2, 260, 6.4, .02); plat(sol('dalle', 260, 3, 2.6, '#cfcac0'), 0, 16.1, 260, 3, .02);
  const blanc = std('#ffffff'); for (let x = -120; x < 120; x += 6) plat(blanc, x, 10.5, 2.6, .15, .012);
  const bord = std('#b9b4a9'); for (const z of [6.45, 14.55]) plat(bord, 0, z, 260, .2, .05);
  for (const [X, l, n, mur, accent, k] of [[-21.5, 24, 3, '#e6d3b3', '#8f5a45', 1], [21.5, 24, 3, '#d9e2e3', '#5b7f93', 2], [-52, 27, 4, '#ead9bd', '#3d7f93', 3], [52, 27, 4, '#e6d3b3', '#93485a', 4]]) { const b = M.creerImmeuble({ l, p: 12, n, mur, accent, graine: graine + k, loin: Math.abs(X) > 30 }); b.position.set(X, 0, -6.4); g.add(b); }
  [[-44, 27, 4, '#d9e2e3', '#93485a'], [-14, 27, 3, '#e6d3b3', '#5b7f93'], [16, 24, 4, '#ead9bd', '#8f5a45'], [46, 27, 3, '#d9e2e3', '#3d7f93']].forEach(([X, l, n, mur, accent], i) => { const b = M.creerImmeuble({ l, p: 12, n, mur, accent, graine: graine + 9 + i, loin: true }); b.position.set(X, 0, 26); b.rotation.y = Math.PI; g.add(b); });
  const place = (o, x, z, a = 0) => { o.position.set(x, 0, z); o.rotation.y = a; g.add(o); };
  for (const [x, z, e] of [[-11, 17.2, .8], [12, 17.2, .9], [30, 17.2, .8], [-32, 17.2, .9]]) place(M.creerArbre(e), x, z, x);
  for (const x of [-10, 17, 40]) place(M.creerLampadaire(), x, 15.4, Math.PI);
  [[-9, '#d3453c'], [-22, '#e9e9ec'], [10, '#51616f'], [27, '#e8b93a']].forEach(([x, c]) => place(M.creerVoiture(c), x, 13.3, Math.PI / 2));
}

/** Volets, encadrement et vitre posés sur une façade. */
function fenetre(g, x, y, z, volets, l = 1.15, h = 1.35) {
  const cadre = std('#f4f1ea'), vitre = std('#27384a', { roughness: .12, metalness: .3 });
  pave(g, cadre, x - l / 2 - .08, x + l / 2 + .08, y - h / 2 - .08, y + h / 2 + .08, z, z + .05); pave(g, vitre, x - l / 2, x + l / 2, y - h / 2, y + h / 2, z + .03, z + .06, false);
  pave(g, cadre, x - .03, x + .03, y - h / 2, y + h / 2, z + .05, z + .08, false); pave(g, cadre, x - l / 2 - .14, x + l / 2 + .14, y - h / 2 - .16, y - h / 2 - .08, z, z + .16);
  if (volets) for (const s of [-1, 1]) pave(g, volets, x + s * (l / 2 + .36) - .26, x + s * (l / 2 + .36) + .26, y - h / 2 - .04, y + h / 2 + .04, z, z + .06);
}

/* ---------- La brigade ---------- */
export function creerBrigade(scene) {
  const g = new THREE.Group(); g.position.set(BRIGADE.x, 0, BRIGADE.z); scene.add(g); creerVoirie(g, 90);
  const mur = std('#efe6d4'), bas = std('#cfc4ae'), bleu = std('#16327e'), toit = std('#7c4a38');
  pave(g, mur, -8.5, 8.5, 0, 6.4, -9, 0); pave(g, bas, -8.6, 8.6, 0, .8, -9.1, .06); pave(g, bleu, -8.55, 8.55, 3.15, 3.75, -.2, .1); pave(g, toit, -8.9, 8.9, 6.4, 6.75, -9.4, .4);
  enseigne(g, 'GENDARMERIE NATIONALE', '#16327e', '#ffffff', 6.4, .56, 0, 3.45, .115);
  const v = std('#16327e'); for (const x of [-6.4, -3.9, 3.9, 6.4]) { fenetre(g, x, 1.85, 0, null, 1.3, 1.3); fenetre(g, x, 5, 0, v); } fenetre(g, 0, 5, 0, v);
  pave(g, std('#2f4a63', { roughness: .15, metalness: .3 }), -.95, .95, 0, 2.35, 0, .07); pave(g, std('#f4f1ea'), -1.05, -.95, 0, 2.45, 0, .12); pave(g, std('#f4f1ea'), .95, 1.05, 0, 2.45, 0, .12); pave(g, std('#f4f1ea'), -1.05, 1.05, 2.35, 2.45, 0, .12); pave(g, std('#f4f1ea'), -.03, .03, 0, 2.35, .05, .1);
  pave(g, std('#e6e1d7'), -1.7, 1.7, 2.6, 2.75, 0, 1.3);
  const mat = poser(g, new THREE.CylinderGeometry(.04, .05, 5.5, 10), std('#d9dde2'), -5.2, 2.75, 1.6); mat.name = 'mat'; ['#1f3f9a', '#ffffff', '#d5303a'].forEach((c, i) => pave(g, std(c, { side: THREE.DoubleSide }), -5.16 + i * .42, -4.74 + i * .42, 4.55, 5.4, 1.59, 1.61));
  return g;
}

/* ---------- 15 rue de la Paix ---------- */
/** Cotes (en mètres, repère de l'immeuble) : x vers la droite quand on regarde la façade, z vers la rue. */
export const COTES = { etage: 3, bas: -2, haut: -6.5, porte: { x: 2.25, z: -3.4, l: 1 } };
/** Hauteur du sol dans l'escalier. */
export const pente = z => Math.min(1, Math.max(0, (COTES.bas - z) / (COTES.bas - COTES.haut))) * COTES.etage;
/** Zones où l'on marche (déjà réduites de la largeur d'un corps) ; y : hauteur du sol, ou fonction de z. */
export const ZONES = [
  { x0: -24, x1: 24, z0: .4, z1: 13, y: 0 }, { x0: -.42, x1: .42, z0: -.7, z1: .8, y: 0 }, // trottoir et rue, porte d'entrée
  { x0: -1.85, x1: 1.85, z0: -1.85, z1: -.55, y: 0 }, { x0: -.2, x1: 1.85, z0: -9, z1: -.55, y: 0 }, // hall
  { x0: -1.8, x1: -1.02, z0: -6.95, z1: -1.7, y: pente }, // escalier
  { x0: -1.85, x1: 1.85, z0: -9, z1: -6.85, y: 3 }, { x0: -.2, x1: 1.85, z0: -9, z1: -.6, y: 3 }, // palier et couloir du premier étage
  { x0: 1.7, x1: 2.8, z0: -3.62, z1: -3.18, y: 3, appart: true }, { x0: 2.7, x1: 4.8, z0: -3.62, z1: -1.8, y: 3, appart: true }, { x0: 3.55, x1: 4.8, z0: -5.1, z1: -1.8, y: 3, appart: true },
  { x0: 4.15, x1: 4.65, z0: -6, z1: -5, y: 3, appart: true }, { x0: 2.8, x1: 5.7, z0: -6.75, z1: -5.85, y: 3, appart: true }, { x0: 3.25, x1: 4.4, z0: -7, z1: -5.85, y: 3, appart: true }, // appartement et chambre, une fois la porte ouverte
];

export function creerRue(scene) {
  const g = new THREE.Group(), blocs = []; g.position.set(RUE.x, 0, RUE.z); scene.add(g); creerVoirie(g, 40);
  /** Mur ou dalle : visible, et arrête la caméra. */
  const mur = (m, x0, x1, y0, y1, z0, z1) => { blocs.push([x0, x1, y0, y1, z0, z1]); return pave(g, m, x0, x1, y0, y1, z0, z1); };
  const crepi = std('#efdcc0'), pierre = std('#c9a98a'), bandeau = std('#f4ead8'), volet = std('#4f7d74'), tuile = std('#a3533b'), bois = std('#7a5236', { roughness: .6 });
  const peint = std('#e9e3d3', { emissive: '#e9e3d3', emissiveIntensity: .3 }), soubassement = std('#8fa7a0', { emissive: '#8fa7a0', emissiveIntensity: .22 }), plafond = std('#f4f2ec', { emissive: '#ffffff', emissiveIntensity: .3 }), carreau = sol('dalle', 5, 9, 1.4, '#cfc8bb'), marche = std('#b9b1a4'), metal = std('#2c3542', { roughness: .4, metalness: .5 });
  // Façade et murs extérieurs
  mur(pierre, -7, -.8, 0, 3, -.2, 0); mur(pierre, .8, 7, 0, 3, -.2, 0); mur(pierre, -.8, .8, 2.3, 3, -.2, 0); mur(crepi, -7, 7, 3, 6.2, -.2, 0);
  mur(crepi, -7, 7, 0, 6.2, -9.6, -9.4); mur(crepi, -7, -6.8, 0, 6.2, -9.4, -.2); mur(crepi, 6.8, 7, 0, 6.2, -9.4, -.2); for (const [a, b, c, d] of [[-7.08, 7.08, -.1, .08], [-7.08, 7.08, -9.68, -9.5], [-7.08, -6.9, -9.6, 0], [6.9, 7.08, -9.6, 0]]) pave(g, bandeau, a, b, 2.95, 3.12, c, d); pave(g, bandeau, -7.15, 7.15, 6.1, 6.3, -9.75, .15);
  { const s = new THREE.Shape(); s.moveTo(-5.2, 0).lineTo(5.2, 0).lineTo(0, 2.3).closePath(); const t = poser(g, new THREE.ExtrudeGeometry(s, { depth: 14.7, bevelEnabled: false }), tuile, -7.35, 6.3, -4.8); t.rotation.y = Math.PI / 2; } // toit à deux pans
  for (const x of [-4, 4.4]) pave(g, std('#b8765c'), x - .35, x + .35, 7.4, 9.1, -4, -3.3);
  for (const x of [-5.2, -2.9, 2.9, 5.2]) { fenetre(g, x, 1.65, 0, volet); fenetre(g, x, 4.65, 0, volet); } fenetre(g, 0, 4.65, 0, null);
  for (const s of [-1, 1]) { pave(g, bandeau, s * .8 - .1, s * .8 + .1, 0, 2.4, -.02, .07); const v = pave(g, bois, s * .73 - .025, s * .73 + .025, .02, 2.25, -.95, -.22); v.name = 'vantail'; } pave(g, bandeau, -.95, .95, 2.3, 2.5, -.02, .09); pave(g, bandeau, -1.3, 1.3, 2.62, 2.74, 0, .8);
  enseigne(g, '15', '#16327e', '#ffffff', .42, .34, 1.32, 2, .02); enseigne(g, 'RUE DE LA PAIX', '#16327e', '#ffffff', 1.5, .4, -5.9, 2.72, .02);
  // Hall et couloirs : murs intérieurs, avec l'ouverture de l'appartement au premier étage
  const P = COTES.porte, z0 = P.z - P.l / 2, z1 = P.z + P.l / 2, deux = (x0, x1, a, b, y) => { mur(soubassement, x0, x1, y, y + 1.1, a, b); mur(peint, x0, x1, y + 1.1, y + 2.8, a, b); };
  deux(-2.4, -2.25, -9.4, -.2, 0); deux(-2.4, -2.25, -9.4, -.2, 3); deux(2.25, 2.4, -9.4, -.2, 0); deux(2.25, 2.4, -9.4, z0, 3); deux(2.25, 2.4, z1, -.2, 3); mur(peint, 2.249, 2.4, 5.1, 5.8, z0 - .01, z1 + .01);
  for (const y of [0, 3]) { pave(g, soubassement, -2.25, 2.25, y, y + 1.1, -9.4, -9.36, false); pave(g, peint, -2.25, 2.25, y + 1.1, y + 2.8, -9.4, -9.36, false); }
  pave(g, soubassement, -2.25, 2.25, 3, 4.1, -.24, -.2, false); pave(g, peint, -2.25, 2.25, 4.1, 5.8, -.24, -.2, false); for (const s of [-1, 1]) pave(g, peint, s < 0 ? -2.25 : .8, s < 0 ? -.8 : 2.25, 0, 2.8, -.24, -.2, false); pave(g, peint, -.8, .8, 2.3, 2.8, -.24, -.2, false);
  pave(g, carreau, -2.25, 2.25, -.02, .02, -9.4, .0, false);
  mur(plafond, -.6, 2.25, 2.8, 2.99, -6.5, -.2); mur(plafond, -2.25, 2.25, 2.8, 2.99, -9.4, -6.5); mur(plafond, -2.25, -.6, 2.8, 2.99, -1.4, -.2); mur(plafond, -7, 7, 5.8, 6.1, -9.4, -.2);
  pave(g, carreau, -.6, 2.25, 2.99, 3, -6.5, -.2, false); pave(g, carreau, -2.25, 2.25, 2.99, 3, -9.4, -6.5, false); pave(g, carreau, -2.25, -.6, 2.99, 3, -1.4, -.2, false);
  // Escalier : seize marches, main courante et garde-corps
  const n = 16, r = (COTES.bas - COTES.haut) / n, k = COTES.etage / n;
  for (let i = 0; i < n; i++) { pave(g, marche, -2.25, -.6, 0, (i + 1) * k, COTES.bas - (i + 1) * r, COTES.bas - i * r); pave(g, metal, -2.25, -.6, (i + 1) * k - .025, (i + 1) * k + .004, COTES.bas - i * r - .03, COTES.bas - i * r + .012, false); }
  for (let i = 0; i < 4; i++) blocs.push([-2.25, -.6, 0, (i + .6) * COTES.etage / 4, COTES.bas - (i + 1) * 4 * r, COTES.bas - i * 4 * r]);
  const barre = (a, b, e = .028) => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), o = poser(g, new THREE.CylinderGeometry(e, e, u.distanceTo(v), 8), metal, 0, 0, 0); o.position.copy(u).lerp(v, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.sub(u).normalize()); return o; };
  barre([-.66, .95, COTES.bas], [-.66, 3.95, COTES.haut]); for (let i = 0; i < n; i += 1) barre([-.66, (i + 1) * k, COTES.bas - (i + .5) * r], [-.66, (i + .5) * k + .95, COTES.bas - (i + .5) * r], .011);
  barre([-.6, 3.98, COTES.haut], [-.6, 3.98, -1.4]); barre([-.6, 3.98, -1.4], [-2.25, 3.98, -1.4]); for (let z = COTES.haut; z <= -1.39; z += .17) barre([-.6, 3, z], [-.6, 3.98, z], .011); for (let x = -2.2; x < -.6; x += .17) barre([x, 3, -1.4], [x, 3.98, -1.4], .011);
  // Portes fermées des autres logements, boîtes aux lettres, lampes, fenêtre du couloir
  const palier = (x, y, z, a) => { const o = new THREE.Group(); pave(o, bandeau, -.58, .58, 0, 2.18, 0, .05, false); pave(o, bois, -.48, .48, 0, 2.08, .02, .07, false); for (const [b, h] of [[.3, .75], [1.2, 1.85]]) pave(o, std('#6a4529', { roughness: .6 }), -.33, .33, b, h, .06, .085, false); poser(o, new THREE.SphereGeometry(.035, 12, 8), std('#d9b45a', { roughness: .3, metalness: .7 }), .38, 1.02, .11, false); o.position.set(x, y, z); o.rotation.y = a; g.add(o); };
  palier(2.25, 0, -3.6, -Math.PI / 2); palier(2.25, 0, -7.6, -Math.PI / 2); palier(2.25, 3, -7.7, -Math.PI / 2); palier(-2.25, 3, -8, Math.PI / 2);
  for (let i = 0; i < 6; i++) { const y = 1.05 + Math.floor(i / 3) * .32, z = -1 - i % 3 * .36; pave(g, metal, 2.1, 2.25, y, y + .29, z - .33, z, false); pave(g, std('#dfe4ea'), 2.092, 2.1, y + .17, y + .22, z - .25, z - .08, false); }
  const lampe = std('#fff6d8', { emissive: '#fff1c4', emissiveIntensity: 1.6 }); for (const [x, y, z] of [[.8, 2.77, -1.8], [.8, 2.77, -6], [.8, 5.77, -2], [.8, 5.77, -5.4], [0, 5.77, -8.3]]) poser(g, new THREE.CylinderGeometry(.16, .16, .05, 20), lampe, x, y, z, false);
  const jour = std('#cfe6f5', { emissive: '#cfe6f5', emissiveIntensity: .7 }); pave(g, bandeau, -.68, .68, 3.9, 5.4, -.27, -.24, false); pave(g, jour, -.58, .58, 4, 5.3, -.29, -.26, false); pave(g, bandeau, -.03, .03, 4, 5.3, -.31, -.28, false);
  // Entrée de l'appartement, derrière la porte
  const tapisserie = std('#d8c7a8', { emissive: '#d8c7a8', emissiveIntensity: .16 }); mur(tapisserie, 5.4, 5.5, 3, 5.8, -5.4, -1.4); mur(tapisserie, 2.4, 3.95, 3, 5.8, -5.5, -5.4); mur(tapisserie, 4.85, 6.7, 3, 5.8, -5.5, -5.4); mur(tapisserie, 3.94, 4.86, 5.1, 5.8, -5.499, -5.401); mur(tapisserie, 2.4, 5.4, 3, 5.8, -1.5, -1.4); pave(g, std('#a87b50', { roughness: .5 }), 2.25, 5.4, 2.98, 3.005, -5.4, -1.5, false);
  pave(g, bois, 5.05, 5.4, 3, 3.85, -4.3, -2.9); pave(g, std('#3f6d8c'), 5.36, 5.4, 4.3, 5, -4, -3.2, false); poser(g, new THREE.CylinderGeometry(.13, .2, .26, 20), lampe, 5.2, 4.15, -4.05, false); pave(g, metal, 5.18, 5.22, 3.85, 4.05, -4.07, -4.03, false);
  // Chambre, au fond : lit, chevet, armoire, tapis et fenêtre
  const papier = std('#b9c6cf', { emissive: '#b9c6cf', emissiveIntensity: .2 }), linge = std('#f1ede4'), couverture = std('#5d7f98');
  mur(papier, 6.6, 6.7, 3, 5.8, -9.4, -5.5); mur(papier, 2.4, 2.45, 3, 5.8, -9.4, -5.5); pave(g, papier, 2.4, 6.7, 3, 5.8, -9.4, -9.34, false); for (const [a, b] of [[2.45, 3.95], [4.85, 6.6]]) pave(g, papier, a, b, 3, 5.8, -5.52, -5.5, false); pave(g, papier, 3.95, 4.85, 5.1, 5.8, -5.52, -5.5, false);
  pave(g, std('#a87b50', { roughness: .5 }), 2.4, 6.6, 2.98, 3.005, -9.4, -5.4, false); pave(g, std('#a9575a'), 3, 4.6, 3.004, 3.02, -8.9, -6.5, false);
  pave(g, bois, 4.72, 6.6, 3.05, 3.3, -8.75, -7.15); pave(g, linge, 4.76, 6.55, 3.3, 3.52, -8.7, -7.2); pave(g, couverture, 4.74, 5.8, 3.3, 3.56, -8.74, -7.16); pave(g, bois, 6.5, 6.6, 3, 4.05, -8.8, -7.1); for (const z of [-8.3, -7.6]) pave(g, std('#ffffff'), 6.05, 6.45, 3.52, 3.66, z - .28, z + .28);
  pave(g, bois, 6.1, 6.58, 3, 3.5, -7, -6.55); pave(g, metal, 6.32, 6.36, 3.5, 3.7, -6.8, -6.76, false); poser(g, new THREE.CylinderGeometry(.1, .16, .2, 20), lampe, 6.34, 3.8, -6.78, false);
  pave(g, std('#8d6b4e'), 2.46, 3.02, 3, 5.1, -9.2, -7.7); for (const z of [-8.52, -8.38]) pave(g, metal, 3.02, 3.05, 3.95, 4.2, z, z + .03, false);
  pave(g, bandeau, 3.75, 5.05, 3.9, 5.3, -9.35, -9.31, false); pave(g, jour, 3.85, 4.95, 4, 5.2, -9.32, -9.29, false); pave(g, bandeau, 4.37, 4.43, 4, 5.2, -9.3, -9.27, false);
  const seuil = []; for (const [a, b, c, d] of [[3.85, 3.95, 3, 5.2], [4.85, 4.95, 3, 5.2], [3.85, 4.95, 5.1, 5.2]]) for (const z of [-5.4, -5.54]) seuil.push(pave(g, bandeau, a, b, c, d, z, z + .04, false));
  const porteChambre = new THREE.Group(); porteChambre.position.set(4.85, 3, -5.47); g.add(porteChambre); pave(porteChambre, bois, -.9, 0, .01, 2.09, -.025, .025); for (const s of [-1, 1]) poser(porteChambre, new THREE.SphereGeometry(.036, 12, 8), std('#d9b45a', { roughness: .3, metalness: .7 }), -.8, 1.02, s * .07, false);
  // La porte en surbrillance : elle pivote vers l'intérieur
  const vif = std('#ffd23e', { emissive: '#ffb400', emissiveIntensity: .9 }), battant = std('#8a5a38', { roughness: .55, emissive: '#ffb400', emissiveIntensity: 0 }), porte = new THREE.Group(); porte.position.set(2.32, 3, z0); g.add(porte);
  pave(porte, battant, -.03, .03, .01, 2.09, 0, P.l); for (const [b, h] of [[.3, .75], [1.2, 1.85]]) pave(porte, battant, -.045, .045, b, h, .17, .83); for (const s of [-1, 1]) poser(porte, new THREE.SphereGeometry(.038, 12, 8), std('#d9b45a', { roughness: .3, metalness: .7 }), s * .08, 1.02, .9, false);
  const cadre = []; for (const [a, b, c, d] of [[z0 - .1, z0, 3, 5.2], [z1, z1 + .1, 3, 5.2], [z0 - .1, z1 + .1, 5.1, 5.2]]) cadre.push(pave(g, vif, 2.2, 2.26, c, d, a, b, false));
  const anneau = poser(g, new THREE.RingGeometry(.42, .56, 40), new THREE.MeshBasicMaterial({ color: '#ffd23e', side: THREE.DoubleSide }), 1.45, 3.02, P.z, false); anneau.rotation.x = -Math.PI / 2;
  const sobre = bandeau;
  /** Surbrillance : k de 0 (éteinte) à 1. */
  const surligner = k => { battant.emissiveIntensity = .28 * k; vif.emissiveIntensity = .4 + 1.1 * k; anneau.visible = k > 0; for (const c of cadre) c.material = k > 0 ? vif : sobre; };
  /** Même surbrillance pour l'entrée de la chambre. */
  const chambre = k => { if (k > 0) vif.emissiveIntensity = .4 + 1.1 * k; for (const c of seuil) c.material = k > 0 ? vif : bandeau; };
  return { g, blocs, porte, surligner, chambre, porteChambre };
}

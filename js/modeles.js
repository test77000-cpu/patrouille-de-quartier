// TOUS LES MODÈLES 3D DU JEU SONT ICI.
// Pour les refaire dans Blender : exporter en .glb et renvoyer un THREE.Group
// qui respecte ces règles :
//   - 1 unité = 1 mètre, origine au sol, au centre du modèle ;
//   - le modèle regarde vers +Z (dans Blender : vers -Y) ;
//   - pour un personnage, userData.os contient les articulations animées :
//     corps, tete, brasG, brasD, coudeG, coudeD, jambeG, jambeD, genouG, genouD, mainG, mainD.
import * as THREE from 'three';

const cacheMat = {};
export const mat = c => cacheMat[c] ??= new THREE.MeshLambertMaterial({ color: c });

const cacheGeo = {};
/** Boîte aux arêtes adoucies, centrée. */
function ronde(l, h, p, r = .05) {
  return cacheGeo[[l, h, p, r]] ??= (() => {
    const b = r * .6, x = l / 2 - b, y = h / 2 - b, s = new THREE.Shape();
    s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
      .lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
      .lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
      .lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
    const g = new THREE.ExtrudeGeometry(s, { depth: p - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 5 });
    return g.translate(0, 0, -(p - 2 * b) / 2);
  })();
}
function piece(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m.isMaterial ? m : mat(m));
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
  parent.add(o); return o;
}
const boite = (l, h, p) => new THREE.BoxGeometry(l, h, p);
const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
const noeud = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

export function texteTexture(texte, fond, encre, l = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = l; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = fond; x.fillRect(0, 0, l, h);
  x.fillStyle = encre; x.textAlign = 'center'; x.textBaseline = 'middle';
  let t = h * .72; do x.font = `800 ${t}px "Barlow Condensed","Arial Narrow",sans-serif`; while (x.measureText(texte).width > l * .92 && (t -= 2) > 8);
  x.fillText(texte, l / 2, h * .54);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}
const pancarte = (texte, fond, encre, l, h) => new THREE.Mesh(new THREE.PlaneGeometry(l, h),
  new THREE.MeshLambertMaterial({ map: texteTexture(texte, fond, encre, 512, Math.round(512 * h / l)) }));

/* ---------- Personnages ---------- */
function personnage({ peau, haut, manches = haut, bas, chaussures, cheveux, courtes = false }) {
  const g = new THREE.Group(), os = {};
  os.corps = noeud(g, 0, .92, 0);
  piece(os.corps, ronde(.4, .22, .25, .07), bas, 0, 0, 0);
  piece(os.corps, ronde(.46, .56, .27, .09), haut, 0, .33, 0);
  piece(os.corps, cyl(.065, .075, .14), peau, 0, .64, 0);
  os.tete = noeud(os.corps, 0, .68, 0);
  piece(os.tete, ronde(.27, .32, .28, .1), peau, 0, .15, 0);
  for (const s of [-1, 1]) {
    piece(os.tete, new THREE.SphereGeometry(.021, 12, 8), '#1c1a1e', s * .063, .165, .138);
    piece(os.tete, boite(.06, .014, .012), cheveux, s * .063, .213, .139);
    piece(os.tete, new THREE.SphereGeometry(.036, 10, 8), peau, s * .138, .145, 0);
  }
  piece(os.tete, ronde(.04, .06, .05, .012), peau, 0, .125, .147);
  piece(os.tete, boite(.08, .013, .01), '#8c4a43', 0, .064, .14);
  for (const [n, s] of [['G', 1], ['D', -1]]) {
    const b = os['bras' + n] = noeud(os.corps, s * .285, .54, 0);
    piece(b, new THREE.CapsuleGeometry(.068, .17, 5, 12), manches, 0, -.12, 0);
    const c = os['coude' + n] = noeud(b, 0, -.27, 0);
    piece(c, new THREE.CapsuleGeometry(.054, .17, 5, 12), courtes ? peau : manches, 0, -.1, 0);
    const m = noeud(c, 0, -.27, 0); piece(m, ronde(.09, .12, .07, .025), peau);
    os['main' + n] = m;
    const j = os['jambe' + n] = noeud(g, s * .115, .9, 0);
    piece(j, new THREE.CapsuleGeometry(.092, .27, 5, 12), bas, 0, -.2, 0);
    const k = os['genou' + n] = noeud(j, 0, -.42, 0);
    piece(k, new THREE.CapsuleGeometry(.076, .24, 5, 12), bas, 0, -.18, 0);
    piece(k, ronde(.15, .14, .29, .045), chaussures, 0, -.41, .045);
  }
  g.userData = { os, phase: Math.random() * 6 };
  return g;
}

/** chef = le joueur (képi) ; sinon collègue (calot). */
export function creerGendarme({ peau = '#e2b08e', cheveux = '#3a2a20', chef = false, chignon = false } = {}) {
  const g = personnage({ peau, cheveux, haut: '#86b7e0', bas: '#16224a', chaussures: '#12131a', courtes: true });
  const { corps, tete, jambeG, jambeD, genouG, genouD } = g.userData.os;
  // Gilet, marquage dorsal, ceinturon
  piece(corps, ronde(.5, .44, .34, .09), '#121c3f', 0, .33, 0);
  const dos = pancarte('GENDARMERIE', '#121c3f', '#ffffff', .4, .1); dos.position.set(0, .42, -.1715); dos.rotation.y = Math.PI; corps.add(dos);
  const av = pancarte('GENDARMERIE', '#121c3f', '#ffffff', .22, .055); av.position.set(.09, .43, .1715); corps.add(av);
  for (const x of [-.13, .13]) piece(corps, ronde(.13, .13, .06, .02), '#1c2a58', x, .23, .18);
  piece(corps, ronde(.43, .07, .3, .03), '#0b0d14', 0, .07, 0);
  for (const [x, z] of [[.2, .06], [-.2, .06], [.12, -.15], [-.12, -.15]]) piece(corps, ronde(.09, .11, .07, .02), '#0b0d14', x, .04, z);
  // Bande bleu clair du pantalon
  [[jambeG, genouG, 1], [jambeD, genouD, -1]].forEach(([j, k, s]) => {
    piece(j, boite(.012, .38, .035), '#7fb4e2', s * .09, -.2, 0); piece(k, boite(.012, .28, .035), '#7fb4e2', s * .074, -.18, 0);
  });
  piece(tete, ronde(.285, .15, .2, .06), cheveux, 0, .2, -.055);
  if (chignon) piece(tete, new THREE.SphereGeometry(.065, 14, 10), cheveux, 0, .16, -.185);
  if (chef) { // képi
    piece(tete, cyl(.158, .16, .13, 28), '#111a3a', 0, .34, -.005);
    piece(tete, cyl(.15, .158, .012, 28), '#86b7e0', 0, .41, -.005);
    piece(tete, cyl(.1625, .1625, .026, 28), '#e9ecf2', 0, .292, -.005);
    const v = piece(tete, new THREE.CylinderGeometry(.165, .175, .014, 24, 1, false, -1.15, 2.3), '#07080d', 0, .272, .035); v.rotation.x = .2; v.scale.z = 1.25;
    piece(tete, new THREE.SphereGeometry(.022, 10, 8), '#f1f3f7', 0, .35, .155);
  } else { // calot
    const c = piece(tete, ronde(.2, .11, .31, .045), '#111a3a', 0, .335, 0); c.rotation.x = -.08;
    piece(tete, ronde(.21, .022, .315, .009), '#86b7e0', 0, .315, 0).rotation.x = -.08;
  }
  return g;
}

export function creerHabitant({ peau, cheveux, haut, bas, chaussures, coiffure, detail }) {
  const g = personnage({ peau, cheveux, haut, bas, chaussures }), { corps, tete } = g.userData.os;
  if (coiffure === 'longs') {
    piece(tete, ronde(.31, .17, .3, .08), cheveux, 0, .27, -.025);
    piece(tete, ronde(.31, .4, .13, .06), cheveux, 0, .1, -.115);
  } else {
    piece(tete, ronde(.29, .13, .29, .06), cheveux, 0, .285, -.012);
    piece(tete, ronde(.285, .2, .12, .05), cheveux, 0, .2, -.09);
  }
  piece(corps, boite(.012, .5, .01), detail, 0, .33, .137);            // fermeture éclair
  piece(corps, ronde(.34, .12, .17, .05), haut, 0, .585, -.06);        // capuche
  for (const s of [-1, 1]) piece(corps, boite(.012, .16, .01), detail, s * .06, .5, .138);
  return g;
}

export function creerPetiteCarte(texte, fond) {
  return new THREE.Mesh(boite(.17, .107, .004), [0, 1, 2, 3, 4, 5].map(i => i < 4 ? mat(fond) : new THREE.MeshBasicMaterial({ map: texteTexture(texte, fond, '#14224a', 256, 160) })));
}

/* ---------- Immeubles ---------- */
function facade(mur, menuiserie, graine) {
  const T = 128, N = 4, c = document.createElement('canvas'); c.width = c.height = T * N;
  const x = c.getContext('2d'); let r = graine; const alea = () => (r = (r * 16807) % 2147483647) / 2147483647;
  x.fillStyle = mur; x.fillRect(0, 0, T * N, T * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const X = i * T, Y = j * T;
    x.fillStyle = '#0000001c'; x.fillRect(X, Y, T, 5); x.fillRect(X, Y, 2, T);
    x.fillStyle = menuiserie; x.fillRect(X + 26, Y + 26, 76, 72);
    x.fillStyle = ['#34506b', '#3f6283', '#2b4259', '#f3d58c'][Math.min(3, alea() * 3.4 | 0)]; x.fillRect(X + 32, Y + 32, 64, 60);
    x.fillStyle = '#ffffff2e'; x.beginPath(); x.moveTo(X + 32, Y + 92); x.lineTo(X + 72, Y + 32); x.lineTo(X + 88, Y + 32); x.lineTo(X + 48, Y + 92); x.fill();
    if (alea() < .35) { x.fillStyle = ['#ffffffd0', '#e8b9a0', '#b9cfe0'][alea() * 3 | 0]; x.fillRect(X + 32, Y + 32, 20, 60); }
    if (alea() < .3) { x.fillStyle = '#e9e6de'; x.fillRect(X + 32, Y + 32, 64, 18 + alea() * 34); }
    x.fillStyle = menuiserie; x.fillRect(X + 62, Y + 32, 4, 60);
    x.fillStyle = '#00000030'; x.fillRect(X + 22, Y + 98, 84, 6);
  }
  return c;
}
/** Immeuble l×p (x×z), n étages de 3 m. La face d'entrée est orientée vers +Z. */
export function creerImmeuble({ l, p, n, mur, accent, nom, graine = 7, balcons = true }) {
  const g = new THREE.Group(), h = n * 3, rdc = 3.4, img = facade(mur, '#f4f1ea', graine * 7919);
  const face = larg => {
    const t = new THREE.CanvasTexture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    t.repeat.set(Math.round(larg / 3) / 4, n / 4); return new THREE.MeshLambertMaterial({ map: t });
  };
  const a = face(l), b = face(p), toit = mat('#8d8f94');
  piece(g, boite(l, h, p), mur, 0, rdc + h / 2, 0).material = [b, b, toit, toit, a, a];
  piece(g, boite(l + .1, rdc, p + .1), accent, 0, rdc / 2, 0);
  piece(g, boite(l + .5, .7, p + .5), '#f0ece3', 0, rdc + h + .1, 0);
  piece(g, boite(4, 2.4, 3.4), '#c9c5bc', l * .18, rdc + h + 1.5, 0);
  piece(g, cyl(.05, .05, 4, 6), '#555', -l * .25, rdc + h + 2.3, 0);
  // Hall d'entrée
  piece(g, boite(4.4, 2.9, .3), '#f0ece3', 0, 1.45, p / 2 + .1);
  piece(g, boite(3.4, 2.5, .3), '#2f4a63', 0, 1.27, p / 2 + .16);
  piece(g, boite(.08, 2.5, .34), '#f0ece3', 0, 1.27, p / 2 + .17);
  piece(g, boite(5.4, .22, 1.7), '#f0ece3', 0, 3.02, p / 2 + .85);
  if (nom) { const s = pancarte(nom, '#0f1d45', '#ffffff', 3.4, .62); s.position.set(0, 3.5, p / 2 + 1.2); g.add(s); piece(g, boite(3.5, .72, .08), '#0f1d45', 0, 3.5, p / 2 + 1.15); }
  for (let x = 4.5; x < l / 2 - 1; x += 3) for (const s of [-1, 1]) piece(g, boite(1.7, 1, .12), '#e8e3d8', s * x, 2.1, p / 2 + .05);
  if (balcons) {
    const col = Math.round(l / 3), k = [];
    for (let i = 0; i < col; i++) if (i % 3 === 1) for (let e = 0; e < n; e++) k.push([(i + .5) * l / col - l / 2, rdc + e * 3 + .55]);
    const im = new THREE.InstancedMesh(boite(2.7, 1.05, 1.1), mat(accent), k.length), M = new THREE.Matrix4();
    k.forEach(([x, y], i) => im.setMatrixAt(i, M.makeTranslation(x, y, p / 2 + .5))); im.castShadow = im.receiveShadow = true; g.add(im);
  }
  return g;
}
export function creerCommerces(enseignes) {
  const g = new THREE.Group(), l = enseignes.length * 7;
  piece(g, boite(l, 4.6, 10), '#efe6d6', 0, 2.3, 0); piece(g, boite(l + .6, .4, 10.6), '#8d8f94', 0, 4.75, 0);
  enseignes.forEach(([t, c], i) => {
    const x = (i + .5) * 7 - l / 2;
    piece(g, boite(5.6, 2.4, .12), '#36536e', x, 1.45, 5.03); piece(g, boite(.1, 2.4, .16), '#fff', x + 1, 1.45, 5.05);
    piece(g, boite(6.2, .9, .16), c, x, 3.55, 5.06);
    const s = pancarte(t, c, '#ffffff', 5.6, .8); s.position.set(x, 3.55, 5.16); g.add(s);
    const a = piece(g, boite(6.2, .1, 1.7), c, x, 2.85, 5.75); a.rotation.x = .3;
  });
  return g;
}

/* ---------- Mobilier urbain ---------- */
export function creerArbre(e = 1) {
  const g = new THREE.Group(); piece(g, cyl(.13, .2, 2.4, 9), '#7b563c', 0, 1.2, 0);
  const s = new THREE.IcosahedronGeometry(1, 1), F = c => cacheMat['f' + c] ??= new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  for (const [x, y, z, r, c] of [[0, 3.3, 0, 1.5, '#4f9a4b'], [.85, 2.8, .4, 1, '#5fae55'], [-.8, 2.95, -.3, 1.05, '#448a45'], [.1, 4.3, -.1, 1, '#6bbb5d']]) piece(g, s, F(c), x, y, z).scale.setScalar(r);
  g.scale.setScalar(e); return g;
}
export function creerBanc() {
  const g = new THREE.Group();
  for (const z of [-.18, 0, .18]) piece(g, boite(2, .06, .15), '#b9743f', 0, .47, z);
  for (const y of [.72, .9]) piece(g, boite(2, .14, .05), '#b9743f', 0, y, -.29);
  for (const x of [-.8, .8]) { piece(g, boite(.08, .46, .5), '#2d3342', x, .23, 0); piece(g, boite(.08, .55, .06), '#2d3342', x, .7, -.33); }
  return g;
}
export function creerLampadaire() {
  const g = new THREE.Group(); piece(g, cyl(.06, .1, 5.4, 10), '#2d3a4d', 0, 2.7, 0);
  piece(g, boite(.1, .1, 1.2), '#2d3a4d', 0, 5.4, .5); piece(g, boite(.26, .1, .6), '#fff3cf', 0, 5.34, 1); return g;
}
export function creerJardiniere() {
  const g = new THREE.Group(); piece(g, boite(3, .7, 3), '#d9d2c4', 0, .35, 0); piece(g, boite(2.6, .1, 2.6), '#6b4c35', 0, .7, 0);
  const a = creerArbre(.95); a.position.y = .6; g.add(a); return g;
}
export function creerVoiture(c, gendarmerie = false) {
  const g = new THREE.Group();
  piece(g, ronde(1.8, .7, 4.2, .16), c, 0, .68, 0); piece(g, ronde(1.56, .66, 2.2, .18), '#22303f', 0, 1.25, -.2); piece(g, ronde(1.5, .1, 1.7, .04), c, 0, 1.56, -.2);
  for (const x of [-.82, .82]) for (const z of [-1.3, 1.3]) { const r = piece(g, cyl(.35, .35, .26, 20), '#15161b', x, .35, z); r.rotation.z = Math.PI / 2; const j = piece(g, cyl(.18, .18, .28, 12), '#c9ced6', x, .35, z); j.rotation.z = Math.PI / 2; }
  for (const x of [-.6, .6]) { piece(g, boite(.36, .16, .06), '#fff6d8', x, .78, 2.1); piece(g, boite(.36, .14, .06), '#d32c36', x, .78, -2.1); }
  if (gendarmerie) {
    piece(g, boite(1.1, .13, .3), '#2f7bff', 0, 1.68, -.1);
    for (const s of [-1, 1]) {
      const t = pancarte('GENDARMERIE', '#ffffff', '#16327e', 2.5, .3); t.position.set(s * .912, .78, 0); t.rotation.y = s * Math.PI / 2; g.add(t);
    }
  }
  return g;
}
/** Voiture vitrée, vitres avant baissées. Sièges avant à x = +/-0,4 (conducteur à gauche, donc +X), z = 0. */
export function creerVoitureOccupee(c) {
  const g = new THREE.Group(), verre = new THREE.MeshLambertMaterial({ color: '#a9d3ea', transparent: true, opacity: .28, depthWrite: false });
  const vitre = (l, h, p, x, y, z) => { const v = piece(g, boite(l, h, p), verre, x, y, z); v.castShadow = false; return v; };
  piece(g, ronde(1.8, .7, 4.65, .16), c, 0, .68, -.175);
  piece(g, ronde(1.62, .09, 2.1, .04), c, 0, 1.76, -.42);
  for (const s of [-1, 1]) {
    const a = piece(g, boite(.07, .9, .08), c, s * .76, 1.38, .85); a.rotation.x = -.52;
    piece(g, boite(.07, .74, .1), c, s * .78, 1.38, -.42); const b = piece(g, boite(.07, .82, .12), c, s * .76, 1.37, -1.56); b.rotation.x = .3;
    vitre(.02, .66, 1, s * .78, 1.37, -.97);
    piece(g, ronde(.12, .14, .2, .04), c, s * .97, 1.12, .82);                         // rétroviseurs
    piece(g, ronde(.46, .62, .14, .05), '#2b2f3a', s * .4, 1.12, -.27); piece(g, ronde(.24, .16, .1, .04), '#2b2f3a', s * .4, 1.52, -.27);
    piece(g, boite(.36, .16, .06), new THREE.MeshBasicMaterial({ color: '#fffbe0' }), s * .6, .78, 2.15);
    piece(g, boite(.36, .14, .06), new THREE.MeshBasicMaterial({ color: '#ff3a3a' }), s * .6, .78, -2.5);
    for (const z of [-1.75, 1.35]) { piece(g, cyl(.35, .35, .26, 20), '#15161b', s * .82, .35, z).rotation.z = Math.PI / 2; piece(g, cyl(.18, .18, .28, 12), '#c9ced6', s * .82, .35, z).rotation.z = Math.PI / 2; }
  }
  vitre(1.46, .82, .02, 0, 1.38, .85).rotation.x = -.52; vitre(1.46, .76, .02, 0, 1.37, -1.56).rotation.x = .3;
  piece(g, boite(1.5, .1, .3), '#2b2f3a', 0, 1.06, .85);
  const v = piece(g, new THREE.TorusGeometry(.17, .02, 8, 24), '#15161b', .4, 1.12, .55); v.rotation.x = -.45;
  piece(g, cyl(.045, .045, .2, 10), '#777', -.55, .36, -2.55).rotation.x = Math.PI / 2;  // pot d'échappement
  return g;
}
export function creerJeux() {
  const g = new THREE.Group();
  piece(g, cyl(5.2, 5.2, .06, 40), '#e0906a', 0, .03, 0);
  for (const x of [-.8, .8]) for (const z of [-.8, .8]) piece(g, boite(.12, 2.6, .12), '#2f6fb7', x - 1.6, 1.3, z);
  piece(g, boite(1.8, .12, 1.8), '#f2c230', -1.6, 1.4, 0); const to = piece(g, new THREE.ConeGeometry(1.5, 1, 4), '#e3323f', -1.6, 3.1, 0); to.rotation.y = Math.PI / 4;
  const t = piece(g, boite(2.8, .08, .8), '#f2c230', .5, .75, 0); t.rotation.z = -.5;
  for (const z of [-.42, .42]) { const b = piece(g, boite(2.8, .24, .05), '#e3323f', .5, .85, z); b.rotation.z = -.5; }
  return g;
}
export function creerTerrain() {
  const g = new THREE.Group(); piece(g, boite(16, .05, 11), '#3f7f9e', 0, .025, 0);
  const L = (l, p, x, z) => piece(g, boite(l, .02, p), '#fff', x, .055, z);
  L(15, .1, 0, 5); L(15, .1, 0, -5); L(.1, 10, 7.5, 0); L(.1, 10, -7.5, 0); L(.1, 10, 0, 0);
  for (const s of [-1, 1]) {
    piece(g, cyl(.09, .11, 3.6, 10), '#2d3342', s * 7.7, 1.8, 0); piece(g, boite(.08, 1.1, 1.7), '#fff', s * 7.3, 3.3, 0);
    const c = piece(g, new THREE.TorusGeometry(.26, .03, 8, 20), '#e3323f', s * 6.95, 3, 0); c.rotation.x = Math.PI / 2;
  }
  return g;
}

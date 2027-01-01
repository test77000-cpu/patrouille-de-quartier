// Chargement des modèles préparés dans Blender (dossier modeles/) et pilotage de leurs squelettes.
// Personnages : corps, visages, cheveux et vêtements MakeHuman (extension MPFB) ; uniforme et décor modélisés par script (dossier blender/).
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';

const PERSONNES = ['chef', 'collegue_d', 'collegue_g', 'immeuble', 'place', 'conducteur', 'passager', 'mari', 'epouse', 'victime', 'voisin', 'suspect', 'promeneur', 'jeune'];
const VOITURE = 'patrouille'; // voiture de gendarmerie
const TEXTURES = ['herbe', 'bitume', 'pave', 'dalle', 'facade', 'herbe_n', 'bitume_n', 'pave_n', 'dalle_n', 'enduit_n'];
const modeles = {}, textures = {};
/** Vrai si les modèles Blender sont prêts ; sinon le jeu garde ses modèles simples. */
export let pret = false;
export const decor = nom => (modeles.decor.getObjectByName(nom) ?? modeles.armes.getObjectByName(nom));

/** Charge tout ; avancement(0..1) est appelé au fil des octets reçus. */
export async function charger(avancement) {
  const recu = {}, taille = { decor: 2e6, armes: 6e5, [VOITURE]: 3.2e6 }, noms = [...PERSONNES, 'decor', 'armes', VOITURE];
  const suivi = () => avancement(Math.min(1, noms.reduce((s, n) => s + (recu[n] ?? 0), 0) / noms.reduce((s, n) => s + (taille[n] ?? 1.1e6), 0)));
  // Les images des .glb passent par des balises <img> (blob:) : fetch(blob:) est interdit dans certains cadres.
  const lire = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'images' }; });
  const image = new THREE.TextureLoader();
  try {
    await Promise.all([
      ...noms.map(async n => {
        const r = await fetch(`modeles/${n}.glb`); if (!r.ok) throw new Error(`modeles/${n}.glb : ${r.status}`);
        const flux = r.body?.getReader(), morceaux = [];
        if (flux) for (let l; !(l = await flux.read()).done;) { morceaux.push(l.value); recu[n] = (recu[n] ?? 0) + l.value.length; taille[n] = Math.max(taille[n] ?? 1.1e6, recu[n]); suivi(); }
        const o = await new Blob(flux ? morceaux : [await r.arrayBuffer()]).arrayBuffer();
        modeles[n] = (await lire.parseAsync(o, '')).scene; taille[n] = recu[n]; suivi();
      }),
      ...TEXTURES.map(async n => {
        const t = textures[n] = await image.loadAsync(`modeles/textures/${n}.webp`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!n.endsWith('_n')) t.colorSpace = THREE.SRGBColorSpace;
      }),
    ]);
    pret = true;
  } catch (e) { console.warn('Modèles Blender indisponibles, modèles simples utilisés.', e); }
}
/** Texture répétée (rx × ry fois). */
export function texture(nom, rx, ry) { const t = textures[nom].clone(); t.repeat.set(rx, ry); return t; }
export const sol = (nom, rx, ry, relief = 1) => new THREE.MeshStandardMaterial({ map: texture(nom, rx, ry), normalMap: texture(nom + '_n', rx, ry), normalScale: new THREE.Vector2(relief, relief), roughness: .95 });

/* ---------- Personnages ---------- */
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
/** Articulation du jeu -> os du squelette « game_engine » de MPFB. */
const OS = {
  bassin: 'pelvis', corps: 'spine_01', tete: 'head', brasG: 'upperarm_l', brasD: 'upperarm_r', coudeG: 'lowerarm_l', coudeD: 'lowerarm_r',
  jambeG: 'thigh_l', jambeD: 'thigh_r', genouG: 'calf_l', genouD: 'calf_r', piedG: 'foot_l', piedD: 'foot_r', orteilG: 'ball_l', orteilD: 'ball_r',
};
/** ecart : distance des bras au corps (plus grande avec le gilet et le ceinturon). */
export function personnage(nom, ecart = .05) {
  const g = new THREE.Group(), racine = modeles[nom], os = {}, liens = []; g.add(racine);
  racine.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.4);
    if (o.material.map) o.material.map.anisotropy = 4;
    if (o.material.alphaTest) o.material.alphaTest = .4, o.castShadow = !/cils|eyebrow/.test(o.material.name);
  });
  const b = n => racine.getObjectByName(n), monde = n => b(n).getWorldPosition(V());
  racine.updateMatrixWorld(true);
  const solPied = monde('foot_l').y;
  /** Tourne un os (rotation q exprimée dans le repère du modèle). */
  const tourner = (n, q) => { const o = b(n), p = o.parent.getWorldQuaternion(Q()), w = o.getWorldQuaternion(Q()); o.quaternion.copy(p.invert().multiply(q).multiply(w)); o.updateMatrixWorld(true); };
  const viser = (n, bout, x, y, z) => tourner(n, Q().setFromUnitVectors(monde(bout).sub(monde(n)).normalize(), V().set(x, y, z).normalize()));
  // Pose de repos : MakeHuman livre un corps bras écartés ; on les ramène le long du corps.
  for (const [c, s] of [['l', 1], ['r', -1]]) {
    viser('upperarm_' + c, 'lowerarm_' + c, s * ecart, -1, -.04); viser('lowerarm_' + c, 'hand_' + c, s * (ecart - .06), -1, .1); viser('hand_' + c, 'middle_01_' + c, s * -.02, -1, .1);
    viser('thigh_' + c, 'calf_' + c, s * .05, -1, .01);
    const pied = b('foot_' + c).getWorldQuaternion(Q()), avant = Q().copy(pied); viser('calf_' + c, 'foot_' + c, s * .02, -1, -.05);
    tourner('foot_' + c, Q().setFromAxisAngle(V().set(0, 1, 0), s * .06).multiply(avant.multiply(b('foot_' + c).getWorldQuaternion(Q()).invert())));
    const axe = monde('index_01_' + c).sub(monde('pinky_01_' + c)).normalize(), dir = monde('middle_02_' + c).sub(monde('middle_01_' + c));
    if (V().crossVectors(axe, dir).x * s > 0) axe.negate();
    // Main détendue : doigts serrés les uns contre les autres et un peu repliés, pouce le long de l'index.
    const tient = V().copy(dir).normalize();
    for (const [d, a, e] of [['index', .2, .1], ['middle', .28, 0], ['ring', .34, -.06], ['pinky', .4, -.14]]) {
      viser(`${d}_01_${c}`, `${d}_02_${c}`, tient.x, tient.y, tient.z + e * .5);
      for (const i of [1, 2, 3]) tourner(`${d}_0${i}_${c}`, Q().setFromAxisAngle(axe, i === 2 ? a * 1.5 : a));
    }
    viser('thumb_01_' + c, 'thumb_02_' + c, s * -.45, -1, .5); viser('thumb_02_' + c, 'thumb_03_' + c, s * -.2, -1, .12); tourner('thumb_03_' + c, Q().setFromAxisAngle(V().set(1, 0, 0), .15));
  }
  // Poing droit : les mêmes doigts, refermés autour d'un manche. serrer(0 à 1) passe de la main détendue au poing.
  const phalanges = ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap(d => [1, 2, 3].map(i => `${d}_0${i}_r`)), ouvert = phalanges.map(n => b(n).quaternion.clone());
  for (const d of ['index', 'middle', 'ring', 'pinky']) for (const [i, a] of [[1, .75], [2, .95], [3, .6]]) tourner(`${d}_0${i}_r`, Q().setFromAxisAngle(V().set(0, 0, 1), a));
  viser('thumb_01_r', 'thumb_02_r', .75, -1, .45); viser('thumb_02_r', 'thumb_03_r', .9, -.8, -.35); tourner('thumb_03_r', Q().setFromAxisAngle(V().set(0, 1, 0), .5));
  const ferme = phalanges.map(n => b(n).quaternion.clone()), serrer = k => phalanges.forEach((n, i) => b(n).quaternion.slerpQuaternions(ouvert[i], ferme[i], k)); racine.updateMatrixWorld(true);
  // Creux du poing fermé, dans le repère de l'os de la main : le manche passe au milieu des doigts repliés, de l'auriculaire vers l'index.
  const creux = d => { const [p, q, t] = [1, 2, 3].map(i => monde(`${d}_0${i}_r`)), bout = t.clone().addScaledVector(t.clone().sub(q), .85); return p.clone().add(q).add(t).add(bout).multiplyScalar(.25); };
  const poing = (() => {
    const i = creux('index'), a = creux('pinky'), centre = creux('middle').add(creux('ring')).multiplyScalar(.5), z = i.sub(a).normalize(), dos = centre.clone().sub(monde('middle_02_r').add(monde('ring_02_r')).multiplyScalar(.5)); // dos de la lame du côté de la paume
    const x = V().crossVectors(dos, z).normalize(), y = V().crossVectors(z, x), o = new THREE.Matrix4().makeBasis(x, y, z).setPosition(centre); return b('hand_r').matrixWorld.clone().invert().multiply(o);
  })();
  serrer(0); racine.updateMatrixWorld(true);
  const bas = solPied - monde('foot_l').y, hanche = monde('thigh_l').y + bas;
  const L1 = monde('thigh_l').distanceTo(monde('calf_l')), L2 = monde('calf_l').distanceTo(monde('foot_l'));
  const HC = solPied, AV = Math.max(.08, monde('ball_l').z - monde('foot_l').z), AR = .055; // cheville : hauteur, distance à l'avant du pied et au talon
  for (const [j, n] of Object.entries(OS)) {
    os[j] = new THREE.Object3D();
    liens.push([b(n), b(n).parent.getWorldQuaternion(Q()).invert(), os[j].quaternion, b(n).getWorldQuaternion(Q())]);
  }
  for (const [c, s] of [['l', 'G'], ['r', 'D']]) { const m = os['main' + s] = new THREE.Group(), o = b('hand_' + c); m.quaternion.copy(o.getWorldQuaternion(Q()).invert()); m.position.copy(o.worldToLocal(monde('middle_01_' + c))); o.add(m); }
  os.corps.position.y = .92;
  g.userData = { os, serrer, tenir: o => { b('hand_r').add(o); poing.decompose(o.position, o.quaternion, o.scale); }, phase: Math.random() * 6, hanche, jambe: L1 + L2, taille: monde('head').y + bas };
  // Avant chaque image, les articulations du jeu sont recopiées sur le squelette.
  const maj = racine.updateMatrixWorld;
  racine.updateMatrixWorld = function (force) {
    const u = g.userData, n = u.marche ?? 0;
    /** Hauteur de hanche nécessaire pour que cette jambe touche le sol, par le talon ou par l'avant du pied. */
    const pose = c => {
      const a = os['jambe' + c].rotation.x, t = a + os['genou' + c].rotation.x, P = os['pied' + c].rotation;
      const plat = u.couche > .5 ? 1.1 : u.assis ? .25 : Math.max(-.75, Math.min(.6, -t * (u.enLair ? .4 : .8))); // immobile, le pied reste à peu près à plat
      P.x = plat + ((u['cheville' + c] ?? 0) - plat) * n; const f = t + P.x; os['orteil' + c].rotation.x = -Math.max(0, Math.min(.65, f)) * n;
      return L1 * Math.cos(a) + L2 * Math.cos(t) + HC * Math.cos(f) + Math.max(-AR * Math.sin(f), AV * Math.sin(f));
    };
    const h = Math.max(pose('G'), pose('D'));
    racine.position.y = bas + (u.assis || u.enLair ? 0 : (h - L1 - L2 - HC) * (1 - (u.couche ?? 0))) + (os.corps.position.y - .92) * .3;
    for (const [o, p, q, r] of liens) o.quaternion.copy(p).multiply(q).multiply(r);
    maj.call(this, true);
  };
  return g;
}

/* ---------- Voiture de gendarmerie ---------- */
/** Voiture vitrée, sièges visibles. userData.rouler(distance, braquage) fait tourner les roues. */
export function voitureGendarmerie() {
  const g = new THREE.Group(), r = modeles[VOITURE], roues = []; g.add(r);
  r.traverse(o => {
    if (!o.isMesh) return; const m = o.material; o.castShadow = o.receiveShadow = m.name !== 'verre' && !m.name.startsWith('texte'); if (m.map) m.map.anisotropy = 8;
    if (m.name === 'verre') { o.renderOrder = 2; m.depthWrite = false; } else if (m.name.startsWith('texte')) { o.renderOrder = 1; m.depthWrite = false; }
    if (m.name === 'caisse') m.alphaTest = .5;
  });
  const caisse = r.getObjectByName('patrouille_caisse'), dedans = new THREE.Mesh(caisse.geometry, new THREE.MeshBasicMaterial({ map: caisse.material.map, alphaTest: .5, color: '#1b1e25', side: THREE.BackSide })); caisse.add(dedans); // garniture sombre, vue par les vitres
  for (const n of ['avg', 'avd', 'arg', 'ard']) { const o = r.getObjectByName('patrouille_roue_' + n); o.rotation.order = 'YXZ'; roues.push(o); }
  g.userData.rouler = (d, braque = 0) => roues.forEach((o, i) => { o.rotation.x += d / .377; if (i < 2) o.rotation.y = braque; });
  return g;
}

/* ---------- Décor ---------- */
/** Copie d'un objet du décor. teintes : { nomDeMatériau: couleur | matériau }. */
const teintees = {};
export function teinte(m, teintes = {}) {
  const c = teintes[m.name]; if (!c) return m; if (c.isMaterial) return c;
  return teintees[m.name + c] ??= (() => { const n = m.clone(); n.color.set(c); return n; })();
}
export function copie(nom, teintes, ombre = true) {
  const o = decor(nom).clone(); o.position.set(0, 0, 0);
  o.traverse(m => { if (m.isMesh) { m.material = teinte(m.material, teintes); m.receiveShadow = true; m.castShadow = ombre && !m.material.transparent; } });
  const g = new THREE.Group(); g.add(o); return g;
}
/** Le même objet posé à plusieurs endroits, en une seule passe de dessin par matériau. */
export function serie(nom, matrices, teintes, ombre) {
  const g = new THREE.Group();
  decor(nom).traverse(m => {
    if (!m.isMesh) return; const i = new THREE.InstancedMesh(m.geometry, teinte(m.material, teintes), matrices.length);
    matrices.forEach((M, k) => i.setMatrixAt(k, M)); i.receiveShadow = true; i.castShadow = !!ombre; g.add(i);
  });
  return g;
}

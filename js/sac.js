// Le sac à dos de l'homme recherché : porté sur le dos, puis posé ouvert au sol avec les bijoux volés.
import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
const TOILE = mat('#566252'), SOMBRE = mat('#3b4438'), FOND = mat('#15181a'), OR = mat('#f0b93a', { roughness: .22, metalness: .85, emissive: '#6b4300', emissiveIntensity: .5 }), ARGENT = mat('#e3e8ee', { roughness: .2, metalness: .8, emissive: '#3a4048', emissiveIntensity: .5 }), PERLE = mat('#fbf4e8', { roughness: .25 });
const ajoute = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
/** Coussin : rectangle arrondi, épais de p, centré. */
function coussin(l, h, p, r) {
  const b = Math.min(.03, p * .3), s = new THREE.Shape(), x = l / 2 - b, y = h / 2 - b; s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return new THREE.ExtrudeGeometry(s, { depth: p - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 8 }).translate(0, 0, -p / 2 + b);
}
/** Bretelle plate le long d'une courbe. */
function bretelle(points) { const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); return new THREE.TubeGeometry(c, 40, .02, 8); }

/** m : le personnage qui le porte, dans sa pose de repos. */
export function creerSac(m) {
  const porte = new THREE.Group(), ouvert = new THREE.Group(), e = (m.userData.taille ?? 1.6) / 1.6; // hauteur de la tête
  ajoute(porte, coussin(.3, .44, .17, .08), TOILE, 0, 1.22, -.22); ajoute(porte, coussin(.23, .2, .07, .05), SOMBRE, 0, 1.12, -.325); ajoute(porte, new THREE.TorusGeometry(.035, .008, 8, 20), SOMBRE, 0, 1.45, -.2);
  for (const s of [-1, 1]) ajoute(porte, bretelle([[s * .07, 1.4, -.15], [s * .11, 1.49, -.07], [s * .125, 1.485, .04], [s * .13, 1.38, .15], [s * .145, 1.22, .165], [s * .195, 1.1, .05], [s * .14, 1.06, -.15]]), SOMBRE);
  porte.scale.setScalar(e);
  // Ouvert, couché sur le dos : un bac de toile, son rabat replié, et les bijoux au fond
  { const contour = (T, l, h, r) => { const s = new T(); s.moveTo(-l + r, -h).lineTo(l - r, -h).quadraticCurveTo(l, -h, l, -h + r).lineTo(l, h - r * 1.6).quadraticCurveTo(l, h, l - r * 1.6, h).lineTo(-l + r * 1.6, h).quadraticCurveTo(-l, h, -l, h - r * 1.6).lineTo(-l, -h + r).quadraticCurveTo(-l, -h, -l + r, -h); return s; };
    const bord = contour(THREE.Shape, .175, .25, .07); bord.holes.push(contour(THREE.Path, .15, .225, .055)); const b = ajoute(ouvert, new THREE.ExtrudeGeometry(bord, { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .025, bevelSegments: 4, curveSegments: 10 }), TOILE, 0, .025, 0); b.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) ajoute(ouvert, bretelle([[s * .07, .05, -.25], [s * .16, .03, -.36], [s * .27, .025, -.3], [s * .29, .025, -.08], [s * .18, .03, .16]]), SOMBRE).visible = s > 0; } // le bord souple du sac et une bretelle
  ajoute(ouvert, new THREE.BoxGeometry(.33, .02, .46), FOND, 0, .03, 0); { const r = ajoute(ouvert, coussin(.34, .48, .05, .08), TOILE, -.35, .035, 0); r.rotation.set(-Math.PI / 2, 0, 0); const p = ajoute(ouvert, coussin(.23, .2, .05, .05), SOMBRE, -.36, .06, .1); p.rotation.x = -Math.PI / 2; } ajoute(ouvert, new THREE.TorusGeometry(.035, .008, 8, 20), SOMBRE, 0, .05, -.28).rotation.x = Math.PI / 2;
  const anneau = (m, r, e, x, z, y = .05, a = 0, b = 0) => { const o = ajoute(ouvert, new THREE.TorusGeometry(r, e, 10, 36), m, x, y, z); o.rotation.set(Math.PI / 2 + a, b, 0); return o; };
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; ajoute(ouvert, new THREE.SphereGeometry(.0085, 10, 8), PERLE, -.06 + Math.cos(a) * .07, .05, -.11 + Math.sin(a) * .09 + Math.cos(a * 2) * .012); } // collier de perles
  anneau(OR, .07, .005, .07, -.06); ajoute(ouvert, new THREE.OctahedronGeometry(.02), mat('#d8283c', { roughness: .1, metalness: .3, emissive: '#5a0410' }), .07, .06, .02); // chaîne et pendentif
  anneau(OR, .036, .006, -.08, .07, .06, .35); anneau(ARGENT, .034, .005, -.03, .12, .06, -.3, .2); anneau(OR, .013, .0035, .08, .1); anneau(ARGENT, .013, .0035, .11, .15); ajoute(ouvert, new THREE.OctahedronGeometry(.009), mat('#9fdcff', { roughness: .05, emissive: '#1b4a66' }), .08, .06, .087);
  { const c = ajoute(ouvert, new THREE.CylinderGeometry(.022, .022, .01, 28), OR, .02, .055, .18); ajoute(c, new THREE.CylinderGeometry(.018, .018, .002, 28), PERLE, 0, .006, 0); for (const s of [-1, 1]) ajoute(c, new THREE.BoxGeometry(.05, .004, .018), OR, s * .044, -.002, 0); } // montre
  const os = m.getObjectByName('spine_03') ?? m; m.updateMatrixWorld(true); m.add(porte); m.updateMatrixWorld(true); os.attach(porte); const pose = [porte.position.clone(), porte.quaternion.clone(), porte.scale.clone()]; let de = null, vers = null;
  return {
    /** Remis sur son dos. */
    porter() { ouvert.removeFromParent(); os.add(porte); porte.position.copy(pose[0]); porte.quaternion.copy(pose[1]); porte.scale.copy(pose[2]); porte.visible = true; },
    /** Emporté par la patrouille. */
    ranger() { ouvert.removeFromParent(); porte.visible = false; },
    poser(scene, x, z, cap) { scene.attach(porte); de = [porte.position.clone(), porte.quaternion.clone()]; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, cap, 0, 'YXZ')); vers = [new THREE.Vector3(0, -1.22 * e, .22 * e).applyQuaternion(q).add(new THREE.Vector3(x, .12, z)), q]; ouvert.position.set(x, .03, z); ouvert.rotation.y = cap; ouvert.visible = false; scene.add(ouvert); },
    /** k de 0 (sur le dos) à 1 (ouvert au sol). */
    avancer(k) { const t = Math.min(1, k / .8), s = t * t * (3 - 2 * t); porte.position.lerpVectors(de[0], vers[0], s); porte.quaternion.slerpQuaternions(de[1], vers[1], s); porte.visible = k < .9; ouvert.visible = !porte.visible; },
  };
}

// Conduite : la patrouille monte dans sa voiture, le joueur prend le volant, puis tout le monde redescend.
import { SIEGES, siegeGarde, asseoir, lever } from './trajet.js';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), amorti = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));
const EMPATTEMENT = 2.7, ESSIEU = 1.35, BRAQUAGE = .58, PORTEE = 2.9;

/** options : { patrouille, scene, camera, animer, premiere(), regard() -> { lacet, tangage }, choc() } */
export function creerVolant({ patrouille, scene, camera, animer, premiere, regard, choc }) {
  const V = { actif: false, arret: false, coince: 0 }; let eux = [], lieu = null, braque = 0, heurt = 0;
  /** Le joueur est-il assez près de la voiture pour y monter ? */
  V.pres = p => { const s = Math.sin(patrouille.cap), c = Math.cos(patrouille.cap), X = p.x - patrouille.x, Z = p.z - patrouille.z, l = X * c - Z * s, a = X * s + Z * c; return Math.hypot(Math.max(0, Math.abs(l) - .9), Math.max(0, Math.abs(a) - 2.2)) < PORTEE - .9; };
  /** gens : { m, joue } dans l'ordre chef, couverture, appui. captif : côté de la personne assise à l'arrière (0 : personne) ; l'appui, qui l'a menottée, la tient et ne conduit jamais.
      terrain : { gene(x, z, r) -> profondeur du choc (0 : libre), libre(x, z) -> peut-on y descendre ?, pietons() -> [{ x, z }], max }. */
  V.monter = (gens, captif, terrain) => {
    eux = gens; lieu = terrain; braque = heurt = 0; V.actif = true; V.arret = false; V.coince = 0; const S = SIEGES.map(s => ({ ...s })), j = gens.findIndex(e => e.joue);
    if (captif) S[2] = siegeGarde(captif); if (!S[j].tient) [S[1], S[j]] = [S[j], S[1]]; // le joueur conduit ; celui qui tenait le volant prend sa place
    eux.forEach((e, i) => { const u = e.m.userData; e.siege = S[i]; patrouille.m.add(e.m); u.assis = true; u.couche = 0; e.m.visible = true; e.m.position.set(S[i].x, u.hanche ? .67 - u.hanche : -.3, S[i].z); e.m.rotation.set(0, 0, 0); });
    Object.assign(patrouille, { etat: 'volant', calme: true, vitesse: 0 });
  };
  /** Le joueur tient la personne menottée à l'arrière : un collègue conduit. */
  V.passager = () => V.actif && !!eux.find(e => e.joue)?.siege.tient;
  /** On incarne un autre gendarme en roulant : il prend le volant, celui qui conduisait prend son siège. Celui qui tient quelqu'un reste à l'arrière. */
  V.incarner = m => {
    const a = eux.find(e => e.siege.volant), b = eux.find(e => e.m === m); for (const e of eux) { e.joue = e === b; e.m.visible = true; } if (b.siege.tient) return; [a.siege, b.siege] = [b.siege, a.siege];
    for (const e of [a, b]) { e.m.position.x = e.siege.x; e.m.position.z = e.siege.z; }
  };
  V.terrain = t => { lieu = t; };
  const enfonce = (x, z, cap) => { let p = 0; for (const k of [-1, 0, 1]) p += lieu.gene(x + Math.sin(cap) * k * 1.35, z + Math.cos(cap) * k * 1.35, .95); return p; };
  /** x : volant (droite positive), y : négatif pour avancer, positif pour freiner puis reculer. */
  V.avancer = (dt, t, { x, y }) => {
    const P = patrouille; let v = P.vitesse, s = Math.sin(P.cap), c = Math.cos(P.cap); if (V.arret) { x = 0; y = 0; v = amorti(v, 0, 5, dt); if (Math.abs(v) < .15) v = 0; }
    if (y < -.08) v = v < 0 ? Math.min(0, v + 9 * dt) : Math.min(Math.max(v, lieu.max * -y), v + 4.2 * -y * dt); else if (y > .08) v = v > .05 ? Math.max(0, v - 10 * y * dt) : Math.max(-3.5 * y, v - 3 * y * dt); else v -= Math.sign(v) * Math.min(Math.abs(v), 2 * dt);
    if (v > lieu.max) v = lieu.max;
    const pieton = v > 0 && lieu.pietons().some(q => { const X = q.x - P.x, Z = q.z - P.z, l = Math.abs(X * c - Z * s), a = X * s + Z * c; return l < 1.35 && a > 0 && a < 3.1 + v * v / 14; }); if (pieton) v = Math.max(0, v - 14 * dt); // elle s'arrête toujours devant quelqu'un
    braque = amorti(braque, -x * BRAQUAGE * (1 - .62 * Math.min(1, Math.abs(v) / 13)), 6, dt);
    let ax = P.x - s * ESSIEU, az = P.z - c * ESSIEU; const cap = angle(P.cap + Math.tan(braque) * v * dt / EMPATTEMENT); ax += Math.sin(cap) * v * dt; az += Math.cos(cap) * v * dt;
    const nx = ax + Math.sin(cap) * ESSIEU, nz = az + Math.cos(cap) * ESSIEU, avant = enfonce(P.x, P.z, P.cap), apres = enfonce(nx, nz, cap); heurt = Math.max(0, heurt - dt);
    if (apres > 0 && apres >= avant && v) { if (Math.abs(v) > 1.2 && !heurt) { choc(Math.min(1, Math.abs(v) / 8)); heurt = .5; } v = Math.abs(v) > 1 ? -v * .22 : 0; } else P.poser(nx, nz, cap);
    V.coince = y < -.3 && Math.abs(v) < .4 ? V.coince + dt : Math.max(0, V.coince - 3 * dt); V.coince = Math.min(V.coince, 2);
    P.vitesse = v; P.m.userData.rouler?.(v * dt, braque); for (const e of eux) asseoir(e, animer, dt, t);
    const o = eux.find(e => e.siege.volant).m.userData.os; o.brasG.rotation.x += braque * .35; o.brasD.rotation.x -= braque * .35; o.tete.rotation.y = braque * .7; // les mains suivent le volant
  };
  /** Fait descendre tout le monde. Renvoie [{ x, z, cap }, …], ou null s'il n'y a pas la place. */
  V.descendre = () => {
    const P = patrouille, s = Math.sin(P.cap), c = Math.cos(P.cap), prises = [];
    for (const e of eux) {
      const k = Math.sign(e.siege.x), a = e.siege.z < -.5 ? -.9 : .3; let bon = null;
      for (const [l, z] of [[k * 1.75, a], [k * 2.1, a], [k * 1.9, a - 1.2], [k * 1.9, a + 1.4], [-k * 1.75, a], [-k * 1.75, a - 1.2], [-k * 1.9, a + 1.4], [.5 * k, -3.5], [-.5 * k, -3.5], [.5 * k, 3.5], [-.5 * k, 3.5]]) { const x = P.x + l * c + z * s, Z = P.z - l * s + z * c; if (lieu.libre(x, Z) && prises.every(q => Math.hypot(q.x - x, q.z - Z) > .75)) { bon = { x, z: Z, cap: angle(P.cap + (Math.abs(l) > 1 ? Math.sign(l) * Math.PI / 2 : z < 0 ? Math.PI : 0)) }; break; } }
      if (!bon) return null; prises.push(bon);
    }
    V.ranger(); return prises;
  };
  V.ranger = () => { if (!V.actif) return; for (const e of eux) { lever(e.m, scene); e.m.visible = true; } V.actif = V.arret = false; eux = []; patrouille.vitesse = 0; patrouille.etat = 'garee'; patrouille.poser(patrouille.x, patrouille.z, patrouille.cap); };
  /** Caméra derrière la voiture, ou à la place du conducteur. degager(A, C) : part libre du trajet de la caméra. */
  V.cadrer = degager => {
    const etroit = innerWidth < innerHeight, un = premiere(), f = etroit ? 74 : un ? 70 : 62, r = regard(), P = patrouille; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } if (camera.view?.enabled) camera.clearViewOffset();
    const moi = eux.find(e => e.joue); moi.m.visible = !un;
    if (un) { const s = Math.sin(P.cap), c = Math.cos(P.cap), l = moi.siege.x, z = moi.siege.z + .1; camera.position.set(P.x + l * c + z * s, 1.42, P.z - l * s + z * c); camera.rotation.set(-r.tangage, r.lacet + (moi.siege.tient ?? 0) * .5, 0, 'YXZ'); return; } // à l'arrière, on est un peu tourné vers la personne menottée
    const d = etroit ? 9 : 7.2, tg = Math.max(.02, r.tangage + .12), h = Math.cos(tg), A = { x: P.x, y: 1.5, z: P.z }, C = { x: P.x + Math.sin(r.lacet) * d * h, y: 1.5 + Math.sin(tg) * d + .35, z: P.z + Math.cos(r.lacet) * d * h }, k = degager ? Math.max(.45, degager(A, C)) : 1;
    camera.position.set(A.x + (C.x - A.x) * k, A.y + (C.y - A.y) * k, A.z + (C.z - A.z) * k); camera.rotation.set(-tg, r.lacet, 0, 'YXZ');
  };
  return V;
}

/** Terrain simple : un grand rectangle { x0, x1, z0, z1 } et des obstacles (rectangles ou cercles). gene() : de combien un disque s'enfonce. */
export const geneDe = (bornes, obstacles) => (x, z, r) => {
  let p = Math.max(0, bornes.x0 + r - x) + Math.max(0, x - bornes.x1 + r) + Math.max(0, bornes.z0 + r - z) + Math.max(0, z - bornes.z1 + r);
  for (const o of obstacles) { if (o.r !== undefined) p += Math.max(0, o.r + r - Math.hypot(x - o.x, z - o.z)); else p += Math.max(0, r - Math.hypot(x - Math.max(o.x0, Math.min(o.x1, x)), z - Math.max(o.z0, Math.min(o.z1, z)))); }
  return p;
};

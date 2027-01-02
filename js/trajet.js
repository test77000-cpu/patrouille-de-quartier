// Début de partie : les trois gendarmes roulent jusqu'à la place, descendent de voiture et se mettent en formation.
import * as THREE from 'three';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), doux = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }, amorti = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));
/** Sièges, dans l'ordre des places (chef, couverture, appui). x : + vers la gauche ; pied : point au sol devant la portière. */
export const SIEGES = [{ x: -.4, z: -.03, pied: [-1.45, .25] }, { x: .4, z: -.03, volant: true, pied: [1.45, .25] }, { x: -.4, z: -.92, pied: [-1.45, -.85] }];
/** Banquette arrière, à côté de la personne menottée (assise du côté cote) : celui qui lui a passé les menottes la tient. */
export const siegeGarde = cote => ({ ...SIEGES[2], x: -cote * .4, tient: cote });
/** Pose assise ; e : { m, siege }. */
export function asseoir(e, animer, dt, t) {
  const o = e.m.userData.os, s = e.siege; animer(e.m, 0, dt, t); o.corps.rotation.x = -.1;
  for (const [n, c] of [['G', 1], ['D', -1]]) { o['jambe' + n].rotation.set(-1.42, 0, c * .07); o['genou' + n].rotation.x = .75; o['bras' + n].rotation.set(s.volant ? -.92 : -.45, 0, c * .06); o['coude' + n].rotation.x = s.volant ? -.62 : -.85; }
  if (s.tient) { const n = s.tient > 0 ? 'G' : 'D'; o['bras' + n].rotation.set(-.5, 0, s.tient * .5); o['coude' + n].rotation.set(-.35, 0, s.tient * .35); o.tete.rotation.y = s.tient * (.6 + Math.sin(t * .6) * .15); return; } // une main sur son bras, le regard vers elle
  o.tete.rotation.y = s.volant ? Math.sin(t * .7) * .08 : Math.sin(t * .6 + s.z * 3) * .45;
}
/** Sort un personnage de la voiture. */
export function lever(m, scene) { const u = m.userData, o = u.os; scene.add(m); u.assis = false; o.tete.rotation.set(0, 0, 0); for (const n of ['G', 'D']) { o['bras' + n].rotation.set(0, 0, 0); o['coude' + n].rotation.set(0, 0, 0); } }
const ASSISE = .67, VOILE = .35, MARCHE = 2.2;

/** options : { patrouille, scene, camera, places() -> les trois { m, p }, moi() -> gendarme joué, premiere(), regard() -> { lacet, tangage }, animer, voile } */
export function creerTrajet({ patrouille, scene, camera, places, moi, premiere, regard, animer, voile }) {
  const V = new THREE.Vector3(), W = new THREE.Vector3(), T = { actif: false };
  let eux = [], phase = '', t0 = 0, capVue = 0, fin = null;
  const auMonde = ([x, z]) => { const s = Math.sin(patrouille.cap), c = Math.cos(patrouille.cap); return [patrouille.x + x * c + z * s, patrouille.z - x * s + z * c]; };
  T.lancer = suite => {
    fin = suite; T.actif = true; phase = 'route'; t0 = 0; patrouille.trajet(); capVue = patrouille.cap;
    eux = places().map((q, i) => ({ m: q.m, siege: SIEGES[i], but: { x: q.m.position.x, y: q.m.position.y, z: q.m.position.z, cap: q.m.rotation.y } }));
    for (const e of eux) { const u = e.m.userData; patrouille.m.add(e.m); u.assis = true; e.m.position.set(e.siege.x, u.hanche ? ASSISE - u.hanche : -.3, e.siege.z); e.m.rotation.y = 0; }
  };
  const descendre = () => {
    for (const e of eux) {
      lever(e.m, scene); const p = auMonde(e.siege.pied); e.x = p[0]; e.z = p[1]; e.cap = patrouille.cap + Math.sign(e.siege.x) * Math.PI / 2; e.v = 0; e.la = false;
      e.pas = e.siege.x > 0 ? [auMonde([1.4, 3]), auMonde([-1.2, 3.1])] : []; e.pas.push([e.but.x, e.but.z]); // le conducteur contourne le capot
      e.attente = e.siege.volant ? 0 : e.siege.z < -.5 ? .7 : .35; e.m.position.set(e.x, e.but.y, e.z); e.m.rotation.y = e.cap;
    }
  };
  /** Fin du trajet, normale ou demandée par le joueur : chacun est exactement à sa place de départ. */
  T.finir = (naturel = false) => {
    if (!T.actif) return; T.ranger(); fin?.(naturel);
  };
  /** Remet tout en ordre, sans lancer la suite. */
  T.ranger = () => {
    if (!T.actif) return; T.actif = false; voile.style.opacity = 0; patrouille.remettre();
    for (const e of eux) { lever(e.m, scene); e.m.position.set(e.but.x, e.but.y, e.but.z); e.m.rotation.y = e.but.cap; e.m.visible = true; }
  };
  T.avancer = (dt, t) => {
    t0 += dt;
    if (phase === 'route') { for (const e of eux) asseoir(e, animer, dt, t); if (patrouille.etat !== 'roule') { phase = 'voile'; t0 = -.35; } }
    else if (phase === 'voile') { for (const e of eux) asseoir(e, animer, dt, t); if (t0 >= VOILE) { descendre(); phase = 'pied'; t0 = 0; } }
    else {
      let reste = 0;
      for (const e of eux) {
        e.attente -= dt; const b = e.pas[0], dx = b[0] - e.x, dz = b[1] - e.z, d = Math.hypot(dx, dz), loin = d + e.pas.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - e.pas[i][0], p[1] - e.pas[i][1]), 0);
        if (d < .25 && e.pas.length > 1) { e.pas.shift(); reste++; continue; }
        const but = e.attente > 0 ? 0 : Math.min(MARCHE, loin * 2.5), arrive = loin < .04; e.v = arrive ? 0 : amorti(e.v, but, 6, dt); const pas = Math.min(d, e.v * dt); if (d > 1e-4) { e.x += dx / d * pas; e.z += dz / d * pas; }
        const vise = loin > .3 && e.attente <= 0 ? Math.atan2(dx, dz) : loin <= .3 ? e.but.cap : e.cap; e.cap += angle(vise - e.cap) * (1 - Math.exp(-7 * dt));
        e.m.position.set(e.x, e.but.y, e.z); e.m.rotation.y = e.cap; animer(e.m, e.v, dt, t); if (!arrive || Math.abs(angle(e.cap - e.but.cap)) > .08) reste++;
      }
      if (!reste || t0 > 12) { T.finir(true); return; }
    }
    voile.style.opacity = phase === 'voile' ? Math.max(0, t0 / VOILE) : phase === 'pied' ? Math.max(0, 1 - t0 / VOILE) : 0;
  };
  /** Caméra : elle tourne autour de la voiture puis la suit ; à la première personne, on est à sa place dans la voiture. */
  T.cadrer = dt => {
    const r = regard(), e = eux.find(q => q.m === moi()), dedans = premiere(); for (const q of eux) q.m.visible = !(dedans && q === e);
    if (dedans) {
      const cap = phase === 'pied' ? e.cap : patrouille.cap; capVue = phase === 'pied' && t0 < .05 ? cap : angle(capVue + angle(cap - capVue) * (1 - Math.exp(-6 * dt)));
      if (phase === 'pied') camera.position.set(e.x, 1.68, e.z); else { const [x, z] = auMonde([e.siege.x, e.siege.z + .1]); camera.position.set(x, 1.42, z); }
      camera.rotation.set(-r.tangage, capVue + Math.PI + r.lacet, 0, 'YXZ'); return;
    }
    if (phase === 'pied') { const l = innerWidth < innerHeight ? 1.6 : 0; camera.position.set(2.7 + l, 2.1 + l * .3, 17.2 + l - t0 * .15); camera.lookAt(-2.7 + t0 * .25, 1, 12.3 - t0 * .2); return; }
    capVue = angle(capVue + angle(patrouille.cap - capVue) * (1 - Math.exp(-2.6 * dt)));
    const k = phase === 'route' ? doux((t0 - 2.4) / 3.4) : 1, a = capVue + .45 + (Math.PI - .45) * k + r.lacet, d = (6.1 + k * .8) * (innerWidth < innerHeight ? 1.45 : 1), h = 2.3 + k * .5 + Math.max(-.6, r.tangage * 3);
    V.set(patrouille.x + Math.sin(a) * d, h, patrouille.z + Math.cos(a) * d); W.set(patrouille.x, 1.05, patrouille.z); camera.position.copy(V); camera.lookAt(W);
  };
  Object.defineProperty(T, 'phase', { get: () => T.actif ? phase : '' });
  return T;
}

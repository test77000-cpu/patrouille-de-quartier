// Voiture de gendarmerie : elle amène la patrouille, puis cherche son chemin toute seule et vient se garer près d'une interpellation.
import { obstacles, creerPatrouille } from './monde.js';

const LARGE = 1.3, X0 = -31, Z0 = -27, NX = 63, NZ = 70; // demi-largeur de passage ; grille d'un mètre
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Sols où l'on peut s'arrêter : la place et les allées dallées. */
const dur = (x, z) => (Math.abs(x) < 18 && Math.abs(z) < 18) || (x < -18 && x > -27 && Math.abs(z) < 24) || (x > 18.5 && x < 29 && z > -21 && z < 27) || (Math.abs(x) < 3 && z < 30 && z > 0);

export function creerVehicule(scene) {
  const { m, gyro, lueur, ronds } = creerPatrouille(scene), v = { m, x: m.position.x, z: m.position.z, cap: m.rotation.y, etat: 'garee', vitesse: 0, passagers: [] };
  let route = null, s = 0, attente = 0, braque = 0;
  /** Prend la route qui passe par ces points ; max : vitesse en ligne droite. */
  const rouler = (tendu, max = 8) => {
    let pts = [tendu[0]]; // virages arrondis : on garde au plus 5 m de part et d'autre de chaque angle, puis on coupe les coins
    for (let i = 1; i < tendu.length; i++) { const a = tendu[i - 1], b = tendu[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (L > 10) pts.push(f(5 / L), f(1 - 5 / L)); pts.push(b); }
    for (let n = 0; n < 4; n++) { const q = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } q.push(pts[pts.length - 1]); pts = q; }
    const cumul = [0]; for (let i = 1; i < pts.length; i++) cumul.push(cumul[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    route = { pts, cumul, max, L: cumul[cumul.length - 1] }; s = 2; attente = 0; v.etat = 'roule';
  };
  /** Trajet du début de partie : la route vers l'est, puis l'allée jusqu'à la place. */
  v.trajet = () => {
    const { x, z, cap } = debut, X = .4, ex = x + Math.sin(cap) * 1.3, ez = z + Math.cos(cap) * 1.3, k = (X - ex) / Math.sin(cap); // l'angle est sur l'allée, dans l'axe de la place de stationnement
    rouler([[-46, 36.9], [X, 36.9], [X, ez + k * Math.cos(cap)], [ex, ez]], 11); v.calme = true; v.vitesse = 9; v.avancer(0, 0, []);
  };
  /** Trajet imposé, avec le gyrophare ou non. arriver() place tout de suite la voiture au bout. */
  v.conduire = (points, max, gyrophare = false) => { rouler(points, max); v.calme = !gyrophare; v.vitesse = max * .8; v.avancer(0, 0, []); };
  v.arriver = () => { s = route.L - 1.3; v.vitesse = 0; v.avancer(0, 0, []); };
  /** Place la voiture, avec ses obstacles. */
  v.poser = (x, z, cap) => { v.x = x; v.z = z; v.cap = cap; m.position.set(x, 0, z); m.rotation.y = cap; ronds.forEach((o, i) => { o.x = x + Math.sin(cap) * (i - 1) * 1.35; o.z = z + Math.cos(cap) * (i - 1) * 1.35; }); };
  v.ronds = ronds;
  /** gens : cercles { x, z, r } à ne pas approcher. */
  const passe = (x, z, l, gens) => {
    for (const o of obstacles) {
      if (ronds.includes(o)) continue;
      if (o.r !== undefined) { if (Math.hypot(x - o.x, z - o.z) < o.r + l) return false; }
      else if (x > o.x0 - l && x < o.x1 + l && z > o.z0 - l && z < o.z1 + l) return false;
    }
    return !gens.some(g => Math.hypot(x - g.x, z - g.z) < g.r + l);
  };
  /** Cases que la voiture peut atteindre depuis sa place, avec leur coût et le chemin qui y mène. sol(x, z) : coût du terrain. */
  const explorer = (gens, sol = () => 1) => {
    const N = NX * NZ, ok = new Uint8Array(N), cout = new Float32Array(N).fill(Infinity), avant = new Int32Array(N).fill(-1), X = i => X0 + i % NX, Z = i => Z0 + Math.floor(i / NX);
    for (let i = 0; i < N; i++) ok[i] = passe(X(i), Z(i), LARGE, gens) ? passe(X(i), Z(i), 2.1, gens) ? 2 : 1 : 0;
    const dx = Math.sin(v.cap), dz = Math.cos(v.cap), dep = { x: v.x + dx * 2.2, z: v.z + dz * 2.2 }; let i0 = 0, d0 = Infinity;
    for (let i = 0; i < N; i++) if (ok[i]) { const d = Math.hypot(X(i) - dep.x, Z(i) - dep.z); if (d < d0) { d0 = d; i0 = i; } }
    const vus = new Uint8Array(N), file = [i0]; cout[i0] = 0; // Dijkstra, sur une grille assez petite pour une simple liste
    while (file.length) {
      let k = 0; for (let j = 1; j < file.length; j++) if (cout[file[j]] < cout[file[k]]) k = j; const i = file[k]; file[k] = file[file.length - 1]; file.pop(); if (vus[i]) continue; vus[i] = 1;
      const a = i % NX, b = Math.floor(i / NX);
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
        if (!p && !q || a + p < 0 || a + p >= NX || b + q < 0 || b + q >= NZ) continue; const j = i + p + q * NX; if (!ok[j] || vus[j]) continue;
        const c = cout[i] + Math.hypot(p, q) * (ok[j] === 2 ? 1 : 2.5) * sol(X(j), Z(j)); if (c < cout[j]) { cout[j] = c; avant[j] = i; file.push(j); }
      }
    }
    /** Chemin tendu jusqu'à la case i : on garde les lignes droites où la voiture passe, sans quitter le dallage ou la route pour couper. */
    const chemin = i => {
      const brut = [], prix = [0]; for (; i >= 0; i = avant[i]) brut.unshift([X(i), Z(i)]);
      for (let k = 1; k < brut.length; k++) prix.push(prix[k - 1] + Math.hypot(brut[k][0] - brut[k - 1][0], brut[k][1] - brut[k - 1][1]) * sol(...brut[k]));
      const droit = (p, q) => { const a = brut[p], b = brut[q], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let c = 0; for (let k = 0; k <= L; k += .4) { const x = a[0] + (b[0] - a[0]) * k / L, z = a[1] + (b[1] - a[1]) * k / L; if (!passe(x, z, LARGE - .05, gens)) return false; c += sol(x, z) * .4; } return c <= prix[q] - prix[p] + 2; };
      const tendu = [[v.x - dx * 2, v.z - dz * 2], [dep.x, dep.z]]; for (let k = 0; k < brut.length - 1;) { let j = brut.length - 1; while (j > k + 1 && !droit(k, j)) j--; tendu.push(brut[j]); k = j; }
      return tendu;
    };
    return { N, ok, cout, avant, X, Z, chemin };
  };
  /** Quitte la place par l'allée, puis prend la route vers l'est. Renvoie false si rien ne passe. */
  v.partir = gens => {
    const { N, cout, X, Z, chemin } = explorer(gens, (x, z) => dur(x, z) || z > 32.5 ? 1 : 3); let but = -1;
    for (let i = 0; i < N; i++) if (X(i) > 20 && Z(i) === 37 && cout[i] < Infinity && (but < 0 || X(i) > X(but))) but = i;
    if (but < 0) return false; rouler([...chemin(but), [75, 36.9]], 11); v.calme = true; v.vitesse = 0; return true;
  };
  /** Vient se garer pour que joueur { x, z } atteigne la portière arrière après `distance` mètres de marche. */
  v.venir = (joueur, distance, gens) => {
    const { N, ok, cout, avant, X, Z, chemin } = explorer(gens);
    let mieux = null;
    for (let i = 0; i < N; i++) {
      const x = X(i), z = Z(i), d = Math.hypot(x - joueur.x, z - joueur.z); if (cout[i] === Infinity || d < distance - 1 || d > distance + 3 || !dur(x, z)) continue;
      let j = i; for (let n = 0; n < 4 && avant[j] >= 0; n++) j = avant[j];
      const cap = Math.atan2(x - X(j), z - Z(j)), [px, pz] = portiere({ x: x - Math.sin(cap) * 1.3, z: z - Math.cos(cap) * 1.3, cap }, joueur), note = Math.abs(Math.hypot(px - joueur.x, pz - joueur.z) - distance) * 6 + cout[i] * .25 + (ok[i] === 2 ? 0 : 6) + (passe(px, pz, .4, gens) ? 0 : 20);
      if (!mieux || note < mieux.note) mieux = { note, i };
    }
    if (!mieux) return false;
    rouler(chemin(mieux.i)); return true;
  };
  const point = d => { const { pts, cumul, L } = route; d = Math.max(0, Math.min(L, d)); let i = 1; while (i < pts.length - 1 && cumul[i] < d) i++; const t = (d - cumul[i - 1]) / (cumul[i] - cumul[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  /** pietons : { x, z } devant lesquels la voiture s'arrête. */
  v.avancer = (dt, t, pietons) => {
    if (v.etat === 'roule') {
      const reste = route.L - 1.3 - s, devant = [2.6, 4].map(d => [v.x + Math.sin(v.cap) * d, v.z + Math.cos(v.cap) * d]), bloque = pietons.some(p => devant.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < 1.7));
      const [ax, az] = point(s + 1.3), [lx, lz] = point(s + 6), virage = Math.abs(angle(Math.atan2(lx - ax, lz - az) - v.cap)); // ralentit avant les virages
      const but = bloque ? 0 : Math.min(route.max, Math.sqrt(Math.max(0, 5 * reste)) + .25, route.max - Math.min(route.max - 3.5, virage * route.max * .625)); v.vitesse += Math.max(-7 * dt, Math.min(3.5 * dt, but - v.vitesse));
      const cap = v.cap; s += v.vitesse * dt; attente = bloque ? attente + dt : 0;
      const a = point(s + 1.3), b = point(s - 1.3); v.x = (a[0] + b[0]) / 2; v.z = (a[1] + b[1]) / 2; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .3) v.cap = Math.atan2(a[0] - b[0], a[1] - b[1]);
      if (dt) { braque += (Math.max(-.5, Math.min(.5, angle(v.cap - cap) * 2.7 / Math.max(.02, v.vitesse * dt))) - braque) * Math.min(1, dt * 8); m.userData.rouler?.(v.vitesse * dt, braque); }
      if (reste < .05 || attente > 5) { v.etat = v.calme ? 'garee' : 'arrivee'; v.vitesse = 0; }
      m.position.set(v.x, 0, v.z); m.rotation.y = v.cap; ronds.forEach((o, i) => { o.x = v.x + Math.sin(v.cap) * (i - 1) * 1.35; o.z = v.z + Math.cos(v.cap) * (i - 1) * 1.35; });
    }
    const feu = v.etat !== 'garee' && !v.calme && Math.sin(t * 13) > 0; gyro.forEach(g => g.emissiveIntensity = feu ? 3 : .4); lueur.intensity = feu ? 5 : 0;
    m.position.y = Math.abs(v.vitesse) > .3 ? Math.sin(t * 23) * .006 : 0;
  };
  /** Pied de la portière arrière, du côté de p. */
  const portiere = (c, p, d = 1.55) => { const cx = Math.cos(c.cap), sx = Math.sin(c.cap), cote = Math.sign((p.x - c.x) * cx - (p.z - c.z) * sx) || 1; return [c.x + cx * cote * d - sx * .75, c.z - sx * cote * d - cx * .75, cote]; };
  v.portiere = (p, d) => portiere(v, p, d);
  const debut = { x: v.x, z: v.z, cap: v.cap }, places = ronds.map(o => ({ x: o.x, z: o.z }));
  /** Nouvelle partie : la voiture est de nouveau garée au bord de la place. */
  v.remettre = () => { Object.assign(v, debut, { etat: 'garee', vitesse: 0, passagers: [], calme: false }); route = null; s = attente = braque = 0; m.userData.rouler?.(0); m.position.set(v.x, 0, v.z); m.rotation.y = v.cap; ronds.forEach((o, i) => Object.assign(o, places[i])); };
  return v;
}

/** La voiture contrôlée attend à l'entrée de la cité, arrive quand la patrouille approche, puis repart.
    Départ : marche arrière, demi-tour du côté libre, puis la route vers l'est. */
export function creerDepart(voiture, VOITURE) {
  const { m, o } = voiture, v = { x: VOITURE.x, z: VOITURE.z, cap: VOITURE.angle, vitesse: 0, etat: 'garee' }, ronds = [-1, 0, 1].map(() => ({ x: 1e4, z: 1e4, r: .95, h: 1.6 })), ESSIEU = 1.3, PAS = .1;
  let poses = null, d = 0, arret = 0, bloquee = 0, loin = null, allure = 0; const ENTREE = 31.5, LOIN = 10, ICI = 7; obstacles.push(...ronds);
  const suivre = () => { m.position.x = v.x; m.position.z = v.z; m.rotation.y = v.cap; ronds.forEach((q, j) => { q.x = v.x + Math.sin(v.cap) * (j - 1) * 1.35; q.z = v.z + Math.cos(v.cap) * (j - 1) * 1.35; }); };
  const attendre = () => { Object.assign(v, { x: VOITURE.x, z: ENTREE, cap: VOITURE.angle, vitesse: 0, etat: 'attend', bloquee: 0, gene: false }); loin = null; allure = 0; o.x0 = o.x1 = o.z0 = o.z1 = 1e4; m.visible = true; suivre(); };
  /** La patrouille arrive d'un coup près du contrôle : la voiture est déjà en train d'arriver. */
  v.presque = () => { if (v.etat !== 'attend' && v.etat !== 'vient') return; v.etat = 'vient'; v.z = Math.min(v.z, VOITURE.z + 17); v.vitesse = Math.max(v.vitesse, 5); loin = null; suivre(); };
  /** Arrivée. but : { x, z } où se rend la patrouille, ou null si elle va ailleurs ; p : l'utilisateur ; gens : les autres, que la voiture laisse passer.
      Elle règle son allure pour se garer quand la patrouille est presque là : vite si l'on avance vite, lentement si l'on est loin. */
  v.venir = (dt, but, p, gens) => {
    const D = but ? Math.hypot(but.x - p.x, but.z - p.z) : null; if (D !== null && loin !== null) allure += (Math.max(-3, Math.min(10, (loin - D) / dt)) - allure) * (1 - Math.exp(-4 * dt)); else allure = 0; loin = D;
    if (v.etat === 'attend') { if (D === null || allure < .4) return; v.etat = 'vient'; }
    const R = v.z - VOITURE.z, pres = D !== null && D < 16, va = pres || allure > .3, devant = q => Math.abs(q.x - v.x) < 1.75 && v.z - q.z > 0 && v.z - q.z < 4.6 + v.vitesse * v.vitesse / 10;
    let max = D === null ? 0 : Math.max(pres ? 2.2 : .8, Math.min(9, R / Math.max(.5, (D - ICI) / Math.max(.3, allure)))); max = Math.min(max, Math.sqrt(4.4 * Math.max(0, va ? R : R - LOIN)) + (va ? .12 : 0)); // sans la patrouille, elle s'arrête avant la fin
    v.gene = devant(p); const stop = v.gene || gens.some(devant); v.bloquee = stop ? v.bloquee + dt : 0; if (stop) max = v.gene || v.bloquee < 3 ? 0 : .7;
    v.vitesse += Math.max(-7 * dt, Math.min(3 * dt, max - v.vitesse)); v.z = Math.max(VOITURE.z, v.z - v.vitesse * dt); m.userData.rouler?.(v.vitesse * dt, 0); suivre();
    if (v.z - VOITURE.z < .02) { v.z = VOITURE.z; v.vitesse = 0; v.bloquee = 0; v.etat = 'garee'; Object.assign(o, boite); suivre(); for (const c of ronds) c.x = c.z = 1e4; }
  };
  /** cote : +1 si l'arrière doit tourner vers l'est, -1 vers l'ouest (à l'opposé du joueur). */
  v.partir = cote => {
    const q = Math.PI / 2, r = cote > 0 ? 4.4 : 5.6, S = [ // sens, longueur, courbure, vitesse
      [-1, 4, 0, 1.3], [-1, 5 * q, -cote / 5, 1.6], [1, r * q, cote / r, 2.2], [1, 0, 0, 4], [1, 4.5 * q, 1 / 4.5, 2.6], [1, 4, 0, 5], [1, 4, -.09, 7], [1, 4, .09, 8], [1, 75, 0, 11]];
    let x = v.x - Math.sin(v.cap) * ESSIEU, z = v.z - Math.cos(v.cap) * ESSIEU, cap = v.cap; poses = [];
    for (const s of S) {
      if (s[1] === 0) s[1] = Math.max(0, 31.6 - z); // tout droit jusqu'à la route
      const n = Math.max(1, Math.round(s[1] / PAS)), e = s[0] * s[1] / n; // pas ajusté : l'angle final est exact
      for (let i = 0; i < n; i++) { cap += s[2] * e / 2; x += Math.sin(cap) * e; z += Math.cos(cap) * e; cap += s[2] * e / 2; poses.push({ x: x + Math.sin(cap) * ESSIEU, z: z + Math.cos(cap) * ESSIEU, cap, sens: s[0], max: s[3] }); }
    }
    for (let i = poses.length - 2; i >= 0; i--) { const a = poses[i], b = poses[i + 1], w = a.sens === b.sens ? b.max : .15; a.max = Math.min(a.max, Math.sqrt(w * w + 3.6 * PAS)); } // freine avant les virages et avant de repartir en marche avant
    o.x0 = o.x1 = o.z0 = o.z1 = 1e4; d = 0; arret = 1.2; v.etat = 'roule';
  };
  v.disparaitre = () => { v.etat = 'partie'; v.vitesse = 0; v.x = v.z = 1e4; o.x0 = o.x1 = o.z0 = o.z1 = 1e4; ronds.forEach(c => c.x = c.z = 1e4); m.visible = false; };
  const boite = { ...o };
  /** Nouvelle partie : la voiture contrôlée attend de nouveau à l'entrée. */
  v.remettre = () => { v.tourne = false; poses = null; d = arret = bloquee = 0; m.rotation.set(0, v.cap, 0); attendre(); }; attendre();
  const heurte = (c, p) => { const X = p.x - c.x, Z = p.z - c.z, s = Math.sin(c.cap), k = Math.cos(c.cap); return Math.abs(X * k - Z * s) < 1.2 && Math.abs(X * s + Z * k) < 2.6; };
  /** gens : { x, z } devant lesquels la voiture attend. */
  v.avancer = (dt, gens) => {
    if (v.etat !== 'roule') return;
    const i = Math.min(poses.length - 1, Math.floor(d / PAS)), c = poses[i], devant = [4, 10, 16, 16 + v.vitesse * 6].map(n => poses[Math.min(poses.length - 1, Math.floor(i + n))]);
    const stop = gens.some(p => devant.some(q => heurte(q, p))); bloquee = stop ? bloquee + dt : 0; v.bloquee = bloquee;
    arret = Math.max(0, arret - dt); const but = stop || arret ? 0 : c.max; v.vitesse += Math.max(-8 * dt, Math.min(1.8 * dt, but - v.vitesse));
    const avant = c.sens; d += v.vitesse * dt; const n = Math.floor(d / PAS); if (n >= poses.length - 1) return v.disparaitre();
    const a = poses[n], b = poses[n + 1], k = d / PAS - n; if (b.sens !== avant && !v.tourne) { v.tourne = true; v.vitesse = 0; arret = .7; }
    v.x = a.x + (b.x - a.x) * k; v.z = a.z + (b.z - a.z) * k; v.cap = a.cap + (b.cap - a.cap) * k; m.position.x = v.x; m.position.z = v.z; m.rotation.y = v.cap;
    ronds.forEach((q, j) => { q.x = v.x + Math.sin(v.cap) * (j - 1) * 1.35; q.z = v.z + Math.cos(v.cap) * (j - 1) * 1.35; });
  };
  return v;
}

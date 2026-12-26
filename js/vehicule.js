// Voiture de gendarmerie : elle cherche son chemin toute seule et vient se garer près d'une interpellation.
import { obstacles, creerPatrouille } from './monde.js';

const LARGE = 1.3, X0 = -31, Z0 = -27, NX = 63, NZ = 70; // demi-largeur de passage ; grille d'un mètre
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Sols où l'on peut s'arrêter : la place et les allées dallées. */
const dur = (x, z) => (Math.abs(x) < 18 && Math.abs(z) < 18) || (x < -18 && x > -27 && Math.abs(z) < 24) || (x > 18.5 && x < 29 && z > -21 && z < 27) || (Math.abs(x) < 3 && z < 30 && z > 0);

export function creerVehicule(scene) {
  const { m, gyro, lueur, ronds } = creerPatrouille(scene), v = { m, x: m.position.x, z: m.position.z, cap: m.rotation.y, etat: 'garee', vitesse: 0, passagers: [] };
  let route = null, s = 0, attente = 0;
  /** gens : cercles { x, z, r } à ne pas approcher. */
  const passe = (x, z, l, gens) => {
    for (const o of obstacles) {
      if (ronds.includes(o)) continue;
      if (o.r !== undefined) { if (Math.hypot(x - o.x, z - o.z) < o.r + l) return false; }
      else if (x > o.x0 - l && x < o.x1 + l && z > o.z0 - l && z < o.z1 + l) return false;
    }
    return !gens.some(g => Math.hypot(x - g.x, z - g.z) < g.r + l);
  };
  /** Vient se garer pour que joueur { x, z } atteigne la portière arrière après `distance` mètres de marche. */
  v.venir = (joueur, distance, gens) => {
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
        const c = cout[i] + Math.hypot(p, q) * (ok[j] === 2 ? 1 : 2.5); if (c < cout[j]) { cout[j] = c; avant[j] = i; file.push(j); }
      }
    }
    let mieux = null;
    for (let i = 0; i < N; i++) {
      const x = X(i), z = Z(i), d = Math.hypot(x - joueur.x, z - joueur.z); if (cout[i] === Infinity || d < distance - 1 || d > distance + 3 || !dur(x, z)) continue;
      let j = i; for (let n = 0; n < 4 && avant[j] >= 0; n++) j = avant[j];
      const cap = Math.atan2(x - X(j), z - Z(j)), [px, pz] = portiere({ x: x - Math.sin(cap) * 1.3, z: z - Math.cos(cap) * 1.3, cap }, joueur), note = Math.abs(Math.hypot(px - joueur.x, pz - joueur.z) - distance) * 6 + cout[i] * .25 + (ok[i] === 2 ? 0 : 6) + (passe(px, pz, .4, gens) ? 0 : 20);
      if (!mieux || note < mieux.note) mieux = { note, i };
    }
    if (!mieux) return false;
    const brut = []; for (let i = mieux.i; i >= 0; i = avant[i]) brut.unshift([X(i), Z(i)]);
    const droit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k <= L; k += .4) if (!passe(a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L, LARGE - .05, gens)) return false; return true; };
    const tendu = [[v.x - dx * 2, v.z - dz * 2], [dep.x, dep.z]]; for (let i = 0; i < brut.length - 1;) { let j = brut.length - 1; while (j > i + 1 && !droit(brut[i], brut[j])) j--; tendu.push(brut[j]); i = j; }
    let pts = [tendu[0]]; // virages arrondis : on garde au plus 5 m de part et d'autre de chaque angle, puis on coupe les coins
    for (let i = 1; i < tendu.length; i++) { const a = tendu[i - 1], b = tendu[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (L > 10) pts.push(f(5 / L), f(1 - 5 / L)); pts.push(b); }
    for (let n = 0; n < 4; n++) { const q = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } q.push(pts[pts.length - 1]); pts = q; }
    const cumul = [0]; for (let i = 1; i < pts.length; i++) cumul.push(cumul[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    route = { pts, cumul, L: cumul[cumul.length - 1] }; s = 2; attente = 0; v.etat = 'roule'; return true;
  };
  const point = d => { const { pts, cumul, L } = route; d = Math.max(0, Math.min(L, d)); let i = 1; while (i < pts.length - 1 && cumul[i] < d) i++; const t = (d - cumul[i - 1]) / (cumul[i] - cumul[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  /** pietons : { x, z } devant lesquels la voiture s'arrête. */
  v.avancer = (dt, t, pietons) => {
    if (v.etat === 'roule') {
      const reste = route.L - 1.3 - s, devant = [2.6, 4].map(d => [v.x + Math.sin(v.cap) * d, v.z + Math.cos(v.cap) * d]), bloque = pietons.some(p => devant.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < 1.7));
      const [ax, az] = point(s + 1.3), [lx, lz] = point(s + 6), virage = Math.abs(angle(Math.atan2(lx - ax, lz - az) - v.cap)); // ralentit avant les virages
      const but = bloque ? 0 : Math.min(8, Math.sqrt(Math.max(0, 5 * reste)) + .25, 8 - Math.min(4.5, virage * 5)); v.vitesse += Math.max(-7 * dt, Math.min(3.5 * dt, but - v.vitesse));
      s += v.vitesse * dt; attente = bloque ? attente + dt : 0;
      const a = point(s + 1.3), b = point(s - 1.3); v.x = (a[0] + b[0]) / 2; v.z = (a[1] + b[1]) / 2; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .3) v.cap = Math.atan2(a[0] - b[0], a[1] - b[1]);
      if (reste < .05 || attente > 5) { v.etat = 'arrivee'; v.vitesse = 0; }
      m.position.set(v.x, 0, v.z); m.rotation.y = v.cap; ronds.forEach((o, i) => { o.x = v.x + Math.sin(v.cap) * (i - 1) * 1.35; o.z = v.z + Math.cos(v.cap) * (i - 1) * 1.35; });
    }
    const feu = v.etat !== 'garee' && Math.sin(t * 13) > 0; gyro.forEach(g => g.emissiveIntensity = feu ? 3 : .4); lueur.intensity = feu ? 5 : 0;
    m.position.y = v.vitesse ? Math.sin(t * 23) * .006 : 0;
  };
  /** Pied de la portière arrière, du côté de p. */
  const portiere = (c, p, d = 1.55) => { const cx = Math.cos(c.cap), sx = Math.sin(c.cap), cote = Math.sign((p.x - c.x) * cx - (p.z - c.z) * sx) || 1; return [c.x + cx * cote * d - sx * .75, c.z - sx * cote * d - cx * .75, cote]; };
  v.portiere = (p, d) => portiere(v, p, d);
  return v;
}

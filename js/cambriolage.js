// Troisième scène : une maison a été cambriolée. La victime et le voisin ne répondent que si on les interroge ; une caméra filme la rue.
import { creerLotissement, LOTISSEMENT, ZONES_LOT, CHAUSSEE_LOT, CAMERA, VICTIME, VOISIN } from './lieux.js';
import { creerHabitant } from './modeles.js';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
/* Ce que chacun sait. Une question peut en demander une autre d'abord (apres) ; utile : indispensable à l'enquête. */
const TEMOINS = [
  { id: 'victime', qui: 'Victime', article: 'la victime', bonjour: 'Bonjour madame, gendarmerie nationale.', ou: 'Maison cambriolée', lieu: VICTIME, look: { modele: 'victime', peau: '#e6b797', cheveux: '#8a5a34', haut: '#54606e', bas: '#2c3442', chaussures: '#2b2b2b', detail: '#d9dde2', coiffure: 'longs' },
    questions: [
      { id: 'depart', texte: 'Quand êtes-vous partie de chez vous ?', reponse: 'Je suis partie hier. En rentrant, j’ai trouvé la porte forcée et tout était fouillé.', utile: true, note: 'La victime est partie de chez elle hier.' },
      { id: 'vole', texte: "Qu'est-ce qui a disparu ?", reponse: 'Mes bijoux et mon ordinateur portable.', note: 'Bijoux et ordinateur portable volés.' },
      { id: 'touche', texte: 'Avez-vous touché à quelque chose ?', reponse: 'Non. Je suis restée dehors et je vous ai appelés tout de suite.', note: "Elle n'a touché à rien." }] },
  { id: 'voisin', qui: 'Voisin', article: 'le voisin', bonjour: 'Bonjour monsieur, gendarmerie nationale.', ou: 'Voisin', lieu: VOISIN, look: { modele: 'voisin', peau: '#dba98a', cheveux: '#a9a59d', haut: '#6b7a5a', bas: '#4a4f5a', chaussures: '#3a2c22', detail: '#e9e6dc', coiffure: 'courts' },
    questions: [
      { id: 'vu', texte: 'Avez-vous remarqué quelque chose ?', reponse: "Oui. Depuis quelques jours, j'ai vu quelqu'un rôder par ici.", utile: true, note: "Le voisin a vu quelqu'un rôder depuis quelques jours." },
      { id: 'decrire', apres: 'vu', texte: 'Pouvez-vous le décrire ?', reponse: "Un homme d'une trentaine d'années, grand et mince, cheveux bruns courts. Il portait une veste noire à capuche, un jean bleu et des baskets blanches.", utile: true, note: 'Description : homme, une trentaine d’années, grand et mince, cheveux bruns courts, veste noire à capuche, jean bleu, baskets blanches.' },
      { id: 'quand', apres: 'vu', texte: "Quand l'avez-vous vu pour la dernière fois ?", reponse: 'Hier soir, devant la maison de ma voisine.', note: 'Vu pour la dernière fois hier soir, devant la maison.' }] },
];
const INDICE = 22; // secondes de recherche avant que la flèche montre la caméra

export function creerCambriolage(K) {
  const { o, M } = K, X = v => LOTISSEMENT.x + v, Z = v => LOTISSEMENT.z + v; let decor = null, su = new Set(), camera = false, cherche = 0, face = null, t0 = 0, annonce = false;
  const lieu = { ...LOTISSEMENT, zones: ZONES_LOT, blocs: [], zmin: -1, dedans: () => false, ...CHAUSSEE_LOT, gens: [...TEMOINS.map(t => t.lieu), { x: CAMERA.x, z: CAMERA.z }] };
  /** Décor et personnages, créés la première fois qu'on en a besoin. */
  function installer() {
    if (!decor) { decor = creerLotissement(K.scene); lieu.blocs = decor.blocs; for (const t of TEMOINS) { t.m = creerHabitant(t.look); decor.g.add(t.m); } }
    decor.g.visible = true; for (const t of TEMOINS) { t.m.position.set(t.lieu.x, .04, t.lieu.z); t.cap = t.lieu.cap; t.m.rotation.y = t.cap; }
  }
  const utiles = t => t.questions.filter(q => q.utile).every(q => su.has(q.id)), reste = t => t.questions.filter(q => !su.has(q.id)), complet = () => TEMOINS.every(utiles) && camera;
  const pres = () => { if (M.phase !== 'libre' || M.fini) return null; for (const t of TEMOINS) if (reste(t).length && Math.hypot(M.p.x - X(t.lieu.x), M.p.z - Z(t.lieu.z)) < 3.4) return t; return !camera && Math.hypot(M.p.x - X(CAMERA.x), M.p.z - Z(CAMERA.z)) < 4.5 ? 'camera' : null; };
  /** Le chef face à la personne, l'appui de côté, la couverture en retrait et tournée vers la rue. */
  function placer(px, pz, cap, loin, vise) {
    const n = [Math.sin(cap), Math.cos(cap)], r = [Math.cos(cap), -Math.sin(cap)], P = [[loin, 0], [loin + 1.7, 1.9], [loin - .15, 1.45]];
    K.gens().forEach((e, i) => { const [a, b] = P[i]; e.vers = [[px + n[0] * a + r[0] * b, pz + n[1] * a + r[1] * b]]; e.garde = e.fige = e.auto = null; e.vise = i === 1 ? { x: px + n[0] * 30 + r[0] * 12, z: pz + n[1] * 30 + r[1] * 12 } : vise; });
  }
  const enPlace = () => { const d = K.temps(); return K.jusqua(() => K.gens().every(e => !e.vers.length) || K.temps() - d > 5); };
  async function interroger(t) {
    K.phase('poste'); K.arret(); face = t; K.plan('entretien'); K.mot(`Le chef interroge ${t.article}.`); o.dire(); o.orienter(0); placer(X(t.lieu.x), Z(t.lieu.z), t.lieu.cap, 1.5, { x: X(t.lieu.x), z: Z(t.lieu.z) }); await enPlace();
    if (!t.salue) { t.salue = true; await K.dit('Vous', t.bonjour); }
    for (;;) {
      const Q = reste(t).filter(q => !q.apres || su.has(q.apres)); if (!Q.length) break; let id = Q[0].id;
      if (!o.seconde()) { o.etat('dialogue'); id = await K.garder(o.choisir(t.qui, 'Attend tes questions.', [...Q.map(q => [q.id, q.texte]), ['fin', "Terminer l'entretien"]])); if (id === 'fin') break; }
      const q = t.questions.find(k => k.id === id); await K.dit('Vous', q.texte); await K.dit(t.qui, q.reponse); su.add(id);
    }
    o.dire(); face = null; finir();
  }
  async function regarder() {
    K.phase('poste'); K.arret(); K.plan('camera'); K.mot('Une caméra est fixée sur le poteau.'); o.dire(); o.orienter(0); placer(X(CAMERA.x), Z(CAMERA.z), Math.PI, 2, { x: X(CAMERA.x), z: Z(CAMERA.z), baisse: -.8 }); await enPlace();
    await K.dit('Vous', 'Une caméra est fixée sur ce poteau. Elle filme la rue, devant la maison cambriolée.'); o.sonRadio();
    await K.dit('Vous', 'CORG de patrouille : une caméra filme la rue. Demandons les images depuis hier.'); await K.dit(o.CORG, 'Reçu patrouille. Nous demandons les images.'); camera = true; o.dire(); finir();
  }
  /** Retour à la marche, ou compte rendu quand tout est trouvé. */
  async function finir() {
    for (const e of K.gens()) e.vise = null; cherche = 0; if (!complet()) { K.libre(); return; }
    K.plan('fin'); K.mot('Le chef rend compte au CORG.'); o.sonRadio(); await K.dit('Vous', "CORG de patrouille : cambriolage confirmé. Recherchons un homme d'une trentaine d'années, grand et mince, veste noire à capuche, jean bleu, baskets blanches.");
    await K.dit(o.CORG, 'Reçu patrouille. La description est diffusée à toutes les patrouilles.'); o.dire(); M.fini = true; K.libre(); o.bilan();
  }
  const suivant = () => TEMOINS.find(t => !utiles(t));
  const histoire = {
    lieu, devant: [[-1.2, 5.2], [.5, 5.3], [2.1, 5.2]], annonce: 'CORG à patrouille : cambriolage au 8 rue des Lilas. La victime vous attend devant chez elle.', route: 'Direction : 8 rue des Lilas.', arrivee: "C'est ici, au 8. Interrogeons la victime et le voisin.",
    preparer: () => { installer(); su = new Set(); camera = annonce = false; cherche = 0; face = null; for (const t of TEMOINS) t.salue = false; },
    action: () => { const q = pres(); return !q ? '' : q === 'camera' ? 'Regarder la caméra' : `${o.seconde() ? 'Laisser le chef interroger' : 'Interroger'} ${q.article}`; },
    agir: () => { const q = pres(); if (!q) return false; if (q === 'camera') regarder(); else interroger(q); return true; },
    etape: () => { const t = suivant(); return t ? { x: X(t.lieu.x), z: Z(t.lieu.z + 1.4), nom: t.ou } : !camera && cherche > INDICE ? { x: X(CAMERA.x), z: Z(CAMERA.z - 1.6), nom: 'Caméra' } : null; },
    consigne: () => { const t = suivant(), q = pres(); return q === 'camera' ? 'Regarde la caméra, en haut du poteau.' : q && !utiles(q) ? `Interroge ${q.article}.` : t ? t.id === 'victime' ? 'Va interroger la victime, devant la maison cambriolée.' : 'Va interroger le voisin, sur le pas de sa porte.' : cherche > INDICE ? "Va voir la caméra, de l'autre côté de la rue." : 'Cherche un autre indice dans la rue.'; },
    avancer: (dt, t) => {
      if (M.phase === 'libre' && !M.fini && TEMOINS.every(utiles) && !camera) cherche += dt; t0 = t; decor.led.emissiveIntensity = Math.sin(t * 3) > 0 ? 2.4 : .3;
      for (const q of TEMOINS) { // ils attendent sans parler, et regardent le gendarme qui approche
        const e = K.gens()[0], p = face === q && e ? e : M.p, d = Math.hypot(p.x - X(q.lieu.x), p.z - Z(q.lieu.z)), vers = Math.atan2(p.x - X(q.lieu.x), p.z - Z(q.lieu.z)), de = angle(vers - q.lieu.cap), but = d < 9 ? q.lieu.cap + Math.max(-.9, Math.min(.9, de)) : q.lieu.cap; q.cap += angle(but - q.cap) * (1 - Math.exp(-3 * dt)); q.m.rotation.y = q.cap; K.animer(q.m, 0, dt, t);
        const u = q.m.userData.os, parle = face === q ? 1 : 0; q.k = (q.k ?? 0) + (parle - (q.k ?? 0)) * (1 - Math.exp(-4 * dt)); const k = q.k;
        if (q.id === 'victime') { u.brasG.rotation.set(-.42, 0, .1); u.coudeG.rotation.set(-1.2, 0, -.55); u.brasD.rotation.set(-.5 - .1 * k * Math.sin(t * 2.1), 0, -.06); u.coudeD.rotation.set(-1.25 + .2 * k * Math.sin(t * 1.7), 0, .5); } else { u.brasD.rotation.set(-.15 - .45 * k * (.6 + .4 * Math.sin(t * 1.6)), 0, -.1); u.coudeD.rotation.x = -.25 - .7 * k; u.brasG.rotation.z = .1; }
        u.tete.rotation.y = d < 9 ? Math.max(-.5, Math.min(.5, angle(vers - q.cap))) : Math.sin(t * .5 + q.lieu.x) * .5;
      }
    },
    cadrer: (plan, vise, etroit) => {
      if (plan === 'entretien' && face) { const c = face.lieu.cap, n = [Math.sin(c), Math.cos(c)], r = [Math.cos(c), -Math.sin(c)], a = etroit ? 4.6 : 3.7, b = etroit ? -1.5 : -1.9, x = X(face.lieu.x), z = Z(face.lieu.z); vise(x + n[0] * a + r[0] * b, 2.15, z + n[1] * a + r[1] * b, x + n[0] * .4 + r[0] * .35, etroit ? .75 : .95, z + n[1] * .4 + r[1] * .35); return true; }
      if (plan === 'camera') { vise(X(CAMERA.x + (etroit ? 2.2 : 3.4)), 1.5, Z(etroit ? 9.4 : 10.6), X(CAMERA.x + .3), etroit ? 2.3 : 2.75, Z(CAMERA.z)); return true; }
      if (plan === 'fin') { vise(X(etroit ? 1 : 2), 3.1, Z(etroit ? 15 : 12.5), X(-4.5), etroit ? .7 : 1.1, Z(-1)); return true; }
      return false;
    },
  };
  return {
    histoire,
    ranger: () => { if (decor) decor.g.visible = false; face = null; },
    bilan: () => {
      const L = []; for (const t of TEMOINS) { const n = t.questions.filter(q => su.has(q.id)).map(q => q.note), oubli = reste(t); if (n.length) L.push({ lieu: t.qui, texte: n.join(' ') + (oubli.length ? ` Non demandé : « ${oubli.map(q => q.texte).join(' », « ')} »` : '') }); }
      if (camera) L.push({ lieu: 'Caméra de la rue', texte: 'Repérée ; les images depuis hier sont demandées.' }); return L;
    },
  };
}

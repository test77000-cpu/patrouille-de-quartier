// Troisième scène : une maison a été cambriolée. La victime et le voisin ne répondent que si on les interroge ; une caméra filme la rue.
import { creerLotissement, LOTISSEMENT, ZONES_LOT, CHAUSSEE_LOT, CAMERA, VICTIME, VOISIN } from './lieux.js';
import * as THREE from 'three';
import { creerHabitant } from './modeles.js';
import { creerSac } from './sac.js';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
/* Ce que chacun sait. Une question peut en demander une autre d'abord (apres) ; utile : indispensable à l'enquête. */
const TEMOINS = [
  { id: 'victime', qui: 'Victime', article: 'la victime', bonjour: 'Bonjour madame, gendarmerie nationale.', ou: 'Maison cambriolée', lieu: VICTIME, look: { modele: 'victime', peau: '#e6b797', cheveux: '#8a5a34', haut: '#54606e', bas: '#2c3442', chaussures: '#2b2b2b', detail: '#d9dde2', coiffure: 'longs' },
    questions: [
      { id: 'depart', texte: 'Quand êtes-vous partie de chez vous ?', reponse: 'Je suis partie hier. En rentrant, j’ai trouvé la porte forcée et tout était fouillé.', utile: true, note: 'La victime est partie de chez elle hier.' },
      { id: 'vole', texte: "Qu'est-ce qui a disparu ?", reponse: 'Mes bijoux et mon ordinateur portable.', utile: true, note: 'Bijoux et ordinateur portable volés.' },
      { id: 'touche', texte: 'Avez-vous touché à quelque chose ?', reponse: 'Non. Je suis restée dehors et je vous ai appelés tout de suite.', note: "Elle n'a touché à rien." }] },
  { id: 'voisin', qui: 'Voisin', article: 'le voisin', bonjour: 'Bonjour monsieur, gendarmerie nationale.', ou: 'Voisin', lieu: VOISIN, look: { modele: 'voisin', peau: '#dba98a', cheveux: '#a9a59d', haut: '#6b7a5a', bas: '#4a4f5a', chaussures: '#3a2c22', detail: '#e9e6dc', coiffure: 'courts' },
    questions: [
      { id: 'vu', texte: 'Avez-vous remarqué quelque chose ?', reponse: "Oui. Depuis quelques jours, j'ai vu quelqu'un rôder par ici.", utile: true, note: "Le voisin a vu quelqu'un rôder depuis quelques jours." },
      { id: 'decrire', apres: 'vu', texte: 'Pouvez-vous le décrire ?', reponse: "Un homme d'une trentaine d'années, grand et mince, cheveux bruns courts. Il portait une veste noire à capuche, un jean bleu et des baskets blanches.", utile: true, note: 'Description : homme, une trentaine d’années, grand et mince, cheveux bruns courts, veste noire à capuche, jean bleu, baskets blanches.' },
      { id: 'quand', apres: 'vu', texte: "Quand l'avez-vous vu pour la dernière fois ?", reponse: 'Hier soir, devant la maison de ma voisine.', note: 'Vu pour la dernière fois hier soir, devant la maison.' }] },
];
/* Les passants du lotissement, une fois le signalement diffusé. a, b : extrémités de leur promenade (x) ; non : pourquoi ce n'est pas le bon. */
const LIEU_CONTROLE = 'Patrouille dans le lotissement';
const PASSANTS = [
  { id: 'promeneur', z: 5.4, a: -36, b: -25, v: .8, look: { modele: 'promeneur', peau: '#dba98a', cheveux: '#b9b6ae', haut: '#2c2d31', bas: '#a08c69', chaussures: '#6b3f28', detail: '#2c2d31', coiffure: 'courts' },
    non: "Cet homme ne correspond pas au signalement : il a une soixantaine d'années, les cheveux gris, un pantalon beige, et sa veste noire n'a pas de capuche. Cherchez un homme d'une trentaine d'années, en jean bleu et baskets blanches.", court: 'Non, il est trop âgé et sa veste n’a pas de capuche. Ce n’est pas lui.' },
  { id: 'jeune', z: 15.5, a: 27, b: 36, v: 1, look: { modele: 'jeune', peau: '#e6b797', cheveux: '#3b281c', haut: '#b3372f', bas: '#3d5a80', chaussures: '#f2f2f2', detail: '#8f241e', coiffure: 'courts' },
    non: 'Cet homme ne correspond pas au signalement : son haut à capuche est rouge. Le voisin a décrit une veste noire à capuche.', court: 'Non, sa capuche est rouge. Le voisin a parlé d’une veste noire. Ce n’est pas lui.' },
  { id: 'suspect', z: 15.5, a: -58, b: -49, v: .9, bon: true, look: { modele: 'suspect', peau: '#e0b08e', cheveux: '#3a2619', haut: '#1d1e22', bas: '#3d5a80', chaussures: '#f2f2f2', detail: '#15161a', coiffure: 'courts' },
    carte: { nom: 'MERCIER', prenoms: 'Bastien, Louis', sexe: 'M', nat: 'FRA', date: '19 04 1996', lieu: 'LIMOGES', num: 'JEU003164', exp: '07 11 2031' } },
];
/** Motifs proposés au chef quand l'homme refuse de montrer sa pièce d'identité : [id, bouton, explication si ce n'est pas le bon]. */
const MOTIFS = [
  ['refus', "Il refuse de montrer sa pièce d'identité", "Son refus ne peut pas justifier le contrôle : il faut une raison de le contrôler avant de lui demander sa pièce d'identité."],
  ['presence', 'Il se promène dans le lotissement', "Se promener dans une rue n'a rien d'interdit. Il faut une raison de le soupçonner, lui."],
  ['signalement', 'Il correspond au signalement du cambrioleur'],
  ['decision', 'Décision du chef de patrouille', "La décision du chef de patrouille ne suffit pas : un contrôle d'identité doit reposer sur un motif prévu par la loi."],
];
const RAISON = "Vous correspondez au signalement de l'auteur d'un cambriolage commis au 8 rue des Lilas. C'est une raison plausible de vous soupçonner : article 78-2 du code de procédure pénale.";
const CHERCHER = "Patrouille et cherche l'homme du signalement : mince, une trentaine d'années, veste noire à capuche, jean bleu, baskets blanches.";
const RECHERCHE = 70; // secondes de patrouille avant que la flèche montre l'homme recherché
const INDICE = 22; // secondes de recherche avant que la flèche montre la caméra

/** Appui ou couverture : ce que l'utilisateur peut montrer au chef. h : hauteur à l'écran (m) ; puis la question, le choix, sa phrase et la réponse du chef. */
const INDICES = [
  { id: 'victime', ...VICTIME, h: 1.8, constat: 'La victime attend devant chez elle.', choix: "Proposer au chef d'interroger la victime", dit: 'Chef, la victime est là. Tu peux aller l’interroger ?', oui: "Oui, j'y vais.", deja: 'La victime a déjà été interrogée.' },
  { id: 'voisin', ...VOISIN, h: 1.9, constat: 'Un voisin est sur le pas de sa porte.', choix: "Proposer au chef d'interroger le voisin", dit: 'Chef, il y a un voisin. Il a peut-être vu quelque chose : tu peux aller l’interroger ?', oui: "Bonne idée, j'y vais.", deja: 'Le voisin a déjà été interrogé.' },
  { id: 'camera', ...CAMERA, h: 4.95, constat: 'Une caméra filme la rue.', choix: 'Proposer au chef de demander les images de vidéosurveillance', dit: 'Chef, il y a une caméra sur ce poteau. On peut demander les images de vidéosurveillance ?', oui: 'Bien vu. Je les demande au CORG.', deja: 'Les images de vidéosurveillance sont déjà demandées.' },
];

export function creerCambriolage(K) {
  const { o, M } = K, X = v => LOTISSEMENT.x + v, Z = v => LOTISSEMENT.z + v; let decor = null, su = new Set(), camera = false, cherche = 0, face = null, chasse = false, vus = new Set(), controle = null, geste = 0, refus = 0, axe = null, carteVisible = false, sac = null, ouvre = 0, fers = null, mains = 0, remis = false; const A = new THREE.Vector3(), B = new THREE.Vector3();
  const lieu = { ...LOTISSEMENT, zones: ZONES_LOT, blocs: [], zmin: -1, dedans: () => false, ...CHAUSSEE_LOT, gens: [] }, FIXES = [...TEMOINS.map(t => t.lieu), { x: CAMERA.x, z: CAMERA.z }];
  /** Décor et personnages, créés la première fois qu'on en a besoin. */
  function installer() {
    if (!decor) { decor = creerLotissement(K.scene); lieu.blocs = decor.blocs; for (const t of TEMOINS) { t.m = creerHabitant(t.look); decor.g.add(t.m); } for (const q of PASSANTS) { q.m = creerHabitant(q.look); if (q.bon) { q.photo = o.portrait(q.m); sac = creerSac(q.m); } decor.g.add(q.m); } }
    decor.g.visible = true; for (const t of TEMOINS) { t.m.position.set(t.lieu.x, .04, t.lieu.z); t.cap = t.lieu.cap; t.m.rotation.y = t.cap; }
    for (const q of PASSANTS) { q.x = (q.a + q.b) / 2; q.sens = 1; q.cap = Math.PI / 2; q.vit = 0; q.m.visible = false; } lieu.gens = [...FIXES];
  }
  /** L'homme du signalement retrouve sa place dans le lotissement. */
  const rendre = () => { const q = PASSANTS.find(k => k.bon); remis = false; if (!q.m) return; q.m.userData.assis = false; q.m.rotation.set(0, 0, 0); decor.g.add(q.m); for (const a of Object.values(q.m.userData.os)) a?.rotation?.set(0, 0, 0); };
  const utiles = t => t.questions.filter(q => q.utile).every(q => su.has(q.id)), reste = t => t.questions.filter(q => !su.has(q.id)), complet = () => TEMOINS.every(utiles) && camera;
  const loinDe = (q, p = M.p) => Math.hypot(p.x - X(q.x), p.z - Z(q.z)), passant = () => chasse && !K.enRoute() && M.phase === 'libre' && !M.fini ? PASSANTS.filter(q => !vus.has(q.id) && loinDe(q) < 4.6).sort((a, b) => loinDe(a) - loinDe(b))[0] ?? null : null;
  const pres = () => { if (M.phase !== 'libre' || M.fini || K.enRoute()) return null; for (const t of TEMOINS) if (reste(t).length && Math.hypot(M.p.x - X(t.lieu.x), M.p.z - Z(t.lieu.z)) < 3.4) return t; return !camera && Math.hypot(M.p.x - X(CAMERA.x), M.p.z - Z(CAMERA.z)) < 4.5 ? 'camera' : null; };
  /** Le chef face à la personne, l'appui de côté, la couverture en retrait et tournée vers la rue. */
  function placer(px, pz, cap, loin, vise) {
    const n = [Math.sin(cap), Math.cos(cap)], r = [Math.cos(cap), -Math.sin(cap)], P = [[loin, 0], [loin + 1.7, 1.9], [loin - .15, 1.45]];
    K.gens().forEach((e, i) => { const [a, b] = P[i]; e.vers = [[px + n[0] * a + r[0] * b, pz + n[1] * a + r[1] * b]]; e.garde = e.fige = e.auto = null; e.vise = i === 1 ? { x: px + n[0] * 30 + r[0] * 12, z: pz + n[1] * 30 + r[1] * 12 } : vise; });
  }
  /** L'équipe rejoint la personne ou la caméra. De loin, le voile tombe le temps du trajet. */
  async function rejoindre(plan, px, pz, cap, loin, vise) {
    const aller = () => { K.plan(plan); placer(px, pz, cap, loin, vise); }; if (!K.gens().some(e => Math.hypot(e.x - px, e.z - pz) > 7.5)) { aller(); await enPlace(); return; }
    for (const e of K.gens()) e.vers = []; await K.rideau(true, () => { aller(); for (const e of K.gens()) { const [x, z] = e.vers[0]; e.x = x + Math.sin(cap) * 2; e.z = z + Math.cos(cap) * 2; e.cap = cap + Math.PI; } }); await enPlace();
  }
  /* ---------- Appui ou couverture : on clique sur ce qui paraît utile, puis on le propose au chef ---------- */
  const trouve = i => i.id === 'camera' ? camera : utiles(TEMOINS.find(t => t.id === i.id)), enquete = () => o.seconde() && M.phase === 'libre' && !chasse && !M.fini && !K.enRoute();
  /** L'indice affiché à cet endroit de l'écran (pixels), s'il n'est pas caché par un mur. */
  function viser(px, py) {
    const c = o.camera; c.updateMatrixWorld(); let mieux = null;
    for (const i of INDICES) {
      const [bas, haut] = [.05, i.h].map((y, k) => { const v = (k ? B : A).set(X(i.x), y, Z(i.z)).project(c); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; }); if (bas.z > 1 || haut.z > 1) continue;
      const k = Math.max(0, Math.min(1, (py - haut.y) / ((bas.y - haut.y) || 1))), dx = Math.abs(px - haut.x - (bas.x - haut.x) * k), dy = Math.max(haut.y - py, py - bas.y, 0), large = Math.max(26, Math.abs(bas.y - haut.y) / i.h * .5); if (dx > large || dy > 22) continue;
      A.copy(c.position); B.set(X(i.x), i.h * .85, Z(i.z)); const D = A.distanceTo(B); if ((1 - K.degager(A, B)) * D > 1.2) continue;
      if (!mieux || dx + dy < mieux.d) mieux = { i, d: dx + dy };
    }
    return mieux?.i ?? null;
  }
  let avis = 0;
  function remarquer(texte) { const n = ++avis; o.dire('Moi', texte); K.garder(o.pause(2.4)).then(() => { if (n === avis && M.phase === 'libre') o.dire(); }); }
  function toucher(px, py) { if (!enquete()) return; const i = viser(px, py); if (!i) remarquer("Rien d'utile pour l'enquête à cet endroit."); else if (trouve(i)) remarquer(i.deja); else proposer(i); }
  /** direct : la proposition vient du bouton, affiché tout près ; il n'y a plus rien à choisir. */
  async function proposer(i, direct) {
    avis++; K.phase('poste'); K.arret(); K.mot('Que proposes-tu au chef ?'); for (const e of K.gens()) { e.vers = []; e.garde = e.fige = e.auto = null; e.vise = { x: X(i.x), z: Z(i.z) }; }
    if (!direct) { o.etat('dialogue'); const v = await K.garder(o.choisir('Moi', i.constat, [['proposer', i.choix], ['autre', 'Chercher autre chose']], true)); o.dire(); if (v !== 'proposer') { for (const e of K.gens()) e.vise = null; K.libre(); return; } o.etat('mission'); }
    K.mot('Tu proposes une piste au chef.'); await K.dit('Moi', i.dit); await K.dit('Vous', i.oui); if (i.id === 'camera') regarder(true); else interroger(TEMOINS.find(t => t.id === i.id));
  }
  const enPlace = () => { const d = K.temps(); return K.jusqua(() => K.gens().every(e => !e.vers.length) || K.temps() - d > 5); };
  async function interroger(t) {
    K.phase('poste'); K.arret(); face = t; K.mot(`Le chef interroge ${t.article}.`); o.dire(); o.orienter(0); await rejoindre('entretien', X(t.lieu.x), Z(t.lieu.z), t.lieu.cap, 1.5, { x: X(t.lieu.x), z: Z(t.lieu.z) });
    if (!t.salue) { t.salue = true; await K.dit('Vous', t.bonjour); }
    for (;;) {
      const Q = reste(t).filter(q => !q.apres || su.has(q.apres)); if (!Q.length) break; let id = Q[0].id;
      if (!o.seconde()) { o.etat('dialogue'); id = await K.garder(o.choisir(t.qui, 'Attend tes questions.', [...Q.map(q => [q.id, q.texte]), ['fin', "Terminer l'entretien"]])); if (id === 'fin') break; }
      const q = t.questions.find(k => k.id === id); await K.dit('Vous', q.texte); await K.dit(t.qui, q.reponse); su.add(id);
    }
    o.dire(); face = null; finir();
  }
  async function regarder(propose) {
    K.phase('poste'); K.arret(); K.mot(propose ? 'Le chef demande les images de vidéosurveillance.' : 'Une caméra est fixée sur le poteau.'); o.dire(); o.orienter(0); await rejoindre('camera', X(CAMERA.x), Z(CAMERA.z), Math.PI, 2, { x: X(CAMERA.x), z: Z(CAMERA.z), baisse: -.8 });
    if (!propose) await K.dit('Vous', 'Une caméra est fixée sur ce poteau. Elle filme la rue, devant la maison cambriolée.'); o.sonRadio();
    await K.dit('Vous', 'CORG de patrouille : une caméra filme la rue. Demandons les images depuis hier.'); await K.dit(o.CORG, 'Reçu patrouille. Nous demandons les images.'); camera = true; o.dire(); finir();
  }
  /** Retour à la marche, ou compte rendu quand tout est trouvé. */
  async function finir() {
    for (const e of K.gens()) e.vise = null; cherche = 0; if (chasse || !complet()) { K.libre(); return; }
    K.phase('poste'); K.plan('fin'); K.mot('Le chef rend compte au CORG.'); o.sonRadio(); await K.dit('Vous', "CORG de patrouille : cambriolage confirmé. Recherchons un homme d'une trentaine d'années, grand et mince, veste noire à capuche, jean bleu, baskets blanches.");
    await K.dit(o.CORG, 'Reçu patrouille. La description est diffusée à toutes les patrouilles.'); await K.dit('Vous', 'Il est peut-être encore dans le secteur. On patrouille dans le lotissement.'); o.dire();
    chasse = true; for (const q of PASSANTS) q.m.visible = true; lieu.gens = [...FIXES, ...PASSANTS]; K.libre();
  }

  /* ---------- La patrouille : trois passants, un seul correspond au signalement ---------- */
  /** Le chef en face ; l'appui derrière l'homme, à 60 degrés ; la couverture de l'autre côté, deux mètres plus loin, tournée vers l'extérieur. */
  function encercler(q) {
    const x = X(q.x), z = Z(q.z), vers = Math.atan2(M.p.x - x, M.p.z - z); let mieux = null;
    for (const d of [0, .3, -.3, .6, -.6, .9, -.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, Math.PI]) for (const s of [-1, 1]) {
      const c = vers + d, P = [[c, 1.5], [c + s * Math.PI * 2 / 3, 3.7], [c - s * Math.PI * 2 / 3, 1.7]].map(([a, r]) => ({ x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, a }));
      const note = Math.abs(d) + (s < 0 ? .1 : 0) + P.reduce((n, p) => n + (K.sol(p.x, p.z) === null ? 5 : 0), 0); if (!mieux || note < mieux.note) mieux = { note, c, P, s };
    }
    axe = { c: mieux.c, s: mieux.s, x, z }; q.but = mieux.c;
    K.gens().forEach((e, i) => { // on contourne l'homme, sans le bousculer
      const p = mieux.P[i], de = Math.atan2(e.x - x, e.z - z), tour = angle(p.a - de), pas = Math.ceil(Math.abs(tour) / .6), D = Math.hypot(e.x - x, e.z - z), R = Math.hypot(p.x - x, p.z - z); e.vers = [];
      for (let k = 1; k < pas; k++) { const a = de + tour * k / pas, r = Math.max(1.6, D + (R - D) * k / pas); e.vers.push([x + Math.sin(a) * r, z + Math.cos(a) * r]); }
      e.vers.push([p.x, p.z]); e.garde = e.fige = e.auto = null; e.vise = i === 1 ? { x: x + Math.sin(p.a) * 40, z: z + Math.cos(p.a) * 40 } : { x, z };
    });
  }
  async function controler(q) {
    if (!q.bon) { // la personne ne ressemble pas à la description : on ne la contrôle pas
      K.phase('poste'); K.arret(); for (const e of K.gens()) { e.vers = []; e.vise = { x: X(q.x), z: Z(q.z) }; } K.mot('Cette personne ne correspond pas au signalement.');
      if (o.seconde()) await K.dit('Vous', q.court); else await K.garder(o.erreur(q.non, LIEU_CONTROLE)); o.dire(); vus.add(q.id); for (const e of K.gens()) e.vise = null; K.libre(); return;
    }
    controle = q; K.phase('poste'); K.arret(); K.mot(o.seconde() ? "Le chef contrôle l'homme." : "Tu contrôles l'homme."); o.dire(); o.orienter(0); encercler(q); K.plan('controle'); { const d = K.temps(); await K.jusqua(() => K.gens().every(e => !e.vers.length) || K.temps() - d > 9); }
    await K.dit('Vous', "Bonjour monsieur, gendarmerie nationale. Présentez-moi votre pièce d'identité, s'il vous plaît."); refus = 1; K.mot("L'homme refuse de montrer sa pièce d'identité.");
    for (let texte = "Non, je refuse. Je n'ai rien fait. Pourquoi vous me contrôlez ?"; ;) {
      o.etat('dialogue'); const v = await K.garder(o.choisir('Homme', texte, MOTIFS.map(m => m.slice(0, 2)))); if (v === 'signalement') break;
      await K.garder(o.erreur(MOTIFS.find(m => m[0] === v)[2], LIEU_CONTROLE)); texte = "Ce n'est pas une raison. Pourquoi vous me contrôlez ?";
    }
    o.etat('mission'); await K.dit('Vous', RAISON); refus = 0; await K.dit('Homme', "D'accord… Voilà ma carte d'identité."); K.mot("L'homme donne sa carte d'identité."); geste = 1; await K.garder(o.pause(.5)); carteVisible = true; await K.garder(o.pause(1));
    if (!o.seconde()) await K.garder(o.montrerCarte(q.carte, q.photo)); else await K.garder(o.pause(1.2)); carteVisible = false; geste = 0; o.etat('mission'); await fouiller(q); await interpeller(q);
    K.mot('Le chef rend compte au CORG.'); o.sonRadio(); await K.dit('Vous', "CORG de patrouille : un homme interpellé dans le lotissement. Il correspond au signalement et il avait les bijoux volés dans son sac à dos. On le ramène à la brigade."); await K.dit(o.CORG, 'Reçu patrouille. Les enquêteurs vous attendent à la brigade.');
    await K.dit('Vous', "Appui, on le conduit à la voiture. On emporte aussi le sac et les bijoux."); o.dire(); await K.rideau(true, () => sac.ranger());
    vus.add(q.id); controle = null; remis = true; lieu.gens = lieu.gens.filter(g => g !== q); const f = fers; fers = null; K.emmener(q.m, X(q.x), Z(q.z), q.cap, f);
  }
  /** L'homme pose son sac entre le chef et lui, et l'ouvre. */
  async function fouiller(q) {
    const n = [Math.sin(axe.c), Math.cos(axe.c)], x = axe.x + n[0] * .72, z = axe.z + n[1] * .72, [chef, , appui] = K.gens(); K.mot("Le chef demande à l'homme d'ouvrir son sac à dos.");
    await K.dit('Vous', "Merci. Qu'avez-vous dans votre sac à dos ? Ouvrez-le, s'il vous plaît."); await K.dit('Homme', 'Euh… Rien de spécial. Tenez, regardez.'); o.dire();
    sac.poser(K.scene, x, z, axe.c); ouvre = .001; chef.vise = { x, z, baisse: 1.02 }; appui.vise = { x, z, baisse: .5 }; await K.jusqua(() => ouvre >= 1); K.plan('sac'); K.mot('Des bijoux sont cachés dans le sac à dos.'); await K.garder(o.pause(.7));
    await K.dit('Vous', "Des bijoux ! La victime du 8 rue des Lilas s'est justement fait voler les siens."); await K.dit('Homme', 'Je… Je les ai trouvés.'); o.dire(); K.plan('controle'); chef.vise = appui.vise = { x: axe.x, z: axe.z };
  }
  /** Le chef donne l'ordre, l'appui passe derrière l'homme et le menotte. */
  async function interpeller(q) {
    const [chef, , appui] = K.gens(), MOI = () => appui.joue ? 'Moi' : 'Gendarme en appui';
    if (chef.joue) await K.attendre("Ordre à l'appui : interpeller l'homme", "Donne à l'appui l'ordre d'interpeller l'homme."); K.mot("Le chef ordonne l'interpellation."); await K.dit('Vous', 'Appui, interpelle cet homme !'); o.dire();
    if (appui.joue) await K.attendre("Interpeller l'homme", "Le chef te l'ordonne : interpelle l'homme."); K.mot(appui.joue ? "Tu interpelles l'homme." : "L'appui interpelle l'homme.");
    await K.dit(MOI(), 'Monsieur, vous êtes interpellé. Mettez les mains dans le dos.'); o.dire(); appui.vers = [[axe.x - Math.sin(axe.c) * .6, axe.z - Math.cos(axe.c) * .6]]; { const d = K.temps(); await K.jusqua(() => !appui.vers.length || K.temps() - d > 4); }
    mains = .001; await K.jusqua(() => mains >= 1); fers = o.menottes(); K.scene.add(fers); await K.garder(o.pause(.9)); await K.dit(MOI(), 'Menottes passées.'); o.dire();
  }
  /** Ils se promènent, et s'arrêtent quand un gendarme ou la voiture approche. */
  function promener(dt, t) {
    for (const q of PASSANTS) {
      if (q.bon && remis) continue; // la mission l'emmène
      const P = o.patrouille, d = loinDe(q), stop = controle === q || d < 6 || Math.hypot(P.x - X(q.x), P.z - Z(q.z)) < 5 || K.gens().some(e => !e.assis && loinDe(q, e) < 2.5);
      q.vit += ((stop ? 0 : q.v) - q.vit) * (1 - Math.exp(-5 * dt)); q.x += q.sens * q.vit * dt; if (q.x > q.b) q.sens = -1; else if (q.x < q.a) q.sens = 1;
      const chef = K.gens()[0], but = controle === q && chef ? Math.atan2(chef.x - X(q.x), chef.z - Z(q.z)) : stop && d < 6 ? Math.atan2(M.p.x - X(q.x), M.p.z - Z(q.z)) : q.sens * Math.PI / 2; q.cap += angle(but - q.cap) * (1 - Math.exp(-4 * dt));
      q.m.position.set(q.x, .04, q.z); q.m.rotation.y = q.cap; K.animer(q.m, q.vit < .12 ? 0 : q.vit, dt, t); if (!q.bon) continue;
      q.r = (q.r ?? 0) + (refus * (controle === q ? 1 : 0) - (q.r ?? 0)) * (1 - Math.exp(-6 * dt)); q.g = (q.g ?? 0) + (geste * (controle === q ? 1 : 0) - (q.g ?? 0)) * (1 - Math.exp(-6 * dt)); const u = q.m.userData.os;
      if (q.r > .01) { const k = q.r; u.brasG.rotation.set(-.42 * k, 0, .1); u.coudeG.rotation.set(-1.25 * k, 0, -.7 * k); u.brasD.rotation.set(-.55 * k, 0, -.06); u.coudeD.rotation.set(-1.3 * k, 0, .7 * k); u.tete.rotation.y = Math.sin(t * 5) * .22 * k * Math.max(0, Math.sin(t * .9)); } // bras croisés, il fait non de la tête
      if (q.g > .01) { u.brasD.rotation.set(-.75 * q.g, 0, -.05); u.coudeD.rotation.set(-.65 * q.g, 0, 0); }
      if (ouvre > 0) { ouvre = Math.min(1, ouvre + dt / 1.5); sac.avancer(ouvre); if (ouvre < 1) { const k = Math.sin(ouvre * Math.PI); u.corps.rotation.x += .45 * k; for (const n of ['G', 'D']) { u['bras' + n].rotation.x = -.7 * k; u['coude' + n].rotation.x = -.4 * k; } } }
      if (mains > 0) { // les bras passent dans le dos, puis les menottes relient les poignets
        mains = Math.min(1, mains + dt / 1.1); const k = mains * mains * (3 - 2 * mains); for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(.64 * k, 0, c * (.1 + .43 * k)); u['coude' + n].rotation.set(-.45 * k, 0, -c * 1.38 * k); } u.tete.rotation.set(.2 * k, 0, 0);
        if (fers) { q.m.updateWorldMatrix(true, true); u.mainG.getWorldPosition(A); u.mainD.getWorldPosition(B); fers.position.copy(A).add(B).multiplyScalar(.5); fers.quaternion.copy(q.m.quaternion); } if (M.phase !== 'libre') { const a = K.gens()[2]?.m.userData.os, j = Math.min(1, mains * 2); if (a) for (const [n, c] of [['G', 1], ['D', -1]]) { a['bras' + n].rotation.set(-.55 * j, 0, -c * .12 * j); a['coude' + n].rotation.set(-.6 * j, 0, 0); } }
      }
      const c = o.petite(); if (controle === q) { if (c.visible = carteVisible) { q.m.updateWorldMatrix(true, true); u.mainD.getWorldPosition(c.position); c.position.y += .07; c.rotation.y = q.cap; } }
    }
  }
  const suivant = () => TEMOINS.find(t => !utiles(t));
  const histoire = {
    lieu, devant: [[-1.2, 5.2], [.5, 5.3], [2.1, 5.2]], annonce: 'CORG à patrouille : cambriolage au 8 rue des Lilas. La victime vous attend devant chez elle.', route: 'Direction : 8 rue des Lilas.', get arrivee() { return o.seconde() ? "C'est ici, au 8. Repérez ce qui peut être utile à l'enquête et dites-le-moi." : "C'est ici, au 8. Interrogeons la victime et le voisin."; }, enquete, toucher,
    preparer: () => { installer(); su = new Set(); camera = chasse = carteVisible = false; vus = new Set(); controle = axe = null; geste = refus = 0; ouvre = mains = 0; rendre(); fers?.removeFromParent(); fers = null; sac.porter(); for (const q of PASSANTS) { q.r = q.g = 0; for (const a of Object.values(q.m.userData.os)) a?.rotation?.set(0, 0, 0); } cherche = 0; face = null; for (const t of TEMOINS) t.salue = false; },
    action: () => { const q = pres(); return passant() ? o.seconde() ? 'Laisser le chef contrôler cet homme' : 'Contrôler cet homme' : !q ? '' : o.seconde() && !chasse ? INDICES.find(i => i.id === (q.id ?? q)).choix : q === 'camera' ? 'Regarder la caméra' : `${o.seconde() ? 'Laisser le chef interroger' : 'Interroger'} ${q.article}`; },
    agir: () => { const q = pres(), h = passant(); if (h) { controler(h); return true; } if (!q) return false; if (enquete()) { proposer(INDICES.find(i => i.id === (q.id ?? q)), true); return true; } if (q === 'camera') regarder(); else interroger(q); return true; },
    auVolant: () => chasse && !M.fini ? PASSANTS.some(q => !vus.has(q.id) && loinDe(q) < 14) ? "Arrête-toi et descends pour contrôler quelqu'un." : cherche > 6 ? CHERCHER : '' : '',
    etape: () => { if (chasse) { const q = PASSANTS.find(k => k.bon); return cherche > RECHERCHE && !M.fini ? { x: X(q.x), z: Z(q.z), nom: 'Homme recherché' } : null; } if (M.phase !== 'libre' || o.seconde() && cherche < INDICE) return null; const t = suivant(); return t ? { x: X(t.lieu.x), z: Z(t.lieu.z + 1.4), nom: t.ou } : !camera && cherche > INDICE ? { x: X(CAMERA.x), z: Z(CAMERA.z - 1.6), nom: 'Caméra' } : null; },
    consigne: () => { if (chasse) return passant() ? 'Correspond-il au signalement ?' : CHERCHER; const t = suivant(), q = pres();
      if (o.seconde()) return cherche > INDICE ? t ? `Un indice : ${t.id === 'victime' ? 'quelqu’un attend devant la maison cambriolée' : 'quelqu’un se tient sur le pas de sa porte'}.` : 'Un indice : regarde de l’autre côté de la rue, en hauteur.' : `${o.tactile ? 'Touche' : 'Clique sur'} ce qui te paraît utile pour l'enquête (${INDICES.filter(trouve).length} sur ${INDICES.length}).`;
      return q === 'camera' ? 'Regarde la caméra, en haut du poteau.' : q && !utiles(q) ? `Interroge ${q.article}.` : t ? t.id === 'victime' ? 'Va interroger la victime, devant la maison cambriolée.' : 'Va interroger le voisin, sur le pas de sa porte.' : cherche > INDICE ? "Va voir la caméra, de l'autre côté de la rue." : 'Cherche un autre indice dans la rue.'; },
    avancer: (dt, t) => {
      if (M.phase === 'libre' && !M.fini && (TEMOINS.every(utiles) || o.seconde()) && !camera || o.seconde() && M.phase === 'libre' && !M.fini && !chasse && !complet() || chasse && ['libre', 'volant'].includes(M.phase) && !M.fini) cherche += dt; if (chasse) promener(dt, t); decor.led.emissiveIntensity = Math.sin(t * 3) > 0 ? 2.4 : .3;
      for (const q of TEMOINS) { // ils attendent sans parler, et regardent le gendarme qui approche
        const e = K.gens()[0], p = face === q && e ? e : M.p, d = Math.hypot(p.x - X(q.lieu.x), p.z - Z(q.lieu.z)), vers = Math.atan2(p.x - X(q.lieu.x), p.z - Z(q.lieu.z)), de = angle(vers - q.lieu.cap), but = d < 9 ? q.lieu.cap + Math.max(-.9, Math.min(.9, de)) : q.lieu.cap; q.cap += angle(but - q.cap) * (1 - Math.exp(-3 * dt)); q.m.rotation.y = q.cap; K.animer(q.m, 0, dt, t);
        const u = q.m.userData.os, parle = face === q ? 1 : 0; q.k = (q.k ?? 0) + (parle - (q.k ?? 0)) * (1 - Math.exp(-4 * dt)); const k = q.k;
        if (q.id === 'victime') { u.brasG.rotation.set(-.42, 0, .1); u.coudeG.rotation.set(-1.2, 0, -.55); u.brasD.rotation.set(-.5 - .1 * k * Math.sin(t * 2.1), 0, -.06); u.coudeD.rotation.set(-1.25 + .2 * k * Math.sin(t * 1.7), 0, .5); } else { u.brasD.rotation.set(-.15 - .45 * k * (.6 + .4 * Math.sin(t * 1.6)), 0, -.1); u.coudeD.rotation.x = -.25 - .7 * k; u.brasG.rotation.z = .1; }
        u.tete.rotation.y = d < 9 ? Math.max(-.5, Math.min(.5, angle(vers - q.cap))) : Math.sin(t * .5 + q.lieu.x) * .5;
      }
    },
    cadrer: (plan, vise, etroit) => {
      if (plan === 'entretien' && face) { const c = face.lieu.cap, n = [Math.sin(c), Math.cos(c)], r = [Math.cos(c), -Math.sin(c)], a = etroit ? 4.6 : 3.7, b = etroit ? -1.5 : -1.9, x = X(face.lieu.x), z = Z(face.lieu.z); vise(x + n[0] * a + r[0] * b, 2.15, z + n[1] * a + r[1] * b, x + n[0] * .4 + r[0] * .35, etroit ? .75 : .95, z + n[1] * .4 + r[1] * .35); return true; }
      if (plan === 'controle' && axe) { const { c, s, x, z } = axe, n = [Math.sin(c), Math.cos(c)], r = [Math.cos(c) * s, -Math.sin(c) * s], a = etroit ? 6.2 : 4.3, b = etroit ? -3.3 : -2.9; vise(x + n[0] * a + r[0] * b, etroit ? 4.2 : 3.2, z + n[1] * a + r[1] * b, x + r[0] * .5, etroit ? -.3 : .35, z + r[1] * .5); return true; }
      if (plan === 'sac' && axe) { const { c, s, x, z } = axe, n = [Math.sin(c), Math.cos(c)], r = [Math.cos(c) * s, -Math.sin(c) * s], a = .72; vise(x + n[0] * (a + .45) + r[0] * (etroit ? .9 : .62), etroit ? 1.5 : 1.1, z + n[1] * (a + .45) + r[1] * (etroit ? .9 : .62), x + n[0] * a, etroit ? -.2 : -.1, z + n[1] * a); return true; }
      if (plan === 'camera') { vise(X(CAMERA.x + (etroit ? 2.2 : 3.4)), 1.5, Z(etroit ? 9.4 : 10.6), X(CAMERA.x + .3), etroit ? 2.3 : 2.75, Z(CAMERA.z)); return true; }
      if (plan === 'fin') { vise(X(etroit ? 1 : 2), 3.1, Z(etroit ? 15 : 12.5), X(-4.5), etroit ? .7 : 1.1, Z(-1)); return true; }
      return false;
    },
  };
  return {
    histoire,
    ranger: () => { if (decor) { rendre(); decor.g.visible = false; } if (controle) o.petite().visible = false; fers?.removeFromParent(); fers = null; sac?.porter(); face = controle = null; chasse = false; },
    bilan: () => {
      const L = []; for (const t of TEMOINS) { const n = t.questions.filter(q => su.has(q.id)).map(q => q.note), oubli = reste(t); if (n.length) L.push({ lieu: t.qui, texte: n.join(' ') + (oubli.length ? ` Non demandé : « ${oubli.map(q => q.texte).join(' », « ')} »` : '') }); }
      if (camera) L.push({ lieu: 'Caméra de la rue', texte: 'Repérée ; les images depuis hier sont demandées.' }); if (M.fini) L.push({ lieu: LIEU_CONTROLE, texte: "Homme correspondant au signalement contrôlé (article 78-2 du code de procédure pénale). Il a d'abord refusé, puis présenté sa carte d'identité. Les bijoux de la victime étaient dans son sac à dos : l'appui l'a interpellé et menotté, puis la patrouille l'a conduit à la brigade." }); return L;
    },
  };
}

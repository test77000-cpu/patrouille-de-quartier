// Deuxième partie : la personne interpellée est déposée à la brigade, puis la patrouille part au 15 rue de la Paix.
import * as THREE from 'three';
import { creerRue, creerBrigade, RUE, BRIGADE, ZONES, COTES, pente } from './lieux.js';
import { creerHabitant } from './modeles.js';
import { SIEGES, asseoir, lever } from './trajet.js';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), amorti = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));
const VOILE = .35, PORTE = COTES.porte, SEUIL = { x: 1.3, z: PORTE.z }, FILE = 1.05;
const MARI = { peau: '#dfae8a', cheveux: '#2a201b', haut: '#7a2f38', bas: '#3d5a80', chaussures: '#f2f2f2', detail: '#2a1a1c', coiffure: 'courts', modele: 'mari' };

const EPOUSE = { peau: '#eac0a0', cheveux: '#33231a', haut: '#8b6f9c', bas: '#3d4a63', chaussures: '#2b2b2b', detail: '#5d4a6b', coiffure: 'longs', modele: 'epouse' };

/** o : ce que la mission emprunte au jeu (voir jeu.js). */
/** Réponse du chef à l'homme qui demande quelle loi autorise à entrer. */
const LOI = "Le flagrant délit, article 53 du code de procédure pénale. Des voisins viennent d'entendre une femme crier : des violences sont peut-être en cours. On entre.";
export function creerMission(o) {
  const { scene, camera, patrouille, animer, voile } = o, rue = creerRue(scene); creerBrigade(scene);
  const mari = creerHabitant(MARI); mari.visible = false; rue.g.add(mari);
  const femme = creerHabitant(EPOUSE), BLESSEE = { x: 4.42, z: -7.85 }; femme.visible = false; rue.g.add(femme); // assise par terre contre le lit
  const M = { actif: false, phase: '', faite: false, p: new THREE.Vector3() }, attentes = [], V = new THREE.Vector3();
  let eux = [], prise = null, essai = 0, t0 = 0, fondu = 0, noir = 0, plan = null, trace = [], ouverture = 0, ouvre = 0, vitesse = 0, vx = 0, vz = 0, capVue = 0, dedans = false, toque = 0, entre = false, hote = null, aVoir = false, ordre = null, menottes = null, geste = 0, battant = 0, pousse = false, baisse = 0, bilan = '';
  let mot = null; // consigne pendant les scènes
  rue.surligner(0);

  /* ---------- Enchaînement : une étape abandonnée ne reprend jamais ---------- */
  const libererAppartement = () => { hote = ordre = null; aVoir = pousse = false; geste = battant = baisse = 0; rue.porteChambre.rotation.y = 0; menottes?.removeFromParent(); menottes = null; femme.visible = false; rue.chambre(0); for (const e of eux) e.vise = e.garde = null; };
  const garder = p => { const e = essai; return p.then(v => e === essai ? v : new Promise(() => {})); };
  const jusqua = f => garder(new Promise(r => attentes.push([f, r])));
  const dit = (qui, texte) => garder(o.replique(qui, texte));
  const rideau = async (noirci, f) => { fondu = 1; await jusqua(() => noir >= 1); f(); fondu = 0; };
  const cinema = oui => { document.body.classList.toggle('cine', oui); o.passer.hidden = !oui; };
  const RX = v => RUE.x + v, enScene = (e, x, y, z, cap) => { e.x = x; e.y = y; e.z = z; e.cap = cap; e.v = 0; e.m.position.set(x, y + .03, z); e.m.rotation.set(0, cap, 0); };

  function embarquer(avecPrise) {
    for (const e of eux) { const u = e.m.userData; patrouille.m.add(e.m); u.assis = true; u.couche = 0; e.m.visible = true; e.m.position.set(e.siege.x, u.hanche ? .67 - u.hanche : -.3, e.siege.z); e.m.rotation.set(0, 0, 0); e.assis = true; }
    if (prise) { prise.m.visible = avecPrise; if (avecPrise) { patrouille.m.add(prise.m); prise.m.position.x = .42; } }
  }
  const menotter = m => { const u = m.userData.os; for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(.64, 0, c * .53); u['coude' + n].rotation.set(-.45, 0, -c * 1.38); } };
  function descendre(places) { eux.forEach((e, i) => { if (e.assis) lever(e.m, scene); e.assis = false; enScene(e, ...places[i]); }); }

  /* ---------- 1. La brigade ---------- */
  M.lancer = () => { preparer(); brigade(); };
  /** La mission commence par l'appel du CORG, en voiture devant la brigade. */
  M.appeler = () => { preparer(); cinema(true); M.phase = 'appel'; mot = 'Appel du CORG.'; plan = 'appel'; noir = 1; embarquer(false); patrouille.conduire([[BRIGADE.x + 9, BRIGADE.z + 7.7], [BRIGADE.x + 1.6, BRIGADE.z + 7.7]], 10); patrouille.arriver(); M.p.set(BRIGADE.x, 0, BRIGADE.z + 6); garder(o.pause(.7)).then(appel); };
  function preparer() {
    essai++; attentes.length = 0; M.actif = true; M.faite = true; bilan = ''; t0 = 0; vitesse = vx = vz = 0; dedans = false; ouverture = ouvre = toque = 0; mari.visible = false; rue.porte.rotation.y = 0; rue.surligner(0);
    eux = o.places().map((q, i) => ({ m: q.m, siege: SIEGES[i], joue: q.m === o.moi() })); libererAppartement(); prise = o.prise(); M.fini = entre = false;
    o.libererPrise(); if (prise) prise.vers = null; // à partir d'ici, c'est la mission qui l'anime
  }
  async function brigade() {
    cinema(true); M.phase = 'route'; mot = "Vous ramenez l'individu à la brigade.";
    await rideau(true, () => { embarquer(true); patrouille.conduire([[BRIGADE.x + 46, BRIGADE.z + 8.7], [BRIGADE.x + 14, BRIGADE.z + 8.7], [BRIGADE.x + 9, BRIGADE.z + 7.7], [BRIGADE.x + 1.6, BRIGADE.z + 7.7]], 10); plan = 'brigade'; M.p.set(BRIGADE.x, 0, BRIGADE.z + 6); });
    await jusqua(() => patrouille.etat !== 'roule');
    await rideau(true, () => {
      const X = BRIGADE.x, Z = BRIGADE.z; descendre([[X + 3.1, 0, Z + 6, Math.PI], [X + 4.7, 0, Z + 9.4, -Math.PI / 2], [X + 3.7, 0, Z + 4.9, Math.PI]]); M.phase = 'depot'; mot = "Vous déposez l'individu à la brigade."; plan = 'depot';
      eux[0].vers = [[X + .75, Z + 3.7], [X + .3, Z + 1.2]]; eux[2].vers = [[X + 1.2, Z + 2.6], [X + .8, Z + .9]]; eux[1].vers = [];
      if (prise) { const u = prise.m.userData; scene.add(prise.m); u.assis = false; u.couche = 0; prise.x = X + 2.1; prise.z = Z + 5; prise.vers = [[X + .1, Z + 3], [X + .05, Z + .2]]; prise.v = 0; prise.capM = Math.PI; }
    });
    await jusqua(() => !eux[0].vers.length && !eux[2].vers.length);
    await rideau(true, () => { if (prise) prise.m.visible = false; prise = null; embarquer(false); M.phase = 'appel'; mot = 'Appel du CORG.'; plan = 'appel'; });
    await dit('Vous', "L'individu est remis à la brigade."); appel();
  }
  async function appel() {
    o.sonRadio(); await dit(o.CORG, 'CORG à patrouille : violences intrafamiliales au 15 rue de la Paix. Des voisins ont entendu une femme crier au premier étage.');
    await dit('Vous', 'Reçu CORG, on y va tout de suite.'); o.dire(); route();
  }

  /* ---------- 2. La rue de la Paix ---------- */
  const STOP = [[RX(52), 8.7], [RX(15), 8.7], [RX(10), 7.7], [RX(2.9), 7.7]], DEBOUT = [[RX(2.4), 0, 6.15, Math.PI], [RX(4.9), 0, 6.1, Math.PI], [RX(3.6), 0, 6.15, Math.PI]], DEVANT = [[-.9, 4.7], [.9, 5], [2.4, 4.9]]; // au pied de la voiture, puis devant l'immeuble
  async function route() {
    M.phase = 'route'; mot = 'Direction : 15 rue de la Paix.';
    await rideau(true, () => { embarquer(false); patrouille.conduire(STOP, 11, true); plan = 'rue'; M.p.set(RX(2), 0, 5); });
    await jusqua(() => patrouille.etat !== 'roule'); await rideau(true, () => { M.phase = 'sortie'; mot = 'Vous descendez de voiture.'; plan = 'sortie'; o.dire(); descendre(DEBOUT); devant().forEach(([x, z], i) => { eux[i].vers = [[RX(x), z]]; }); });
    const d = t0; await jusqua(() => eux.every(e => !e.vers.length) || t0 - d > 6); controler();
  }
  const devant = () => { const P = [...DEVANT], j = eux.findIndex(e => e.joue); [P[0], P[j]] = [P[j], P[0]]; return P; }; // le joueur est face à l'entrée
  /** Les trois gendarmes sont devant l'immeuble : le joueur les dirige. */
  function controler() {
    cinema(false); o.dire(); if (prise) { prise.m.visible = false; prise = null; }
    const j = eux.findIndex(e => e.joue); if (M.phase !== 'sortie' || eux[0].vers.length) descendre(devant().map(([x, z]) => [RX(x), 0, z, Math.PI])); for (const e of eux) { e.m.visible = true; e.s = 0; e.file = false; }
    M.phase = 'libre'; plan = null; t0 = 0; vitesse = vx = vz = 0; trace = []; dedans = false; M.p.set(eux[j].x, 0, eux[j].z); o.orienter(0); o.dire('Vous', "C'est ici, au 15. L'appel vient du premier étage."); if (!M.fini) rue.surligner(1);
    const e = essai; setTimeout(() => { if (e === essai && M.phase === 'libre') o.dire(); }, 4500);
  }
  /** Passe la scène en cours, jusqu'au moment suivant où le joueur a quelque chose à faire. */
  M.passerScene = () => {
    if (!M.actif || !['route', 'depot', 'appel', 'sortie'].includes(M.phase)) return; essai++; attentes.length = 0; o.taire(); fondu = noir = 0; M.phase = '';
    patrouille.conduire(STOP, 11, true); patrouille.arriver(); controler();
  };
  /** Pour reprendre directement devant l'immeuble. */
  M.reprendre = () => { preparer(); patrouille.conduire(STOP, 11, true); patrouille.arriver(); controler(); };

  /* ---------- 3. La porte ---------- */
  M.peutToquer = () => M.phase === 'libre' && !M.fini && !entre && M.p.y > 2.6 && Math.hypot(M.p.x - RUE.x - 1.45, M.p.z - PORTE.z) < 1.7;
  M.toquer = async () => {
    if (!M.peutToquer()) return; M.phase = 'porte'; mot = 'Vous toquez à la porte.'; o.dire(); o.orienter(0); rue.surligner(0); plan = 'palier'; vitesse = 0;
    [[SEUIL.x, SEUIL.z], [.75, PORTE.z + 1.35], [.75, PORTE.z - 1.35]].forEach(([x, z], i) => { const e = eux[i]; e.vers = [...(e.y < 2.6 ? [[RX(-1.4), -7]] : []), ...(e.y < 2.6 || e.x < RX(-.3) ? [[RX(.2), -7]] : []), [RX(x), z]]; }); // ceux qui montent encore finissent l'escalier
    const debut = t0; await jusqua(() => eux.every(e => !e.vers.length) || t0 - debut > 6);
    toque = 1.5; o.sonToc(); await garder(o.pause(1.6)); await dit('Vous', "Gendarmerie nationale ! Ouvrez, s'il vous plaît."); mot = 'Un homme ouvre la porte.';
    mari.position.set(3.02, 3.02, PORTE.z + .06); mari.rotation.y = -Math.PI / 2; mari.visible = true; ouvre = 1; o.sonPorte(); await garder(o.pause(1.1)); plan = 'face';
    let texte = 'Bonjour. Tout va bien. Ma femme vient de partir chez sa sœur.'; mot = null;
    for (;;) {
      o.etat('dialogue'); const v = await garder(o.choisir('Homme', texte, [['soeur', 'Aller chez la sœur'], ['entrer', 'Demander à entrer']]));
      if (v === 'entrer') break;
      await garder(o.erreur("Rien ne prouve que sa femme est partie. Des voisins l'ont entendue crier : si vous repartez, elle est peut-être en danger derrière cette porte. Il faut d'abord demander à entrer.", '15 rue de la Paix')); texte = "Alors ? Je vous dis que tout va bien, elle est chez sa sœur.";
    }
    await dit('Vous', 'Des voisins ont entendu une femme crier. On souhaite entrer pour vérifier que tout va bien.');
    await dit('Homme', "Non, je refuse. Et d'abord, quelle loi vous autorise à entrer chez moi ?");
    await dit('Vous', LOI); o.dire(); entre = true; mot = "Vous entrez dans l'appartement."; plan = 'palier'; t0 = 0;
    // L'homme s'écarte ; le chef entre, puis l'appui, puis la couverture
    hote = { x: mari.position.x, z: mari.position.z, cap: mari.rotation.y, v: 0, vers: [[3.05, -2.05]] };
    [[4.5, -3.5], [3.75, -4.5], [4.1, -2.45]].forEach(([x, z], i) => { const e = eux[i]; e.attente = [.7, 3, 1.7][i]; e.vers = [...(i ? [[RX(1.55), PORTE.z]] : []), [RX(3.4), PORTE.z], [RX(x), z]]; });
    await jusqua(() => t0 > 2.6); plan = 'appart'; await jusqua(() => eux.every(e => !e.vers.length) || t0 > 12); await garder(o.pause(.6));
    femme.visible = true; for (const e of [eux[1], eux[2]]) { e.garde = true; e.vise = hote; } await dit('Vous', "Appui, couverture, restez avec lui. Je vérifie les autres pièces."); o.dire();
    if (eux[0].joue) { aVoir = true; o.etat('mission'); M.phase = 'libre'; plan = null; reprendreFile(); return; }
    eux[0].vers = [[RX(4.4), -4.9], [RX(4.4), -6], [RX(4.3), -6.6]]; eux[0].vise = BLESSEE; await garder(o.pause(1.6)); decouvrir();
  };

  /* ---------- 4. La chambre, puis l'interpellation ---------- */
  /** Attend que le joueur donne l'ordre, ou l'exécute (touche E ou bouton). */
  const attendre = (bouton, consigne) => { o.dire(); o.etat('mission'); M.phase = 'ordre'; mot = consigne; return garder(new Promise(r => { ordre = { bouton, r }; })).then(() => { ordre = null; M.phase = 'porte'; }); };
  async function decouvrir() {
    const chef = eux[0], appui = eux[2], MOI = appui.joue ? 'Moi' : 'Gendarme en appui';
    aVoir = false; rue.chambre(0); M.phase = 'porte'; mot = 'Une femme est blessée dans la chambre.'; plan = 'chambre'; vitesse = 0; o.orienter(0);
    if (chef.joue) { chef.vers = [[RX(4.3), -6.6]]; chef.vise = BLESSEE; } const d = t0; await jusqua(() => !chef.vers.length || t0 - d > 9);
    await dit('Femme', "Il m'a frappée… J'ai très mal au bras."); await dit('Vous', "Ne bougez pas, madame, on s'occupe de vous.");
    if (chef.joue) await attendre("Ordre à l'appui : interpeller l'homme", "Donne à l'appui l'ordre d'interpeller l'homme.");
    await dit('Vous', 'Appui, interpelle cet homme !'); plan = 'arrestation'; o.dire();
    if (appui.joue) await attendre("Interpeller l'homme", "Le chef te l'ordonne : interpelle l'homme."); mot = appui.joue ? "Tu interpelles l'homme." : "L'appui interpelle l'homme.";
    await dit(MOI, 'Monsieur, vous êtes interpellé. Mettez les mains dans le dos.'); o.dire();
    { const X = RX(hote.x), a = Math.atan2(X - appui.x, hote.z - appui.z); hote.dos = a; appui.vers = [[X - Math.sin(a) * .6, hote.z - Math.cos(a) * .6]]; } const f = t0; await jusqua(() => !appui.vers.length || t0 - f > 4);
    geste = .001; await jusqua(() => geste >= 1); menottes = o.menottes(); scene.add(menottes); await garder(o.pause(.9));
    await dit(MOI, "Menottes passées."); plan = 'chambre'; mot = 'Le chef demande les secours.'; o.sonRadio();
    await dit('Vous', "CORG de patrouille : une femme blessée et un homme interpellé au 15 rue de la Paix. Demandons les secours.");
    await dit(o.CORG, 'Reçu patrouille. Les secours sont en route.'); o.dire();
    bilan = "Entrée en flagrant délit (article 53 du code de procédure pénale). Femme blessée trouvée dans la chambre, secours demandés. Homme interpellé par l'appui, sur ordre du chef."; M.fini = true; o.etat('mission'); M.phase = 'libre'; plan = null; for (const e of eux) e.garde = !e.joue; reprendreFile(); o.bilan();
  }
  /** Texte du bouton d'action, s'il y a quelque chose à faire ici. */
  M.action = () => ordre ? ordre.bouton : M.peutToquer() ? 'Toquer à la porte' : '';
  M.agir = () => { if (document.body.classList.contains('cine')) return false; if (ordre) { ordre.r(); return true; } if (M.peutToquer()) { M.toquer(); return true; } return false; };
  M.ligneBilan = () => bilan && { lieu: '15 rue de la Paix', texte: bilan };
  M.etape = () => { // où aller maintenant
    if (M.phase !== 'libre' || M.fini) return null; const x = M.p.x - RUE.x, { y, z } = M.p;
    if (aVoir && y > 2.6 && x > 2.5) return { x: RX(4.4), z: -5.9, nom: 'Chambre' };
    if (y > 2.6) return { x: RX(1.45), z: PORTE.z, nom: 'Porte du premier étage' }; if (y > .15) return { x: RX(-1.4), z: -6.9, nom: 'Premier étage' };
    return z > -.6 ? { x: RX(0), z: -1, nom: 'Entrée du 15' } : { x: RX(-1.4), z: x > -.95 && z < -1.9 ? -1.2 : -1.9, nom: 'Escalier' };
  };
  M.consigne = () => {
    if (mot && M.phase !== 'libre') return mot; if (M.phase !== 'libre') return ''; if (M.fini) return 'Intervention terminée.'; if (aVoir) return 'Va voir dans la chambre.'; if (M.peutToquer()) return 'Toque à la porte.';
    const { y, z } = M.p; return y > 2.6 ? 'Approche-toi de la porte en surbrillance.' : z > -.6 && y < .15 ? 'Entre au 15 rue de la Paix.' : "Monte au premier étage par l'escalier.";
  };

  /* ---------- Marche dans l'immeuble ---------- */
  const hauteur = (q, z) => typeof q.y === 'function' ? q.y(z) : q.y;
  /** Hauteur du sol si l'on peut se tenir en (x, z) en venant de la hauteur y ; sinon null. */
  function solA(x, z, y) {
    if (z > .5 && x > RUE.x - .2 && Math.abs(x - patrouille.x) < 2.7 && Math.abs(z - patrouille.z) < 1.4) return null; // la voiture
    let r = null; const X = x - RUE.x; if (hote && y > 2 && Math.hypot(X - hote.x, z - hote.z) < .5) return null;
    for (const q of ZONES) if ((!q.appart || entre) && X >= q.x0 && X <= q.x1 && z >= q.z0 && z <= q.z1) { const h = hauteur(q, z); if (Math.abs(h - y) < .4 && (r === null || Math.abs(h - y) < Math.abs(r - y))) r = h; } return r;
  }
  function pas(p, dx, dz) { for (const [a, b] of [[dx, dz], [dx, 0], [0, dz]]) { if (!a && !b) continue; const h = solA(p.x + a, p.z + b, p.y); if (h !== null) { p.x += a; p.z += b; p.y = h; return true; } } return false; }
  const reprendreFile = () => { const e = eux.find(q => q.joue); M.p.set(e.x, 3, e.z); trace = [{ x: e.x, y: 3, z: e.z, d: 0 }]; o.orienter(angle(e.cap - Math.PI), baisse); baisse = 0; for (const q of eux) { q.fige = true; q.file = false; q.s = 0; } }; // les collègues restent en place jusqu'à ce que le joueur s'éloigne
  function marcher(e, x, z, v, dt) { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), but = Math.min(v, d * 3.5); e.v = amorti(e.v ?? 0, but, 8, dt); const l = Math.min(d, e.v * dt); if (d > 1e-4) { e.x += dx / d * l; e.z += dz / d * l; } if (d > .12) e.cap += angle(Math.atan2(dx, dz) - e.cap) * (1 - Math.exp(-8 * dt)); return d - l; }
  const montrer = (e, dt, t) => { e.m.position.set(e.x, e.y + .03, e.z); e.m.rotation.y = e.cap; animer(e.m, e.v < .12 ? 0 : e.v, dt, t); };

  function libre(dt, t) {
    const e = eux.find(q => q.joue), { x, y, n, repere } = o.entree(dt), s = Math.sin(repere), c = Math.cos(repere), v = o.MARCHE; const wx = (c * x + s * y) * v, wz = (-s * x + c * y) * v;
    vx = amorti(vx, wx, 10, dt); vz = amorti(vz, wz, 10, dt); const ax = M.p.x, az = M.p.z, monte = M.p.y > .05 && M.p.y < 2.95 ? .75 : 1; if (Math.hypot(vx, vz) > .02) pas(M.p, vx * dt * monte, vz * dt * monte);
    const fait = Math.hypot(M.p.x - ax, M.p.z - az) / dt; vitesse = amorti(vitesse, fait, 15, dt); e.x = M.p.x; e.z = M.p.z; e.y = amorti(e.y, M.p.y, 14, dt); e.v = vitesse;
    if (n > .05) e.cap += angle(Math.atan2(wx, wz) - e.cap) * (1 - Math.exp(-12 * dt)); else if (o.premiere()) e.cap += angle(o.regard().lacet + Math.PI - e.cap) * (1 - Math.exp(-8 * dt)); montrer(e, dt, t); if (n > .05) o.derriere(angle(e.cap - Math.PI));
    // Les deux autres : de chaque côté dehors, l'un derrière l'autre dans l'immeuble
    const dans = M.p.z < 1.1; if (dans && !trace.length) trace = [{ x: RX(0), y: 0, z: 1.6, d: 0 }]; if (!dans && trace.length && eux.every(q => q.joue || q.z > .9)) { trace = []; for (const q of eux) { q.file = false; q.s = 0; } }
    if (trace.length) { const a = trace[trace.length - 1], d = Math.hypot(M.p.x - a.x, M.p.z - a.z); if (d > .12) { trace.push({ x: M.p.x, y: M.p.y, z: M.p.z, d: a.d + d }); if (trace.length > 900) trace.splice(0, 200); } }
    let rang = 0;
    for (const q of eux) {
      if (q.joue) continue; rang++; const cote = rang === 1 ? 1 : -1;
      if (q.garde) { q.v = amorti(q.v ?? 0, 0, 8, dt); if (q.vise) q.cap += angle(Math.atan2(RX(q.vise.x) - q.x, q.vise.z - q.z) - q.cap) * (1 - Math.exp(-6 * dt)); }
      else if (q.fige) { q.v = amorti(q.v ?? 0, 0, 8, dt); if (Math.hypot(M.p.x - trace[0].x, M.p.z - trace[0].z) > 1.4) q.fige = false; }
      else if (trace.length) {
        if (!q.file) { if (marcher(q, trace[0].x, trace[0].z, 2.4, dt) < .25) { q.file = true; q.s = trace[0].d; } }
        else {
          const fin = trace[trace.length - 1], reste = Math.hypot(M.p.x - fin.x, M.p.z - fin.z), but = Math.max(trace[0].d, fin.d + reste - rang * FILE), ecart = but - q.s; q.s = Math.max(q.s, trace[0].d); const w = Math.max(0, Math.min(2.6, ecart * 3)); q.s += w * dt;
          let i = trace.findIndex(a => a.d >= q.s); if (i < 0) i = trace.length - 1; const b = trace[i], a = trace[Math.max(0, i - 1)], k = b.d > a.d ? Math.min(1, (q.s - a.d) / (b.d - a.d)) : 1, X = a.x + (b.x - a.x) * k, Z = a.z + (b.z - a.z) * k; const l = Math.hypot(X - q.x, Z - q.z);
          if (l > .004) q.cap += angle(Math.atan2(X - q.x, Z - q.z) - q.cap) * (1 - Math.exp(-9 * dt)); const m = Math.min(1, 3.2 * dt / Math.max(l, 1e-4)); q.x += (X - q.x) * m; q.z += (Z - q.z) * m; q.y = amorti(q.y, a.y + (b.y - a.y) * k, 12, dt); q.v = amorti(q.v ?? 0, Math.min(2.6, l * m / dt), 8, dt);
        }
      } else { const sc = Math.sin(e.cap), cc = Math.cos(e.cap), X = M.p.x + cc * cote * 1.35 - sc * .75, Z = M.p.z - sc * cote * 1.35 - cc * .75, bon = solA(X, Math.max(.5, Z), 0) !== null; if (bon) { if (marcher(q, X, Math.max(.5, Z), 2.5, dt) < .15) q.cap += angle(e.cap - q.cap) * (1 - Math.exp(-6 * dt)); } else q.v = amorti(q.v, 0, 8, dt); q.y = 0; }
      montrer(q, dt, t);
    }
  }

  M.avancer = (dt, t) => {
    t0 += dt; noir = Math.max(0, Math.min(1, noir + (fondu ? 1 : -1) * dt / VOILE)); voile.style.opacity = noir;
    for (const e of eux) if (e.assis) asseoir(e, animer, dt, t);
    if (prise && !prise.vers) { asseoir({ m: prise.m, siege: { x: .42, z: -.8 } }, animer, dt, t); menotter(prise.m); }
    else if (prise) { // menotté, entre deux gendarmes
      if (prise.vers.length) { const [x, z] = prise.vers[0], e = { x: prise.x, z: prise.z, cap: prise.capM, v: prise.v }; if (marcher(e, x, z, 1.35, dt) < .2) prise.vers.shift(); prise.x = e.x; prise.z = e.z; prise.capM = e.cap; prise.v = e.v; } else prise.v = 0;
      const u = prise.m.userData.os; prise.m.position.set(prise.x, .03, prise.z); prise.m.rotation.set(0, prise.capM, 0); animer(prise.m, prise.v, dt, t); menotter(prise.m); u.tete.rotation.set(.2, 0, 0);
    }
    if (M.phase === 'depot' || M.phase === 'sortie') for (const e of eux) { if (e.vers.length) { if (marcher(e, ...e.vers[0], 1.4, dt) < .2) e.vers.shift(); } else e.v = amorti(e.v, 0, 8, dt); montrer(e, dt, t); }
    if (M.phase === 'porte' || M.phase === 'ordre') eux.forEach((e, i) => {
      if (entre && (e.attente -= dt) > 0) e.v = amorti(e.v, 0, 8, dt);
      else if (e.vers.length) { if (marcher(e, ...e.vers[0], entre ? 1.35 : 1.8, dt) < (e.vers.length > 1 ? .2 : .06)) e.vers.shift(); } else { e.v = amorti(e.v, 0, 8, dt); e.cap += angle((e.vise ? Math.atan2(RX(e.vise.x) - e.x, e.vise.z - e.z) : entre ? i === 1 ? Math.PI / 2 : Math.atan2(RX(hote.x) - e.x, hote.z - e.z) : i ? Math.atan2(RX(2.9) - e.x, PORTE.z - e.z) : Math.PI / 2) - e.cap) * (1 - Math.exp(-7 * dt)); }
      { const h = solA(e.x, e.z, e.y); e.y = amorti(e.y, h ?? 3, 12, dt); } montrer(e, dt, t);
      if (i === 2 && geste > 0) { const u = e.m.userData.os, k = Math.min(1, geste * 2); for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(-.55 * k, 0, -c * .12 * k); u['coude' + n].rotation.set(-.6 * k, 0, 0); } }
      if (!i && toque > 0) { const u = e.m.userData.os, k = Math.min(1, (1.5 - toque) * 5, toque * 4); u.brasD.rotation.x = -1.35 * k; u.brasD.rotation.z = -.05; u.coudeD.rotation.x = -.75 * k - Math.max(0, Math.sin((1.5 - toque) * 17)) * .28 * k; }
    });
    toque = Math.max(0, toque - dt); if (M.phase === 'libre') libre(dt, t);
    ouverture = amorti(ouverture, ouvre, 4, dt); if (!ouvre && ouverture < .03) { ouverture = 0; mari.visible = false; } rue.porte.rotation.y = ouverture * 1.45;
    if (hote) { if (hote.vers.length) { if (marcher(hote, ...hote.vers[0], 1, dt) < .06) hote.vers.shift(); } else { hote.v = amorti(hote.v, 0, 8, dt); const c = eux[eux[2]?.garde ? 2 : 0]; if (c) hote.cap += angle((hote.dos ?? Math.atan2(c.x - RX(hote.x), c.z - hote.z)) - hote.cap) * (1 - Math.exp(-4 * dt)); } mari.position.set(hote.x, 3.02, hote.z); mari.rotation.y = hote.cap; }
    if (mari.visible) { animer(mari, hote && hote.v > .12 ? hote.v : 0, dt, t); const u = mari.userData.os; u.tete.rotation.y = M.phase === 'porte' ? Math.sin(t * 1.1) * .08 : 0; u.brasG.rotation.z = .1; u.brasD.rotation.z = -.1; }
    if (!pousse && entre && eux.length && Math.hypot(eux[0].x - RX(4.4), eux[0].z + 5.45) < 1) { pousse = true; o.sonPorte(); }
    if (pousse && battant < 1) { battant = Math.min(1, battant + dt / .7); rue.porteChambre.rotation.y = -1.5 * battant * (2 - battant); }
    if (geste > 0) { // les bras passent dans le dos, puis les menottes relient les poignets
      geste = Math.min(1, geste + dt / 1.1); const u = mari.userData.os, k = geste * geste * (3 - 2 * geste); for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(.64 * k, 0, c * (.1 + .43 * k)); u['coude' + n].rotation.set(-.45 * k, 0, -c * 1.38 * k); } u.tete.rotation.set(.2 * k, 0, 0);
      if (menottes) { mari.updateWorldMatrix(true, true); u.mainG.getWorldPosition(V); u.mainD.getWorldPosition(A); menottes.position.copy(V).add(A).multiplyScalar(.5); menottes.quaternion.copy(mari.quaternion); }
    }
    if (femme.visible) { // assise, elle se tient le bras
      const u = femme.userData.os; femme.userData.assis = true; animer(femme, 0, dt, t); femme.position.set(BLESSEE.x, 3.13 - (femme.userData.hanche ?? .9), BLESSEE.z); femme.rotation.y = -Math.PI / 2; u.corps.rotation.x = .1 + Math.sin(t * 1.6) * .015;
      u.jambeG.rotation.set(-1.5, 0, .1); u.genouG.rotation.x = .12; u.jambeD.rotation.set(-2.05, 0, -.05); u.genouD.rotation.x = 1.25; u.brasG.rotation.set(-.3, 0, .05); u.coudeG.rotation.set(-1.25, 0, -.5); u.brasD.rotation.set(-.55, 0, .2); u.coudeD.rotation.set(-1.45, 0, .75); u.tete.rotation.set(.12, M.phase === 'libre' ? -.5 : -.75, 0);
    }
    if (aVoir && M.phase === 'libre') { rue.chambre(.55 + .45 * Math.sin(t * 4)); if (M.p.y > 2.6 && M.p.z < -5.95 && M.p.x > RX(2.6)) decouvrir(); }
    if (M.phase === 'libre' && !M.fini && !entre) rue.surligner(.55 + .45 * Math.sin(t * 4));
    for (const a of [...attentes]) if (a[0]()) { const i = attentes.indexOf(a); if (i >= 0) attentes.splice(i, 1); a[1](); }
  };

  /* ---------- Caméra ---------- */
  /** Part du trajet A -> C qui reste libre de tout mur. */
  function degager(A, C) {
    let r = 1; const a = [A.x - RUE.x, A.y, A.z], d = [C.x - A.x, C.y - A.y, C.z - A.z];
    for (const b of rue.blocs) { let e = 0, s = 1; for (let i = 0; i < 3 && e < s; i++) { const lo = b[i * 2] - .14, hi = b[i * 2 + 1] + .14; if (Math.abs(d[i]) < 1e-6) { if (a[i] < lo || a[i] > hi) e = 2; } else { let u = (lo - a[i]) / d[i], w = (hi - a[i]) / d[i]; if (u > w) [u, w] = [w, u]; e = Math.max(e, u); s = Math.min(s, w); } } if (e < s && e > 0) r = Math.min(r, e); }
    return Math.max(.05, r - .02);
  }
  const vise = (x, y, z, a, b, c) => { camera.position.set(x, y, z); camera.lookAt(a, b, c); }, A = new THREE.Vector3(), C = new THREE.Vector3();
  let recul = 1, biaisY = 0;
  M.cadrer = dt => {
    const etroit = innerWidth < innerHeight, e = eux.find(q => q.joue), r = o.regard(), un = o.premiere(), f = etroit ? 74 : un ? 70 : 62; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } if (camera.view?.enabled) camera.clearViewOffset();
    for (const q of eux) q.m.visible = true; const P = patrouille;
    if (plan && un && e?.assis) { capVue = Math.abs(angle(P.cap - capVue)) > 1 ? P.cap : angle(capVue + angle(P.cap - capVue) * (1 - Math.exp(-6 * dt))); e.m.visible = false; const s = Math.sin(P.cap), c = Math.cos(P.cap), l = e.siege.x, z = e.siege.z + .1; camera.position.set(P.x + l * c + z * s, 1.42, P.z - l * s + z * c); camera.rotation.set(-r.tangage, capVue + Math.PI + r.lacet, 0, 'YXZ'); return; }
    if (plan && un && e) { // scène vue par les yeux du joueur
      const base = M.phase === 'porte' && !entre ? Math.atan2(e.x - RX(2.9), e.z - PORTE.z) : e.cap - Math.PI; capVue = Math.abs(angle(base - capVue)) > 1.6 ? base : angle(capVue + angle(base - capVue) * (1 - Math.exp(-6 * dt)));
      baisse = amorti(baisse, e.vise === BLESSEE ? .5 : 0, 4, dt); camera.position.set(e.x, e.y + 1.68, e.z); camera.rotation.set(-r.tangage - baisse, capVue + r.lacet, 0, 'YXZ'); e.m.visible = false; return;
    }
    if (plan === 'brigade') return vise(BRIGADE.x - 8, 2.3, BRIGADE.z + (etroit ? 14.6 : 12.4), P.x - 1, 1.5, P.z - 1.5);
    if (plan === 'depot') return vise(BRIGADE.x - (etroit ? 4.6 : 5.4), 2.5, BRIGADE.z + 9.6 - Math.min(1, t0 * .02), BRIGADE.x + 1.1, 1.45, BRIGADE.z + 2.4);
    if (plan === 'appel') return vise(P.x - 5.2 * (etroit ? 1.3 : 1), 1.9, P.z - 2.6, P.x, innerHeight < 480 ? -.5 : .5, P.z);
    if (plan === 'rue') return vise(RX(-6.5), 2.4, etroit ? 15 : 13.4, P.x - 1, 1.6, P.z - 2);
    if (plan === 'sortie') return vise(RX(etroit ? -6.2 : -5), 2.1, 2.2, RX(1.9), 1.15, 6);
    if (plan === 'palier') return vise(RX(-1.75), 5.35, PORTE.z - (etroit ? .4 : .9), RX(1.7), 4.15, PORTE.z);
    if (plan === 'appart') return vise(RX(5.2), etroit ? 5.3 : 5.05, -1.62, RX(etroit ? 3.3 : 3.45), etroit ? 3.9 : 4.05, etroit ? -2.5 : -3.5);
    if (plan === 'chambre') return vise(RX(etroit ? 2.75 : 2.7), 4.85, etroit ? -5.75 : -5.85, RX(etroit ? 4.3 : 4.2), 3.95, etroit ? -7.15 : -7.1);
    if (plan === 'arrestation') return vise(RX(5.1), 4.95, etroit ? -3.6 : -3.9, RX(3.35), 4.15, -2.2);
    if (plan === 'face') return vise(RX(etroit ? .15 : .42), 4.78, PORTE.z + .72, RX(3), etroit ? 4.2 : 4.32, PORTE.z - .02);
    const s = Math.sin(r.lacet), c = Math.cos(r.lacet);
    if (un) { camera.position.set(e.x, e.y + 1.68, e.z); camera.rotation.set(-r.tangage, r.lacet, 0, 'YXZ'); e.m.visible = false; }
    else {
      const dans = e.z < .3, D = dans ? 2.5 : 4.4, tg = r.tangage + (dans ? .16 : .06), h = Math.cos(tg); A.set(e.x, e.y + 1.62, e.z); C.set(e.x + s * D * h + c * (dans ? .15 : .5), A.y + Math.sin(tg) * D + .1, e.z + c * D * h - s * (dans ? .15 : .5)); C.y = Math.max(C.y, .4);
      { // dans l'escalier, la caméra suit la pente
        const X = e.x - RUE.x, w = X < -.95 && e.z < COTES.bas + .3 && e.y < 2.97 ? Math.min(1, (2.97 - e.y) * 1.6, (COTES.bas + .3 - e.z) * 1.5) : 0; biaisY = amorti(biaisY, w * Math.max(-1.35, Math.min(1.35, pente(C.z) - e.y)), 5, dt); C.y += biaisY; }
      const k = degager(A, C); recul = k < recul ? k : amorti(recul, k, 5, dt); camera.position.lerpVectors(A, C, recul); camera.rotation.set(-tg - Math.atan2(biaisY, D) * .8, r.lacet, 0, 'YXZ'); e.m.visible = recul * D > .75;
    }
    for (const q of eux) if (!q.joue) { V.set(q.x, q.y + 1.4, q.z).sub(camera.position); const loin = Math.hypot(V.x, V.z), av = -V.x * s - V.z * c, l = Math.abs(V.x * c - V.z * s), moi = Math.hypot(e.x - camera.position.x, e.z - camera.position.z); if (Math.abs(q.y - e.y) < 2 && (loin < .75 || !un && av > 0 && av < moi - .2 && l < .55)) q.m.visible = false; } // un collègue ne bouche jamais la vue
  };
  /** Tout est rangé : le quartier retrouve ses gendarmes. */
  M.ranger = () => { essai++; attentes.length = 0; for (const e of eux) { if (e.assis) lever(e.m, scene); e.m.visible = true; } libererAppartement(); eux = []; prise = null; entre = false; M.actif = M.faite = M.fini = false; M.phase = ''; plan = null; fondu = noir = 0; voile.style.opacity = 0; cinema(false); ouverture = ouvre = 0; mari.visible = false; rue.porte.rotation.y = 0; rue.surligner(0); bilan = ''; };
  return M;
}

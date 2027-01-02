// Interventions sur appel du CORG : le 15 rue de la Paix (violences intrafamiliales), et le cambriolage (voir cambriolage.js).
import * as THREE from 'three';
import { creerRue, creerBrigade, RUE, BRIGADE, ZONES, COTES, CHAUSSEE, pente } from './lieux.js';
import { creerCambriolage } from './cambriolage.js';
import { geneDe } from './volant.js';
import { obstacles as quartier } from './monde.js';
import { creerHabitant } from './modeles.js';
import { SIEGES, siegeGarde, asseoir, lever } from './trajet.js';

const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), amorti = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));
const VOILE = .35, PORTE = COTES.porte, SONNETTE = COTES.sonnette, HANCHE = .925, /* hauteur de hanche d'un gendarme : sert à régler sa distance au mur */ ENTREE = COTES.entree, FILE = 1.05;
const MARI = { peau: '#dfae8a', cheveux: '#2a201b', haut: '#7a2f38', bas: '#3d5a80', chaussures: '#f2f2f2', detail: '#2a1a1c', coiffure: 'courts', modele: 'mari' };

const EPOUSE = { peau: '#eac0a0', cheveux: '#33231a', haut: '#8b6f9c', bas: '#3d4a63', chaussures: '#2b2b2b', detail: '#5d4a6b', coiffure: 'longs', modele: 'epouse' };

/** o : ce que la mission emprunte à la simulation (voir simulation.js). */
/** Réponse du chef à l'homme qui demande quelle loi autorise à entrer. */
const LOI = "Le flagrant délit, article 53 du code de procédure pénale. Des voisins viennent d'entendre une femme crier : des violences sont peut-être en cours. On entre.";
/** Mauvaises réponses : pourquoi elles n'autorisent pas à entrer. */
const REFUS = {
  decision: "La décision du chef de patrouille ne suffit pas : un gendarme ne peut pas entrer chez quelqu'un de sa seule initiative. Il faut un cadre légal.",
  assentiment: "L'occupant vient de refuser : vous n'avez donc pas son assentiment. Il faut un autre cadre légal.",
};
export function creerMission(o) {
  const { scene, camera, patrouille, animer, voile } = o, rue = creerRue(scene); creerBrigade(scene);
  const mari = creerHabitant(MARI); mari.visible = false; rue.g.add(mari);
  const femme = creerHabitant(EPOUSE), BLESSEE = { x: 4.42, z: -7.85, baisse: .5 }; femme.visible = false; rue.g.add(femme); // assise par terre contre le lit
  const M = { actif: false, phase: '', faite: false, p: new THREE.Vector3() }, attentes = [], V = new THREE.Vector3();
  let eux = [], prise = null, essai = 0, t0 = 0, fondu = 0, noir = 0, plan = null, trace = [], ouverture = 0, ouvre = 0, vitesse = 0, vx = 0, vz = 0, capVue = 0, dedans = false, presse = 0, sonne = false, entre = false, hote = null, aVoir = false, ordre = null, menottes = null, geste = 0, battant = 0, pousse = false, baisse = 0, bilan = '', avant = [], escorte = null, monte = 0, transport = false, L = null, H = null;
  let captif = mari; // l'homme que l'on menotte et conduit : celui de l'appartement, ou le cambrioleur
  let apres = null, capSuivi = 0;
  let mot = null; // consigne pendant les scènes
  rue.surligner(0);
  // Lieux : zones de marche, murs qui arrêtent la caméra, et chaussée où rouler
  const LRUE = { ...RUE, zones: ZONES, blocs: rue.blocs, zmin: .5, dedans: z => z < 1.1, ...CHAUSSEE, gens: [] }, LBRIGADE = { ...BRIGADE, zones: [{ x0: -115, x1: 115, z0: .7, z1: 12.1, y: 0 }], blocs: [[-8.5, 8.5, 0, 6.4, -9, 0]], zmin: .8, dedans: () => false, ...CHAUSSEE, gens: [] }; L = LRUE;

  const K = { scene, o, M, rue, gens: () => eux, vers: (i, x, z) => { eux[i].vers = [[x, z]]; }, phase: p => { M.phase = p; }, plan: p => { plan = p; }, mot: m => { mot = m; }, arret: () => { vitesse = vx = vz = 0; }, temps: () => t0 };
  /* ---------- Enchaînement : une étape abandonnée ne reprend jamais ---------- */
  const libererAppartement = () => { if (prise?.m === mari || mari.parent !== rue.g) { mari.userData.assis = false; rue.g.add(mari); mari.rotation.set(0, 0, 0); for (const o of Object.values(mari.userData.os)) o?.rotation?.set(0, 0, 0); } escorte = null; monte = 0; transport = false; hote = ordre = null; aVoir = pousse = false; geste = battant = baisse = 0; rue.porteChambre.rotation.y = 0; captif = mari; menottes?.removeFromParent(); menottes = null; femme.visible = false; rue.chambre(0); for (const e of eux) e.vise = e.garde = null; };
  const garder = p => { const e = essai; return p.then(v => e === essai ? v : new Promise(() => {})); };
  const jusqua = f => garder(new Promise(r => attentes.push([f, r])));
  const dit = (qui, texte) => garder(o.replique(qui, texte));
  const rideau = async (noirci, f) => { fondu = 1; await jusqua(() => noir >= 1); f(); fondu = 0; };
  const cinema = oui => { document.body.classList.toggle('cine', oui); o.passer.hidden = !oui; };
  const RX = v => RUE.x + v, enScene = (e, x, y, z, cap) => { e.x = x; e.y = y; e.z = z; e.cap = cap; e.v = 0; e.m.position.set(x, y + .03, z); e.m.rotation.set(0, cap, 0); };

  const prendreSiege = e => { const u = e.m.userData; patrouille.m.add(e.m); u.assis = true; u.couche = 0; e.m.visible = true; e.m.position.set(e.siege.x, u.hanche ? .67 - u.hanche : -.3, e.siege.z); e.m.rotation.set(0, 0, 0); e.assis = true; };
  function embarquer(avecPrise) {
    eux[2].siege = prise && avecPrise ? siegeGarde(prise.cote ?? 1) : SIEGES[2]; eux.forEach(prendreSiege); // l'appui s'assied à côté de la personne qu'il a menottée
    if (prise) { prise.m.visible = avecPrise; if (avecPrise) { patrouille.m.add(prise.m); prise.m.position.x = (prise.cote ?? 1) * .42; } }
  }
  const tenirBras = e => { const u = e.m.userData.os; for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(-.55, 0, -c * .12); u['coude' + n].rotation.set(-.6, 0, 0); } };
  const menotter = m => { const u = m.userData.os; for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(.64, 0, c * .53); u['coude' + n].rotation.set(-.45, 0, -c * 1.38); } };
  function descendre(places) { eux.forEach((e, i) => { if (e.assis) lever(e.m, scene); e.assis = false; enScene(e, ...places[i]); }); }

  /* ---------- 1. La brigade ---------- */
  /** La patrouille quitte la place pour la brigade. retour : s'il reste des contrôles, on revient ensuite sur la place. */
  M.lancer = retour => { avant = []; preparer(VIF); apres = retour ?? null; brigade(); };
  /** La mission commence par l'appel du CORG, en voiture devant la brigade. */
  M.appeler = (histoire, suite) => { avant = suite ? M.ligneBilan() : []; preparer(histoire === 'cambriolage' ? CASSE : VIF); cinema(true); M.phase = 'appel'; mot = 'Appel du CORG.'; plan = 'appel'; noir = 1; embarquer(false); patrouille.conduire([[BRIGADE.x + 9, BRIGADE.z + 7.7], [BRIGADE.x + 1.6, BRIGADE.z + 7.7]], 10); patrouille.arriver(); M.p.set(BRIGADE.x, 0, BRIGADE.z + 6); garder(o.pause(.7)).then(() => suite && dit('Vous', "L'individu est remis à la brigade.")).then(appel); };
  function preparer(histoire) {
    apres = null; H = histoire; L = H.lieu; casse.ranger(); H.preparer?.(); essai++; attentes.length = 0; M.actif = true; M.faite = true; bilan = ''; t0 = 0; vitesse = vx = vz = 0; dedans = false; ouverture = ouvre = presse = 0; mari.visible = false; rue.porte.rotation.y = 0; rue.surligner(0);
    eux = o.places().map((q, i) => ({ m: q.m, siege: SIEGES[i], joue: q.m === o.moi() })); libererAppartement(); prise = o.prise() ?? null; M.fini = entre = false;
    o.libererPrise(); if (prise) prise.vers = null; // à partir d'ici, c'est la mission qui l'anime
  }
  async function brigade() {
    cinema(true); M.phase = 'route'; mot = prise ? "Vous emmenez l'individu à la brigade." : 'Vous rentrez à la brigade.'; let roule = false;
    await rideau(true, () => { embarquer(true); roule = patrouille.partir(o.riverains()); capSuivi = capVue = patrouille.cap; M.p.set(patrouille.x, 0, patrouille.z); plan = 'depart'; o.sonPorte(); });
    if (roule) await jusqua(() => patrouille.etat !== 'roule' || patrouille.x > 42); // la voiture quitte la place et s'éloigne sur la route
    await rideau(true, () => { embarquer(true); patrouille.conduire([[BRIGADE.x + 46, BRIGADE.z + 8.7], [BRIGADE.x + 14, BRIGADE.z + 8.7], [BRIGADE.x + 9, BRIGADE.z + 7.7], [BRIGADE.x + 1.6, BRIGADE.z + 7.7]], 10); plan = 'brigade'; M.p.set(BRIGADE.x, 0, BRIGADE.z + 6); });
    await jusqua(() => patrouille.etat !== 'roule');
    const remis = !!prise; if (remis) await deposer();
    await rideau(true, () => { if (prise) prise.m.visible = false; prise = null; embarquer(false); M.phase = 'appel'; mot = apres ? 'Vous retournez sur la place.' : 'Appel du CORG.'; plan = 'appel'; });
    if (apres) { await dit('Vous', "L'individu est remis à la brigade. On retourne sur la place pour finir les contrôles."); o.dire(); await rideau(true, revenir); return; }
    if (remis) await dit('Vous', "L'individu est remis à la brigade."); appel();
  }
  const revenir = () => { const f = apres; apres = null; f(); };
  /** L'utilisateur incarne un autre des trois gendarmes, là où il se trouve ; l'intervention continue. */
  M.incarner = () => {
    const avant = eux.find(e => e.joue), e = eux.find(q => q.m === o.moi()); if (!e || e === avant) return; for (const q of eux) { q.joue = q === e; q.m.visible = true; } vitesse = vx = vz = 0; recul = 1; capVue = e.cap - Math.PI;
    if (o.volant.actif) { o.volant.incarner(e.m); return; } if (ordre) ordre.r(); // l'ordre attendu de l'ancien personnage est donné par l'ordinateur
    if (e.assis && transport && M.phase === 'libre') { partir(); return; } if (escorte) { if (e === escorte) e.auto = null; else if (avant === escorte && !monte && M.phase === 'libre') guiderAppui(); }
    if (M.phase !== 'libre') return;
    if (aVoir) { aVoir = false; M.phase = 'porte'; plan = 'appart'; mot = 'Le chef vérifie les autres pièces.'; for (const q of eux) q.fige = null; eux[0].vers = [[RX(4.4), -4.9], [RX(4.4), -6], [RX(4.3), -6.6]]; eux[0].vise = BLESSEE; garder(o.pause(1.6)).then(decouvrir); return; }
    const file = trace, s = e.s, suivait = e.file && file.length > 1, rangs = eux.map(q => [q, q.file, q.s]); reprendreFile(); baisse = 0; if (!suivait) return;
    // Dans l'escalier : ceux de derrière gardent leur rang ; ceux de devant attendent qu'on les rejoigne
    const fin = { x: e.x, y: e.y, z: e.z, d: s }; trace = [...file.filter(a => a.d < s - .05), fin]; for (const [q, f, r] of rangs) if (q !== e) { q.fige = null; if (f && r <= s) { q.file = true; q.s = r; } else if (!q.auto && !q.garde) q.devant = true; }
  };
  /** La voiture est devant la brigade : on fait entrer la personne interpellée. */
  async function deposer() {
    await rideau(true, () => {
      const X = BRIGADE.x, Z = BRIGADE.z; patrouille.poser(X + 2.9, Z + 7.7, -Math.PI / 2); descendre([[X + 3.9, 0, Z + 6, Math.PI], [X + 4.7, 0, Z + 9.4, -Math.PI / 2], [X + 2.5, 0, Z + 5.6, -2.4]]); M.phase = 'depot'; mot = "Vous déposez l'individu à la brigade."; plan = 'depot'; o.orienter(0);
      eux[0].vers = [[X + 2, Z + 3.7], [X + 1.3, Z + 1.7]]; eux[2].vers = [[X + .1, Z + 3.1], [X + .05, Z + .95]]; eux[1].vers = [];
      if (prise) { const u = prise.m.userData; scene.add(prise.m); u.assis = false; u.couche = 0; prise.capM = eux[2].cap; prise.vers = true; prise.v = 0; }
    });
    await jusqua(() => !eux[0].vers.length && !eux[2].vers.length);
  }
  async function appel() {
    o.sonRadio(); await dit(o.CORG, H.annonce);
    await dit('Vous', 'Reçu CORG, on y va tout de suite.'); o.dire(); route();
  }

  /* ---------- 2. La rue de la Paix ---------- */
  // Au pied de la voiture, puis devant l'immeuble (repère du lieu)
  const STOP = () => [[52, 8.7], [15, 8.7], [10, 7.7], [2.9, 7.7]].map(([x, z]) => [L.x + x, L.z + z]), DEBOUT = () => [[2.4, 6.15], [4.9, 6.1], [3.6, 6.15]].map(([x, z]) => [L.x + x, 0, L.z + z, Math.PI]);
  const VIF = { lieu: LRUE, devant: [[ENTREE, 4.7], [ENTREE + 1.75, 5], [ENTREE + 3.3, 4.9]], annonce: 'CORG à patrouille : violences intrafamiliales au 15 rue de la Paix. Des voisins ont entendu une femme crier au premier étage.', route: 'Direction : 15 rue de la Paix.', arrivee: "C'est ici, au 15. L'appel vient du premier étage." };
  async function route() {
    M.phase = 'route'; mot = H.route;
    await rideau(true, () => { embarquer(false); patrouille.conduire(STOP(), 11, true); plan = 'rue'; M.p.set(L.x + 2, 0, L.z + 5); });
    await jusqua(() => patrouille.etat !== 'roule'); await rideau(true, () => { M.phase = 'sortie'; mot = 'Vous descendez de voiture.'; plan = 'sortie'; o.dire(); descendre(DEBOUT()); devant().forEach(([x, z], i) => { eux[i].vers = [[L.x + x, L.z + z]]; }); });
    const d = t0; await jusqua(() => eux.every(e => !e.vers.length) || t0 - d > 6); controler();
  }
  const devant = () => { const P = [...H.devant], j = eux.findIndex(e => e.joue); [P[0], P[j]] = [P[j], P[0]]; return P; }; // le joueur est face à l'entrée
  /** Les trois gendarmes sont devant l'immeuble : le joueur les dirige. */
  function controler() {
    cinema(false); o.dire(); if (prise) { prise.m.visible = false; prise = null; }
    const j = eux.findIndex(e => e.joue); if (M.phase !== 'sortie' || eux[0].vers.length) descendre(devant().map(([x, z]) => [L.x + x, 0, L.z + z, Math.PI])); for (const e of eux) { e.m.visible = true; e.s = 0; e.file = false; }
    M.phase = 'libre'; plan = null; t0 = 0; vitesse = vx = vz = 0; trace = []; dedans = false; M.p.set(eux[j].x, 0, eux[j].z); o.orienter(0); o.dire('Vous', H.arrivee); if (!M.fini && H === VIF) rue.surligner(1);
    const e = essai; setTimeout(() => { if (e === essai && M.phase === 'libre') o.dire(); }, 4500);
  }
  /** Passe la scène en cours, jusqu'au moment suivant où le joueur a quelque chose à faire. */
  M.passerScene = () => {
    if (!M.actif || !['route', 'depot', 'appel', 'sortie'].includes(M.phase)) return; essai++; attentes.length = 0; o.taire(); fondu = noir = 0; if (apres) { revenir(); return; } if (transport && M.phase === 'depot') { conclureDepot(); return; } M.phase = '';
    patrouille.conduire(STOP(), 11, true); patrouille.arriver(); controler();
  };
  /** Pour reprendre directement sur place. */
  M.histoire = () => H === CASSE ? 'cambriolage' : 'vif';
  M.reprendre = histoire => { avant = []; preparer(histoire === 'cambriolage' ? CASSE : VIF); patrouille.conduire(STOP(), 11, true); patrouille.arriver(); controler(); };

  /* ---------- 3. La porte ---------- */
  M.peutSonner = () => M.phase === 'libre' && H === VIF && !M.fini && !entre && M.p.y > 2.6 && Math.hypot(M.p.x - RUE.x - 1.45, M.p.z - PORTE.z) < 1.7;
  M.sonner = async () => {
    if (!M.peutSonner()) return; M.phase = 'porte'; sonne = false; mot = 'Vous sonnez à la porte.'; o.dire(); o.orienter(0); rue.surligner(0); plan = 'palier'; vitesse = 0;
    // Celui qui sonne est à droite de la porte ; personne ne reste en face
    [[SONNETTE.x - .79 + (HANCHE - (eux[0].m.userData.hanche ?? HANCHE)) * 1.8, SONNETTE.z + .12], [1.2, PORTE.z + 2.05], [1.5, PORTE.z - 1.15]].forEach(([x, z], i) => { const e = eux[i]; e.vers = [...(e.y < 2.6 ? [[RX(-1.4), -7]] : []), ...(e.y < 2.6 || e.x < RX(-.3) ? [[RX(.2), -7]] : []), [RX(x), z]]; }); // ceux qui montent encore finissent l'escalier
    const debut = t0; await jusqua(() => eux.every(e => !e.vers.length) || t0 - debut > (eux[0].vers.length ? 30 : 6)); // on attend toujours le chef : c'est lui qui sonne
    await garder(o.pause(.35)); presse = 1.5; o.sonSonnette(.35); await garder(o.pause(1.6)); sonne = true; await dit('Vous', "Gendarmerie nationale ! Ouvrez, s'il vous plaît."); mot = 'Un homme ouvre la porte.';
    mari.position.set(3.1, 3.02, PORTE.z + .1); mari.rotation.y = -Math.PI / 2; mari.visible = true; ouvre = 1; o.sonPorte(); await garder(o.pause(1.1)); plan = 'face';
    let texte = 'Bonjour. Tout va bien. Ma femme vient de partir chez sa sœur.'; mot = null;
    for (;;) {
      o.etat('dialogue'); const v = await garder(o.choisir('Homme', texte, [['soeur', 'Aller chez la sœur'], ['entrer', 'Demander à entrer']]));
      if (v === 'entrer') break;
      await garder(o.erreur("Rien ne prouve que sa femme est partie. Des voisins l'ont entendue crier : si vous repartez, elle est peut-être en danger derrière cette porte. Il faut d'abord demander à entrer.", '15 rue de la Paix')); texte = "Alors ? Je vous dis que tout va bien, elle est chez sa sœur.";
    }
    await dit('Vous', 'Des voisins ont entendu une femme crier. On souhaite entrer pour vérifier que tout va bien.');
    for (let question = "Non, je refuse. Et d'abord, qu'est-ce qui vous autorise à entrer chez moi ?"; ;) {
      o.etat('dialogue'); const v = await garder(o.choisir('Homme', question, [['flagrant', 'Flagrant délit'], ['decision', 'Décision du chef de patrouille'], ['assentiment', "Assentiment express de l'occupant"]]));
      if (v === 'flagrant') break; await garder(o.erreur(REFUS[v], '15 rue de la Paix')); question = "Ce n'est pas une raison. Qu'est-ce qui vous autorise à entrer ?";
    }
    await dit('Vous', LOI); o.dire(); entre = true; mot = "Vous entrez dans l'appartement."; plan = 'palier'; t0 = 0;
    // L'homme s'écarte ; le chef entre, puis l'appui, puis la couverture
    hote = { x: mari.position.x, z: mari.position.z, cap: mari.rotation.y, v: 0, vers: [[3.05, -2.05]] };
    [[4.5, -3.5], [3.75, -4.5], [4.1, -2.45]].forEach(([x, z], i) => { const e = eux[i]; e.attente = [.7, 3, 1.7][i]; e.vers = [[RX(1.6), PORTE.z], [RX(3.4), PORTE.z], [RX(x), z]]; });
    await jusqua(() => t0 > 2.6); plan = 'appart'; await jusqua(() => eux.every(e => !e.vers.length) || t0 > 12); await garder(o.pause(.6));
    femme.visible = true; for (const e of [eux[1], eux[2]]) { e.garde = true; e.vise = hote; } await dit('Vous', "Appui, couverture, restez avec lui. Je vérifie les autres pièces."); o.dire();
    if (eux[0].joue) { aVoir = true; o.etat('mission'); M.phase = 'libre'; plan = null; reprendreFile(); return; }
    eux[0].vers = [[RX(4.4), -4.9], [RX(4.4), -6], [RX(4.3), -6.6]]; eux[0].vise = BLESSEE; await garder(o.pause(1.6)); decouvrir();
  };

  /* ---------- 4. La chambre, puis l'interpellation ---------- */
  /** Attend que le joueur donne l'ordre, ou l'exécute (touche E ou bouton). */
  const attendre = (bouton, consigne) => { const avant = M.phase; o.dire(); o.etat('mission'); M.phase = 'ordre'; mot = consigne; return garder(new Promise(r => { ordre = { bouton, r }; })).then(() => { ordre = null; M.phase = avant; }); };
  async function decouvrir() {
    const chef = eux[0], appui = eux[2], MOI = () => appui.joue ? 'Moi' : 'Gendarme en appui';
    aVoir = false; rue.chambre(0); M.phase = 'porte'; mot = 'Une femme est blessée dans la chambre.'; plan = 'chambre'; vitesse = 0; o.orienter(0);
    if (chef.joue) { chef.vers = [[RX(4.3), -6.6]]; chef.vise = BLESSEE; } const d = t0; await jusqua(() => !chef.vers.length || t0 - d > 9);
    await dit('Femme', "Il m'a frappée… J'ai très mal au bras."); await dit('Vous', "Ne bougez pas, madame, on s'occupe de vous.");
    if (chef.joue) await attendre("Ordre à l'appui : interpeller l'homme", "Donne à l'appui l'ordre d'interpeller l'homme.");
    await dit('Vous', 'Appui, interpelle cet homme !'); plan = 'arrestation'; o.dire();
    if (appui.joue) await attendre("Interpeller l'homme", "Le chef te l'ordonne : interpelle l'homme."); mot = appui.joue ? "Tu interpelles l'homme." : "L'appui interpelle l'homme.";
    await dit(MOI(), 'Monsieur, vous êtes interpellé. Mettez les mains dans le dos.'); o.dire();
    { const X = RX(hote.x), a = Math.atan2(X - appui.x, hote.z - appui.z); hote.dos = a; appui.vers = [[X - Math.sin(a) * .6, hote.z - Math.cos(a) * .6]]; } const f = t0; await jusqua(() => !appui.vers.length || t0 - f > 4);
    geste = .001; await jusqua(() => geste >= 1); menottes = o.menottes(); scene.add(menottes); await garder(o.pause(.9));
    await dit(MOI(), "Menottes passées."); plan = 'chambre'; mot = 'Le chef demande les secours.'; o.sonRadio();
    await dit('Vous', "CORG de patrouille : une femme blessée et un homme interpellé au 15 rue de la Paix. Demandons les secours.");
    await dit(o.CORG, 'Reçu patrouille. Les secours sont en route.'); o.dire();
    await rideau(true, () => { femme.visible = false; plan = 'arrestation'; mot = 'Les secours sont arrivés.'; chef.vers = []; chef.vise = null; chef.x = RX(4.5); chef.z = -4.3; chef.y = 3; chef.cap = -.5; }); await garder(o.pause(.4));
    await dit('Vous', "Les secours ont pris madame en charge. Appui, on descend l'homme à la voiture."); o.dire(); escorter();
  }

  /* ---------- 5. L'homme menotté descend jusqu'à la voiture, puis on le conduit à la brigade ---------- */
  const DESCENTE = [[3.3, PORTE.z], [1.35, PORTE.z], [.7, -6.6], [.5, -7.6], [-1.4, -7.6], [-1.42, -6.8], [ENTREE, -1.75], [ENTREE, .9], [1.7, 5]];
  /** Chemin de l'appui dirigé par l'ordinateur, depuis l'endroit où il se trouve. */
  function guiderAppui() {
    const a = escorte; if (H === CASSE) { const q = { x: RX(hote.x), z: hote.z }; a.auto = [patrouille.portiere(q, 3.3).slice(0, 2), patrouille.portiere(q, 2.1).slice(0, 2)]; return; }
    const x = a.x - RUE.x, loin = ([X, Z]) => Math.hypot(X - x, Z - a.z); let i = a.y < 2.9 ? a.z > .5 ? 8 : a.y < .2 && a.z > -1.75 ? 7 : 6 : 0; if (!i) for (let k = 1; k < 6; k++) if (loin(DESCENTE[k]) < loin(DESCENTE[i])) i = k;
    a.auto = DESCENTE.slice(i).map(([X, Z]) => [RX(X), Z]); const [X, Z] = patrouille.portiere({ x: RX(2), z: 0 }, 2.1); a.auto.push([X, Z]);
  }
  function escorter(y = 3) {
    const appui = eux[2]; escorte = appui; for (const e of eux) e.garde = e.vise = e.fige = null; hote.dos = null; hote.vers = []; hote.y = y;
    if (!appui.joue) guiderAppui();
    o.etat('mission'); M.phase = 'libre'; plan = null; reprendreFile(); for (const q of eux) if (q === escorte) q.fige = null;
  }
  /** Un homme déjà menotté dehors : l'appui le tient et le conduit à la voiture (x, z du monde). */
  function emmener(m, x, z, cap, fers) { captif = m; rue.g.add(m); menottes = fers; geste = 1; hote = { x: x - RUE.x, z, cap, v: 0, vers: [], y: 0 }; escorter(0); }
  /** Sol sous l'homme menotté (un peu à droite en vue FPV, pour ne pas boucher la vue) : on tolère une marche de plus, car il est devant celui qui le tient. */
  const devantLui = e => { for (const a of [...(e.joue && o.premiere() ? [-.55, -.4] : []), 0, .35, -.35, .7, -.7, 1.1, -1.1, 1.5, -1.5]) { const c = e.cap + a, x = e.x + Math.sin(c) * .58, z = e.z + Math.cos(c) * .58, y = solA(x, z, e.y, .75); if (y !== null) return { x, z, y }; } return { x: e.x + Math.sin(e.cap) * .3, z: e.z + Math.cos(e.cap) * .3, y: e.y }; };
  /** L'appui est-il arrivé à la portière avec l'homme ? */
  const aLaPortiere = () => { if (!escorte || M.phase !== 'libre' || escorte.y > .2) return false; const [x, z] = patrouille.portiere(escorte); return Math.hypot(x - escorte.x, z - escorte.z) < (escorte.joue ? 2.4 : 1.5) && (escorte.joue || !escorte.auto?.length); };
  async function installer() {
    const appui = escorte, MOI = () => appui.joue ? 'Moi' : 'Gendarme en appui'; M.phase = 'poste'; plan = 'portiere'; vitesse = 0; mot = "L'homme monte dans la voiture."; o.dire(); o.orienter(0);
    const [x, z, cote] = patrouille.portiere(appui, 1.95); for (const e of eux) { e.vers = []; e.capBut = null; e.vise = { x: patrouille.x, z: patrouille.z }; } appui.vers = [[x, z]]; const d = t0; await jusqua(() => !appui.vers.length || t0 - d > 4);
    await dit(MOI(), 'Attention à la tête. Montez.'); o.dire(); o.sonPorte(); hote.pied = { x: RX(hote.x), z: hote.z, cap: hote.cap }; hote.cote = cote; monte = .001; await jusqua(() => monte >= 1);
    escorte = hote = null; geste = 0; if (menottes) menottes.visible = false; prise = { m: captif, vers: null, cote }; patrouille.m.add(captif); captif.userData.assis = true; captif.userData.couche = 0; captif.rotation.set(0, 0, 0); captif.position.set(cote * .42, .6 - (captif.userData.hanche ?? .9), -.8); o.sonPorte();
    // Celui qui l'a menotté fait le tour par l'arrière et s'assied à côté de lui
    { const s = Math.sin(patrouille.cap), c = Math.cos(patrouille.cap); appui.vers = [[1.95, -1.5], [1.5, -3.1], [-1.5, -3.1], [-1.75, -.9]].map(([l, a]) => [patrouille.x + cote * l * c + a * s, patrouille.z - cote * l * s + a * c]); }
    const d2 = t0; await dit(MOI(), 'Je reste à côté de lui.'); o.dire(); await jusqua(() => !appui.vers.length || t0 - d2 > 9); appui.siege = siegeGarde(cote); appui.vers = []; prendreSiege(appui); o.sonPorte();
    for (const e of eux) { e.vise = null; e.auto = null; } transport = true; if (appui.joue) { await dit('Vous', 'Couverture, tu conduis. On le ramène à la brigade.'); o.dire(); }
    o.etat('mission'); M.phase = 'libre'; plan = null; if (appui.joue) { partir(); return; } reprendreFile();
    await dit('Vous', "Il est installé. On le ramène à la brigade : en voiture."); o.dire();
  }
  function conclureDepot() {
    cinema(false); noir = fondu = 0; voile.style.opacity = 0; transport = false; if (prise) prise.m.visible = false; prise = null; const X = BRIGADE.x, Z = BRIGADE.z, j = eux.findIndex(e => e.joue), P = [[X - .2, 0, Z + 4.4, 0], [X + 1.3, 0, Z + 4.2, 0], [X - 1.7, 0, Z + 4.2, 0]]; [P[0], P[j]] = [P[j], P[0]]; descendre(P);
    bilan = "Entrée en flagrant délit (article 53 du code de procédure pénale). Femme blessée trouvée dans la chambre et confiée aux secours. Homme interpellé par l'appui, descendu menotté jusqu'à la voiture, puis conduit à la brigade.";
    if (H === VIF && o.enchaine()) { M.appeler('cambriolage', true); return; } // même patrouille : le CORG l'envoie sur le cambriolage
    M.fini = true; o.etat('mission'); M.phase = 'libre'; plan = null; reprendreFile(); o.bilan();
  }

  /* ---------- Conduite : le joueur prend le volant quand il veut, dans la rue ---------- */
  const auVolant = () => M.phase === 'volant', obstaclesRoute = () => L.obstacles.map(b => b.r !== undefined ? { x: L.x + b.x, z: L.z + b.z, r: b.r } : { x0: L.x + b.x0, x1: L.x + b.x1, z0: L.z + b.z0, z1: L.z + b.z1 });
  const terrain = () => { const b = L.bornes; return { gene: geneDe({ x0: L.x + b.x0, x1: L.x + b.x1, z0: L.z + b.z0, z1: L.z + b.z1 }, obstaclesRoute()), libre: (x, z) => solA(x, z, 0) !== null, pietons: () => L.gens.map(g => ({ x: L.x + g.x, z: L.z + g.z })), max: 13 }; };
  M.peutConduire = () => M.phase === 'libre' && !escorte && !aVoir && M.p.y < .2 && o.volant.pres(M.p);
  M.conduire = () => { if (M.peutConduire()) partir(); };
  function partir() {
    o.dire(); trace = []; M.phase = 'volant'; plan = null; trajetAuto = recule = 0; for (const e of eux) { e.assis = e.file = false; e.s = 0; e.fige = null; } o.volant.monter(eux, prise ? prise.cote ?? 1 : 0, terrain()); o.sonPorte(); o.orienter(angle(patrouille.cap - Math.PI));
  }
  /** L'utilisateur est à l'arrière avec l'homme menotté : la couverture conduit jusqu'à la brigade. */
  let trajetAuto = 0, recule = 0;
  function piloter(dt) {
    const d = cap(), P = patrouille, D = Math.hypot(d.x - P.x, d.z - P.z), a = angle(Math.atan2(d.x - P.x, d.z - P.z) - P.cap); trajetAuto += dt; if (o.volant.coince > .9) recule = 1.6;
    if (recule > 0) { recule -= dt; return { x: a > 0 ? 1 : -1, y: .8 }; } const arrivee = L === LBRIGADE && D < 16 && P.vitesse > Math.max(0, (D - 4) * .6);
    return { x: Math.max(-1, Math.min(1, -a * 2.2)), y: arrivee ? .6 : Math.abs(a) > .6 ? -.35 : -.75 };
  }
  M.passager = () => auVolant() && o.volant.passager();
  M.quitterVolant = () => { const P = o.volant.descendre(); if (!P) return false; eux.forEach((e, i) => { enScene(e, P[i].x, 0, P[i].z, P[i].cap); e.siege = SIEGES[i]; }); o.sonPorte(); M.phase = 'libre'; vx = vz = vitesse = 0; recul = 1; reprendreFile(); return true; };
  M.surLeVolant = () => auVolant() && !transport; // avec l'homme à bord, personne ne descend avant la brigade
  M.enquete = () => M.actif && !!H?.enquete?.(); M.toucher = (x, y) => H?.toucher?.(x, y);
  Object.assign(K, { emmener, degager: (a, b) => degager(a, b), rideau, enRoute: () => !!escorte || transport, attendre, sol: (x, z) => solA(x, z, 0), garder, jusqua, dit, animer, libre: () => { o.etat('mission'); M.phase = 'libre'; plan = null; reprendreFile(); } }); const casse = creerCambriolage(K), CASSE = casse.histoire;
  async function changerDeRue() { // au bout de la rue : la voiture arrive dans celle de la brigade
    M.phase = 'passage'; mot = 'Direction : la brigade.'; const v = Math.max(6, patrouille.vitesse); await rideau(true, () => { L = LBRIGADE; patrouille.poser(BRIGADE.x + 50, BRIGADE.z + 8.7, -Math.PI / 2); patrouille.vitesse = v; M.p.set(patrouille.x, 0, patrouille.z); o.volant.terrain(terrain()); o.orienter(angle(patrouille.cap - Math.PI)); }); M.phase = 'volant';
  }
  async function livrer() {
    M.phase = 'passage'; o.volant.arret = true; mot = "Vous ramenez l'individu à la brigade."; await jusqua(() => Math.abs(patrouille.vitesse) < .2); o.volant.ranger(); eux.forEach((e, i) => { e.siege = SIEGES[i]; }); embarquer(true); cinema(true); plan = 'brigade';
    await deposer(); await rideau(true, conclureDepot);
  }
  /** Texte du bouton d'action, s'il y a quelque chose à faire ici. */
  M.action = () => ordre ? ordre.bouton : M.peutSonner() ? 'Sonner à la porte' : aLaPortiere() && !eux[1].joue ? (eux[0].joue ? "Ordre à l'appui : le faire monter en voiture" : "Faire monter l'homme dans la voiture") : H?.action?.() ?? '';
  M.agir = () => { if (document.body.classList.contains('cine')) return false; if (ordre) { ordre.r(); return true; } if (M.peutSonner()) { M.sonner(); return true; } if (aLaPortiere() && !eux[1].joue) { installer(); return true; } if (M.phase === 'libre' && H.agir?.()) return true; if (M.peutConduire()) { M.conduire(); return true; } return false; };
  M.ligneBilan = () => [...avant, ...(H === CASSE ? casse.bilan() : bilan ? [{ lieu: '15 rue de la Paix', texte: bilan }] : [])];
  /** Où conduire l'homme menotté : la brigade, ou d'abord le bout de la rue. */
  const cap = () => L === LBRIGADE ? { x: BRIGADE.x + 1.6, z: BRIGADE.z + 7.7, nom: 'Brigade' } : { x: RX(L === LRUE ? patrouille.x > RX(30) ? 62 : -62 : Math.sin(patrouille.cap) > 0 ? 84 : -84), z: L.z + 9, nom: 'Vers la brigade' };
  M.etape = () => { // où aller maintenant
    if (auVolant() && H.auVolant && !transport) return H.etape();
    if (M.fini) return null; if (transport && auVolant()) return M.passager() ? null : cap();
    if (M.phase !== 'libre') return null; if (H.etape && !escorte && !transport) return H.etape(); const x = M.p.x - RUE.x, { y, z } = M.p;
    if (escorte || transport) { // le chemin inverse, jusqu'à la voiture
      const nom = 'Voiture'; if (y > 2.6) return x > 1.9 ? { x: RX(x > 2.5 && Math.abs(z - PORTE.z) > .2 ? Math.max(x - .6, 3) : 1.3), z: PORTE.z, nom } : x > -.9 && z > -7.2 ? { x: RX(.3), z: -7.9, nom } : { x: RX(-1.42), z: x > -1.05 ? -7.9 : -4, nom }; if (y > .15) return { x: RX(-1.42), z: -1.2, nom };
      if (L === LRUE && z < -.4) return { x: RX(ENTREE), z: x > -.95 ? -1.2 : .9, nom }; const [a, b] = patrouille.portiere(M.p); return transport && M.peutConduire() ? null : { x: a, z: b, nom };
    }
    if (aVoir && y > 2.6 && x > 2.5) return { x: RX(4.4), z: z > -4.6 ? -4.9 : -6.5, nom: 'Chambre' };
    if (y > 2.4 && x < -.9 && z > -7) return { x: RX(-1.4), z: -7.6, nom: 'Premier étage' }; if (y > 2.6 && x < -.1) return { x: RX(.5), z: -7.6, nom: 'Porte du premier étage' };
    if (y > 2.6) return { x: RX(1.45), z: PORTE.z, nom: 'Porte du premier étage' }; if (y > .15) return { x: RX(-1.4), z: -6.9, nom: 'Premier étage' };
    return z > -.6 ? { x: RX(ENTREE), z: -1, nom: 'Entrée du 15' } : { x: RX(-1.4), z: x > -.95 ? z < -1.9 ? -1.2 : -1.6 : -3, nom: 'Escalier' };
  };
  M.consigne = () => {
    if (M.passager()) return `Tu tiens l'homme menotté jusqu'à la brigade. ${eux[0].siege.volant ? 'Le chef' : 'La couverture'} conduit.`; if (auVolant()) return !transport ? H.auVolant?.() ?? '' : L === LBRIGADE ? 'Arrête-toi devant la brigade.' : "Conduis l'homme à la brigade : suis la flèche jusqu'au bout de la rue.";
    if (mot && M.phase !== 'libre') return mot; if (M.phase !== 'libre') return ''; if (M.fini) return 'Intervention terminée.'; if (H.consigne && !escorte && !transport) return H.consigne(); if (aVoir) return 'Va voir dans la chambre.';
    if (transport) return "L'appui tient l'homme à l'arrière. Monte dans la voiture et prends le volant."; if (escorte) return aLaPortiere() ? eux[1].joue ? "L'appui fait monter l'homme dans la voiture." : eux[0].joue ? "Donne à l'appui l'ordre de faire monter l'homme." : "Fais monter l'homme dans la voiture." : escorte.joue ? H === CASSE ? "Conduis l'homme menotté jusqu'à la voiture." : "Descends l'homme menotté jusqu'à la voiture." : H === CASSE ? "L'appui conduit l'homme menotté : suis-les jusqu'à la voiture." : "L'appui descend l'homme menotté : suis-les jusqu'à la voiture."; if (M.peutSonner()) return 'Sonne à la porte.';
    const { y, z } = M.p; return y > 2.6 ? 'Approche-toi de la porte en surbrillance.' : z > -.6 && y < .15 ? 'Entre au 15 rue de la Paix.' : "Monte au premier étage par l'escalier.";
  };

  /* ---------- Marche dans l'immeuble ---------- */
  const hauteur = (q, z) => typeof q.y === 'function' ? q.y(z) : q.y;
  /** Hauteur du sol si l'on peut se tenir en (x, z) en venant de la hauteur y ; sinon null. */
  function solA(x, z, y, marge = .4) {
    if (y < 1) { const P = patrouille, s = Math.sin(P.cap), c = Math.cos(P.cap), a = x - P.x, b = z - P.z; if (Math.abs(a * c - b * s) < 1.35 && Math.abs(a * s + b * c) < 2.65) return null; } // la voiture
    let r = null; const X = x - L.x; z -= L.z; if (hote && !escorte && y > 2 && Math.hypot(X - hote.x, z - hote.z) < .5) return null; for (const g of L.gens) if (Math.hypot(X - g.x, z - g.z) < .55) return null;
    for (const q of L.zones) if ((!q.appart || entre) && X >= q.x0 && X <= q.x1 && z >= q.z0 && z <= q.z1) { const h = hauteur(q, z); if (Math.abs(h - y) < marge && (r === null || Math.abs(h - y) < Math.abs(r - y))) r = h; } return r;
  }
  function pas(p, dx, dz) { for (const [a, b] of [[dx, dz], [dx, 0], [0, dz]]) { if (!a && !b) continue; const h = solA(p.x + a, p.z + b, p.y); if (h !== null) { p.x += a; p.z += b; p.y = h; return true; } } return false; }
  const reprendreFile = () => { for (const q of eux) q.devant = false; const e = eux.find(q => q.joue); M.p.set(e.x, e.y, e.z); trace = [{ x: e.x, y: e.y, z: e.z, d: 0 }]; o.orienter(angle(e.cap - Math.PI), baisse); baisse = 0; for (const q of eux) { q.fige = { x: e.x, z: e.z }; q.file = false; q.s = 0; } }; // les collègues restent en place jusqu'à ce que le joueur s'éloigne
  function marcher(e, x, z, v, dt) { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), but = Math.min(v, d * 3.5); e.v = amorti(e.v ?? 0, but, 8, dt); const l = Math.min(d, e.v * dt); if (d > 1e-4) { e.x += dx / d * l; e.z += dz / d * l; } if (d > .12) e.cap += angle(Math.atan2(dx, dz) - e.cap) * (1 - Math.exp(-8 * dt)); return d - l; }
  const montrer = (e, dt, t) => { e.m.position.set(e.x, e.y + .03, e.z); e.m.rotation.y = e.cap; animer(e.m, e.v < .12 ? 0 : e.v, dt, t); };

  function libre(dt, t) {
    const e = eux.find(q => q.joue), { x, y, n, repere } = o.entree(dt), s = Math.sin(repere), c = Math.cos(repere), v = o.MARCHE; const wx = (c * x + s * y) * v, wz = (-s * x + c * y) * v;
    vx = amorti(vx, wx, 10, dt); vz = amorti(vz, wz, 10, dt); const ax = M.p.x, az = M.p.z, monte = M.p.y > .05 && M.p.y < 2.95 ? .75 : 1; if (Math.hypot(vx, vz) > .02) pas(M.p, vx * dt * monte, vz * dt * monte);
    const fait = Math.hypot(M.p.x - ax, M.p.z - az) / dt; vitesse = amorti(vitesse, fait, 15, dt); e.x = M.p.x; e.z = M.p.z; e.y = amorti(e.y, M.p.y, 14, dt); e.v = vitesse;
    if (n > .05) e.cap += angle(Math.atan2(wx, wz) - e.cap) * (1 - Math.exp(-12 * dt)); else if (o.premiere()) e.cap += angle(o.regard().lacet + Math.PI - e.cap) * (1 - Math.exp(-8 * dt)); montrer(e, dt, t); if (n > .05) o.derriere(angle(e.cap - Math.PI));
    // Les deux autres : de chaque côté dehors, l'un derrière l'autre dans l'immeuble
    const dans = L.dedans(M.p.z - L.z); if (dans && !trace.length) trace = [{ x: RX(ENTREE), y: 0, z: 1.6, d: 0 }]; if (!dans && trace.length && eux.every(q => q.joue || q.assis || q.z > .9)) { trace = []; for (const q of eux) { q.file = false; q.s = 0; } }
    if (trace.length) { const a = trace[trace.length - 1], d = Math.hypot(M.p.x - a.x, M.p.z - a.z); if (d > .12) { trace.push({ x: M.p.x, y: M.p.y, z: M.p.z, d: a.d + d }); if (trace.length > 900) trace.splice(0, 200); } }
    const sol = L.z + L.zmin; let rang = 0;
    for (const q of eux) {
      if (q.joue || q.assis) continue; if (q.auto) { // l'appui descend l'homme menotté ; il attend si le joueur est loin derrière
        const loin = Math.hypot(M.p.x - q.x, M.p.z - q.z) + Math.abs(M.p.y - q.y) * 2 > 9 && M.p.y > q.y - .5 && !(M.p.y < .2); if (q.auto.length && !loin) { if (marcher(q, ...q.auto[0], 1.9, dt) < (q.auto.length > 1 ? .22 : .08)) q.auto.shift(); } else { q.v = amorti(q.v ?? 0, 0, 8, dt); if (!q.auto.length) q.cap += angle(Math.atan2(patrouille.x - q.x, patrouille.z - q.z) - q.cap) * (1 - Math.exp(-6 * dt)); } q.y = amorti(q.y, solA(q.x, q.z, q.y) ?? q.y, 12, dt); montrer(q, dt, t); continue; }
      rang++; const cote = rang === 1 ? 1 : -1;
      if (q.garde) { q.v = amorti(q.v ?? 0, 0, 8, dt); if (q.vise) q.cap += angle(Math.atan2(RX(q.vise.x) - q.x, q.vise.z - q.z) - q.cap) * (1 - Math.exp(-6 * dt)); }
      else if (q.devant) { q.v = amorti(q.v ?? 0, 0, 8, dt); const d = Math.hypot(M.p.x - q.x, M.p.z - q.z); if (!trace.length || Math.abs(M.p.y - q.y) < .7 && d < 1 || d > 4.5) { q.devant = false; if (trace.length) { q.file = true; q.s = trace[trace.length - 1].d; } } }
      else if (q.fige) { q.v = amorti(q.v ?? 0, 0, 8, dt); if (Math.hypot(M.p.x - q.fige.x, M.p.z - q.fige.z) > 1.4) q.fige = null; }
      else if (trace.length) {
        if (!q.file) { if (marcher(q, trace[0].x, trace[0].z, 2.4, dt) < .25) { q.file = true; q.s = trace[0].d; } }
        else {
          const fin = trace[trace.length - 1], reste = Math.hypot(M.p.x - fin.x, M.p.z - fin.z), but = Math.max(trace[0].d, fin.d + reste - rang * FILE), ecart = but - q.s; q.s = Math.max(q.s, trace[0].d); const w = Math.max(0, Math.min(2.6, ecart * 3)); q.s += w * dt;
          let i = trace.findIndex(a => a.d >= q.s); if (i < 0) i = trace.length - 1; const b = trace[i], a = trace[Math.max(0, i - 1)], k = b.d > a.d ? Math.min(1, (q.s - a.d) / (b.d - a.d)) : 1, X = a.x + (b.x - a.x) * k, Z = a.z + (b.z - a.z) * k; const l = Math.hypot(X - q.x, Z - q.z);
          if (l > .004) q.cap += angle(Math.atan2(X - q.x, Z - q.z) - q.cap) * (1 - Math.exp(-9 * dt)); const m = Math.min(1, 3.2 * dt / Math.max(l, 1e-4)); q.x += (X - q.x) * m; q.z += (Z - q.z) * m; q.y = amorti(q.y, a.y + (b.y - a.y) * k, 12, dt); q.v = amorti(q.v ?? 0, Math.min(2.6, l * m / dt), 8, dt);
        }
      } else { const sc = Math.sin(e.cap), cc = Math.cos(e.cap), X = M.p.x + cc * cote * 1.35 - sc * .75, Z = M.p.z - sc * cote * 1.35 - cc * .75, bon = solA(X, Math.max(sol, Z), 0) !== null; if (bon) { if (marcher(q, X, Math.max(sol, Z), 2.5, dt) < .15) q.cap += angle(e.cap - q.cap) * (1 - Math.exp(-6 * dt)); } else q.v = amorti(q.v, 0, 8, dt); q.y = 0; }
      montrer(q, dt, t);
    }
  }

  M.avancer = (dt, t) => {
    if (plan === 'depart') M.p.set(patrouille.x, 0, patrouille.z);
    t0 += dt; noir = Math.max(0, Math.min(1, noir + (fondu ? 1 : -1) * dt / VOILE)); voile.style.opacity = noir;
    for (const e of eux) if (e.assis) asseoir(e, animer, dt, t);
    if (o.volant.actif) { const c = o.commandes(dt, patrouille.cap); o.volant.avancer(dt, t, M.passager() ? piloter(dt) : c); M.p.set(patrouille.x, 0, patrouille.z); }
    if (prise && !prise.vers) { asseoir({ m: prise.m, siege: { x: (prise.cote ?? 1) * .42, z: -.8 } }, animer, dt, t); menotter(prise.m); }
    else if (prise) { // l'appui le tient par les bras jusque dans la brigade
      const a = eux[2], c = a.cap + (a.joue && o.premiere() ? -.5 : 0); prise.x = a.x + Math.sin(c) * .58; prise.z = a.z + Math.cos(c) * .58; prise.capM = a.cap; prise.v = a.v < .12 ? 0 : a.v;
      const u = prise.m.userData.os; prise.m.position.set(prise.x, .03, prise.z); prise.m.rotation.set(0, prise.capM, 0); animer(prise.m, prise.v, dt, t); menotter(prise.m); u.tete.rotation.set(.2, 0, 0);
    }
    if (M.phase === 'depot' || M.phase === 'sortie') for (const e of eux) { if (e.vers.length) { if (marcher(e, ...e.vers[0], 1.4, dt) < .2) e.vers.shift(); } else e.v = amorti(e.v, 0, 8, dt); montrer(e, dt, t); }
    if (prise?.vers) tenirBras(eux[2]);
    if (M.phase === 'poste' || M.phase === 'ordre' && H === CASSE) for (const e of eux) { // chacun rejoint sa place, puis regarde où il doit
      if (e.assis) continue;
      if (e.vers.length) { if (marcher(e, ...e.vers[0], 1.6, dt) < (e.vers.length > 1 ? .2 : .06)) e.vers.shift(); } else { e.v = amorti(e.v, 0, 8, dt); if (e.vise) e.cap += angle(Math.atan2(e.vise.x - e.x, e.vise.z - e.z) - e.cap) * (1 - Math.exp(-7 * dt)); } montrer(e, dt, t);
    }
    if (M.phase === 'porte' || M.phase === 'ordre' && H === VIF) eux.forEach((e, i) => {
      if (entre && (e.attente -= dt) > 0) e.v = amorti(e.v, 0, 8, dt);
      else if (e.vers.length) { if (marcher(e, ...e.vers[0], entre ? 1.35 : 1.8, dt) < (e.vers.length > 1 ? .2 : .06)) e.vers.shift(); } else { e.v = amorti(e.v, 0, 8, dt); e.cap += angle((e.vise ? Math.atan2(RX(e.vise.x) - e.x, e.vise.z - e.z) : entre ? i === 1 ? Math.PI / 2 : Math.atan2(RX(hote.x) - e.x, hote.z - e.z) : i ? Math.atan2(RX(2.9) - e.x, PORTE.z - e.z) : sonne ? Math.atan2(RX(2.35) - e.x, PORTE.z + .3 - e.z) : Math.PI / 2 + .57) - e.cap) * (1 - Math.exp(-7 * dt)); }
      { const h = solA(e.x, e.z, e.y); e.y = amorti(e.y, h ?? 3, 12, dt); } montrer(e, dt, t);
      if (i === 2 && geste > 0) { const u = e.m.userData.os, k = Math.min(1, geste * 2); for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(-.55 * k, 0, -c * .12 * k); u['coude' + n].rotation.set(-.6 * k, 0, 0); } }
      if (!i && presse > 0) { // le doigt se pose sur la sonnette, quelle que soit la taille du gendarme
        const u = e.m.userData.os, k = Math.min(1, (1.5 - presse) * 4, presse * 4); u.coudeD.rotation.set(-.5 * k, 0, 0); u.brasD.rotation.set(-1.2 * k, 0, -.05);
        e.m.updateMatrixWorld(true); u.mainD.getWorldPosition(V); u.brasD.rotation.x -= k * k * Math.max(-.3, Math.min(.3, (SONNETTE.y + .025 - V.y) / .58)); rue.sonner(k > .95 ? 1 : 0);
      }
    });
    presse = Math.max(0, presse - dt); if (M.phase === 'libre') libre(dt, t);
    if (escorte && hote && !monte) { // tenu par les bras, l'homme marche juste devant l'appui
      const b = devantLui(escorte), k = 1 - Math.exp(-11 * dt); hote.x += (b.x - RUE.x - hote.x) * k; hote.z += (b.z - hote.z) * k; hote.y += (b.y - hote.y) * k; hote.v = escorte.v < .12 ? 0 : escorte.v; hote.cap += angle(Math.atan2(RX(hote.x) - escorte.x, hote.z - escorte.z) - hote.cap) * (1 - Math.exp(-8 * dt));
      tenirBras(escorte);
    }
    if (escorte && eux[1].joue && aLaPortiere()) installer();
    if (auVolant() && transport) { if (L !== LBRIGADE && (L === LRUE ? Math.abs(patrouille.x - RUE.x) > 55 : Math.abs(patrouille.x - L.x) > 75 && patrouille.vitesse > 3 || trajetAuto > 60)) { trajetAuto = 0; changerDeRue(); } else if (L === LBRIGADE && Math.hypot(patrouille.x - BRIGADE.x - 1.6, patrouille.z - BRIGADE.z - 7.7) < 6 && Math.abs(patrouille.vitesse) < 1.5 || L === LBRIGADE && trajetAuto > 60) livrer(); }
    H?.avancer?.(dt, t);
    ouverture = amorti(ouverture, ouvre, 4, dt); if (!ouvre && ouverture < .03) { ouverture = 0; mari.visible = false; } rue.porte.rotation.y = ouverture * 1.45;
    if (ouvre && !entre && !hote && ouverture > .6) mari.position.x = amorti(mari.position.x, 2.72, 4, dt); // la porte ouverte, il s'avance sur le seuil
    if (hote && monte) { // il se baisse et se glisse sur la banquette
      monte = Math.min(1, monte + dt / 1.1); const s = monte * monte * (3 - 2 * monte), c = Math.cos(patrouille.cap), l = Math.sin(patrouille.cap), X = hote.cote * .42, f = hote.pied; hote.v = 0; captif.position.set(f.x + (patrouille.x + c * X - l * .8 - f.x) * s - RUE.x, .03 - .2 * s, f.z + (patrouille.z - l * X - c * .8 - f.z) * s); captif.rotation.y = f.cap + angle(patrouille.cap - f.cap) * s;
    } else if (hote) { if (escorte) { /* placé plus haut */ } else if (hote.vers.length) { if (marcher(hote, ...hote.vers[0], 1, dt) < .06) hote.vers.shift(); } else { hote.v = amorti(hote.v, 0, 8, dt); const c = eux[eux[2]?.garde ? 2 : 0]; if (c) hote.cap += angle((hote.dos ?? Math.atan2(c.x - RX(hote.x), c.z - hote.z)) - hote.cap) * (1 - Math.exp(-4 * dt)); } captif.position.set(hote.x, (hote.y ?? 3) + .02, hote.z); captif.rotation.y = hote.cap; }
    if (captif.visible && prise?.m !== captif) { animer(captif, hote && hote.v > .12 ? hote.v : 0, dt, t); const u = captif.userData.os; if (monte) { const k = monte * 1.1; u.corps.rotation.x += .6 * k; for (const n of ['G', 'D']) { u['jambe' + n].rotation.x -= 1.2 * k; u['genou' + n].rotation.x += 1.1 * k; } } u.tete.rotation.y = M.phase === 'porte' ? Math.sin(t * 1.1) * .08 : 0; u.brasG.rotation.z = .1; u.brasD.rotation.z = -.1; }
    if (!pousse && entre && eux.length && Math.hypot(eux[0].x - RX(4.4), eux[0].z + 5.45) < 1) { pousse = true; o.sonPorte(); }
    if (pousse && battant < 1) { battant = Math.min(1, battant + dt / .7); rue.porteChambre.rotation.y = -1.5 * battant * (2 - battant); }
    if (geste > 0) { // les bras passent dans le dos, puis les menottes relient les poignets
      geste = Math.min(1, geste + dt / 1.1); const u = captif.userData.os, k = geste * geste * (3 - 2 * geste); for (const [n, c] of [['G', 1], ['D', -1]]) { u['bras' + n].rotation.set(.64 * k, 0, c * (.1 + .43 * k)); u['coude' + n].rotation.set(-.45 * k, 0, -c * 1.38 * k); } u.tete.rotation.set(.2 * k, 0, 0);
      if (menottes?.visible) { captif.updateWorldMatrix(true, true); u.mainG.getWorldPosition(V); u.mainD.getWorldPosition(A); menottes.position.copy(V).add(A).multiplyScalar(.5); menottes.quaternion.copy(captif.quaternion); }
    }
    if (femme.visible) { // assise, elle se tient le bras
      const u = femme.userData.os; femme.userData.assis = true; animer(femme, 0, dt, t); femme.position.set(BLESSEE.x, 3.13 - (femme.userData.hanche ?? .9), BLESSEE.z); femme.rotation.y = -Math.PI / 2; u.corps.rotation.x = .1 + Math.sin(t * 1.6) * .015;
      u.jambeG.rotation.set(-1.5, 0, .1); u.genouG.rotation.x = .12; u.jambeD.rotation.set(-2.05, 0, -.05); u.genouD.rotation.x = 1.25; u.brasG.rotation.set(-.3, 0, .05); u.coudeG.rotation.set(-1.25, 0, -.5); u.brasD.rotation.set(-.55, 0, .2); u.coudeD.rotation.set(-1.45, 0, .75); u.tete.rotation.set(.12, M.phase === 'libre' ? -.5 : -.75, 0);
    }
    if (aVoir && M.phase === 'libre') { rue.chambre(.55 + .45 * Math.sin(t * 4)); if (M.p.y > 2.6 && M.p.z < -5.95 && M.p.x > RX(2.6)) decouvrir(); }
    if (M.phase === 'libre' && !M.fini && !entre && H === VIF) rue.surligner(.55 + .45 * Math.sin(t * 4));
    for (const a of [...attentes]) if (a[0]()) { const i = attentes.indexOf(a); if (i >= 0) attentes.splice(i, 1); a[1](); }
  };

  /* ---------- Caméra ---------- */
  /** Part du trajet A -> C qui reste libre de tout mur. */
  function degager(A, C) {
    let r = 1; const a = [A.x - L.x, A.y, A.z - L.z], d = [C.x - A.x, C.y - A.y, C.z - A.z];
    for (const b of L.blocs) { let e = 0, s = 1; for (let i = 0; i < 3 && e < s; i++) { const lo = b[i * 2] - .14, hi = b[i * 2 + 1] + .14; if (Math.abs(d[i]) < 1e-6) { if (a[i] < lo || a[i] > hi) e = 2; } else { let u = (lo - a[i]) / d[i], w = (hi - a[i]) / d[i]; if (u > w) [u, w] = [w, u]; e = Math.max(e, u); s = Math.min(s, w); } } if (e < s && e > 0) r = Math.min(r, e); }
    return Math.max(.05, r - .02);
  }
  const vise = (x, y, z, a, b, c) => { camera.position.set(x, y, z); camera.lookAt(a, b, c); }, A = new THREE.Vector3(), C = new THREE.Vector3();
  let recul = 1, biaisY = 0;
  M.cadrer = dt => {
    const etroit = innerWidth < innerHeight, e = eux.find(q => q.joue), r = o.regard(), un = o.premiere(), f = etroit ? 74 : un ? 70 : 62; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } if (camera.view?.enabled) camera.clearViewOffset();
    if (o.volant.actif) { o.volant.cadrer(degager); return; } for (const q of eux) q.m.visible = true; const P = patrouille;
    if (plan && un && e?.assis) { capVue = Math.abs(angle(P.cap - capVue)) > 1 ? P.cap : angle(capVue + angle(P.cap - capVue) * (1 - Math.exp(-6 * dt))); e.m.visible = false; const s = Math.sin(P.cap), c = Math.cos(P.cap), l = e.siege.x, z = e.siege.z + .1; camera.position.set(P.x + l * c + z * s, 1.42, P.z - l * s + z * c); camera.rotation.set(-r.tangage, capVue + Math.PI + r.lacet, 0, 'YXZ'); return; }
    if (plan && un && e) { // scène vue par les yeux du joueur
      const base = M.phase === 'porte' && !sonne && e === eux[0] ? Math.atan2(e.x - RX(SONNETTE.x), e.z - SONNETTE.z) : M.phase === 'porte' && !entre ? Math.atan2(e.x - RX(2.75), e.z - PORTE.z) : e.cap - Math.PI; capVue = Math.abs(angle(base - capVue)) > 1.6 ? base : angle(capVue + angle(base - capVue) * (1 - Math.exp(-6 * dt)));
      baisse = amorti(baisse, e.vise?.baisse ?? 0, 4, dt); camera.position.set(e.x, e.y + 1.68, e.z); camera.rotation.set(-r.tangage - baisse, capVue + r.lacet, 0, 'YXZ'); e.m.visible = false; return;
    }
    if (plan === 'depart') { // la caméra suit la voiture ; elle se rapproche quand un immeuble la gêne
      capSuivi = angle(capSuivi + angle(P.cap - capSuivi) * (1 - Math.exp(-2.6 * dt))); const a = capSuivi + Math.PI + r.lacet, h = 2.9 + Math.max(-.6, r.tangage * 3); let d = 1.5;
      for (const D = etroit ? 10 : 7.4; d < D && !quartier.some(b => b.x0 !== undefined && b.h > 2.5 && P.x + Math.sin(a) * (d + .6) > b.x0 - .3 && P.x + Math.sin(a) * (d + .6) < b.x1 + .3 && P.z + Math.cos(a) * (d + .6) > b.z0 - .3 && P.z + Math.cos(a) * (d + .6) < b.z1 + .3); d += .2); recul = d < recul * 8 ? d / 8 : amorti(recul, d / 8, 3, dt); d = recul * 8;
      return vise(P.x + Math.sin(a) * d, h + Math.max(0, 5 - d) * .5, P.z + Math.cos(a) * d, P.x, 1.1, P.z);
    }
    if (plan === 'brigade') return vise(BRIGADE.x - 8, 2.3, BRIGADE.z + (etroit ? 14.6 : 12.4), P.x - 1, 1.5, P.z - 1.5);
    if (plan === 'depot') return vise(BRIGADE.x - (etroit ? 4.6 : 5.4), 2.5, BRIGADE.z + 9.6 - Math.min(1, t0 * .02), BRIGADE.x + 1.1, 1.45, BRIGADE.z + 2.4);
    if (plan === 'appel') return vise(P.x - 5.2 * (etroit ? 1.3 : 1), 1.9, P.z - 2.6, P.x, innerHeight < 480 ? -.5 : .5, P.z);
    if (H?.cadrer?.(plan, vise, etroit)) return;
    if (plan === 'portiere') { const s = Math.sin(P.cap), c = Math.cos(P.cap), k = Math.sign(hote?.cote ?? prise?.cote ?? P.portiere(eux[2])[2]), l = k * (etroit ? 5.4 : 4.6), z = -4.2; return vise(P.x + l * c + z * s, 2.1, P.z - l * s + z * c, P.x + k * .9 * c - .5 * s, etroit ? .8 : 1, P.z - k * .9 * s - .5 * c); }
    if (plan === 'rue') return vise(L.x - 6.5, 2.4, L.z + (etroit ? 15 : 13.4), P.x - 1, 1.6, P.z - 2);
    if (plan === 'sortie') return vise(L.x - (etroit ? 6.2 : 5), 2.1, L.z + 2.2, L.x + 1.9, 1.15, L.z + 6);
    if (plan === 'palier') return vise(RX(-1.75), 5.35, PORTE.z - (etroit ? .4 : .9), RX(1.7), 4.15, PORTE.z);
    if (plan === 'appart') return vise(RX(5.2), etroit ? 5.3 : 5.05, -1.62, RX(etroit ? 3.3 : 3.45), etroit ? 3.9 : 4.05, etroit ? -2.5 : -3.5);
    if (plan === 'chambre') return vise(RX(etroit ? 2.75 : 2.7), 4.85, etroit ? -5.75 : -5.85, RX(etroit ? 4.3 : 4.2), 3.95, etroit ? -7.15 : -7.1);
    if (plan === 'arrestation') return vise(RX(5.1), 4.95, etroit ? -3.6 : -3.9, RX(3.35), 4.15, -2.2);
    if (plan === 'face') return vise(RX(etroit ? -1.9 : -.75), 4.85, PORTE.z - .1, RX(3), etroit ? 4.1 : 4.2, PORTE.z + .05);
    if (!Number.isFinite(e?.x)) return; // pas encore placés (le voile tombe) : l'image reste où elle est
    if (!Number.isFinite(recul + biaisY)) { recul = 1; biaisY = 0; }
    const s = Math.sin(r.lacet), c = Math.cos(r.lacet);
    if (un) { camera.position.set(e.x, e.y + 1.68, e.z); camera.rotation.set(-r.tangage, r.lacet, 0, 'YXZ'); e.m.visible = false; }
    else {
      const dans = L === LRUE && e.z < .3, D = dans ? 2.5 : 4.4, tg = r.tangage + (dans ? .16 : .06), h = Math.cos(tg); A.set(e.x, e.y + 1.62, e.z); C.set(e.x + s * D * h + c * (dans ? .15 : .5), A.y + Math.sin(tg) * D + .1, e.z + c * D * h - s * (dans ? .15 : .5)); C.y = Math.max(C.y, .4);
      { // dans l'escalier, la caméra suit la pente
        const X = e.x - RUE.x, w = L === LRUE && X < -.95 && e.z < COTES.bas + .3 && e.y < 2.97 ? Math.min(1, (2.97 - e.y) * 1.6, (COTES.bas + .3 - e.z) * 1.5) : 0; biaisY = amorti(biaisY, w * Math.max(-1.35, Math.min(1.35, pente(C.z) - e.y)), 5, dt); C.y += biaisY; }
      const k = degager(A, C); recul = k < recul ? k : amorti(recul, k, 5, dt); camera.position.lerpVectors(A, C, recul); camera.rotation.set(-tg - Math.atan2(biaisY, D) * .8, r.lacet, 0, 'YXZ'); e.m.visible = recul * D > .75;
    }
    if (hote) captif.visible = true; const autour = escorte && !escorte.joue && hote ? [...eux, { m: captif, x: RX(hote.x), y: hote.y, z: hote.z }] : eux;
    for (const q of autour) if (!q.joue && !q.assis) { V.set(q.x, q.y + 1.4, q.z).sub(camera.position); const loin = Math.hypot(V.x, V.z), av = -V.x * s - V.z * c, l = Math.abs(V.x * c - V.z * s), moi = Math.hypot(e.x - camera.position.x, e.z - camera.position.z); if (Math.abs(q.y - e.y) < 2 && (loin < .75 || !un && av > 0 && av < moi - .2 && l < .55)) q.m.visible = false; } // un collègue ne bouche jamais la vue
    if (escorte && menottes) menottes.visible = captif.visible;
  };
  /** Tout est rangé : le quartier retrouve ses gendarmes. */
  M.ranger = () => { o.volant.ranger(); casse.ranger(); essai++; attentes.length = 0; for (const e of eux) { if (e.assis) lever(e.m, scene); e.m.visible = true; } libererAppartement(); eux = []; prise = null; entre = false; M.actif = M.faite = M.fini = false; M.phase = ''; plan = null; fondu = noir = 0; voile.style.opacity = 0; cinema(false); ouverture = ouvre = 0; mari.visible = false; rue.porte.rotation.y = 0; rue.surligner(0); bilan = ''; avant = []; };
  return M;
}

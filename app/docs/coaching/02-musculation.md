# MUS · Musculation et progression

Le coach construit chaque séance de musculation à partir de la semaine choisie (force seule ou hybride, nombre de jours, matériel), puis fixe le poids de chaque mouvement.
Après chaque séance, il lit les séries cochées et l'effort donné ("reps left") pour décider du poids suivant : monter, garder, ajouter des répétitions ou reculer.
Toutes les charges sont stockées en kg et affichées dans l'unité de la membre (kg ou lb).

Ordre : la semaine (MUS-01, MUS-02) → la séance (MUS-03 à MUS-08) → le 1er poids (MUS-09 à MUS-12) → la progression (MUS-13 à MUS-15) → poids du corps (MUS-16, MUS-17) → remplacements (MUS-18) → ce que la membre voit (MUS-19).

## Règles

### MUS-01 · Séances de la semaine selon le mode et la priorité
- **Quand** : à l'inscription, puis à chaque changement de jours, de mode ou de priorité. 7 jours cochés comptent comme 6.
- **Le coach fait** : il choisit les séances dans une table fixe.
  - Force seule : 1 jour Full body A · 2 jours Full A, Full B · 3 jours Full A, Upper, Full B · 4 jours Lower, Upper, Lower B, Upper B · 5 jours les 4 mêmes + Full A · 6 jours les 4 mêmes + Full A + Full B.
  - Hybride, force d'abord : 3 jours Full A, footing, Full B · 4 jours Lower, Upper, footing, Full B · 5 jours Lower, Upper, Lower B, Upper B, footing · 6 jours les mêmes + fractionné.
  - Hybride, équilibré : 3 jours Full A, fractionné, Full B · 4 jours Full A, Full B, footing, fractionné · 5 jours + sortie longue · 6 jours + Upper.
  - Hybride, course d'abord : 3 jours Full A, Full B, sortie longue · 4 jours Full A, Full B, fractionné, sortie longue · 5 et 6 jours Full A, Full B, footing, fractionné, sortie longue (+ Upper à 6 jours).
  - Débutante en hybride : le fractionné devient un footing en équilibré 3 jours et en course d'abord 4 jours. Les autres tables gardent le fractionné.
  - 1 ou 2 jours, toutes priorités : Full A (et Full B), pas de course.
- **Source** : décision fondateur, 13 déc. 2026 (2 fois par semaine). Décision fondateur, 16 déc. 2026 (course d'abord à 4 jours avec une séance de qualité).
- **Écran** : onboarding (révélation du plan), Plan/Program (semaine), Today.
- **Code** : `src/engine/plan.ts` (`sessionsFor`, `META`).

### MUS-02 · Chaque groupe musculaire 2 fois par semaine, jamais 2 jours de suite
- **Quand** : toute semaine construite par le coach, toute l'année.
- **Le coach fait** :
  - Les tables de MUS-01 font travailler jambes et haut du corps au moins 2 fois par semaine dès 2 jours d'entraînement.
  - Au placement des jours, jambes après jambes et haut du corps après haut du corps coûtent 8 points de pénalité chacun. Le coach garde la semaine la moins pénalisée.
  - Un Full body compte pour les jambes et pour le haut du corps.
  - 72 h entre 2 séances du même groupe sont préférées à 48 h quand la semaine le permet (1 point de pénalité pour 48 h).
- **Exceptions** : 1 seul jour d'entraînement (1 Full body), la phase d'entretien avant une course (1 Full body par semaine, voir CMP), une semaine construite par la membre ("Build your own").
- **Source** : décision fondateur, 13 déc. 2026 (lettre Hybridman, 1.8 beta 14). Décision fondateur, 16 déc. 2026 (72 h).
- **Écran** : Plan/Program (semaine), texte "How your plan works" (ligne "Lifting and running").
- **Code** : `src/engine/plan.ts` (`sessionsFor`, `pairPenalty`, `weekScore`, `weekClashes`, `maintPhase`). Le placement détaillé est dans SEM.

### MUS-03 · Contenu de chaque séance
- **Quand** : chaque séance de musculation.
- **Le coach fait** : chaque séance suit un modèle de 4 à 6 emplacements. Le 1er est le mouvement principal (marqué "main").
  - Lower body : squat (principal) · charnière · fente · gainage.
  - Lower body B : charnière (principal, soulevé de terre en priorité) · squat (presse en priorité) · fente (split squat bulgare en priorité) · gainage.
  - Upper body : poussée horizontale (principal) · tirage horizontal · poussée verticale · tirage vertical · élévations latérales (accessoire).
  - Upper body B : poussée verticale (principal) · tirage vertical · poussée horizontale · tirage horizontal · biceps (accessoire) · triceps (accessoire).
  - Full body A : squat (principal) · poussée horizontale · tirage horizontal · gainage.
  - Full body B : charnière (principal) · poussée verticale · tirage vertical · fente.
  - Hybride (toutes priorités) : Full body B et Lower body B finissent par des mollets, 3 × 10 à 15 "Single-leg Calf Raise", au poids du corps puis un haltère en main (MUS-17). Pas en force seule.
  - Hybride équilibré ou course d'abord : Full body A et Lower body commencent par 2 séries de sauts (MUS-20).
  - Pourquoi (décision fondateur, 18 déc. 2026) : les mollets et le tendon d'Achille encaissent chaque foulée. Un travail direct des mollets protège la course, sans machine.
- **Accessoires** : élévations, biceps, triceps. Retirés en semaine de décharge, en priorité course d'abord et en phase d'entretien (équilibré dans les 8 semaines avant une course).
- **Mouvement principal** : il ne tourne jamais, ne se supprime jamais (il peut seulement être remplacé).
- **Source** : Non précisée dans le code.
- **Écran** : aperçu de séance, séance, Plan/Program (onglet Exercises).
- **Code** : `src/engine/plan.ts` (`TEMPLATES`, `CALF`, `PRIMER_SLOT`, `baseExercises`, `dropAllowed`).

### MUS-04 · Nombre de séries
- **Quand** : chaque mouvement de chaque séance.
- **Le coach fait** :
  - Mouvement principal : 4 séries (3 pour une débutante). Autres mouvements : 3 séries.
  - Entretien (hybride course d'abord, ou équilibré dans les 8 semaines avant une course) : 3 séries sur le principal, 2 sur les autres.
  - Semaine de course et semaine d'affûtage : 1 série de moins, 2 au minimum.
  - Force d'abord avec une course, de 4 à 2 semaines avant : 1 série de moins sur les mouvements de jambes.
  - Décharge et reprise : voir CHG.
- **Source** : Bickel et al., 2011 (un tiers de volume en moins garde la force).
- **Écran** : aperçu de séance, séance, ligne du programme (Today, Plan).
- **Code** : `src/engine/plan.ts` (`setsFor`, `maintenance`, `legPrep`, `LEG_PREP`).

### MUS-05 · Fourchettes de répétitions et blocs
- **Quand** : chaque mouvement chargé. Un bloc dure 4 semaines (3 de construction, 1 de décharge).
- **Le coach fait** :
  - Le 1er bloc est un bloc volume, le 2e un bloc force, et ainsi de suite. Une débutante reste toujours en bloc volume.
  - Bloc volume : principal 6 à 8 (soulevé de terre du Lower body B : 5 à 7).
  - Bloc force : 2 répétitions de moins sur le principal seulement, 3 à 5 au minimum. Donc 4 à 6, et 3 à 5 pour le soulevé de terre du Lower body B.
  - Autres mouvements, fourchette fixe par emplacement. 6 à 8 : poussée horizontale du Full body A.
  - 8 à 10 : charnière du Lower, squat et fente du Lower B, tirages et poussée verticale du Upper, tirage vertical du Upper B, tirage horizontal du Full A, poussée et tirage verticaux du Full B.
  - 8 à 12 : poussée horizontale du Upper B.
  - 10 à 12 : fentes du Lower et du Full B, tirage horizontal, biceps et triceps du Upper B.
  - 12 à 15 : élévations latérales.
  - 10 à 15 : mollets sur une jambe (18 déc. 2026).
  - Poids du corps et gainage : fourchette propre au mouvement (MUS-16).
- **Source** : Williams et al., 2017 (périodisation, coaching-engine.md).
- **Écran** : aperçu de séance, séance, ligne du programme ("Volume block", "Strength block"), glossaire.
- **Code** : `src/engine/plan.ts` (`blockKind`, `blockPos`, `BLOCK_LEN`, `weightRange`, `TEMPLATES`).

### MUS-06 · Temps de repos
- **Quand** : entre 2 séries d'un même mouvement. Le minuteur démarre après chaque série sauf la dernière.
- **Le coach fait** :
  - Principal : 3 min en bloc force, 2 min 30 en bloc volume.
  - Polyarticulaire (tractions comprises) : 2 min.
  - Isolation et gainage : 60 s.
  - Mouvement de focus ajouté en fin de séance : 90 s.
- **Source** : Non précisée dans le code.
- **Écran** : séance (minuteur, ligne "× reps · rest" en vue liste).
- **Code** : `src/engine/plan.ts` (`baseExercises`, `rawExercises`), `src/screens/Workout.tsx` (`toggleSet`).

### MUS-07 · Choix du mouvement selon le matériel
- **Quand** : chaque emplacement de chaque séance.
- **Le coach fait** : il prend le 1er mouvement disponible avec le matériel, dans un ordre de préférence fixe.
  - Salle (Full gym) : tout le matériel. Maison (Home gym) : barre, haltères, banc, rack, barre de traction. Haltères seulement : haltères, banc, poids du corps.
  - Exemples d'ordre : squat (squat barre, presse, hack squat, goblet) · charnière (RDL, RDL haltères, leg curl) · poussée horizontale (développé couché, haltères, incliné, machine, pompes, dips) · tirage vertical (tractions, tirage poulie, machine, pullover, négatives).
  - Un mouvement marqué "Not in my gym" sort des plans suivants, sauf s'il ne reste rien d'autre : un emplacement n'est jamais vide.
  - Le kit "Bodyweight" existe seulement pendant une période "This week is different".
  - Mollets (18 déc. 2026) : "Single-leg Calf Raise" sur une marche, avec tout matériel. Il ne tourne pas au changement de bloc (MUS-08). Pas de vidéo : la fiche montre l'image par défaut et les consignes.
  - Pourquoi (décision fondateur, 18 déc. 2026) : un mouvement sans machine, faisable partout, que la membre garde d'un bloc à l'autre pour voir sa progression.
- **Exemple** : Lower body en haltères seulement : goblet squat (principal), RDL haltères, fentes haltères, planche.
- **Source** : Non précisée dans le code.
- **Écran** : onboarding (question matériel), Profile, aperçu de séance.
- **Code** : `src/data/exercises.ts` (`SETUP_EQUIPMENT`, `PATTERN_PREF`, `candidatesFor`, `pickFor`), `src/engine/plan.ts` (`choose`, `Slot.keep`).

### MUS-08 · Rotation des accessoires à chaque bloc
- **Quand** : chaque nouveau bloc, sur tout emplacement qui n'est pas le principal.
- **Le coach fait** : il alterne entre les 2 premiers mouvements disponibles de la liste. Blocs 1, 3, 5 : le 1er. Blocs 2, 4, 6 : le 2e.
  - Exemple salle, Lower body : RDL et fentes lestées au bloc 1, RDL haltères et fentes haltères au bloc 2.
  - Le développé couché du Full body A n'est pas un principal : il alterne avec le développé couché haltères.
  - Un seul mouvement disponible : il reste.
- **Source** : Kassiano et al., 2022 (coaching-engine.md).
- **Écran** : aperçu de séance, Plan/Program (onglet Exercises).
- **Code** : `src/engine/plan.ts` (`choose`).

### MUS-09 · Guide des chiffres : ce qui est demandé
- **Quand** : après la révélation du plan, avant la 1re séance, pour les inscrites depuis la 1.7. Aucune séance ne démarre avant la fin du guide.
- **Le coach fait** :
  - 1 écran par famille présente parmi les mouvements principaux de la semaine : squat, développé couché, soulevé de terre. 3 écrans au plus.
  - Salle et maison : squat barre, développé couché, soulevé de terre. Haltères : goblet squat, développé couché haltères, RDL haltères (poids par main, le goblet en un haltère).
  - La réponse : un poids et des répétitions (1, 3, 5 ou 8, 5 présélectionné), ou "I don't know".
  - Un principal hors famille (après un remplacement) a son propre écran.
  - Tractions et dips : 1 écran chacun si la barre existe, après les levées. Ils ne bloquent pas la séance (MUS-16, MUS-17).
  - Posé une seule fois. Un principal qui apparaît plus tard démarre léger (MUS-11).
- **Membres d'avant la 1.7** : pas de guide. 1 question dans le check-in avant la séance, sur 2 principaux au plus sans chiffre ni historique, jamais pour une débutante.
- **Source** : Non précisée dans le code (spec 1.7).
- **Écran** : guide des chiffres, check-in (anciennes membres).
- **Code** : `src/engine/guide.ts` (`GUIDE_LIFT`, `guideSteps`, `bwSteps`, `liftAnswer`, `needsSetup`), `src/ui/MaxAsk.tsx` (`REPS`), `src/engine/progress.ts` (`maxesToAsk`).

### MUS-10 · Poids de départ à partir d'un chiffre connu
- **Quand** : 1re séance sur un mouvement chargé, sans historique, avec un chiffre connu.
- **Le coach fait** :
  1. Il cherche le chiffre dans cet ordre : une série de la membre sur ce mouvement, puis le max de la famille (onboarding ancien ou série sur le mouvement de base) via un ratio, puis une série sur un autre mouvement haltères de la même famille.
  2. Max estimé (Epley) : poids × (1 + répétitions / 30).
  3. Poids de départ : max estimé ramené au haut de la fourchette, × 0,92, arrondi au pas du mouvement. Environ 3 répétitions en réserve. Objectif : le haut de la fourchette.
  - Ratios : presse 1,8 × squat · goblet 0,3 × squat · RDL 0,7 × soulevé de terre · RDL haltères 0,25 × soulevé de terre · développé haltères 0,36 × couché · développé militaire 0,62 × couché · militaire haltères 0,25 × couché · rowing barre 0,85 × couché.
  - Haltère vers haltère : le rapport des 2 ratios. Militaire haltères depuis un couché haltères : 0,25 / 0,36 = 69 %.
  - Zone douloureuse : 20 % de moins. Décharge : 20 % de moins, jamais sous le départ léger.
- **Exemple** : squat 100 kg × 5 → 85 kg × 8 en bloc volume, 90 kg × 6 en bloc force.
- **Source** : décision 1.5 (coaching-engine.md). Ratios : valeurs par défaut "à valider" par Diogo, selon le code.
- **Écran** : guide des chiffres (ligne "Thursday: Back Squat 70 kg × 8" sous la réponse, écran "Your first session"), séance.
- **Code** : `src/engine/progress.ts` (`knownMax`, `BASE_MAP`, `e1rm`, `startFrom`, `core`).

### MUS-11 · Départ léger et "I don't know"
- **Quand** : 1re séance sur un mouvement chargé sans chiffre, pour une débutante, une réponse "I don't know" (toute la famille), ou un principal apparu après le guide.
- **Le coach fait** : le poids est pré-rempli, objectif le bas de la fourchette.
  - kg : barre vide 20 · soulevé de terre 40 · presse 40 · machine ou poulie 20 (isolation 10) · sac lesté 20 · goblet 10 · haltères 8 (isolation 4) · autre 10.
  - lb : barre 45 · soulevé de terre 95 · presse 90 · machine 40 (isolation 20) · sac 45 · goblet 20 · haltères 15 (isolation 10) · autre 20.
- **Sinon** : pas débutante, mouvement non principal sans chiffre ni "I don't know" (la plupart des accessoires). Pas de poids pré-rempli. La fenêtre "First time on …" s'ouvre, puis le poids léger ci-dessus se remplit à sa fermeture.
- **Source** : décision 1.3.1 puis 1.7 (coaching-engine.md).
- **Écran** : séance (poids pré-rempli), guide des chiffres ("light start"), "How your plan works" (ligne "Start weights").
- **Code** : `src/engine/progress.ts` (`lightStart`, `startWeight`), `src/engine/units.ts` (`START_LOADS`), `src/screens/Workout.tsx` (`closeNote`).

### MUS-12 · Trouver son poids à la 1re séance
- **Quand** : un mouvement chargé marqué "First time" (MUS-11), une fois par mouvement, pour toujours.
- **Le coach fait** :
  1. Fenêtre "First time on …" : "Pick a weight you can lift for every rep with 3 to 4 reps left", avec un poids concret à essayer (barre vide, disques par côté, haltères légers).
  2. Après la 1re série (si la séance en a plus d'une), question "reps left" : 5 ou plus → 1 pas de plus · 3 ou 4 → même poids · 2 ou moins → 1 pas de moins.
  3. Les séries restantes prennent ce poids. "Skip" est possible.
- **Source** : décision fondateur (R3), 1.8 beta 6.
- **Écran** : séance (fenêtre puis question après la série 1).
- **Code** : `src/screens/Workout.tsx` (`startNote`, `pickStart`, `startHint`), `src/engine/draft.ts` (`startWord`, `startNext`).

### MUS-13 · Poids suivant après chaque séance
- **Quand** : la séance suivante d'un mouvement chargé déjà enregistré. Le coach lit la dernière séance hors décharge.
- **Le coach fait** : il prend le poids le plus lourd de la séance et les séries faites à ce poids. L'effort ("reps left" à la dernière série) est converti en RPE : 5+ = 5, 2 restantes = 8, 0 = 10. Sans réponse : RPE 8.
  - **Load up** : toutes les séries au haut de la fourchette, RPE 8,5 ou moins (2 répétitions ou plus en réserve) → 1 pas de plus, objectif le bas de la fourchette.
  - **Hold** : toutes les séries au haut, RPE 9 ou plus → même poids, objectif le haut.
  - **Hold (1 mauvaise séance)** : 2 séries sous le bas de la fourchette, ou 1 série sous le bas à RPE 10 → même poids, objectif le bas.
  - **Step back** : la même chose 2 séances de suite au même poids (la précédente avec au moins 1 série sous le bas) → −5 %, arrondi au pas, et au moins 1 pas de charge de moins (squat 40 kg → 35 kg, couché 25 kg → 22,5 kg). Haltères en lb : au moins 1 haltère de moins. Jamais sous la barre vide : à la barre vide, le poids reste et la pastille dit "Hold". Décision fondateur, 17 déc. 2026.
  - **Add reps** : tous les autres cas → même poids, objectif la série la plus faible + 1, plafonné au haut.
  - **Séance facile** (19 déc. 2026, audit des profils de progression) : toutes les séries faites avec 4 répétitions ou plus en réserve (RPE 6,5 ou moins), ou le haut de la fourchette à RPE 7 ou moins → le poids qui laisse 2 répétitions au bas de la fourchette, calculé depuis le max estimé (réserve comptée, 4 au plus). 1 pas au moins, +10 % au plus (`JUMP_MAX`). Exemple : squat 80 kg × 6 à RPE 5 → 85 kg × 6 (avant : 80 kg × 7). Pourquoi : un membre qui trouvait le squat facile restait 10 semaines à RPE 5.
  - **Barre légère** (19 déc. 2026) : sous 67,5 kg, quand le pas de 5 kg dépasse 7,5 % de la charge et que la dernière séance était à RPE 7,5 ou plus, la hausse est de 2,5 kg (`SMALL_STEP`). Exemple : squat 40 kg × 8 à RPE 8 → 42,5 kg. À RPE 7 ou moins : le pas de 5 kg. Pourquoi : 40 → 45 kg (+12,5 %) faisait échouer un débutant lent, qui repartait à 40 kg pendant des mois.
  - **Débutant, 12 premières semaines** (décision fondateur, 19 déc. 2026) : sur un mouvement principal, toutes les séries au moins au bas de la fourchette à RPE 8 ou moins → +1 pas de charge, objectif le bas. Une hausse par semaine au plus (la séance d'avant date d'une semaine plus tôt). Ensuite : la double progression ci-dessus. Exemple : squat 40 kg × 8 → 45 kg la semaine suivante.
  - Check-in "Tired" ou "Sore", semaine d'affûtage ou de course : jamais de hausse, "Hold" à la place de "Load up".
  - Un poids choisi dans "Edit session" passe avant tout, jusqu'à ce que la membre enregistre ce mouvement en semaine normale.
  - Zone douloureuse : 80 % de la dernière charge enregistrée sans douleur active sur la zone, jamais 80 % d'une charge déjà protégée, jamais sous la charge de départ (barre vide). Détail : SEC-04.
  - Zone libérée (SEC-02) : retour à la charge d'avant la douleur en 2 séances. 90 % pendant les 7 jours d'étape et à la 1re séance du mouvement après eux, puis 100 % à la séance suivante. Chaque étape seulement si le RPE de la dernière séance est 8 ou moins ; sinon les règles habituelles, sans dépasser 90 % pendant l'étape. Une séance à 100 % ou plus termine le retour. Pastilles : Protect (90 %), Load up (100 %).
  - Décharge pendant le retour : 80 % de la charge d'avant la douleur, jamais une baisse sur une baisse.
  - Grossesse cochée (SEC-09) : pas de hausse dès que la dernière série est à RPE 8 ou plus ("Hold"). RPE 7,5 ou moins : la hausse habituelle.
  - Reprise, décharge : voir CHG.
- **Exemple** : squat 100 kg × 8, genou signalé. Séances protégées : 80 kg, 80 kg. Genou libéré : 90 kg à RPE 8, puis 100 kg. À RPE 9 sur les 90 kg : règles habituelles à 90 kg.
- **Source** : double progression avec garde RPE (commentaire du code). Règle des 2 ratés : 1.3, "une mauvaise séance est du bruit, deux sont un signal" (coaching-engine.md). Pourquoi (décision fondateur, 18 déc. 2026) : la baisse pour douleur s'empilait (100, 80, 64, 51 kg) et la charge remontait d'un coup à 100 % ; une seule baisse et un retour en 2 marches. Grossesse : l'effort reste à 7/10.
- **Écran** : pastille sur la séance, l'aperçu de séance et "Next …" en fin de séance. Texte "How your plan works".
- **Code** : `src/engine/progress.ts` (`core`, `history`, `TAG_LABEL`, `painFreeEntry`, `protectLoad`, `backStep`), `src/engine/plan.ts` (`baseExercises`, champ `back`), `src/engine/draft.ts` (`strengthLogOf`), `src/engine/adapt.ts` (`adapt`), `src/engine/edits.ts` (`applyEdit`).

### MUS-14 · Nouveau bloc : poids recalculé
- **Quand** : 1re séance d'un nouveau bloc, si la moyenne des répétitions de la dernière séance sort de la nouvelle fourchette (exemple : 8 répétitions, puis bloc force 4 à 6).
- **Le coach fait** : max estimé (Epley) de la meilleure série en comptant les répétitions en réserve (RPE 8 = 2, 4 au plus), ramené au haut de la nouvelle fourchette avec 2 répétitions en réserve, arrondi au pas. Jamais sous le dernier poids soulevé dans cette fourchette, tant que le max estimé le permet avec 1 répétition en réserve. En décharge avancée : 20 % de moins, jamais sous la barre vide.
- **Exemple** : squat 100 kg × 5 à RPE 8 (max estimé 123,3 kg) → bloc volume 6 à 8 → 95 kg × 8 (avant : 90 kg). Retour en 4 à 6 après 90 kg × 8 à RPE 9 : 95 kg, le poids du dernier bloc 4 à 6 (avant : 90 kg).
- **Pourquoi** (décision fondateur, 19 déc. 2026) : l'ancienne formule (sans réserve, × 0,97) perdait le gain de chaque bloc. Audit 24 semaines : couché 83 → 77 kg chez un intermédiaire.
- **Source** : décision 1.3, "pas de devinette quand les répétitions changent" (coaching-engine.md).
- **Écran** : séance, vue liste (pastille "Start").
- **Code** : `src/engine/progress.ts` (`core`, branche nouveau bloc), `src/engine/plan.ts` (`blockNum`).

### MUS-15 · Pas de charge et arrondis
- **Quand** : chaque poids proposé, chaque hausse, chaque tap sur le + ou le −.
- **Le coach fait** :
  - kg, le pas est propre au mouvement : barre bas du corps 5 · barre haut du corps 2,5 · haltères 2 (petits haltères 1) · machines et poulies 5 (poulie vis-à-vis, élévations poulie, triceps poulie, curl pupitre : 2,5) · presse 10.
  - lb : pas de 10 lb (pas kg de 5), 5 lb (2 à 2,5 kg), 2,5 lb (1 kg), 20 lb (presse). Arrondi aux disques réels : 5 lb, 2,5 lb sur les petits mouvements.
  - Haltères en lb, sur les râteliers américains : de 2,5 en 2,5 jusqu'à 15 lb, puis de 5 en 5. 12,5 lb passe à 15, une boucle de 15 lb passe à 20.
  - Changement d'unité : le même poids se cale sur les disques de la nouvelle unité (100 kg se lit 220 lb), le pas suivant suit la nouvelle grille.
- **Source** : Non précisée dans le code (pas "à valider" par Diogo).
- **Écran** : séance (stepper, bouton "Plates"), Edit session, guide des chiffres.
- **Code** : `src/data/exercises.ts` (`increment`), `src/engine/units.ts` (`gridOf`, `lbStepOf`, `dbRack`, `dbNext`, `dbPrev`, `bumpLoad`, `platesFor`).

### MUS-16 · Mouvements au poids du corps
- **Quand** : tractions, pompes, dips, fentes arrière, relevés de genoux, et les mouvements en temps (planche, rameur).
- **Le coach fait** :
  - Fourchettes : tractions 5 à 10 · pompes 10 à 20 · fentes arrière 10 à 14 · relevés 8 à 15 · planche 30 à 60 s · rameur 4 à 8 min · autres 8 à 15.
  - 1re fois avec un max du guide : 70 % du max par série, 1 au minimum, le haut de la fourchette au maximum.
  - 1re fois sans max : le bas de la fourchette, 2 à 3 répétitions en réserve (planche : le bas en secondes).
  - Ensuite : la série la plus faible + 1 répétition (planche + 5 s, rameur + 30 s), jusqu'au haut de la fourchette, puis la cible reste au haut avec une consigne (descente en 3 s, ou gainage strict).
  - Même cible si l'effort était à RPE 9,5 ou plus, ou si le check-in dit Tired ou Sore.
  - Zone douloureuse : 20 % de répétitions (ou de secondes) en moins que la dernière séance sans douleur, jamais 20 % de moins qu'une séance déjà protégée, pastille Protect. Zone libérée : 90 % puis 100 % des répétitions d'avant la douleur, comme MUS-13 (décision fondateur, 18 déc. 2026).
  - Grossesse cochée : même cible dès que l'effort est à RPE 8 ou plus.
  - Tractions "I can't yet" : tirage poulie si la poulie existe, sinon négatives lentes (descente en 5 s), 3 par série. À 5 négatives sur chaque série, une ligne propose d'essayer 1 traction stricte.
  - Dips à 5 répétitions ou plus (ou lestés), en salle : ils prennent l'emplacement triceps.
- **Source** : décision 1.8 (guide, tractions et dips). Pastille "Add time" sur un gainage : décision fondateur, 12 déc. 2026. Plafond, effort, check-in et douleur : décision du 17 déc. 2026 (mêmes règles de sécurité que les mouvements chargés).
- **Écran** : guide des chiffres (écrans tractions et dips), séance.
- **Code** : `src/engine/progress.ts` (`core`, `bwMax`, `bwStart`, `NEGATIVE`), `src/engine/plan.ts` (`OWN_RANGE`), `src/engine/guide.ts` (`bwAnswer`, `easierPull`, `DIP_SLOT_MIN`).

### MUS-17 · Charge ajoutée sur tractions, dips et mollets
- **Quand** : la membre a donné une série lestée dans le guide, ou enregistre des séries avec un poids à la ceinture.
- **Le coach fait** : le calcul porte sur la charge totale (poids du corps + lest). Sans poids du corps connu : 75 kg.
  - 1re fois : il cherche, du haut au bas de la fourchette, le plus de répétitions qui portent au moins 1 disque (2,5 kg ou 5 lb), avec le facteur 0,92.
  - Aucun disque possible : poids du corps, répétitions tirées du max estimé (environ 70 %), jamais moins que ce qu'elle a fait lestée.
  - Ensuite : +2,5 kg (5 lb) quand toutes les séries atteignent le haut de la fourchette à RPE 8,5 ou moins. Au haut à RPE 9 ou plus : même lest. Sinon même lest, +1 répétition.
  - Séries au poids du corps : la ceinture arrive (1 disque) quand toutes les séries atteignent le haut à RPE 8,5 ou moins, pour toute membre, sauf en installation poids du corps (la cible reste alors au haut).
  - 2 séances de suite sous la fourchette au même lest : 1 disque de moins (2,5 kg ou 5 lb). Sous 1 disque : poids du corps. Une seule séance ratée : même lest, bas de la fourchette.
  - Zone douloureuse : 80 % de la dernière charge totale sans douleur. Zone libérée : 90 % puis 100 % de la charge totale d'avant la douleur. Grossesse : pas de disque en plus (ni de ceinture) à RPE 8 ou plus (décision fondateur, 18 déc. 2026).
  - Mollets sur une jambe (18 déc. 2026) : mêmes règles, la charge est un haltère tenu en main, pas une ceinture. À 3 × 15 au poids du corps à RPE 8,5 ou moins : "Dumbbell in hand: you hit 3 × 15 at body weight last time, at RPE 8. Start at +2.5 kg and build the reps back up." Puis +2,5 kg (5 lb) par pas. Les phrases de recul disent "one step comes off" et "One step off".
  - Pourquoi (décision fondateur, 18 déc. 2026) : au poids du corps puis avec un haltère, la progression reste simple et sans machine.
- **Exemple** : +20 kg × 5 à 80 kg de poids du corps = max estimé de 117 kg.
- **Source** : décision 1.8 beta 5. Ceinture pour toutes et recul d'1 disque : décision du 17 déc. 2026.
- **Écran** : guide des chiffres ("Your best weighted pull-up?"), séance (colonne "+kg").
- **Code** : `src/engine/progress.ts` (`addedStart`, `addedNext`, `ADDS_LOAD`, `HELD`, `ADDED_STEP`, `bodyKg`).

### MUS-18 · Remplacer un mouvement
- **Quand** : la membre change un mouvement, dans la séance ou avant.
- **Le coach fait** :
  - Vue focus, bouton alternative : 3 raisons. "Taken right now" : une alternative pour aujourd'hui, ou le mouvement en fin de séance. "Not in my gym" : le choix reste pour les plans suivants. "Can't do it today" : une alternative pour aujourd'hui, ou le mouvement sauté.
  - Jusqu'à 4 alternatives, matériel disponible, jamais un mouvement déjà dans la séance ni marqué "Not in my gym". Ordre : même schéma, puis polyarticulaire pour polyarticulaire, puis même type de charge, puis l'ordre de préférence.
  - Poids de l'alternative sans historique ni chiffre : barre vers haltères 75 % (réparti par main), haltères vers barre ou machine 100 %, autre cas 85 %. Un incliné depuis un plat : 10 % de moins sur les 2 premiers cas. Répétitions : celles de sa dernière série, dans la fourchette. Jamais sous le départ léger.
  - Vue liste, bouton swap : la même fenêtre que la vue focus, mêmes raisons, mêmes alternatives, même report de poids (17 déc. 2026).
  - "Edit session" : un mouvement ajouté prend 3 séries, 8 à 10 (polyarticulaire), 10 à 15 (isolation), 8 à 15 (poids du corps), 30 à 60 s (gainage).
- **Source** : Non précisée dans le code (facteurs de report "à valider" par Diogo).
- **Écran** : séance (vue focus et vue liste), aperçu de séance (Edit session), Profile (liste "Not in my gym").
- **Code** : `src/engine/swap.ts` (`rankAlternatives`, `altSuggest`, `carry`, `swapPlanned`, `notInGymPatch`), `src/data/exercises.ts` (`alternatives`), `src/engine/edits.ts` (`addedDose`).

### MUS-19 · Ce que la membre voit
- **Pastilles** : Load up, Hold, Add reps (Add time sur un gainage), Step back, First time, Start, Deload, Comeback, Protect, Primer (sauts, MUS-20).
  - Séance, vue liste : toutes les pastilles. Un tap sur la pastille ouvre la raison du coach (17 déc. 2026). Vue focus : la 1re série d'un mouvement protégé dit "Pain-free range only. Stop the set if pain goes above 3 out of 10." ; celle d'une journée allégée dit "Lighter day: no load increase today." après un check-in, "Legs yesterday too: no load increase." le lendemain d'une séance jambes, "Race soon: no load increase." la semaine de course et celle d'avant, "Easy days: no load increase." pendant les jours faciles (18 déc. 2026) Aperçu de séance : Load up, Add reps, Step back, Deload. Fin de séance ("Next …") : Load up, Add reps, Step back.
- **Ligne du programme** : en force seule, "Strength foundation" (débutante), "Volume block" (2 min 30 de repos), "Strength block" (3 min de repos), avec les séries et la fourchette des principaux de la semaine.
- **Ligne de séance** : "Main lift: <mouvement>, <séries> sets of <fourchette>".
- **Source** : décision fondateur, 12 déc. 2026 (une ligne par mouvement, le "pourquoi" attend dans la séance).
- **Écran** : Today, Plan/Program, aperçu de séance, séance, fin de séance.
- **Code** : `src/engine/progress.ts` (`TAG_LABEL`, `tagLabel`), `src/engine/plan.ts` (`program`, `sessionFocus`), `src/screens/SessionPreview.tsx`, `src/screens/Summary.tsx`.

### MUS-20 · Sauts d'activation en hybride
- **Quand** : hybride équilibré ou course d'abord, Full body A et Lower body.
- **Le coach fait** : après l'échauffement articulaire, avant la montée en charge du squat, 2 séries de sauts. Elles comptent dans la durée de la séance, pas dans le budget de séries dures.
  - "Squat Jump" 2 × 5, ou "Pogo Hops" 2 × 20 s. Les 2 alternent à chaque bloc (MUS-08).
  - Jamais de charge, jamais de progression : pastille "Primer", ligne "Primer: 2 × 5, fast and light, full rest between sets." (ou "2 × 20 s"). Pas de série d'échauffement (ECH-06), pas de question d'effort à la fin.
  - Pas de sauts en course-marche, pour une débutante dans ses 4 premières semaines, en semaine de décharge, avec une douleur active au genou ou à la cheville (Achille et mollet compris), ou en cas de grossesse déclarée dans Fuel.
  - Écran Plan, "How your plan works" : ligne "Calves and jumps".
  - Pourquoi (décision fondateur, 18 déc. 2026) : quelques sauts courts réveillent les jambes et entraînent la raideur du tendon utile à la course (lettre "Strength training for runners", séance B). 2 séries suffisent, sans fatiguer le squat qui suit.
- **Source** : décision fondateur, 18 déc. 2026.
- **Écran** : aperçu de séance, séance, Plan/Program (onglet Exercises).
- **Code** : `src/engine/plan.ts` (`PRIMER`, `PRIMER_SLOT`, `primerOn`, `baseExercises`), `src/engine/progress.ts` (`core`, pastille `primer`), `src/engine/warmup.ts` (`isPrimer`), `src/data/exercises.ts` (`squat-jump`, `pogo-hop`), `src/engine/fuel.ts` (`syncPregnant`).

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| −5 % sur un petit poids | Le recul vaut au moins 1 pas de charge : squat 40 kg → 35 kg, couché 25 kg → 22,5 kg, haltères 20 kg → 19 kg, presse 100 kg → 90 kg. À la barre vide, le poids reste ("Hold") | MUS-13 |
| Séance incomplète | 2 séries faites sur 4, toutes au haut de la fourchette à RPE 8,5 ou moins : la charge monte quand même | MUS-13 |
| Séries à des poids différents | Seules les séries au poids le plus lourd comptent pour monter, garder ou reculer | MUS-13 |
| Effort non renseigné | RPE 8 par défaut : une séance au haut de la fourchette fait monter la charge | MUS-13 |
| Mouvement remplacé dans un emplacement | Le remplacement bloque la rotation de cet emplacement : il garde le mouvement choisi à chaque bloc | MUS-08, MUS-18 |
| Hip thrust, leg extension, mollets à la machine, pec deck, trap bar | Jamais choisis par le coach. Ils arrivent seulement par un remplacement ou un ajout dans "Edit session". Depuis le 18 déc. 2026, le coach choisit les mollets sur une jambe en hybride (MUS-03) | MUS-07 |
| Hybride, douleur au genou ou à la cheville | Pas de sauts tant que la zone est active. Les mollets restent, avec les règles de douleur | MUS-20 |
| Couché du Full body A en hybride 3 jours | Pas un principal, sa famille n'est pas demandée si aucun principal de la semaine n'est un couché : fenêtre "First time", puis départ léger | MUS-09, MUS-11 |
| "I don't know" au squat | Toute la famille démarre légère : squat barre, presse, goblet | MUS-11 |
| Pompes à 20, planche à 60 s | La cible reste au haut de la fourchette, avec une consigne : descente en 3 s, ou gainage strict | MUS-16 |
| Tractions lestées ratées | 1 séance : même lest, bas de la fourchette. 2 séances de suite : 1 disque de moins | MUS-17 |
| 5 ou 6 jours de musculation d'affilée | Une répétition du même groupe 2 jours de suite est inévitable : le coach garde la semaine la moins pénalisée | MUS-02 |
| Semaine construite par la membre | Le coach ne vérifie que le budget de récupération : un groupe peut n'être travaillé qu'une fois | MUS-02 |
| Unités en lb | Mêmes règles, pas et départs en lb, la charge reste stockée en kg exacts (225 lb se relit 225) | MUS-15 |
| Métrique en focus ou objectif "Lift heavier" | Le mouvement passe en 1er avec 1 série de plus (voir CMP) | MUS-04 |
| Mouvement remplacé pendant la douleur, genou libéré | Pas de séance protégée : retour depuis la dernière séance d'avant la douleur, 90 % puis 100 % | MUS-13 |
| Retour après douleur, mouvement repris 3 semaines plus tard | Les 2 marches s'appliquent quand même : 90 %, puis 100 % | MUS-13 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | coaching-engine.md dit "blocs impairs : 4 à 6 répétitions". Dans le code, le 1er bloc est un bloc volume (6 à 8) et le 2e un bloc force (4 à 6). Textes alignés sur le code | Corrigé le 17 déc. 2026 |
| 2 | Le moteur écrit une phrase "pourquoi" pour chaque poids (principe 4 de coaching-engine.md : "Every change says why"). Aucun écran ne l'affiche : seules les pastilles restent. Les messages "essaie 1 traction stricte", "Belt on" et le report de charge d'une alternative ne sont donc jamais lus. Décision : un tap sur la pastille ouvre la raison, sans ligne de plus à l'écran | Corrigé le 17 déc. 2026 |
| 3 | Réserve visée à la 1re séance : la fenêtre "First time on …" et la question qui suit visent 3 à 4 répétitions en réserve. "How your plan works" (Start weights) et le guide ("you pick, 2 or 3 reps left") disent 2 ou 3. Décision : 3 ou 4 partout, comme la question après la série 1 | Corrigé le 17 déc. 2026 |
| 4 | "−5 %" annoncé, mais l'arrondi au pas annulait la baisse sous environ 50 kg sur un pas de 5 kg. Désormais 1 pas de charge au moins, jamais sous la barre vide | Corrigé le 17 déc. 2026 |
| 5 | "How your plan works" (Load goes up) et coaching-engine.md : "2,5 kg haut du corps, 5 kg bas du corps, 2 kg haltères". Le code : machines et poulies du haut du corps 5 kg (10 lb), petits haltères 1 kg, presse 10 kg. Textes alignés sur le code | Corrigé le 17 déc. 2026 |
| 6 | Glossaire : bloc force "4 à 6", bloc volume "6 à 8", "après la 1re année". Le soulevé de terre du Lower body B fait 3 à 5 et 5 à 7, et le niveau vient de la réponse coaching ("New to training" = débutante). Textes alignés sur le code | Corrigé le 17 déc. 2026 |
| 7 | "How your plan works" : "the guide asks your best recent set on each main lift". Le guide demande 1 série par famille (3 au plus) : militaire, RDL et rowing ne sont jamais demandés. Textes alignés sur le code | Corrigé le 17 déc. 2026 |
| 8 | Texte des blocs : "The weight goes up once every set reaches X reps". Le code exige aussi RPE 8,5 ou moins (2 répétitions en réserve). Textes alignés sur le code | Corrigé le 17 déc. 2026 |
| 9 | Poids du corps et gainage montent sans plafond et sans lire l'effort. Aucune doc ne le décrit. Décision : plafond au haut de la fourchette, même cible à RPE 9,5 ou plus, ceinture pour toutes aux tractions et dips (MUS-16, MUS-17) | Corrigé le 17 déc. 2026 |
| 10 | Tractions et dips lestés : pas de règle des 2 ratés, donc jamais de "Step back". Décision : 1 disque de moins après 2 séances ratées (MUS-17) | Corrigé le 17 déc. 2026 |
| 11 | 2 chemins de remplacement. Vue liste : titre "Same pattern" alors que la liste peut montrer un schéma voisin, changement toujours permanent, poids recalculé sans report (départ léger ou poids à choisir), pas de filtre "Not in my gym" ni des mouvements déjà dans la séance. Vue focus : report de 75 à 100 % du poids. Décision : un seul chemin, celui de la vue focus (MUS-18) | Corrigé le 17 déc. 2026 |
| 12 | "How your plan works" (Lifting and running) : "Never the same muscle group two days in a row". Le code en fait une forte pénalité, pas une interdiction (5 ou 6 jours d'affilée). Décision : le code reste, le texte dit l'exception | Corrigé le 17 déc. 2026 |

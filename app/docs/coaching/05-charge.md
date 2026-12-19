# CHG · Charge, récupération et reprise

Le coach construit 3 semaines, puis place une semaine plus légère, la décharge, quand elle est utile : entre 4 et 8 semaines. Il avance cette décharge quand la fatigue s'accumule, adapte chaque séance au check-in du jour et fait repartir plus bas après une pause.
Toutes les valeurs de la décharge sont réunies dans `DELOAD` (`src/engine/plan.ts`). Les points de charge des courses (`src/engine/load.ts`) appartiennent au domaine COU.

## Règles

### CHG-01 · Blocs de 4 semaines
- **Quand** : toujours. Le plan avance par blocs.
- **Le coach fait** : 3 semaines qui construisent, puis la semaine 4 du bloc. Elle devient une décharge seulement si elle est utile (décision fondateur, 19 déc. 2026) :
  - Un signal dans les 2 semaines avant elle : 2 jours "Tired" ou "Sore" la semaine d'avant, un mouvement en baisse 2 séances de suite (max estimé −1 % à chaque fois et −3 % en tout, sur 28 jours), ou le même poids à RPE +1 sans répétition de plus (1 répétition de plus au même poids donne déjà 1 RPE de plus). La semaine reçoit `deloadNeed` avec la raison, affichée dans la note : "Deload week: 2 tired or sore check-ins last week."
  - Sans signal : la semaine 4 construit encore. La décharge tombe au plus tard après 8 semaines de construction (`DELOAD_MAX`), donc en semaine 8, 16, 24 sans signal.
  - Affûtage, course et récupération après course comptent comme la décharge : les 8 semaines repartent après eux.
  - Semaine de l'objectif (target) : toujours une décharge, pour tester en forme.
  - Dès 60 ans et pendant la grossesse : décharge à chaque semaine 4, comme avant.
  - Le choix se fait le lundi de la semaine 4 (écran Today), puis ne bouge plus une fois une séance enregistrée.
  - Membre inscrite avant la v1.8 beta 12 (9 déc. 2026) : elle finit son bloc de 5 semaines en cours (4 + 1), puis passe aux blocs de 4. La bascule se fait au début de son bloc suivant.
  - 1re séance repoussée à une semaine plus tard ("Start another day") : le bloc 1 démarre cette semaine-là. Les semaines vides avant comptent comme semaine 1, jamais comme décharge.
  - Une décharge avancée (CHG-06) ne décale pas le calendrier des blocs.
- **Source** : lettre Hybridman "lifting-and-running-same-week" ("every 4th week"). Décision fondateur, 12 déc. 2026 (départ repoussé). Décision fondateur, 19 déc. 2026 : "le déload programmé en fonction de si c'est nécessaire, toutes les 4 à 8 semaines".
- **Écran** : Plan (barre du bloc, puce "Deload week", icône de décharge dans la liste des semaines), onboarding (graphique de charge, "Planning your deloads").
- **Code** : `src/engine/plan.ts` (`BLOCK_LEN`, `blockPos`, `blockNum`, `blockLen`, `isDeload`, `block4From`, `deloadWeek`, `deloadNeedDue`, `deloadSignals`, `DELOAD_MAX`), `src/screens/Today.tsx` (enregistre `deloadNeed`), `src/store.tsx` (`migrateBlocks`).

### CHG-02 · La décharge planifiée laisse la place à l'affûtage
- **Quand** : une décharge du calendrier tombe près d'une course que le plan prépare.
- **Le coach fait** :
  - Semaine d'affûtage, semaine de course, semaine d'après (1, 0 et −1 semaine avant la course) : pas de décharge. Les règles de l'affûtage s'appliquent seules, les baisses ne s'additionnent pas.
  - Décharge 2 semaines avant la course : gardée. Elle garde le travail de vitesse et sert de 1re semaine d'un affûtage de 2 semaines.
  - Décharge du calendrier 1 ou 2 semaines après une décharge avancée : supprimée. Sauf la semaine juste après une décharge avancée partie avec 2 séances prévues ou moins à faire dans sa semaine : la décharge du calendrier reste (CHG-06).
- **Source** : Bosquet 2007, Wang 2023 (affûtages de 8 à 14 jours, volume −41 à −60 %).
- **Écran** : Plan, Today.
- **Code** : `src/engine/plan.ts` (`deloadWeek`, `deloadKind`), `src/engine/coach.ts` (`weeksToRace`). Détails de l'affûtage : domaine CMP.

### CHG-03 · Décharge : la musculation
- **Quand** : une semaine de décharge, planifiée ou avancée.
- **Le coach fait** : mêmes jours, mêmes séances, mêmes mouvements principaux. Le volume baisse.
  - Séries : la moitié, arrondie au-dessus, 2 au minimum. Principal 4 → 2, débutante 3 → 2, autres 3 → 2. Cette règle remplace les baisses de reprise et d'affûtage (pas de cumul).
  - Accessoires (élévations latérales, biceps, triceps) et mouvements ajoutés par la membre : retirés pour la semaine. Le gainage reste.
  - **Décharge planifiée** (celle du calendrier) :
    - Charge : la même que la dernière semaine normale. Une charge choisie dans "Edit" reste aussi.
    - Répétitions : les répétitions de travail de la dernière semaine normale (la plus petite série à cette charge, le haut de la fourchette au plus). Consigne : "Stop every set with 3 or more reps left."
    - Poids du corps : mêmes répétitions que la plus petite série. Négatives lentes : 3 par série. Exercices en temps : mêmes secondes.
    - Tractions et dips lestés : même lest, mêmes répétitions.
    - Pendant une reprise (CHG-11) : le pourcentage de reprise seul.
  - **Décharge avancée** (CHG-06), inchangée :
    - Charge : 80 % de la dernière charge d'une semaine normale, jamais sous le départ léger (la barre vide sur un mouvement à la barre). Une charge déjà à ce plancher reste.
    - Répétitions : le bas de la fourchette. Consigne : "Stop every set with 4 or more reps left."
    - Poids du corps : environ 60 % de la plus petite série, au moins 1, et 2 de moins que cette série dès 3 répétitions. Négatives lentes : 3 par série. Exercices en temps : mêmes secondes.
    - Tractions et dips lestés : 80 % de la charge totale (corps + lest), moins le poids du corps.
    - Pendant une reprise (CHG-11) : la plus basse des 2 charges, jamais les 2 baisses à la suite.
  - Bonus des métriques suivies : en pause.
  - Pourquoi (décision fondateur, 18 déc. 2026) : la lettre lifting-and-running-same-week dit "cut your volume in half. Keep the same weights." La décharge planifiée la suit. La décharge avancée garde ses 80 % : la fatigue l'a déclenchée.
- **Exemple** : Full body A en semaine 3 : squat 100 kg, 4 séries de 8, couché 3, rowing 3, planche 3. En semaine 4 : 2 séries partout, squat 100 kg × 8 en s'arrêtant à 3 répétitions de l'échec, séance annoncée 45 min au lieu de 60. En décharge avancée : squat 80 kg × 6.
- **Source** : lettre Hybridman "lifting-and-running-same-week" (décharge planifiée). Bell 2022 et 2023, Travis 2020, Rogerson 2024, Pritchard 2016, Moran-Navarro 2017 (cités dans coaching-engine.md). Choix fondateur, 5 déc. 2026 : les débutantes ont la décharge complète dès le bloc 1.
- **Écran** : séance (puce "Deload"), Today et Plan (note "Deload week: half the sets, same weights, 3 reps left in the tank. Your 3 build weeks turn into progress."), Progress (carte Recovery "Half the sets, same weights"), glossaire, "How your plan works", fin de séance ("Deload: half the sets, same weights."), "Edit session" ("Light week: you do half of these sets, same weights."). Décharge avancée : "loads at 80%" partout.
- **Code** : `src/engine/plan.ts` (`DELOAD`, `setsFor`, `baseExercises`, `deloadNote`, `program`), `src/engine/progress.ts` (`deloadLoad`, `bwDeloadReps`, `workReps`, `deloadEffort`, `core`, `addedNext`), champ `deloadEarly` des mouvements.

### CHG-04 · Après la décharge
- **Quand** : la 1re semaine qui suit une décharge.
- **Le coach fait** :
  - La progression ignore les séries faites en décharge. "La dernière fois" est la dernière séance d'une semaine normale.
  - Exemple : 100 kg × 8 en semaine 3, 100 kg × 8 en décharge planifiée (80 kg × 6 en décharge avancée), retour à 100 kg (ou 105 kg si mérité) en semaine 5.
  - Mouvement fait seulement en décharge : après une décharge planifiée, le même poids ; après une décharge avancée, poids de décharge ÷ 0,8, arrondi en dessous au pas du matériel.
  - Le fractionné de décharge ne règle jamais le fractionné suivant.
  - Les courbes de progression laissent de côté les semaines de décharge.
- **Source** : Non précisée dans le code.
- **Écran** : séance (puce "Start", "Back from the deload"), Progress (courbes, "Deload week, left out").
- **Code** : `src/engine/progress.ts` (`core`), `src/engine/plan.ts` (`intervalsPlan`, `intervalTune`), `src/engine/perf.ts` (`maxTrend`, `topTrend`).

### CHG-05 · Décharge : la course
- **Quand** : une semaine de décharge planifiée.
- **Le coach fait** : même nombre de courses, même allure facile (zone 2).
  - Footing et sortie longue : minutes d'une semaine normale × 0,65 (−35 %). × 0,75 (−25 %) si la semaine normale court moins de 150 min. Arrondi en dessous à 5 min, pour que la baisse ne soit jamais plus petite qu'annoncée.
  - Planchers : 20 min pour un footing, 30 min pour une sortie longue. Jamais plus long que la course de la semaine normale.
  - Fractionné : "Short reps", des 400 m à l'allure 5 km, 2 min de récupération. Nombre : la moitié de la distance de fractionné de référence ÷ 400 m, entre 4 et 8. Débutante : 4. La référence est une table fixe (4 × 1000 m, +1 répétition par bloc, 2 au plus), pas la séance de qualité de la semaine : la décharge reste courte quelle que soit la rotation. Jamais plus longue que la séance de qualité de la semaine d'avant (19 déc. 2026) : le nombre de répétitions baisse, 4 au moins.
  - Course-marche : même palier, 25 % de répétitions en moins, 2 au minimum.
  - Plafond de minutes de course de la semaine et plafond de charge : coupés (domaine COU).
- **Exemple** : plan équilibré 4 jours, 5 km en 25 min. Semaine 3 : footing 35 min. Semaine 4 : footing 25 min, 5 × 400 m. Bloc 2 : footing 40 → 30 min, 6 × 400 m.
- **Source** : Bosquet 2007, Wang 2023, McConell 1993 (garder un peu de vitesse). Choix fondateur, 5 déc. 2026 (−25 % sous 150 min par semaine).
- **Écran** : Today et Plan (note "Deload week: runs X% shorter, same easy pace."), séance de course.
- **Code** : `src/engine/plan.ts` (`DELOAD`, `deloadRunFactor`, `buildRunMin`, `buildIntervals`, `easyPlan`, `intervalsPlan`, `walkPlan`).

### CHG-06 · Décharge avancée par la fatigue
- **Quand** : 3 signaux de fatigue ou plus sur les 10 derniers jours (aujourd'hui compris), venus d'au moins 2 jours différents. Chaque séance enregistrée peut apporter 1 signal par type :
  - une séance de musculation avec un RPE moyen de 9,5 ou plus ;
  - un footing ou une sortie longue notés 7/10 ou plus ;
  - un fractionné noté 9,5/10 ou plus ;
  - un check-in "Tired" ou "Sore or in pain", 1 par jour au plus.
  - Pourquoi (décision fondateur, 18 déc. 2026) : une seule mauvaise journée ne déclenche plus de décharge. 3 check-ins fatigués le même jour comptent pour 1 signal, et 3 signaux du même jour ne suffisent pas.
- **Le coach fait** : la semaine en cours devient une décharge, dans sa forme course plus stricte (CHG-07).
  - Il note le nombre de séances prévues encore à faire dans la semaine. 2 ou moins : la décharge du calendrier de la semaine suivante reste. Le bloc garde une vraie semaine de décharge.
  - Pourquoi (décision fondateur, 18 déc. 2026) : le contrôle tourne en milieu de semaine. Une décharge avancée partie un samedi ne laisse qu'1 ou 2 séances légères : elle ne doit pas manger la décharge planifiée.
  - Pas en semaine 1.
  - Pas si la semaine en cours, la précédente ou celle d'avant est déjà une décharge.
  - Pas pendant une reprise (CHG-11).
  - Pas en semaine d'affûtage, de course ou d'après course.
  - Les séances manquées ne comptent pas comme signal.
  - Le contrôle tourne à l'ouverture de Today et à chaque nouvelle séance enregistrée.
- **Annulation** : supprimer une séance qui avait fait basculer la décharge l'annule, si le reste des séances ne remplit plus la condition ce jour-là (3 signaux, 2 jours) et qu'aucune séance n'a été faite ensuite dans la semaine.
- **Source** : Bell 2023 (décharger quand on est fatigué, quelle que soit la semaine). Progress cite Foster 2001 et Saw 2016.
- **Écran** : Today et Plan (ligne "Deload brought forward: … in the last 10 days. A lighter week now protects the next 4."), Progress (carte Recovery).
- **Code** : `src/engine/coach.ts` (`fatigue`, `fatigueDue`, `FATIGUE_WINDOW`, `FATIGUE_THRESHOLD`, `FATIGUE_DAYS`), `src/engine/plan.ts` (`fatigueDeload`, `deloadWeek`, `LATE_DELOAD_LEFT`), `src/screens/Today.tsx` (contrôle de fatigue), `src/engine/draft.ts` (`undoEarlyDeload`), champ `left` de `Profile.deloads`.

### CHG-07 · Ce que change la décharge avancée
- **Quand** : une semaine passée en décharge par CHG-06.
- **Le coach fait** :
  - Musculation : comme une décharge planifiée (CHG-03).
  - Footing et sortie longue : × 0,6 (−40 %), mêmes planchers de 20 et 30 min.
  - Fractionné : remplacé par un footing (× 0,6) qui finit par 4 accélérations de 20 s, 60 s de marche entre chaque.
  - Semaine suivante : footings et sorties longues 10 % plus courts, une seule fois. Pas en semaine d'affûtage, de course ou d'après course.
  - La décharge du calendrier qui tombe 1 ou 2 semaines plus tard est supprimée. Sauf la semaine suivante si la décharge avancée est partie avec 2 séances prévues ou moins à faire (CHG-06).
- **Source** : Pfitzinger, Nuuttila 2022 (séance facile seulement quand la fatigue décide). Pfitzinger pour la semaine d'après (10 à 15 % sous le plan).
- **Écran** : Today, Plan, séance (note "Deload brought forward: …. Half the sets, loads at 80%, runs 40% shorter, no intervals.", puis "First week after your early deload: runs 10% shorter.").
- **Code** : `src/engine/plan.ts` (`earlyDeload`, `DELOAD.runEarly`, `DELOAD.after`, `rawRunPlan`, `easyPlan`, `deloadNote`, `weekFocus`).

### CHG-08 · Carte Recovery
- **Quand** : toujours, dans Progress.
- **Le coach fait** : une courbe des signaux de fatigue sur 28 jours, les minutes faites chaque jour, et un point orange pour chaque check-in fatigué ou douloureux.
  - Moins de 4 séances enregistrées : "Learning your normal".
  - Semaine de décharge : "Easy week on".
  - 2 signaux : "Fatigue building", avec la liste des signaux et "1 more signal and your easy week starts early". Signaux venus d'un seul jour : "1 more signal on another day and your easy week starts early" (18 déc. 2026).
  - Sinon : "No fatigue".
- **Source** : Foster 2001, Saw 2016 (cités sur l'écran).
- **Écran** : Progress.
- **Code** : `src/engine/goals.ts` (`recoveryView`), `src/screens/Progress.tsx`.

### CHG-09 · Check-in avant chaque séance
- **Quand** : la membre lance une nouvelle séance. Pas sur une séance reprise ou rouverte.
- **Le coach fait** : une fenêtre "How do you feel today?" avec 4 réponses, 1 tap. La 4e, **Sick**, est décrite en SEC-16 (18 déc. 2026).
  - **Ready** : la séance reste comme prévue.
  - **Tired**, musculation : 1 série de moins par mouvement (2 au minimum), pas de hausse de charge, mêmes répétitions au poids du corps, durée annoncée × 0,8.
  - **Sore or in pain**, musculation : séries et charges gardées, pas de hausse de charge, mêmes répétitions au poids du corps. Consigne : changer un mouvement qui fait mal avec ⇄, sauter un mouvement en cas de douleur vive ou articulaire.
  - **Tired** ou **Sore**, fractionné ou course + ateliers : remplacés par le footing de la semaine, en zone 2.
  - **Tired** ou **Sore**, footing ou sortie longue : × 0,75 (−25 %), même zone 2.
  - Course-marche : inchangée, "easy by design".
  - La réponse est gardée avec la séance. "Tired" et "Sore" comptent comme signal de fatigue (CHG-06), 1 par jour au plus.
  - Une fatigue qui dure passe par CHG-16 ("Still tired").
- **Source** : Non précisée dans le code.
- **Écran** : Today et Plan, au lancement d'une séance. La note s'affiche dans la séance de course. En musculation, la 1re série de chaque mouvement dit "Lighter day: no load increase today.", et la pastille Hold ouvre la raison au tap (17 déc. 2026).
- **Code** : `src/engine/adapt.ts` (`READINESS`, `adapt`), `src/App.tsx` (fenêtre de check-in), `src/engine/progress.ts` (tag `hold`).

### CHG-10 · Budget de récupération
- **Quand** : la membre construit son propre programme ("Build your own") ou change le type d'une séance.
- **Le coach fait** : chaque séance a un coût. La semaine ne dépasse jamais la semaine la plus lourde que le coach construit lui-même sur ce nombre de jours.
  - Coûts : jambes lourdes, full body et fractionné 3 ; haut du corps et sortie longue 2 ; footing 1.
  - Budget : la plus haute valeur entre la semaine musculation seule et la semaine de sa priorité.
  - 1 jour : 3 · 2 jours : 6 · 3 jours : 8 (équilibré confirmé : 9) · 4 jours : 10 (course d'abord confirmée : 11) · 5 jours : 13 · 6 jours : 16. Débutante : 8 à 3 jours, 10 à 4 jours.
  - Un type qui ferait dépasser est grisé : "Over your recovery budget for N days". Une liste enregistrée trop lourde perd d'abord ses séances les moins importantes.
- **Source** : décision fondateur, 16 déc. 2026.
- **Écran** : Plan, "Build your own".
- **Code** : `src/engine/plan.ts` (`SESSION_COST`, `weekCost`, `recoveryBudget`, `customSessions`), `src/screens/Programs.tsx`.

### CHG-11 · Reprise après une pause
- **Quand** : 7 jours pleins ou plus sans aucune séance enregistrée (8 jours ou plus entre 2 séances). Une membre qui s'entraîne 1 fois par semaine le même jour n'est jamais en reprise.
- **Le coach fait** : les charges et les minutes de course repartent plus bas, puis remontent semaine après semaine.
  - 7 à 10 jours pleins (8 à 11 jours entre 2 séances) : musculation 90 % · course 80 % · fractionné gardé. La 1re séance de qualité qui suit est un fractionné au seuil, 1 répétition de moins (pas en semaine d'affûtage). Puis le plan normal.
  - Pourquoi (décision fondateur, 18 déc. 2026) : une semaine sans séance, souvent une maladie, demande une rampe courte. Le seuil avec 1 répétition de moins relance la vitesse sans gros effort.
  - 12 à 20 jours : musculation 80 %, 90 % · course 70 %, 85 % · fractionné → footing en semaine 1.
  - 21 à 41 jours : musculation 70 %, 80 %, 90 % · course 50 %, 70 %, 85 % · fractionné → footing en semaine 1.
  - 42 jours et plus : musculation 60 %, 70 %, 80 %, 90 % · course 40 %, 55 %, 70 %, 85 % · fractionné → footing en semaines 1 et 2.
  - Semaine 1 : 1 série de moins par mouvement, 2 au minimum.
  - Puis le plan normal revient.
- **Source** : Mujika et Padilla, 2000 (tendons et os s'adaptent plus lentement que le cœur et les poumons).
- **Écran** : Today et Plan (ligne "Comeback week 1 of 3: 25 days off…", ou "Comeback week: 9 days off, so loads and run time restart a little lower. Your full plan returns next week."), séance (puce "Comeback", notes, "First quality run after your break: a threshold run, 1 fewer rep."), "How your plan works" ("After 7 days off or more, loads restart at 60 to 90%…").
- **Code** : `src/engine/coach.ts` (`RAMPS`, `RETURN_MIN_GAP`, `QUALITY_BACK`, `comeback`, `firstQualityBack`), `src/engine/plan.ts` (`intervalsPlan`).

### CHG-12 · Reprise : le calcul
- **Quand** : une semaine de reprise (CHG-11).
- **Le coach fait** :
  - Charge : le pourcentage de la semaine × le poids le plus lourd de la dernière séance avant la pause.
  - Si la membre remonte plus vite, la progression normale prend le relais, sans dépasser le poids d'avant la pause.
  - Poids du corps : le pourcentage s'applique aux répétitions de la plus petite série.
  - Course : le pourcentage s'applique aux minutes du jour. Une baisse pour douleur s'ajoute ensuite (SEC-05).
  - Les semaines comptent à partir de la semaine de la 1re séance de retour. Tant qu'aucune séance n'est faite, la semaine en cours reste la semaine 1.
  - Mis en pause pendant la reprise : plafond de course et plafond de charge (COU), bonus des métriques suivies, décharge avancée, offre d'une course en plus.
- **Exemple** : squat 100 kg, puis 25 jours sans séance. Semaine 1 : 70 kg, 3 séries au lieu de 4, footing à 50 %. Semaine 2 : 80 kg. Semaine 3 : 90 kg. Semaine 4 : plan normal.
- **Source** : Non précisée dans le code.
- **Écran** : séance ("Comeback: 70 kg, 70% of the 100 kg you lifted before your 25-day break.").
- **Code** : `src/engine/progress.ts` (`core`, branche `ret`), `src/engine/plan.ts` (`baseExercises`, `easyPlan`, `rawRunPlan`, `focusActive`, `extraRunOffer`), `src/screens/Today.tsx`.

### CHG-13 · Période "No training"
- **Quand** : la membre déclare des dates sans entraînement ("This week is different?" puis "No training"), pour cette semaine ou des dates choisies, 28 jours au plus.
- **Le coach fait** :
  - Les séances de ces jours vont sur les jours d'entraînement libres après la période, dans la même semaine, la plus importante d'abord, jamais 2 le même jour.
  - Sans jour libre, elles sont en pause. Une séance en pause n'est jamais manquée : pas de puce "Missed", pas de réorganisation sur un jour off.
  - Les messages du coach se taisent ces jours-là (sauf jour et veille de course).
  - 1re séance après la période, tant qu'aucune séance n'est enregistrée : charges à 90 % et 1 série de moins (2 au minimum), ou course 20 % plus courte, ou fractionné avec 25 % de répétitions en moins.
  - Cette 1re séance plus légère ne s'applique pas en décharge, en semaine de course ou pendant une reprise : ces règles allègent déjà.
  - Le plan revient seul à la normale après le dernier jour.
- **Source** : décision fondateur R4 (v1.8 beta 6, 5 déc. 2026).
- **Écran** : Plan (bouton en bas de la semaine), Today et Plan (ligne "No training … Nothing counts as missed.", note "Paused: …").
- **Code** : `src/engine/away.ts` (`AWAY_MAX_DAYS`, `AWAY_BACK`, `backFrom`, `validAway`, `withAway`, `endAway`), `src/engine/plan.ts` (`weekPlan`, `pausedWhy`, `reconcile`), `src/engine/nudge.ts`.

### CHG-14 · Autres semaines différentes
- **Quand** : "Bodyweight only", "Another gym" ou "Less time", pour cette semaine ou des dates choisies, 28 jours au plus.
- **Le coach fait** :
  - Bodyweight only : versions au poids du corps (pompes, squats, soulevé de terre sur 1 jambe, pompes piquées, rowing à la porte, planche…). Un mouvement sans version part, un principal jamais.
  - Another gym : les mouvements suivent le matériel choisi (salle complète, salle maison, haltères, poids du corps).
  - Less time : le mouvement principal et les 2 suivants restent. Accessoires et finisseurs partent.
  - Courses : comme prévu dans les 3 cas.
  - "Not in my gym" pendant la période vaut pour la période seulement.
  - Décharges, affûtage et toutes les autres règles s'appliquent par-dessus. Retour à la normale seul après le dernier jour.
- **Source** : décision fondateur R4 (v1.8 beta 6, 5 déc. 2026).
- **Écran** : Plan (bouton "This week is different?"), séance (note "Bodyweight only until …").
- **Code** : `src/engine/away.ts` (`awaySetup`, `awayProfile`, `awayWeekLine`), `src/engine/plan.ts` (`weekPlan`).

### CHG-15 · Changement d'objectif : montée progressive
- **Quand** : la membre change sa priorité, son mode, ses jours, sa compétition ou sa cible dans Profile.
- **Le coach fait** :
  - Départ aujourd'hui si rien n'a été fait cette semaine et qu'il reste un jour d'entraînement. Sinon lundi prochain : la semaine en cours garde son plan.
  - Minutes de course et séries de musculation de la semaine : +20 % par semaine au plus.
  - Un saut plus grand monte sur 1 à 3 semaines, depuis la dernière semaine entraînée, en partant d'au moins la moitié du nouveau plan.
  - Les semaines de décharge, d'affûtage, de course et d'après course gardent le plafond de leur étape et ne comptent pas comme étape.
  - Course trop longue : footings et sorties longues raccourcis (× 0,5 au minimum). Les 20 min d'échauffement et de retour au calme du fractionné restent entières.
  - Séries en trop : retirées d'abord aux accessoires, en fin de séance, jamais sous 2 par mouvement.
  - Une baisse s'applique tout de suite. Un nouveau changement pendant une montée repart de là où elle en est.
- **Exemple** : de 30 à 157 min de course par semaine : environ 95, 115, 135 min, puis le plan complet.
- **Source** : valeurs par défaut, à valider avec Diogo (commentaire du code).
- **Écran** : Profile (résumé avant confirmation), Today et Plan (ligne "Your new plan ramps in: week 1 of 3."), séance (note "New plan, ramp week 1 of 3").
- **Code** : `src/engine/retarget.ts` (`RAMP_RATE`, `RAMP_FLOOR`, `RAMP_MAX_WEEKS`, `rampOf`, `retarget`), `src/engine/plan.ts` (`rampCap`, `rampOdd`, `runRamp`, `setCuts`, `rampNow`).


### CHG-16 · "Still tired" : une fatigue qui dure
- **Quand** : 4 check-ins "Tired" ou "Sore or in pain" ou plus, sur des jours différents, dans les 14 derniers jours. Ou 2 ou plus dans la semaine qui suit une semaine de décharge (planifiée ou avancée).
  - Seuls les check-ins faits après le dernier déclenchement comptent : la même série ne relance jamais la règle.
  - Le contrôle tourne à l'ouverture de Today et à chaque nouvelle séance enregistrée.
- **Le coach fait** : 7 jours faciles à partir du jour du déclenchement.
  - Musculation : aucune hausse de charge ni de répétitions. Consigne de 1re série : "Easy days: no load increase."
  - Fractionné et course + ateliers : remplacés par un footing, même pendant les 2 semaines qui suivent une décharge (où la décharge avancée ne peut pas tomber).
  - Une carte sur Today, "Still tired", que la membre peut fermer. Elle reprend les mots de la lettre training-twice-a-day sur le sommeil et le médecin.
  - Pourquoi (décision fondateur, 18 déc. 2026) : un check-in "Tired" n'allège que sa séance. Une fatigue qui revient demande plusieurs jours faciles et un rappel sur le sommeil, avec un renvoi vers un médecin.
- **Source** : lettre Hybridman "training-twice-a-day" (Walsh 2021 : moins de 7 h par nuit, c'est un sommeil court).
- **Écran** : Today (carte "Still tired", "Easy days until …", feuille avec "A 2021 expert consensus calls under 7 hours a night short sleep. Sleep at least 7 hours. Still tired after 8 hours? Snore loudly, or lie awake for weeks? Talk to a doctor."), séance (notes "No load increases: you have felt tired for a while. Easy days until …, then your plan picks up.", "Intervals become an easy run: …"), "How your plan works".
- **Code** : `src/engine/plan.ts` (`stillTiredDue`, `baseExercises`, `rawRunPlan`, `easyWhy`), `src/engine/coach.ts` (`STILL_TIRED`, `easyOnly`), `src/engine/progress.ts` (tag `hold`, `EASY_WAIT`), `src/screens/Today.tsx`, `Profile.stillTired`.

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Blocs de 4 semaines, rythme normal | La garde des 2 semaines n'autorise une décharge avancée qu'en semaine 3 du bloc. Elle n'avance donc la décharge que d'1 semaine. Exceptions : semaines 2 et 3 du 1er bloc, semaine 2 du bloc qui suit une décharge avancée. | CHG-06 |
| Une seule séance coche 2 signaux | Un footing noté 7/10 avec un check-in "Tired" compte pour 2 signaux sur 3. Le 3e doit venir d'un autre jour. | CHG-06 |
| Décharge avancée un samedi de semaine 3 | 1 séance prévue encore à faire : la semaine 4 reste une décharge complète du calendrier. | CHG-06 |
| Membre qui n'ouvre pas Today | La décharge avancée n'est décidée qu'à l'ouverture de Today ou à une nouvelle séance enregistrée. | CHG-06 |
| Décharge avancée en milieu de semaine | Toute la semaine devient décharge. Les séances déjà faites restent comme enregistrées. | CHG-06 |
| Check-in "Tired" en semaine de décharge | Les séries sont déjà à 2 : elles restent à 2. | CHG-09 |
| "Sore or in pain" au check-in | Aucune zone n'est enregistrée : pas d'échange de mouvement ni de compteur kiné. Seule la fin de séance ("Any pain?") le fait. | CHG-09, SEC-01 |
| Reprise pendant une décharge | Musculation : décharge planifiée, le pourcentage de reprise ; décharge avancée, la plus basse entre le pourcentage de reprise et 80 %. Course : la plus courte entre la minute de décharge et la minute de reprise. | CHG-03, CHG-12 |
| "No training" de 7 jours pleins ou plus sans séance | La reprise (CHG-11) remplace la seule séance plus légère. | CHG-13 |
| Course-marche | Ni la reprise ni la décharge avancée ne changent les paliers. La décharge retire 25 % des répétitions. | CHG-05 |
| Plan musculation seule | Les notes de décharge ne parlent jamais de course. | CHG-03 |
| Récap de la semaine (lundi à mercredi) | Il résume la semaine passée. Il ne change aucune charge. | |
| Points de charge des courses | Domaine COU (`src/engine/load.ts`). Coupés en décharge, en semaines de course et pendant une reprise. | COU |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | La carte Recovery de Progress dit "Half the sets, same weights" en semaine de décharge. Le code baisse les charges à 80 %. | Corrigé le 17 déc. 2026 |
| 2 | Le glossaire ("Comeback") et "How your plan works" (Plan) disent que tout remonte "about 10% a week". C'est vrai pour les charges (+10 points). La course remonte de 15 à 20 points par semaine (40, 55, 70, 85 %). Textes alignés : charges +10 % par semaine, course +15 à 20 % | Corrigé le 17 déc. 2026 |
| 3 | La note du check-in pour la musculation ("Lighter day: 1 fewer set…") est calculée, mais l'écran de séance de musculation ne l'affiche pas. Seule la séance de course montre la note. Décision : la 1re série de chaque mouvement le dit, la pastille Hold ouvre la raison (CHG-09) | Corrigé le 17 déc. 2026 |
| 4 | Check-in "Tired" ou "Sore" : pas de hausse de charge sur les mouvements chargés, mais les répétitions des mouvements au poids du corps montent quand même. Décision : mêmes répétitions au poids du corps (CHG-09) | Corrigé le 17 déc. 2026 |
| 5 | coaching-engine.md (section 2) ne décrit le check-in que pour la musculation. Le code change aussi la course : fractionné remplacé par un footing, footing et sortie longue −25 %, pour "Tired" comme pour "Sore". Doc alignée | Corrigé le 17 déc. 2026 |
| 6 | La décharge de fractionné vise "la moitié de la distance de la dernière semaine normale". Le code prend une table fixe (4 × 1000 m, +1 répétition par bloc, 2 au plus), pas la séance de qualité réellement faite depuis la v1.8 beta 17. Décision : la table fixe reste, la décharge doit rester courte quelle que soit la rotation. Doc alignée (CHG-05) | Corrigé le 17 déc. 2026 |
| 7 | coaching-engine.md présente la décharge avancée "whatever the week". Avec la garde des 2 semaines, elle ne tombe en pratique qu'en semaine 3 du bloc (voir Cas particuliers). Décision : la garde des 2 semaines reste, la doc dit où tombe la décharge avancée | Corrigé le 17 déc. 2026 |
| 8 | "How your plan works" (Plan) liste 3 signaux de fatigue et oublie le fractionné à effort maximal. Progress liste bien les 4. Texte aligné : 4 signaux | Corrigé le 17 déc. 2026 |
| 9 | Progress parle de "Tired or sore morning". Le check-in a lieu avant chaque séance, à toute heure. | Corrigé le 17 déc. 2026 |
| 10 | Carte Recovery : "Your normal shows after 2 weeks of sessions". Le code sort de cet état dès 4 séances enregistrées. | Corrigé le 17 déc. 2026 |

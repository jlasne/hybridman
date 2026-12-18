# CMP · Course visée et compétition

Quand un membre hybride a une course datée, le coach organise les semaines vers ce jour : la sortie d'endurance grandit, puis 2 semaines plus légères avant la course.
Sans compétition, une cible datée (Lift heavier, Run faster, Run longer) peut donner un peu plus de travail jusqu'à sa date.
Les règles de course au quotidien (types, allures, plafonds) sont dans [03-course.md](03-course.md).

## Règles

### CMP-01 · Types et familles de compétition
- **Quand** : le membre choisit une compétition (onboarding, Profile ou Programs).
- **Le coach fait** : chaque type a une famille et dit si le plan s'entraîne pour lui.
  - Course à pied : 5K, 10K, semi-marathon, marathon. Le plan s'entraîne pour elle.
  - Course hybride : HYROX, ATHX, DEKA FIT, DEKA MILE, DEKA STRONG. Le plan s'entraîne pour elle.
  - Force : compétition de powerlifting, de streetlifting. Compte à rebours seulement.
  - Physique : compétition de physique. Compte à rebours seulement.
  - Le plan ne s'entraîne pour une course qu'en mode hybride. Un membre en musculation seule garde la date pour le compte à rebours.
- **Onboarding** : "Any competition coming up?" propose 4 tuiles : Physique show, Running race, Hybrid race, No competition for now. En musculation seule : Physique show et No competition for now.
- **Profile** : la fiche Competition liste les 12 types. En musculation seule, seuls les 3 types à compte à rebours (et le type déjà choisi).
- **Source** : décision fondateur, 16 déc. 2026 (4 familles du positionnement Hybridman). Pics de forme pour la force et le physique : en attente des règles de Diogo.
- **Écran** : onboarding, Profile, Programs.
- **Code** : `src/engine/coach.ts` (`RACE_KINDS`, `RACE_FAMILY`, `RACE_TRAINS`, `weeksToRace`), `src/screens/Onboarding.tsx` (`RACE_FAMS`, `RaceStep`), `src/ui/GoalSheet.tsx`.

### CMP-02 · Autre distance et trail
- **Quand** : onboarding, course à pied, chip "Other", ou bouton Road / Trail.
- **Le coach fait** :
  - "Other" : une distance de 3 à 100 km (15 km par défaut). Elle s'entraîne comme la distance standard la plus proche en rapport.
  - Seuils : jusqu'à 7 km comme un 5K (limite à 7,07 km), de 8 à 14 km comme un 10K, de 15 à 29 km comme un semi, 30 km et plus comme un marathon.
  - Trail : change seulement le nom ("Trail 15K", "Trail half marathon"). Le plan s'entraîne selon la distance.
  - Profile ne propose ni "Other" ni Trail. Changer de type dans Profile efface la distance et le trail.
- **Source** : Non précisée dans le code.
- **Écran** : onboarding, Profile, Today, notifications (nom de la course).
- **Code** : `src/engine/coach.ts` (`runKindOf`, `raceLabelOf`), `src/screens/Onboarding.tsx` (`RaceDateStep`), `src/engine/nudge.ts` (`raceSlots`).

### CMP-03 · Date de course et compte à rebours
- **Quand** : la compétition a une date, ou "No date yet".
- **Le coach fait** :
  - Onboarding : date de demain à 365 jours. Texte : "N days away. From <date>, 2 lighter weeks." Si la course est dans les 2 premières semaines : "Your plan starts with the 2 lighter weeks." Type à compte à rebours : "Your training stays the same."
  - Profile et Progress : date de demain à 365 jours, comme à l'onboarding. Une course déjà datée garde sa date tant qu'elle ne change pas. Texte : "From <date>, the 2 weeks before it get lighter." Hors limites : "Pick a date between tomorrow and <date>."
  - Today : "<course> in N days", ou "<course> today".
  - "No date yet" : rien ne change dans l'entraînement. Today et le tableau de bord affichent "Add your <course> date".
  - Phases de la semaine : Build, Race block, Taper, Race week, Week after.
  - Today retire le compte à rebours après le jour J. Le tableau de bord le garde jusqu'à la fin de la semaine après.
- **Source** : limites de date : décision fondateur, 17 déc. 2026.
- **Écran** : onboarding, Profile, Today, Progress (tableau de bord), Plan.
- **Code** : `src/engine/target.ts` (`anchorOf`, `countdown`, `pendingRace`), `src/engine/plan.ts` (`racePhase`, `PHASE_LABEL`), `src/screens/Today.tsx`, `src/ui/GoalSheet.tsx`, `src/screens/ProgressParts.tsx` (`RaceDateSheet`).

### CMP-04 · Objectif "Hybrid racing"
- **Quand** : à l'onboarding, le membre choisit la carte "Hybrid racing" (accroche "HYROX, ATHX, DEKA").
- **Le coach fait** : le plan s'entraîne comme "Balanced".
  - Texte de la carte : "Balanced training, then a race block and 2 lighter weeks before race day."
  - Le membre choisit ensuite librement sa famille de compétition, course à pied comprise.
  - Sans compétition choisie, il reste un plan équilibré sans course.
  - Dans Programs, "HYROX prep" correspond à un plan équilibré avec une course hybride, datée ou non.
- **Source** : décision fondateur, 16 déc. 2026.
- **Écran** : onboarding, Programs.
- **Code** : `src/screens/Onboarding.tsx` (`PRIORITY`, `GOAL_CARDS`), `src/engine/programs.ts` (`PRESETS`, `currentProgram`).

### CMP-05 · Force d'abord avec une course : "How much does this race matter?"
- **Quand** : onboarding, priorité "Strength first", compétition que le plan entraîne, avec une date.
- **Le coach fait** : une question de plus, sur son propre écran, après la date.
  - "I want to finish it" ("Strength stays first") : force d'abord reste. La sortie d'endurance grandit pour la course (CMP-06), les jambes s'allègent 4 à 2 semaines avant (CMP-08), puis les 2 semaines légères.
  - "It's my main goal" ("Running leads until race day") : le plan devient équilibré. Bloc de course 8 semaines avant, musculation en maintien (CMP-07).
  - La même question revient quand elle ajoute ou change une course datée dans Profile (fiche Competition) ou Progress (date d'une course sans date). Mêmes réponses, même enregistrement.
  - Il faut répondre avant de valider. "It's my main goal" passe par le changement d'objectif : aperçu des changements, puis montée progressive (SEM-16).
- **Source** : décision fondateur, 16 déc. 2026. Question dans Profile et Progress : décision fondateur, 17 déc. 2026.
- **Écran** : onboarding, Profile, Progress.
- **Code** : `src/screens/Onboarding.tsx` (`leadAsk`, écran `racelead`), `src/engine/target.ts` (`asksLead`, `leadPatch`), `src/ui/RaceLead.tsx`, `src/ui/GoalSheet.tsx`, `src/screens/ProgressParts.tsx` (`RaceDateSheet`), `src/engine/plan.ts` (`legPrep`, `baseMins`).

### CMP-06 · La sortie d'endurance grandit pour la course
- **Quand** : course datée que le plan entraîne, de 10 à 2 semaines avant la course.
- **Le coach fait** : la sortie d'endurance reçoit un bonus, qui monte au fil des semaines.
  - Sortie d'endurance : la sortie longue, ou le footing dans un plan sans sortie longue (équilibré 3 ou 4 jours, force d'abord).
  - Bonus progressif : 1/6 du bonus 10 semaines avant, le bonus complet à partir de 5 semaines avant. Arrondi à 5 min.
  - Bonus et plafond par type : 5K 0 min, 60 min. 10K +5, 75. Semi +15, 105. Marathon +30, 150.
  - HYROX et ATHX +5, 75. DEKA FIT et DEKA MILE 0, 60. DEKA STRONG : ni bonus ni plafond.
  - Le plafond limite seulement le bonus. Il ne coupe jamais la course sous la durée de son plan normal.
  - Force d'abord : le footing quitte sa limite de 35 min pendant ces semaines.
- **Exemple** : équilibré 5 jours, semi dans 16 semaines : sortie longue 65 min 10 semaines avant, 85 min 2 semaines avant.
- **Exemple** : même plan avec un 5K : pas de bonus, la sortie longue garde son plan. Bloc 4, 2 semaines avant : 70 min.
- **Glossaire** : "Race block" dit que la course la plus longue de la semaine grandit dès 10 semaines avant.
- **Source** : décision fondateur, 16 déc. 2026 (vérification, "on rajoute un peu de running" pour force d'abord). Plafonds : choix pour des hybrides, pas des spécialistes du marathon. Plafond limité au bonus et départ à 10 semaines confirmés : décision fondateur, 17 déc. 2026.
- **Écran** : Plan, Today (ligne du programme), séance.
- **Code** : `src/engine/plan.ts` (`baseMins`, `enduranceRun`), `src/engine/coach.ts` (`RACE_LONG_BONUS`, `RACE_LONG_CAP`).

### CMP-07 · Bloc de course : la musculation se maintient
- **Quand** : course datée que le plan entraîne, selon la priorité.
- **Le coach fait** :
  - Équilibré : de 8 semaines avant jusqu'à la semaine de course, musculation en maintien (mouvement principal 3 séries, autres 2 séries, sans accessoires).
  - Course d'abord : maintien toute l'année. Les 4 dernières semaines (semaine de course comprise), 1 seul full body par semaine, les courses restent.
  - Force d'abord : jamais de maintien, jamais de "race block" dans le nom.
  - Nom du programme de 8 à 2 semaines avant (équilibré, course d'abord) : "<course> race block". Ligne : "Race in N weeks. Long run this week: X. Lifting holds: 3 sets on main lifts, 2 on the rest."
  - Un plan "Build your own" garde ses séances : pas de full body unique.
- **Source** : Bickel, 2011 (un tiers de volume en moins garde la force). Décision fondateur, 13 déc. 2026 (phase de maintien).
- **Écran** : Plan, Today.
- **Code** : `src/engine/plan.ts` (`maintenance`, `maintPhase`, `phaseSessions`, `program`).

### CMP-08 · Jambes plus légères 4 à 2 semaines avant
- **Quand** : hybride force d'abord, course datée que le plan entraîne, de 4 à 2 semaines avant, hors semaine de décharge et hors reprise.
- **Le coach fait** : chaque mouvement de jambes perd 1 série (squat, hip hinge, fente, quadriceps, fessiers, mollets).
  - Le haut du corps et le gainage ne changent pas.
  - Ligne du programme : "Leg moves 1 set lighter, so you run fresher. Upper body unchanged."
- **Source** : décision fondateur, 16 déc. 2026.
- **Écran** : Today (ligne du programme), séance.
- **Code** : `src/engine/plan.ts` (`LEG_PREP`, `legPrep`, `baseExercises`).

### CMP-09 · Semaine d'affûtage (1 semaine avant)
- **Quand** : la semaine qui précède la semaine de course.
- **Le coach fait** :
  - Footings et sorties longues : 30 % plus courts, même effort. Note : "Race next week: run time cut by 30%, effort unchanged."
  - Qualité : la séance de la course visée, 1 répétition de moins, sans limite 80/20. 5K : 1 km. 10K : 2 km allure 10K. Semi : 2 km allure semi. Marathon : allure marathon. HYROX, ATHX, DEKA FIT, DEKA MILE : km allure HYROX. Autres : 4 × 4 min.
  - Musculation : 1 série de moins, charges inchangées. Note : "Race next week: 1 fewer set, loads stay the same." Raison sur une charge gagnée (18 déc. 2026) : "Race soon: you earned {charge}. Same weight, the increase comes back after your race."
  - Le plafond hebdomadaire de course s'applique. La charge et sa croissance, non.
- **Source** : Mujika et Padilla, 2003 (affûtage de 2 semaines, volume −40 à 60 %, intensité gardée).
- **Écran** : séance, Plan, Today.
- **Code** : `src/engine/plan.ts` (`easyPlan`, `intervalsPlan`, `setsFor`, `qualityKind`), `src/engine/quality.ts` (`RACE_Q`).

### CMP-10 · Semaine de course
- **Quand** : la semaine qui contient le jour de la course.
- **Le coach fait** :
  - Footings : moitié du temps, tout en facile. Sortie longue : footing de 20 min. Note : "Race week: the long run becomes a 20-min shakeout."
  - Qualité : 4 × 1 min à allure de course, 2 min de récupération. Allure : 5K × 1, 10K × 1,04, semi × 1,09, marathon et HYROX × 1,15.
  - Musculation : 1 série de moins, charges inchangées. Même raison "Race soon" qu'en CMP-09.
  - Le jour de la course : la séance prévue disparaît, "Race day: the race is your session."
  - Après la course : les séances disparaissent, "After your race: rest."
  - Les 3 jours avant : les séances de jambes (bas du corps, full body) disparaissent.
  - Pas de plafond hebdomadaire ni de charge cette semaine.
- **Source** : Mujika et Padilla, 2003.
- **Écran** : Plan, Today, séance.
- **Code** : `src/engine/plan.ts` (`weekPlan`, `raceDrop`, `easyPlan`, `intervalsPlan`), `src/engine/quality.ts` (`RACE_K`), `src/engine/coach.ts` (`raceDay`).

### CMP-11 · Récupération après la course, selon la distance
- **Quand** : les semaines qui suivent la semaine de course. Une course hors des 4 distances récupère comme la distance standard la plus proche (CMP-02).
- **Le coach fait** :
  - 5K, semaine après : footings et sorties longues 20 % plus courts. La qualité devient un footing les 2 premiers jours après la course, un footing avec 4 lignes droites les jours 3 et 4, la séance prévue à partir du jour 5. Musculation normale.
    - Notes : "Week after your race: 20% less running." · "Day N after your race: an easy run. Strides return on day 3, quality on day 5." · "Day N after your race: an easy run with 4 short strides. Quality returns from day 5."
  - 10K, semaine après : comme avant. Pas de qualité (footing, "Week after your race: no intervals."), footings et sorties longues 40 % plus courts, tout en facile. Musculation normale.
  - Semi-marathon, HYROX, ATHX, DEKA :
    - Semaine après : courses comme le 10K. Aucune séance de jambes les 2 jours après la course. Mouvements de jambes : 1 série de moins (2 au minimum), haut du corps inchangé.
    - 2 semaines après : footings et sorties longues 20 % plus courts. Qualité au seuil ou sous le seuil seulement (une autre séance devient la séance sous le seuil). Note : "2 weeks after your race: threshold or sub-threshold work only, nothing faster."
  - Marathon :
    - Aucune séance de jambes les 3 jours après la course.
    - Semaine après : courses 60 % plus courtes, tout en facile, pas de qualité. Mouvements de jambes : 1 série de moins, charges à 90 %.
    - 2 semaines après : courses 40 % plus courtes, qualité remplacée par un footing avec 4 lignes droites.
    - 3 semaines après : courses 20 % plus courtes, qualité sous le seuil seulement.
  - Séance de jambes dans la fenêtre sans jambes : elle va sur un jour d'entraînement libre après la fenêtre, sinon elle échange sa place avec une séance sans jambes plus tard dans la semaine (un jour loin des autres séances de jambes d'abord), sinon elle attend la semaine suivante. Notes : "Moved from {jour}: no leg session in the N days after your race." ou "No leg session in the N days after your race. Your full plan returns next week."
  - Note des séances de musculation : "Week after your race: leg moves 1 set lighter. Upper body unchanged." (marathon : ", at 90% of your usual loads").
  - Charges à 90 % : la suggestion dit "Week after your race: X, 90% of your usual Y." Ces séances ne font pas baisser les charges suivantes : la progression les ignore, comme une décharge.
  - Notes des courses : "Week after your race: N% less running(, all easy)." puis "N weeks after your race: N% less running."
  - Plafond hebdomadaire : aucun la semaine après. Ensuite, sa référence est la dernière semaine de construction complète × le facteur de récupération de la semaine (COU-11).
  - Charge : les semaines de récupération comptent comme des semaines légères. Pas de plafond de charge ni de croissance des footings pendant ces semaines. Le focus et la cible sont en pause la semaine après.
  - Pourquoi (décision fondateur, 18 déc. 2026) : la même semaine légère suivait une course de 5 km et un marathon, la musculation des jambes reprenait à plein le lundi suivant, et le plafond hebdomadaire freinait le retour pendant environ 5 semaines.
- **Source** : décision fondateur, 18 déc. 2026.
- **Écran** : Today, Plan, séance.
- **Code** : `src/engine/plan.ts` (`AFTER_RACE`, `afterRace`, `raceLighter`, `rawRunPlan`, `easyPlan`, `qualityKind`, `baseExercises`, `weekPlan`, `postRaceRef`, `weekFocus`), `src/engine/progress.ts` (`suggest`).

### CMP-12 · L'affûtage passe avant la décharge
- **Quand** : une décharge de calendrier tombe 1 semaine avant, la semaine de course ou la semaine après.
- **Le coach fait** :
  - Cette décharge est supprimée. Les réductions ne s'additionnent jamais.
  - Une décharge 2 semaines avant est gardée : elle garde la vitesse et sert de 1re semaine d'affûtage.
  - Ces 3 semaines ne comptent pas comme marches de rampe après un changement d'objectif.
  - La proposition de course ajoutée (COU-16) ne s'affiche pas ces 3 semaines.
- **Source** : Bosquet, 2007. Wang, 2023 (cités dans le code).
- **Écran** : Plan.
- **Code** : `src/engine/plan.ts` (`deloadWeek`, `rampOdd`, `extraRunOffer`).

### CMP-13 · HYROX : course et ateliers
- **Quand** : plan hybride avec un HYROX daté, semaine de qualité de 8 à 2 semaines avant. Jamais en décharge, et jamais une semaine 4 × 4 min de la rotation.
- **Le coach fait** : la qualité devient "Run + stations".
  - 4 tours, 5 à partir du 2e bloc. Débutant : 1 tour de moins et 800 m.
  - Chaque tour : 1 km à allure HYROX (allure 5K × 1,15), puis un atelier, puis 90 s de marche.
  - Ateliers selon le matériel, en rotation : 10 burpees broad jumps, 20 fentes (sac de sable, haltères ou poids du corps), 15 thrusters haltères, 500 m de rameur, 50 m de farmers carry.
  - Débutant : environ 60 % des répétitions et des distances.
  - Ni traîneau ni SkiErg.
  - Sans 5K : "run at a pace you could hold for 8 km".
  - La règle des 48 h avec les jambes lourdes et un check-in "Tired" la changent en footing, comme une qualité.
  - Messages du coach dédiés (3 variantes) le jour de la séance.
  - Format de course fixe : ni réduction 80/20, ni réglage du fractionné (COU-19), ni répétition en plus du focus. La séance répète le format de la course : 1 km puis un atelier, à allure de course.
  - Son temps de course et d'ateliers compte comme temps dur dans le décompte 80/20 (`hardMin`).
- **Source** : The Sub-1:15 Blueprint et son plan de 12 semaines, 100 HYROX Workouts. Brandt, 2025 (le VO2max prédit le temps final, d'où les semaines 4 × 4 min gardées).
- **Écran** : séance (en-tête "HYROX"), Plan, notifications.
- **Code** : `src/engine/plan.ts` (`hyroxOf`, `STATIONS_FROM`, `stationsWeek`, `stationsFor`, `stationsPlan`, `HYROX_PACE`, `hardMin`), `src/engine/nudgeCopy.ts` (`session_stations`).

### CMP-14 · La qualité suit la course visée
- **Quand** : toute course de qualité d'un membre qui a une compétition.
- **Le coach fait** : l'objectif de qualité vient du type de course (rotation en COU-05).
  - 5K, 10K, semi, marathon, HYROX : leur propre rotation. Une distance "Other" prend celle de sa distance standard.
  - ATHX, DEKA FIT, DEKA MILE : la rotation HYROX, sans ateliers.
  - DEKA STRONG, force, physique, aucune course : la rotation générale.
- **Source** : Brandt, 2025 (la course fait 59 % du temps d'un HYROX). Décision fondateur, 16 déc. 2026.
- **Écran** : séance, Plan.
- **Code** : `src/engine/quality.ts` (`qGoal`, `ROTATION`, `RACE_Q`, `RACE_K`).

### CMP-15 · Cible datée quand il n'y a pas de compétition
- **Quand** : le membre choisit une cible dans Profile (Target) ou dans Programs ("Goal on top"). L'onboarding ne pose plus l'étape Target (test fondateur, 16 déc. 2026).
- **Le coach fait** :
  - Hybride : Lift heavier, Run faster, Run longer, ou "Become a hybrid athlete" (pas de cible). Musculation seule : Lift heavier, Build muscle, Stay consistent.
  - Durée 8, 12 ou 16 semaines (12 par défaut). Fin le dimanche de la 1re semaine de décharge à au moins cette distance.
  - Lift heavier : le mouvement principal de la 1re séance de force (le squat) passe en premier, avec 1 série de plus.
  - Run faster (hybride) : 1 répétition de plus sur la qualité.
  - Run longer (hybride) : sortie longue, ou footing sans sortie longue, 10 % plus longue.
  - Build muscle, Lose fat, Stay consistent : "Your training stays the same."
  - La cible partage le budget de focus (10 % des séries de la semaine) et passe en premier.
  - En pause en décharge, en reprise, 1 semaine avant, la semaine de course et la semaine après.
  - Note : "Your target, run faster by Mar 14: 1 extra rep."
  - Today n'affiche pas de compte à rebours pour une cible.
- **Source** : décision fondateur, 9 déc. 2026 (12 semaines par défaut) et 12 déc. 2026 (pas de compte à rebours de cible sur Today). Règles de Build muscle, Lose fat : en attente de Diogo.
- **Écran** : Profile, Programs, séance, Plan.
- **Code** : `src/engine/target.ts` (`targetKinds`, `targetEndWeek`, `makeTarget`, `targetEffect`), `src/engine/plan.ts` (`targetFocus`, `focusList`, `focusActive`), `src/engine/coach.ts` (`TARGET_TRAINS`).

### CMP-16 · Messages autour de la course
- **Quand** : une compétition avec une date.
- **Le coach fait** :
  - Le nom de la course suit celui de Today et Profile : un "Other" de 15 km dit "your 15K", un trail "your trail half marathon".
  - 56 et 28 jours avant (sauf physique) : un compte à rebours, décalé de 2 jours au plus si le jour est pris.
  - 1er jour de séance de la semaine d'affûtage : "Taper week starts today".
  - 1er jour de séance de la semaine de course : "Race week".
  - Veille : "Tomorrow: <course>", à 19 h, ou 60 min après son heure habituelle si elle s'entraîne à partir de 17 h 30 (21 h au plus tard).
  - Jour J à 7 h : "It's <course> day" ou une variante.
  - Lendemain : "How did <course> go?", avec un rappel d'ajouter le résultat dans le tableau de bord.
- **Source** : Non précisée dans le code.
- **Écran** : notifications.
- **Code** : `src/engine/nudge.ts` (`race_day`, `race_eve`, `race_after`, `week_taper`, `week_race`, `COUNTDOWN_RACE`), `src/engine/nudgeCopy.ts`.

### CMP-17 · Une seule course à la fois
- **Quand** : toujours.
- **Le coach fait** : le profil garde une seule compétition. Aucune règle ne gère 2 courses rapprochées.
  - Après la semaine qui suit la course, le plan reprend son cours normal. La course reste sur le profil, sans effet.
  - Une nouvelle course remplace l'ancienne.
- **Source** : Non précisée dans le code.
- **Écran** : Profile.
- **Code** : `src/engine/types.ts` (`Race`, `Profile.race`), `src/engine/coach.ts` (`weeksToRace`).

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Compétition avec "No date yet" | Aucun changement d'entraînement, invitation à ajouter la date | CMP-03 |
| Membre en musculation seule avec une course | Compte à rebours seulement | CMP-01 |
| Powerlifting, streetlifting, physique | Compte à rebours seulement, entraînement inchangé | CMP-01 |
| HYROX sans date | Pas d'ateliers, rotation HYROX normale | CMP-13 |
| Débutant HYROX dans son 1er bloc | Pas de qualité, donc pas d'ateliers | CMP-13, COU-04 |
| Membre en course-marche avec une course | Les courses restent en course-marche pendant l'affûtage et la semaine de course. Les séries baissent, les jambes se reposent 3 jours avant | CMP-09, CMP-10 |
| Course dans les 2 premières semaines du plan | Le plan commence par les 2 semaines légères | CMP-03 |
| Décharge 2 semaines avant | Gardée, elle sert de 1re semaine d'affûtage | CMP-12 |
| Séance de jambes déjà faite dans les 3 jours avant | Elle reste enregistrée, seules les séances à venir disparaissent | CMP-10 |
| Course et cible en même temps (possible via Profile) | Le compte à rebours suit la course. La cible garde son effet, en pause autour de la course | CMP-15 |
| Force d'abord, course ajoutée dans Profile ou Progress | La question "How much does this race matter?" revient, avec les mêmes réponses | CMP-05 |
| Ateliers et focus "Run faster" ou 5K étoilé | Aucune répétition en plus sur "Run + stations" : format de course fixe | CMP-13 |
| Plan "Build your own" en course d'abord | Pas de full body unique les 4 dernières semaines | CMP-07 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | La sortie d'endurance grandit dès 10 semaines avant la course (bonus complet à 5 semaines). coaching-engine.md, Plan ("8 weeks out") et le glossaire ("Race block: The 2 to 8 weeks before a race") disent 8 semaines. La ligne de semaine en force d'abord dit bien "10 weeks out" | Corrigé le 17 déc. 2026 |
| 2 | Un 5K, un DEKA FIT ou un DEKA MILE bloquent la sortie d'endurance à 60 min de 10 à 2 semaines avant, même quand le plan normal est plus long (70 min en bloc 4) | Corrigé le 17 déc. 2026 |
| 3 | coaching-engine.md (section 7, "Limits") dit "HYROX, ATHX and DEKA have no station work yet". Le commentaire de `src/engine/programs.ts` dit "HYROX prep has no station work yet". Les ateliers HYROX existent depuis la beta 13 | Corrigé le 17 déc. 2026 |
| 4 | coaching-engine.md : la cible se choisit à l'étape Target de l'onboarding. Cet écran n'est plus posé (test fondateur, 16 déc. 2026) : la cible se règle dans Profile ou Programs | Corrigé le 17 déc. 2026 |
| 5 | Le commentaire de `runKindOf` (coach.ts) dit "7 km trains as a 10K". Le code l'entraîne comme un 5K (limite à 7,07 km) | Corrigé le 17 déc. 2026 |
| 6 | La question "How much does this race matter?" n'existe qu'à l'onboarding. Une course ajoutée dans Profile ou Progress par un membre force d'abord prend le chemin "finish it" sans question | Corrigé le 17 déc. 2026 |
| 7 | Plan ("Competition") dit "a race block with longer long runs and lifting at maintenance". Le maintien ne vaut que pour équilibré (et course d'abord toute l'année), pas pour force d'abord, qui a ses jambes allégées | Corrigé le 17 déc. 2026 |
| 8 | Les notifications nomment la course par son type : un "Other" de 15 km devient "your half marathon", alors que Today et Profile affichent "15K" | Corrigé le 17 déc. 2026 |
| 9 | "Run + stations" ignore la limite 80/20, le réglage du fractionné et la répétition en plus du focus "Run faster" | Corrigé le 17 déc. 2026 |
| 10 | Date de course : demain à 365 jours à l'onboarding, à partir d'aujourd'hui sans maximum dans Profile | Corrigé le 17 déc. 2026 |
| 11 | coaching-engine.md (changelog 1.7) parle de cibles de 10, 15 ou 20 semaines. Le code propose 8, 12 ou 16 semaines | Corrigé le 17 déc. 2026 |

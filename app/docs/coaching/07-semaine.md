# SEM · Planning de la semaine

Le coach choisit les séances de la semaine selon le mode, la priorité et le nombre de jours, puis les pose sur les jours de la membre en respectant la récupération.
Quand la semaine change (séance manquée, nouvel objectif, modification), il réorganise sans jamais rattraper.

Ordre : choix des séances (SEM-01 à SEM-04) → placement sur les jours (SEM-05 à SEM-08) → cas de la semaine (SEM-09 à SEM-12) → durée affichée (SEM-13) → changements faits par la membre (SEM-14 à SEM-17).

## Règles

### SEM-01 · Quelles séances, selon le mode, la priorité et les jours
- **Quand** : chaque semaine, à partir du mode (hybride ou force seule), de la priorité (force d'abord, équilibré, course d'abord) et du nombre de jours cochés (6 au maximum).
- **Le coach fait** : il prend la liste fixe correspondante.
  - Force seule : 2 jours full body A et B · 3 jours full A, haut du corps, full B · 4 jours bas, haut, bas B, haut B · 5 jours les 4 mêmes + full A · 6 jours les 4 mêmes + full A et full B.
  - Hybride, force d'abord : 2 jours full A et B, sans course · 3 jours full A, footing, full B · 4 jours bas, haut, footing, full B · 5 jours bas, haut, bas B, haut B, footing · 6 jours les mêmes + fractionné.
  - Hybride, équilibré : 2 jours full A et B · 3 jours full A, fractionné, full B · 4 jours full A, full B, footing, fractionné · 5 jours + sortie longue · 6 jours full A, full B, haut du corps, footing, fractionné, sortie longue.
  - Hybride, course d'abord : 2 jours full A et B · 3 jours full A, full B, sortie longue · 4 jours full A, full B, fractionné, sortie longue · 5 jours full A, footing, fractionné, sortie longue, full B · 6 jours les mêmes + haut du corps.
  - Débutante : le fractionné devient un footing à 3 jours en équilibré et à 4 jours en course d'abord. Ailleurs, la liste garde "fractionné" (voir Cas particuliers).
  - Hybride sur 2 jours sans course : aucune course. Un 3e jour ajoute la course.
  - Hybride sur 2 jours avec une course (datée, ou "No date yet", d'un type que le plan entraîne) : chaque full body finit par un footing juste après la musculation, quelle que soit la priorité.
    - Durée : le footing du plan type moins 10 min, 20 min au minimum. Il part de 20 min et grandit avec les blocs et la préparation de course, sous le plafond hebdomadaire et le garde-fou d'une sortie (COU-11, COU-12).
    - Sans course enregistrée depuis 30 jours : 20 min, puis 10 % de plus par course au plus.
    - Pas de course ajoutée (4e ou 5e) : aucun jour libre. "Runs a week" ne s'affiche pas dans Profile.
    - Le footing suit son full body quand celui-ci change de jour (déplacement, séance manquée).
    - Pourquoi (décision fondateur, 18 déc. 2026, annule "2 jours : pas de course" du 13 déc.) : avec une course à préparer, 2 jours sans course n'entraînent pas le moteur. Un footing après la musculation garde chaque groupe musculaire 2 fois par semaine.
  - Les courses ajoutées (4e et 5e) s'ajoutent à la liste en équilibré et course d'abord (SEM-11).
- **Source** : décision fondateur, 13 déc. 2026 ("chaque groupe musculaire au moins 2 fois par semaine, toute l'année"). Décision fondateur, 16 déc. 2026 (course d'abord sur 4 jours : une séance de qualité et la sortie longue). Décision fondateur, 18 déc. 2026 (2 jours avec une course : un footing après chaque full body).
- **Écran** : onboarding (étape des jours), Plan (semaine), Today.
- **Code** : `src/engine/plan.ts` (`sessionsFor`, `liftRunsOn`, `liftOf`, `liftRunMins`, `placeLiftRuns`, `reconcile`), `src/screens/Profile.tsx`.

### SEM-02 · Le contenu de chaque type de séance de musculation
- **Quand** : une séance de musculation est construite.
- **Le coach fait** : il remplit des emplacements fixes, le 1er est le mouvement principal.
  - Full body A : squat 6 à 8 (principal), poussée horizontale 6 à 8, tirage horizontal 8 à 10, gainage 30 à 45 s.
  - Full body B : charnière de hanche 6 à 8 (principal), poussée verticale 8 à 10, tirage vertical 8 à 10, fente 10 à 12.
  - Bas du corps : squat 6 à 8 (principal), charnière 8 à 10, fente 10 à 12, gainage 30 à 45 s.
  - Bas du corps B : soulevé de terre 5 à 7 (principal), squat 8 à 10 (presse en priorité), fente 8 à 10, gainage 8 à 12.
  - Haut du corps : développé couché 6 à 8 (principal), tirage horizontal, poussée verticale, tirage vertical 8 à 10, élévations latérales 12 à 15.
  - Haut du corps B : poussée verticale 6 à 8 (principal), tirage vertical 8 à 10, poussée horizontale 8 à 12, tirage horizontal 10 à 12, biceps et triceps 10 à 12.
  - Un full body travaille jambes et haut du corps : il compte pour les deux dans les règles d'espacement.
- **Source** : Non précisée dans le code.
- **Écran** : séance, aperçu de séance.
- **Code** : `src/engine/plan.ts` (`TEMPLATES`, `META`).

### SEM-03 · Coût de récupération et budget de la semaine
- **Quand** : une semaine construite par la membre ("Build your own") ou un programme choisi doit rester récupérable.
- **Le coach fait** : chaque séance a un coût. La semaine ne dépasse jamais le budget du nombre de jours.
  - Coût : bas, bas B, full A, full B, fractionné = 3 · haut, haut B, sortie longue = 2 · footing = 1.
  - Budget = la semaine la plus lourde que le coach construit lui-même sur ce nombre de jours (force seule, ou sa priorité hybride si plus lourde).
  - Exemples : force seule 2 jours = 6, 3 jours = 8, 4 jours = 10, 5 jours = 13, 6 jours = 16 · équilibré 3 jours = 9 · course d'abord 4 jours = 11.
  - Au-delà du budget, les séances les moins importantes partent d'abord (ordre de SEM-10).
- **Source** : décision fondateur, 16 déc. 2026. Coûts : "défaut à valider avec Diogo".
- **Écran** : Plan (programmes, Build your own).
- **Code** : `src/engine/plan.ts` (`SESSION_COST`, `weekCost`, `recoveryBudget`, `customSessions`), `src/engine/programs.ts` (`trimToBudget`).

### SEM-04 · Phase de maintien avant une course
- **Quand** : course d'abord, avec une course datée qui s'entraîne (5K, 10K, semi, marathon, HYROX et similaires), les 4 semaines avant la course, semaine de course comprise. Jamais sur un programme construit par la membre.
- **Le coach fait** : il garde 1 seul full body par semaine, plus toutes les courses. S'il n'y a aucune course dans la liste, il ajoute un footing.
  - Sur 2 jours avec une course (SEM-01) : full A et son footing le même jour, le footing de full B sur l'autre jour.
- **Source** : décision fondateur, 13 déc. 2026 (1 séance par semaine maintient la force quelques semaines, jamais toute l'année).
- **Écran** : Plan, Today.
- **Code** : `src/engine/plan.ts` (`maintPhase`, `phaseSessions`).

### SEM-05 · Placement des séances sur les jours
- **Quand** : chaque semaine normale, et à chaque réorganisation.
- **Le coach fait** : il essaie toutes les répartitions possibles sur les jours cochés et garde celle qui a le moins de points de pénalité. La semaine boucle : dimanche est suivi du lundi.
  - Jambes la veille d'un fractionné : +10. Fractionné la veille de jambes : +10.
  - Jambes 2 jours de suite : +8. Haut du corps 2 jours de suite : +8.
  - Sortie longue la veille de jambes : +6.
  - Fractionné et sortie longue à la suite : +5. Jambes la veille de la sortie longue : +3.
  - Même groupe musculaire à 2 jours d'écart (48 h) : +1, pour préférer 72 h quand la semaine le permet.
  - Footing le lendemain de jambes : -1 (bonus). Sortie longue le samedi ou le dimanche : -2 (bonus).
  - Ce sont des pénalités, pas des interdictions : si les jours de la membre l'imposent, 2 jours de suite restent possibles.
  - Jambes 2 jours de suite quand même (ex. week-end seulement : full A samedi, full B dimanche) : la 2e séance s'allège.
    - Sa fente devient un gainage, ou un mouvement accessoire du haut du corps quand la séance a déjà du gainage (élévations latérales). Mêmes séries.
    - Son mouvement principal garde ses séries, sans hausse de charge (mécanisme "hold"). La raison dit "Legs yesterday too: you earned {charge}. Same weight, the increase waits for your next session." (18 déc. 2026, avant : "you said you feel off today", faux sans check-in).
    - Note : "Legs yesterday too: {fente} becomes {nouveau mouvement}, and {mouvement principal} gets no load increase today. Your legs get a lighter day."
    - Pourquoi (décision fondateur, 18 déc. 2026) : la pénalité de +8 laissait la membre du week-end faire full A puis full B complet (charnière 6 à 8, fentes 10 à 12) le lendemain des squats.
- **Source** : lettre Hybridman "lifting-and-running-same-week" (48 h). Décision fondateur, 13 déc. 2026 (jamais le même groupe 2 jours de suite). Décision fondateur, 16 déc. 2026 (72 h plutôt que 48 h). Décision fondateur, 18 déc. 2026 (jambes 2 jours de suite : la 2e séance s'allège).
- **Écran** : Plan (semaine), Today (bande des jours).
- **Code** : `src/engine/plan.ts` (`assign`, `weekScore`, `pairPenalty`, `baseAssign`, `coreAssign`, `backToBack`).
- **Exemple** : équilibré 4 jours (lun, mar, jeu, sam) : full A lundi, footing mardi, full B jeudi, fractionné samedi.

### SEM-06 · 48 h entre fractionné et jambes lourdes
- **Quand** : un fractionné (ou une séance course + ateliers HYROX) tombe le même jour, la veille ou le lendemain d'une séance jambes ou full body, et n'est pas encore fait.
- **Le coach fait** : le fractionné devient un footing de 30 min au maximum, avec la note "Heavy legs {today, yesterday, tomorrow}: an easy run of 30 min at most instead of intervals. A hard run needs 48 h from heavy legs."
- **Source** : lettre Hybridman "lifting-and-running-same-week" (v1.8 beta 12, 9 déc. 2026).
- **Écran** : Today, Plan, aperçu de séance (le titre devient "Easy run").
- **Code** : `src/engine/plan.ts` (`weekPlan`, `legsNear`).
- **Exemple** : équilibré sur lun, mar, mer, jeu : full A lundi, footing mardi, full B jeudi. Le fractionné du mercredi, veille du full B, devient un footing de 30 min.

### SEM-07 · Deux séances le même jour
- **Quand** : une course et une musculation tombent le même jour (course ajoutée, 2 jours avec une course, choix de la membre).
- **Le coach fait** :
  - Footing (footing, course ajoutée, fractionné devenu footing) : la musculation en premier, le footing juste après ou plus tard dans la journée. Note : "Lift first, then your easy run right after, or later today."
  - Course d'abord avec une séance de jambes (bas du corps, full body) : le footing en premier, 30 min au plus. Note : "Easy run first, 30 min at most, then your lift right after or later today. A longer run before legs costs you reps." Sur 2 jours avec une course, le footing suit toujours la musculation (SEM-01).
  - Fractionné, course + ateliers, sortie longue : équilibré et course d'abord, la course en premier, la musculation au moins 6 h plus tard ("2 sessions today: run first, lift at least 6 hours later."). Force d'abord : la musculation en premier ("2 sessions today: lift first, run easy after, at least 6 hours later.").
  - Une seule note, sur la 1re séance. L'ordre d'affichage suit la note.
  - Le coach ne pose lui-même 2 séances le même jour que pour une course ajoutée (SEM-11) et sur 2 jours avec une course (SEM-01).
  - Pourquoi (décision fondateur, 18 déc. 2026) : chaque jour partagé disait "6 h après". Les lettres disent qu'un footing peut suivre la musculation, et qu'une course avant les jambes reste facile et sous 30 min.
- **Source** : lettres Hybridman "lift-or-run-first" ("Keep a run before legs easy and under 30 minutes") et "lifting-and-running-same-week" ("An easy run can follow a lift"). Décision fondateur, 18 déc. 2026.
- **Écran** : Today, Plan, aperçu de séance.
- **Code** : `src/engine/plan.ts` (`weekPlan`, `easyFirst`, note `mix`).

### SEM-08 · Explication du placement montrée à la membre
- **Quand** : chaque séance placée reçoit une phrase "pourquoi ce jour".
- **Le coach fait** : il choisit la phrase selon la veille et le lendemain.
  - Footing après jambes : "Easy run the day after {séance}: low effort keeps blood moving and helps your legs recover."
  - Fractionné sans jambes la veille : "Intervals on {jour}: no leg session the day before, so your legs are fresh for hard running."
  - Fractionné déjà fait le lendemain de jambes (une séance à venir devient un footing, SEM-06) : "Intervals on {jour}, the day after {séance}: the coach keeps 48 h between heavy legs and a hard run."
  - Sortie longue sans jambes le lendemain : "Long run on {jour}: no leg session the next day, so you recover fully."
  - Sortie longue avant jambes : "Long run before a leg day: keep it fully easy so the lift is not compromised."
  - Jambes le lendemain d'un fractionné ou d'une sortie longue : "your hard run was yesterday, keep the first sets light until you feel warm" (voir ECH-10).
  - Jambes avec footing le lendemain : "easy run the next day by design: light running speeds up leg recovery."
  - Semaine sans course : la phrase parle du nombre de jours depuis la dernière séance jambes, jamais de course.
  - Haut du corps : "your legs rest from yesterday while you train push and pull" ou "with legs fully at rest".
  - Séance sans jour : "Your first week starts mid-week: this one joins from Monday." la 1re semaine, sinon "No free day left this week."
  - Footing après la musculation sur 2 jours avec une course : "Easy run right after full body A: tired legs can still jog at talking pace, and your engine grows for the race." Une course ajoutée lit la phrase du footing, jamais celle du haut du corps.
- **Source** : principe "chaque changement dit pourquoi" (`docs/coaching-engine.md`, section 0).
- **Écran** : aperçu de séance (Today, Plan).
- **Code** : `src/engine/plan.ts` (`why`, `weekPlan`).

### SEM-09 · Première semaine et séance du jour d'inscription
- **Quand** : la membre s'inscrit, souvent en milieu de semaine.
- **Le coach fait** :
  - Le jour d'inscription reçoit une séance, même si ce n'est pas un de ses jours. Puis ses jours suivants de la semaine.
  - La 1re semaine garde au maximum le nombre de séances habituel. Ordre de priorité : bas du corps, full A, footing, haut du corps, full B, sortie longue, bas B, haut B, puis le fractionné en dernier (le coach ne connaît pas encore son allure).
  - La 1re séance est donc une musculation : 1re musculation, footing, 2e musculation.
  - Une séance du dimanche est comparée à celle du lundi suivant. Si elles se gênent (pénalité 5 ou plus), une autre séance de la liste prend sa place.
  - Si cette 1re semaine force le même groupe 2 jours de suite sur les 2 premières semaines, le départ glisse au premier de ses jours (8 jours au maximum) qui donne une semaine propre. Le jour d'inscription reste alors sans séance.
  - "Not today" : elle choisit un autre jour, 14 jours proposés, 8 semaines au maximum. Tout le plan (blocs, décharge) démarre ce jour-là.
  - Rien fait ? La 1re séance glisse seule au jour où elle ouvre l'app, pendant 7 jours. Ce n'est jamais compté comme manqué.
- **Source** : v1.3.1 (4 déc. 2026, "Members come to train"). Décision fondateur, 13 déc. 2026 (départ propre). Décision fondateur, 12 déc. 2026 ("Start another day"). v1.8 beta 5 (glissement). Full A avant le footing : `docs/coaching-engine.md` (Short first week), aligné le 17 déc. 2026.
- **Écran** : onboarding (fin), Today.
- **Code** : `src/engine/plan.ts` (`coreAssign`, `FIRST_WEEK`, `cleanStart`, `firstMove`, `firstRoll`, `FIRST_ROLL_DAYS`, `FIRST_MAX_DAYS`), `src/screens/Today.tsx`, `src/screens/Onboarding.tsx` (`withCleanStart`).
- **Exemple** : équilibré 4 jours (lun, mar, jeu, sam), inscription jeudi : full A jeudi, footing samedi. Full B et fractionné attendent lundi.

### SEM-10 · Séance manquée ou déplacée : la semaine se réorganise
- **Quand** : un jour passe sans séance enregistrée, ou elle touche "Can't train today?" puis "Rework my week".
- **Le coach fait** :
  - Les séances restantes vont sur ses jours libres à venir, jamais un jour "No training", jamais 2 par jour.
  - S'il manque des jours, chaque groupe musculaire garde d'abord 2 séances dans la semaine (jambes et haut du corps, séances déjà faites comprises). Un full body compte pour les deux.
  - Sauf en phase de maintien avant une course (SEM-04) : la semaine n'a qu'1 full body, l'ordre décide seul.
  - À égalité, il suit cet ordre : bas du corps, full A, full B, fractionné, haut du corps, sortie longue, bas B, haut B, footing, courses ajoutées. Une course mise en favori dans Progress passe en tête.
  - Le placement suit les mêmes pénalités (SEM-05).
  - Carte "Your week, adjusted" sur Today : "{séance} moves from {jour} to {jour}." ou "{séance} is dropped this week.", puis "{n} training days left this week, so {séance} and {séance} come first." (ou "No training days left this week. Fresh start on Monday."), puis "No catch-up: stacking sessions raises injury risk more than it builds fitness."
  - Faire une séance un autre jour ("Train it today", "Do another session") : elle se place le jour où elle est faite, le reste de la semaine suit.
- **Source** : v1.1 (règle de réorganisation). Décision fondateur R5 ("Do another session"). Décision fondateur, 13 déc. 2026 (chaque groupe musculaire au moins 2 fois par semaine, sauf phase de maintien).
- **Écran** : Today (carte et fenêtre "Your week, adjusted", bouton "Can't train today?"), Plan ("Do another session", puce "Missed").
- **Code** : `src/engine/plan.ts` (`reconcile`, `keepFor`, `PRIORITY`), `src/screens/Today.tsx`, `src/screens/Plan.tsx` (`DoAnother`).
- **Exemple** : équilibré 4 jours, rien fait lundi ni mardi, on est jeudi : full A jeudi, full B samedi. Fractionné et footing tombent : "No free day left this week."

### SEM-11 · Placement des courses ajoutées (4e et 5e)
- **Quand** : la membre accepte "Ready for a 4th run?" ou règle "Runs a week" dans Profile (règles de l'offre : domaine COU).
- **Le coach fait** :
  - La course ajoutée commence la semaine suivante, à 30 min de footing.
  - Elle va sur un jour d'entraînement libre d'abord (le premier dans sa liste).
  - Sinon, après une musculation du même jour : haut du corps d'abord, puis full body, puis bas du corps. Jamais un jour qui a déjà une course, jamais 2 courses ajoutées le même jour.
  - Le même jour qu'une musculation : la note de SEM-07 ("Lift first, then your easy run right after, or later today."), ou le footing d'abord en course d'abord avant des jambes, 30 min au plus.
  - Une semaine encore vide (avant la 1re séance) n'en reçoit pas.
- **Source** : décision fondateur, 16 déc. 2026. Lettre Hybridman "lifting-and-running-same-week" (un footing peut suivre la musculation).
- **Écran** : Today, Plan, Profile.
- **Code** : `src/engine/plan.ts` (`placeExtras`, `EXTRA_MIN`, `phaseSessions`, `extraRunsPatch`).

### SEM-12 · Semaine "No training"
- **Quand** : la membre déclare "This week is different" puis "No training" sur des dates (28 jours au maximum).
- **Le coach fait** :
  - Les séances de ces jours vont sur ses jours libres après la période, jamais 2 par jour. Le choix suit SEM-10 : 2 séances par groupe musculaire d'abord, puis l'ordre de priorité.
  - Sans jour libre, la séance est en pause : "Paused: no training {dates}. Nothing counts as missed." Pas de puce "Missed", pas de réorganisation.
  - 1re séance au retour, une fois : charges à 90 % et 1 série de moins, ou course 20 % plus courte, ou fractionné avec 25 % de répétitions en moins. Pas cumulé avec une reprise, une décharge ou une semaine de course.
  - Les autres choix ("Bodyweight only", "Another gym", "Less time") changent le contenu, pas les jours.
- **Source** : décision fondateur R4 (v1.8 beta 6, 5 déc. 2026).
- **Écran** : Plan (bouton "This week is different?"), Today.
- **Code** : `src/engine/plan.ts` (`weekPlan`, `pausedWhy`), `src/engine/away.ts` (`AWAY_MAX_DAYS`, `AWAY_BACK`, `backFrom`).

### SEM-13 · Durée annoncée d'une séance
- **Quand** : chaque séance affiche sa durée.
- **Le coach fait** :
  - Musculation : 10 min d'échauffement général, 75 s par série de montée en charge, 40 s par série de travail (exercice en temps : sa durée), le repos prévu, 90 s par changement d'exercice, 5 min de retour au calme. Arrondi à 5 min.
  - Séries de montée : celles que l'écran de séance montre (ECH-08), avec les charges de travail connues au moment du plan. Sans membre connue, 3 par mouvement principal chargé (2 pour une débutante).
  - Course : la durée prévue, échauffement et retour au calme inclus. Rien d'ajouté.
  - Affichage : "45 min" sous 1 h, puis "1h", "1h15". Le total de la semaine est arrondi au quart d'heure.
- **Source** : v1.8 (déc. 2026). Séries de montée réelles : décision fondateur, 17 déc. 2026.
- **Écran** : onboarding (étape des jours), Today, Plan, aperçu de séance.
- **Code** : `src/engine/plan.ts` (`SESSION_TIME`, `rampCount`, `rampSets`, `strengthTime`, `strengthMinutes`), `src/engine/warmup.ts` (`warmupOf`), `src/engine/dates.ts` (`fmtDur`).
- **Exemple** : full body A intermédiaire, squat 120 kg (squat 4 séries, couché 3, rowing 3, planche 3). 10 séries de montée (squat, couché, rowing). 10 + 12:30 + 8:55 + 25 + 6 + 5 min = 67:25, affiché 65 min.

### SEM-14 · La membre modifie une séance
- **Quand** : "Edit session" sur une séance à venir, depuis Today ou Plan.
- **Le coach fait** :
  - Elle peut remplacer un mouvement, en ajouter un (3 séries à la fin), en retirer un (jamais le principal), changer séries (1 à 8), répétitions ou charge, ou changer de jour.
  - Chaque changement demande "Just this session" ou "All next ones".
  - Changer de jour vers un jour pris : les 2 séances échangent leur jour, ou elle garde les deux.
  - Le coach garde la main sur le reste : décharge, affûtage, reprise, douleur, progression.
  - Une ligne bleue avant de valider, sans rien bloquer, si le changement crée : jambes ou haut du corps 2 jours de suite, fractionné la veille ou le lendemain de jambes, jambes après la sortie longue, 2 séances un même jour, plus de séances que de jours, ou 25 % de séries en plus. Jamais sur une semaine construite par le coach.
  - "Back to the coach's plan" efface ses changements.
- **Source** : v1.8 beta 6 (5 déc. 2026, décision fondateur R2).
- **Écran** : aperçu de séance (fenêtre "Edit session"), Today, Plan.
- **Code** : `src/engine/edits.ts` (`editOf`, `applyEdit`, `applyDays`, `editWarning`, `SETS_MAX`), `src/ui/EditSession.tsx`.

### SEM-15 · La membre construit son programme
- **Quand** : "Build your own" dans Plan.
- **Le coach fait** :
  - Elle choisit les types de séances (courses seulement en hybride) et peut fixer une séance à un jour.
  - Plus de séances que de jours : 2 séances par groupe musculaire restent d'abord, puis l'ordre de SEM-10. Au-delà du budget (SEM-03) : les moins importantes partent.
  - Les séances fixées gardent leur jour, les autres se placent autour avec les mêmes pénalités (SEM-05).
  - Pas de phase de maintien avant course (SEM-04) sur un programme construit par elle.
- **Source** : v1.8 Programs. Revue L6 (budget jamais dépassé).
- **Écran** : Plan (programmes).
- **Code** : `src/engine/plan.ts` (`customSessions`, `pinsOf`, `coreAssign`), `src/engine/programs.ts`.

### SEM-16 · Changement d'objectif dans Profile
- **Quand** : la membre change priorité, mode, jours, course ou cible dans Profile, ou choisit un autre programme.
- **Le coach fait** :
  - Avant de valider, il montre ce qui change, ligne par ligne : date de départ, nom du programme, séances ajoutées et retirées, séances qui changent de jour (3 ou plus : la nouvelle liste de jours), minutes de course, séries, temps par semaine.
  - Départ aujourd'hui si rien n'est fait cette semaine et qu'il reste un jour d'entraînement (anciens ou nouveaux jours). Sinon lundi prochain : "Starts {date}. This week stays as planned."
  - Hausse de plus de 20 % des minutes de course ou des séries : montée sur 1 à 3 semaines, 20 % par semaine au plus, en partant de sa dernière semaine faite, et au moins de la moitié du nouveau plan. Une décharge ou une semaine de course ne compte pas comme étape.
  - Baisse : appliquée tout de suite ("Less work starts at once. Only increases build up.").
  - Séries coupées pendant la montée : accessoires d'abord, jamais sous 2 séries par mouvement.
  - Un objectif corporel (perdre, prendre, garder) ne change aucune séance (domaine NUT).
- **Source** : v1.8 (déc. 2026). Taux : "défauts à valider avec Diogo".
- **Écran** : Profile (fenêtres d'objectif), Plan (programmes), Today ("Ramping in · week 1 of 2", "New plan from {date}").
- **Code** : `src/engine/retarget.ts` (`retarget`, `retargetPreview`, `rampOf`, `RAMP_RATE`, `RAMP_FLOOR`, `RAMP_MAX_WEEKS`), `src/engine/plan.ts` (`planFor`, `rampCap`, `setCuts`, `runRamp`), `src/ui/GoalSheet.tsx`.

### SEM-17 · Choix des jours à l'inscription
- **Quand** : étape "Which days can you train?" de l'onboarding, et fenêtre "Training days" dans Profile.
- **Le coach fait** :
  - 2 jours au minimum, 6 au maximum. Au 7e : "6 days is the max. 1 full rest day keeps you progressing."
  - Jours proposés par défaut : lundi, mardi, jeudi, samedi.
  - Aperçu immédiat d'une semaine complète (semaine 1, sans le début en milieu de semaine) : chaque séance, sa durée, le total "a week" avec "Warm-ups included", puis la part musculation et course.
- **Source** : Non précisée dans le code.
- **Écran** : onboarding, Profile.
- **Code** : `src/screens/Onboarding.tsx` (`DaysStep`), `src/ui/GoalSheet.tsx`.

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Hybride sur 2 jours | Sans course : full A et full B, aucune course, quelle que soit la priorité. Avec une course : un footing juste après chaque full body. | SEM-01 |
| Week-end seulement (samedi, dimanche) | Full B le lendemain de full A : fente remplacée par un gainage, mouvement principal sans hausse de charge. | SEM-05 |
| Débutante en équilibré 4 jours | La liste garde "fractionné", mais le 1er bloc le remplace par un footing avec accélérations (domaine COU). | SEM-01 |
| Force seule sur 5 ou 6 jours | Le placement ne peut pas éviter le même groupe 2 jours de suite (ex. 6 jours : full A lundi, bas mardi). | SEM-05 |
| Jours consécutifs (lun à jeu) en équilibré | Le fractionné du mercredi, veille du full B, devient un footing de 30 min. | SEM-06 |
| Fractionné déjà fait près d'une séance jambes | Pas de conversion : seule une séance à venir est changée. | SEM-06 |
| Inscription un lundi qui est un de ses jours | Semaine normale, pas de 1re semaine courte. | SEM-09 |
| Inscription un jour non coché | Ce jour reçoit quand même la 1re séance. | SEM-09 |
| Séance manquée, plus aucun jour libre | Elle tombe : "No training days left this week. Fresh start on Monday." Sa raison : "No free day left this week." | SEM-10 |
| Course en favori dans Progress | C'est la dernière séance retirée en cas de manque de jours. | SEM-10 |
| Phase de maintien avant course, jours manquants | 1 seul full body dans la semaine : l'ordre de priorité décide. | SEM-10 |
| Période "No training" sans jour libre après | Séance en pause, jamais comptée comme manquée. | SEM-12 |
| Semaine de course | La course remplace la séance du jour, rien après, pas de jambes lourdes 3 jours avant (domaine CMP). | |
| Nouvel objectif alors qu'un autre attend lundi | Le nouvel objectif repart de la semaine en vigueur. Revenir au plan en vigueur annule celui qui attendait. | SEM-16 |
| Montée en cours puis nouveau changement | La montée reprend là où elle en est, jamais du plan complet. | SEM-16 |
| Messages du coach (notifications) | Ils suivent la semaine réorganisée et restent silencieux pendant "No training" (domaine CHG). | SEM-10, SEM-12 |
| 1 seul jour coché | Le code prévoit full A seul, mais l'onboarding et Profile imposent 2 jours au minimum. | SEM-17 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | "How your plan works" (Plan, Profile) dit "Never the same muscle group two days in a row". Le code pénalise sans interdire : en force seule sur 5 jours (haut B vendredi, full A samedi) et 6 jours, le même groupe revient 2 jours de suite. Décision : le code reste, le texte dit l'exception des 5 ou 6 jours d'affilée | Corrigé le 17 déc. 2026 |
| 2 | "How your plan works" dit seulement "No hard run the day after legs". Le code protège 48 h dans les deux sens et le même jour (fractionné converti en footing de 30 min). Texte aligné : 48 h dans les deux sens, footing de 30 min le même jour | Corrigé le 17 déc. 2026 |
| 3 | "How your plan works", ligne Goal change : "starts today if you have not trained this week". Le code exige aussi qu'il reste un jour d'entraînement cette semaine. Texte aligné | Corrigé le 17 déc. 2026 |
| 4 | `docs/coaching-engine.md` (Short first week) annonce "1re musculation, footing, 2e musculation". Avec des full body, l'ordre du code (`FIRST_WEEK`) met le footing avant full A : inscription jeudi en équilibré 4 jours = footing jeudi, full A samedi. | Corrigé le 17 déc. 2026 |
| 5 | En cas de séance manquée, l'ordre `PRIORITY` garde le fractionné avant full A et full B. Exemple : équilibré, rien fait lundi et mardi, jeudi : fractionné + full A gardés, full B tombe. Un seul full body dans la semaine contredit la règle fondateur "2 fois par groupe musculaire". | Corrigé le 17 déc. 2026 |
| 6 | Une séance retirée par manque de jours affiche "Dropped this week to protect recovery." La vraie raison est l'absence de jour libre. | Corrigé le 17 déc. 2026 |
| 7 | La phrase "Intervals after legs is the only fit this week..." ne s'affiche plus pour une séance à venir : un fractionné collé à des jambes devient toujours un footing (SEM-06). | Corrigé le 17 déc. 2026 |

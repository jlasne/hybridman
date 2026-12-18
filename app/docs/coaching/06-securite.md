# SEC · Douleur et sécurité

À la fin de chaque séance, la membre peut signaler une zone douloureuse. Le coach protège alors cette zone en musculation et en course, et conseille un kiné si la douleur revient.
Ce domaine réunit aussi les garde-fous qui protègent la membre : écran santé, âge, débutantes, espacement des séances dures et plafonds chiffrés.

## Règles

### SEC-01 · Signaler une douleur
- **Quand** : fin de séance, musculation ou course. Question facultative "Any pain?", réponse par défaut "No pain".
- **Le coach fait** : 6 zones au choix, plusieurs possibles : genou (Knee), bas du dos (Lower back), épaule (Shoulder), hanche (Hip), cheville ou tibia (Ankle or shin), coude ou poignet (Elbow or wrist).
  - Une zone cochée s'enregistre avec la séance.
  - Message affiché : "Noted. Your next sessions swap or lighten the moves that load it. Sharp pain, swelling or pain at rest: see a physical therapist."
  - Une douleur signalée après une course protège aussi la musculation, et l'inverse.
- **Source** : Non précisée dans le code.
- **Écran** : séance (résumé de fin de séance), historique (puce "Pain: …").
- **Code** : `src/screens/Summary.tsx`, `src/engine/coach.ts` (`ZONES`), `src/ui/LogDetail.tsx`.

### SEC-02 · Combien de temps une zone reste protégée
- **Quand** : une zone a été cochée, et ni 2 séances qui la sollicitent sans douleur, ni 10 jours sans nouveau signalement ne l'ont libérée.
- **Le coach fait** : la zone est "active" et le plan la protège (SEC-03 à SEC-05).
  - Seule une séance qui sollicite la zone compte comme séance sans douleur : une course ou une course-marche pour le genou, la cheville et la hanche, ou une séance de musculation avec un mouvement fait qui sollicite la zone (carte de SEC-03).
  - Elle se libère après 2 séances de ce type sans douleur. Une séance qui ne la sollicite pas (un développé couché pour le genou) ne compte pas.
  - Elle se libère aussi après 10 jours sans la signaler à nouveau, même sans séance.
  - Après la libération, 7 jours d'étape intermédiaire, puis le plan normal :
    - Course : footing et sortie longue × 0,85 (−15 %). Course-marche : 15 % de répétitions en moins, même palier.
    - Fractionné et course + ateliers : version contrôlée, même allure, 25 % de répétitions en moins et au moins 1 de moins. La répétition en plus du focus attend la fin de l'étape.
    - Mouvements qui sollicitent la zone : 90 % de la charge d'avant la douleur (MUS-13).
    - Pas de hausse invisible du volume de course pendant l'étape (CHG).
  - La libération par l'âge (10 jours) passe aussi par cette étape de 7 jours, jamais directement au plan complet.
  - Note affichée : "Your knee is pain-free again: run time 15% shorter until Dec 24." (et "… 3 reps instead of 4, same pace, until …", "… Back Squat at 90% of your usual load at most until …").
- **Exemple** : genou signalé lundi sur un squat. Mardi et jeudi, 2 séances du haut du corps : le genou reste protégé. Samedi et dimanche, 2 footings sans douleur : libéré dimanche, étape de 7 jours jusqu'au dimanche suivant.
- **Source** : Non précisée dans le code. Pourquoi (décision fondateur, 18 déc. 2026) : une séance qui ne sollicite pas la zone ne prouve rien, et un saut direct de la protection à 100 % est le moment où la douleur revient.
- **Écran** : séance (note "Back after 2 pain-free sessions that load it, or 10 days with no new report"), résumé de fin de séance ("until 2 sessions that load it are pain-free"), "How your plan works" (Pain).
- **Code** : `src/engine/coach.ts` (`painTrack`, `loadsZone`, `activePain`, `easingPain`, `PAIN_MEMORY`, `PAIN_MAX_AGE`, `PAIN_EASE`, `PAIN_EASE_RUN`, `PAIN_EASE_LOAD`), `src/engine/plan.ts` (`rawRunPlan`, `easyPlan`, `intervalsPlan`, `stationsPlan`, `walkPlan`, `easeReps`, `baseExercises` champ `back`).

### SEC-03 · Musculation : changer de mouvement
- **Quand** : un mouvement du jour sollicite une zone active.
- **Le coach fait** : il remplace le mouvement par un autre qui épargne la zone.
  - D'abord un mouvement du même type, disponible avec le matériel, pas déjà dans la séance, pas marqué "Not in my gym".
  - Sinon un mouvement de la même région : jambes, poussée, tirage, ou tronc.
  - Zones par type de mouvement : squat → genou, hanche, dos · charnière (soulevé de terre, RDL) → dos, hanche · fente → genou, hanche, cheville · développés → épaule, coude · rowing → dos, coude · tirage vertical → épaule, coude · élévations → épaule · biceps et triceps → coude · gainage → dos.
  - Exceptions : presse et hack squat → genou, hanche · goblet squat → genou, hanche · leg curl → genou · rowing machine, poulie, haltère → coude · chest press machine → épaule · trap bar → dos, hanche, genou · hip thrust → hanche · planche → aucune zone.
- **Exemple** : genou signalé, le back squat devient un mouvement de jambes qui épargne le genou, s'il en existe un avec ce matériel.
- **Source** : Non précisée dans le code.
- **Écran** : Today et Plan, aperçu de séance (note "Your knee hurt recently: Back squat becomes ….").
- **Code** : `src/engine/coach.ts` (`PATTERN_STRESS`, `EX_STRESS`, `stressOf`), `src/engine/plan.ts` (`painFree`, `REGION`, `baseExercises`).

### SEC-04 · Musculation : garder le mouvement, plus léger
- **Quand** : aucun mouvement de remplacement n'épargne la zone.
- **Le coach fait** : le mouvement reste, à 80 % de la dernière charge enregistrée sans douleur active sur cette zone (−20 %), en bas de la fourchette de répétitions. Amplitude sans douleur seulement.
  - Jamais 80 % d'une charge déjà protégée : 100 kg puis douleur, la charge reste à 80 kg tant que la zone est protégée, pas 64 puis 51. La séance qui a signalé la douleur compte comme sans douleur (faite avant de la connaître).
  - Jamais sous la charge de départ du mouvement (barre vide, `startWeight`). Squat à 20 kg : 20 kg, pas 15.
  - Toutes les séances du mouvement faites sous protection : même charge, pas de hausse.
  - Consigne affichée sur la 1re série du mouvement : "Pain-free range only. Stop the set if pain goes above 3 out of 10."
  - Mouvement au poids du corps : 20 % de répétitions (ou de secondes) en moins que la dernière séance sans douleur, pas de hausse. Tractions et dips lestés : 80 % de la dernière charge totale sans douleur.
  - Zone libérée : 90 % puis 100 % de la charge d'avant la douleur (SEC-02, MUS-13).
  - Reprise sur le même mouvement : la plus légère des 2 charges (reprise ou −20 %).
  - Charge choisie dans "Edit" : −20 % aussi. Tractions et dips lestés : −20 % de la charge totale (corps + lest).
  - Mouvement fait seulement en décharge : −20 % sur le poids de reprise.
- **Source** : Silbernagel et al., 2007 (le modèle 0 à 10 autorise une douleur légère ; Hybridman garde une limite plus stricte de 3/10). Poids du corps, reprise et ligne de la 1re série : décision du 17 déc. 2026. Pourquoi (décision fondateur, 18 déc. 2026) : la baisse s'empilait (100, 80, 64, 51 kg) alors qu'une baisse de 20 % suffit à protéger ; le plancher évite une charge plus légère que la barre vide.
- **Écran** : séance (puce "Protect", 1re série), aperçu de séance (note "Your knee hurt recently: Back squat stays, 20% lighter, pain-free range only.").
- **Code** : `src/engine/progress.ts` (`core`, `addedNext`, `painFreeEntry`, `protectLoad`, tag `protect`), `src/engine/coach.ts` (`painSince`), `src/engine/plan.ts` (`baseExercises`, champ `pain`).

### SEC-05 · Course : genou, cheville ou hanche
- **Quand** : une zone active parmi genou, cheville (ou tibia) et hanche. Dos, épaule et coude ne changent pas les courses.
- **Le coach fait** :
  - Fractionné et course + ateliers : remplacés par un footing. "Fast running loads joints and tendons the most."
  - Footing et sortie longue : 30 % plus courts.
  - Consigne : "Stop and walk if the pain goes above 3 out of 10 or changes how you run."
  - La baisse de 30 % s'ajoute aux autres baisses du jour : décharge, reprise, affûtage.
  - Course-marche : 30 % de répétitions en moins (2 au minimum), même palier, même consigne (décision du 17 déc. 2026).
  - Zone libérée : 7 jours d'étape (courses × 0,85, fractionné contrôlé), voir SEC-02.
- **Source** : Silbernagel et al., 2007 (limite de 3/10). Pourquoi (décision fondateur, 18 déc. 2026) : les courses passaient de × 0,7 à 100 % avec fractionné d'un jour à l'autre ; l'étape de 7 jours remet la charge en 2 temps.
- **Écran** : Today et Plan, aperçu de séance, séance de course (note "Your knee hurt recently: run time cut by 30%.").
- **Code** : `src/engine/coach.ts` (`RUN_STRESS`), `src/engine/plan.ts` (`rawRunPlan`, `easyPlan`).

### SEC-06 · Conseiller un professionnel
- **Quand** : la même zone signalée dans 3 séances ou plus sur les 21 derniers jours, ou signalée à nouveau dans les 14 jours qui suivent sa libération (SEC-02).
- **Le coach fait** : un bandeau "Book a physical therapist" sur Today. En l'ouvrant : "Pain that keeps coming back needs a real check. The plan keeps protecting it meanwhile."
  - Rechute dans les 14 jours après la libération : le bandeau s'affiche dès ce signalement, sans attendre le 3e. Il reste 21 jours, comme le compteur.
  - Le bandeau passe après 2 messages plus urgents : changement d'unités, semaine réorganisée.
  - Grossesse cochée sur l'écran santé : un message sur Today, une fois, "Training while pregnant. Check your plan with your midwife or doctor before you train." (décision du 17 déc. 2026). Il passe après le bandeau kiné. Il n'apparaît pas à l'enregistrement de session.
  - Autres renvois vers un professionnel : fin de séance ("Sharp pain, swelling or pain at rest: see a physical therapist"), check-in sous-alimentation ("Please see a doctor"), écran santé (SEC-09). Ces 2 derniers relèvent du domaine NUT.
- **Source** : Non précisée dans le code. Pourquoi (décision fondateur, 18 déc. 2026) : une douleur qui revient juste après sa libération est un signal plus fort que 3 signalements espacés.
- **Écran** : Today.
- **Code** : `src/engine/coach.ts` (`recurringPain`, `painTrack` champ `relapse`, `PAIN_RELAPSE`), `src/screens/Today.tsx`.

### SEC-07 · Check-in "Sore or in pain" avant la séance
- **Quand** : la membre répond "Sore or in pain" à "How do you feel today?".
- **Le coach fait** :
  - Musculation : séries et charges gardées, aucune hausse. "Swap any move that hurts with the ⇄ button. Sharp or joint pain: skip that move and tell us next session."
  - Fractionné : remplacé par un footing. "If a pain changes how you run, stop and rest: one run missed costs nothing."
  - Footing et sortie longue : 25 % plus courts.
  - La réponse compte comme signal de fatigue (CHG-06). Elle n'enregistre aucune zone.
- **Source** : Non précisée dans le code.
- **Écran** : Today et Plan, au lancement d'une séance.
- **Code** : `src/engine/adapt.ts` (`adapt`). Détail complet du check-in : CHG-09.

### SEC-08 · Message de vérification
- **Quand** : la dernière séance porte une douleur, un check-in "Tired" ou "Sore", ou vient de franchir le seuil kiné (SEC-06) ou de fatigue (CHG-06).
- **Le coach fait** : un message du coach le prochain jour de séance, dans les 7 jours. Exemple : "Quick check-in. How are you feeling today? Your session adapts to your answer."
  - 1 message de ce type tous les 7 jours au plus.
  - Il passe avant tous les autres messages du coach.
  - Il fait partie des messages "check-ins", que la membre peut couper.
- **Source** : Non précisée dans le code.
- **Écran** : notification du téléphone.
- **Code** : `src/engine/nudge.ts` (`checkin_safety`, `SAFETY_COOLDOWN`), `src/engine/nudgeCopy.ts`.

### SEC-09 · Écran santé "Any of these?"
- **Quand** : onboarding, après le poids (et l'objectif de poids pour une adulte). Pour toutes, mineures comprises. Aussi depuis Profile.
- **Le coach fait** : un choix multiple, rien de coché d'avance, "Continue" bloqué tant qu'il n'y a pas de réponse.
  - Options : Pregnant, Breastfeeding (pas proposées au profil homme), Eating disorder now or in the past, Kidney disease, Diabetes on insulin or tablets, Weight or diet managed by a doctor (médicaments de perte de poids compris).
  - "None of these" efface les autres réponses, et l'inverse.
  - Effets sur la nutrition : pas d'objectif de poids avec grossesse ou trouble alimentaire, calories de maintien selon le cas, attente d'un "My doctor said OK" pour diabète ou suivi médical. Détail : domaine NUT.
  - Effets sur l'entraînement (décision fondateur, 18 déc. 2026), grossesse cochée :
    - Effort plafonné à 7/10 : pas de hausse de charge (ni de répétitions au poids du corps, ni de lest) dès que l'effort de la dernière série est à RPE 8 ou plus. Note de séance : "Pregnancy: effort 7 out of 10 at most, 3 or more reps left on each set. No load increase after a set at 8 out of 10."
    - Fractionné : efforts contrôlés à RPE 7 ou moins, sans allure, test de la parole ("7 out of 10 at most: you can still say a short sentence"). Course + ateliers HYROX aussi.
    - Pas de sauts ni de burpees : l'atelier "Burpee broad jumps" sort de la rotation HYROX. La bibliothèque de musculation n'en contient pas.
    - Course : +0 % par semaine (plafond hebdomadaire au niveau d'une semaine récente). Note : "During pregnancy, weekly running stays at that level."
  - Allaitement coché (profil hybride) : Today demande une fois "Baby born in the last 12 weeks?", Yes ou No, réponse gardée sur le téléphone avec sa date.
    - Yes : la course reprend en course-marche au palier 1 (seules les courses-marches après la réponse comptent), avec une ligne : "After birth: stop if you feel leaking, heaviness or pelvic pain, and see a pelvic health physical therapist."
    - Les 12 semaines comptent depuis la date de la réponse. La ligne s'affiche pendant ces 12 semaines. La course-marche commencée pendant ces 12 semaines continue jusqu'au palier final ; sans aucune course-marche dans les 12 semaines, la course redevient normale.
  - Ces réponses restent sur le téléphone (`Profile.care`, recopié depuis l'écran santé) : jamais envoyées à Superwall, PostHog ou Reception, bandeaux masqués à l'enregistrement de session.
  - Mention en bas : "Stays on this phone. Not medical advice. If you have a health condition, talk to a doctor or dietitian before changing how you eat."
- **Source** : docs/nutrition.md section 3 (cité dans le code). Décision fondateur : l'écran est pour tout le monde. Pourquoi (décision fondateur, 18 déc. 2026) : grossesse et post-partum changent ce qui est sûr à l'entraînement, pas seulement l'assiette ; le plan suivait comme si rien n'était coché.
- **Écran** : onboarding, Profile, Today (question bébé, bandeau grossesse), séance (notes).
- **Code** : `src/screens/Onboarding.tsx` (étape `health`), `src/ui/HealthForm.tsx`, `src/engine/fuel.ts` (`HEALTH_ORDER`, `healthOptions`, `toggleHealth`), `src/engine/nutrition.ts` (`nutritionTarget`), `src/engine/coach.ts` (`syncCare`, `pregnantOf`, `postpartum`, `newBaby`, `asksBaby`, `walkStage`), `src/store.tsx` (`reducer`, `upgrade`), `src/engine/progress.ts` (`core`, `addedNext`), `src/engine/plan.ts` (`controlled`, `stationsFor`, `runRate`, `walkPlan`), `src/screens/Today.tsx` (`askBaby`).

### SEC-10 · Âge
- **Quand** : la date de naissance à l'onboarding.
- **Le coach fait** :
  - Hybridman accepte de 16 à 80 ans. Hors de cette plage : "Hybridman is for 16 to 80.", et le bouton reste bloqué.
  - Moins de 18 ans : pas d'objectif de poids, pas de check-in sous-alimentation (domaine NUT).
  - L'âge se recalcule à chaque lancement depuis la date de naissance.
  - 60 ans ou plus : la course progresse de +5 % par semaine au plus au lieu de +10 % (aussi sous 10 km par semaine, au lieu de +20 %). Le reste de l'entraînement est le même à tout âge.
- **Source** : docs/nutrition.md R1 pour les 18 ans. Décision fondateur, 12 déc. 2026 (date de naissance). Pourquoi (décision fondateur, 18 déc. 2026) : tendons et os s'adaptent plus lentement avec l'âge, la course monte donc moitié moins vite.
- **Écran** : onboarding.
- **Code** : `src/screens/Onboarding.tsx` (étape `age`), `src/engine/nutrition.ts` (`ADULT_AGE`), `src/store.tsx` (`migrateAge`), `src/engine/coach.ts` (`olderOf`, `OLDER_AGE`), `src/engine/plan.ts` (`RUN_UP`, `runRate`).

### SEC-11 · Protections des débutantes
- **Quand** : niveau débutant, ou départ sous 10 km de course par semaine pour la course.
- **Le coach fait** :
  - Course facile seulement pendant le 1er bloc, avec 4 accélérations (COU).
  - Course-marche quand la membre ne court pas 30 min sans s'arrêter (COU).
  - 3 séries sur les mouvements principaux au lieu de 4 (MUS).
  - Départ léger : barre vide ou petits haltères (MUS, ECH).
  - 1 répétition de fractionné en moins, 4 répétitions en décharge (CHG-05).
  - HYROX : 1 tour de moins, environ 60 % des répétitions d'ateliers (COU).
  - Pas de bloc de force (4 à 6 répétitions) : toujours des blocs de volume (MUS).
  - Pas d'offre de course en plus (COU).
  - Décharge complète dès le 1er bloc (CHG-03).
- **Source** : lettre Hybridman ("New to running? Easy runs only for 4 weeks"). Décision fondateur, 16 déc. 2026.
- **Écran** : Plan, séance.
- **Code** : `src/engine/plan.ts` (`hardWeek`, `lowStart`, `setsFor`, `blockKind`, `intervalsPlan`, `stationsPlan`, `extraRunOffer`).

### SEC-12 · Espacement des séances dures
- **Quand** : le coach place les séances de la semaine, ou la membre en déplace une.
- **Le coach fait** : ces règles relèvent du planning, détail dans le domaine SEM.
  - 48 h entre jambes lourdes et fractionné, dans les 2 sens. Sinon le fractionné devient un footing de 30 min au plus : "A hard run needs 48 h from heavy legs."
  - Jamais le même groupe musculaire 2 jours de suite. Pas de jambes le lendemain d'une sortie longue.
  - 72 h plutôt que 48 h entre 2 séances du même groupe musculaire, quand la semaine le permet.
  - 2 séances le même jour : course d'abord, musculation au moins 6 h après (musculation d'abord si la force est la priorité).
  - Semaine de course : pas de jambes lourdes dans les 3 jours avant (CMP).
  - Une séance épinglée qui casse une règle : une ligne bleue, jamais de blocage.
- **Source** : lettres Hybridman "lifting-and-running-same-week" et "lift-or-run-first". Décisions fondateur, 13 et 16 déc. 2026.
- **Écran** : Plan, "Build your own", "Edit session".
- **Code** : `src/engine/plan.ts` (`pairPenalty`, `weekScore`, `weekClashes`, `weekPlan`), `src/engine/edits.ts` (`editWarning`).

### SEC-13 · Pas de rattrapage
- **Quand** : une séance est manquée.
- **Le coach fait** : il la déplace sur un jour libre de la semaine, ou retire la séance la moins importante. Il ne met jamais 2 séances le même jour.
  - Note : "No catch-up: stacking sessions raises injury risk more than it builds fitness."
  - La membre peut, elle, mettre 2 séances le même jour. Ligne bleue : "Recovery takes longer when sessions stack."
  - Détail de la réorganisation : domaine SEM.
- **Source** : Non précisée dans le code.
- **Écran** : Today (note "week adjusted"), Plan.
- **Code** : `src/engine/plan.ts` (`reconcile`), `src/engine/edits.ts` (`editWarning`).

### SEC-14 · Plafonds chiffrés
- **Quand** : toujours. Ces plafonds limitent ce que le coach ou la membre peuvent ajouter.
- **Le coach fait** :
  - Une course jamais plus de 10 % plus longue que la plus longue des 30 derniers jours, 20 min au minimum (COU).
  - Minutes de course de la semaine : +10 % au plus, +20 % sous 10 km par semaine, +5 % à 60 ans ou plus, +0 % pendant une grossesse (COU, SEC-09, SEC-10).
  - Charge d'entraînement de la semaine : +10 % sur son historique, 24 points au plus (COU).
  - Budget de récupération selon les jours (CHG-10).
  - "Edit session" : 1 à 8 séries par mouvement. Ligne bleue au-delà de 25 % de séries en plus que le plan du coach, ou de plus de séances que de jours d'entraînement.
  - Période "This week is different" : 28 jours au plus (CHG-13).
  - Une charge de décharge ne descend jamais sous la barre vide (CHG-03).
- **Source** : Frandsen 2025 (une course plus longue de 10 à 30 % augmente le risque de blessure de 64 %), Nielsen 2014. Décision fondateur, 16 déc. 2026 (charge).
- **Écran** : séance (notes "cap"), "Edit session".
- **Code** : `src/engine/plan.ts` (`SPIKE`, `RUN_UP`, `easyPlan`, `weekPlan`), `src/engine/load.ts` (`LOAD`), `src/engine/edits.ts` (`SETS_MAX`, `editWarning`), `src/engine/away.ts` (`AWAY_MAX_DAYS`).

### SEC-15 · Les données de santé restent sur le téléphone
- **Quand** : réponses de l'écran santé, données du corps (sexe, âge, taille, poids), check-in sous-alimentation, réponse "Sick" et jours de maladie (SEC-16), carte "Still tired" (CHG-16).
- **Le coach fait** :
  - Elles restent sur le téléphone, jamais dans les infos du support (commentaires du code).
  - Les réponses santé ne partent dans aucun appel réseau (commentaire de `HealthForm.tsx`).
  - L'écran santé et le check-in sont masqués à l'enregistrement de session (PostHog).
  - Une séance terminée n'envoie que son type à l'outil d'analyse : ni charges, ni séries, ni effort.
  - Maladie : le "Yes" (fièvre ou poitrine) et "Feeling better" n'envoient aucun événement. Le "No" lance la séance comme d'habitude (son type seul). `Profile.sick` et `Profile.stillTired` restent sur le téléphone (18 déc. 2026).
- **Source** : Non précisée dans le code (règle de confidentialité écrite dans les commentaires).
- **Écran** : onboarding et Profile ("Stays on this phone.").
- **Code** : `src/ui/HealthForm.tsx`, `src/ui/CheckInForm.tsx`, `src/support.ts` (`metadataOf`), `src/screens/Workout.tsx`, `src/screens/RunSession.tsx`, `src/engine/types.ts` (`Profile.sick`).

### SEC-16 · Maladie
- **Quand** : la membre répond **Sick** ("A cold, the flu or a fever") au check-in avant la séance (CHG-09). L'app demande : "Fever or chest symptoms?"
  - "Yes" : "Fever, a cough, a tight chest or aching all over".
  - "No, above the neck only" : "A runny nose, sneezing or a sore throat".
- **Le coach fait** :
  - **Yes** : repos. La séance ne démarre pas. Aujourd'hui et les jours suivants, les séances prévues sont en pause ("Paused while you are sick. Nothing counts as missed."). Today affiche "Rest and recover" et un bouton "Feeling better", à toucher le 1er jour sans symptômes. Les séances en pause ne comptent jamais comme manquées.
  - **No** : la séance du jour devient facile.
    - Musculation : 2 séries par mouvement au plus, aucune hausse, les derniers mouvements retirés jusqu'à 30 min au plus. Chaque série à RPE 6 ou moins, 4 répétitions ou plus en réserve.
    - Course : footing de 30 min au plus à RPE 6 ou moins. Un fractionné devient un footing.
    - Consigne : "Feel worse once you start? Stop and rest: one session missed costs nothing."
  - **Retour après un Yes** : autant de jours faciles que de jours malades, 2 au minimum, à partir de "Feeling better". Pendant ces jours : aucune hausse de charge, le fractionné devient un footing.
  - **Reprise** : 7 jours pleins ou plus sans séance déclenchent aussi la reprise courte de CHG-11 (musculation 90 %, course 80 %, 1re séance de qualité au seuil avec 1 répétition de moins). Les 2 s'additionnent : jours faciles d'abord, rampe de reprise sur la semaine.
  - "Sick" n'est pas un signal de fatigue (CHG-06).
  - Pourquoi (décision fondateur, 18 déc. 2026) : jusqu'ici l'app n'avait aucune réponse pour une membre malade. La règle du cou (au-dessus du cou, effort léger ; fièvre ou poitrine, repos) se suit en 1 tap, et le retour passe par des jours faciles.
- **Source** : décision fondateur, 18 déc. 2026 (règle du cou, 30 min, RPE 6, jours faciles = jours malades, 2 au minimum). Aucune étude citée dans le code.
- **Écran** : check-in (4e réponse et question), Today (carte "Rest and recover", bouton "Feeling better"), Plan (séances "Paused while you are sick. Nothing counts as missed."), séance (notes "Sick, above the neck only: …", "No load increases: you are back from being sick. Easy days until …, then your plan picks up."), "How your plan works" (ligne "Sick").
- **Code** : `src/engine/adapt.ts` (`READINESS`, `SICK_ASK`, `SICK_MAX_MIN`, `sick`), `src/engine/coach.ts` (`sickPaused`, `easyOnly`, `SICK_EASY_MIN`, `RAMPS`, `firstQualityBack`), `src/engine/plan.ts` (`weekPlan`, `baseExercises`, `rawRunPlan`), `src/App.tsx` (check-in), `src/screens/Today.tsx`, `Profile.sick`.

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Douleur pendant la course-marche | Genou, cheville ou hanche : 30 % de répétitions en moins, même palier, consigne 3/10. La reprise ne change pas la course-marche. | SEC-05 |
| Douleur au dos, à l'épaule ou au coude | Les courses restent comme prévu. Seule la musculation est protégée. | SEC-05 |
| Douleur et reprise sur le même mouvement chargé | La plus légère des 2 l'emporte, sans cumul. Avant la pause 100 kg, reprise à 90 % et genou signalé : 80 kg, puce Protect. | SEC-04 |
| Douleur en semaine de décharge | Musculation : 80 % de la dernière charge sans douleur, sans cumul. En décharge planifiée (mêmes charges), la charge protégée reste la même et seules les séries sont divisées par 2 ; en décharge avancée, la même charge aussi, jamais 80 % de 80 %. Course : −30 % en plus de la baisse de décharge. | SEC-04, SEC-05, CHG-03 |
| Douleur qui dure plusieurs séances | 100 kg, douleur au genou : 80 kg à chaque séance protégée, jamais 64 puis 51. | SEC-04 |
| Zone libérée, décharge pendant l'étape | 80 % de la charge d'avant la douleur, pas 80 % de la charge protégée. | SEC-02, MUS-13 |
| Genou signalé, puis 2 séances du haut du corps | Elles ne sollicitent pas le genou : il reste protégé jusqu'à 2 courses ou séances de jambes sans douleur, ou 10 jours. | SEC-02 |
| Même zone signalée 8 jours après sa libération | Bandeau kiné tout de suite, au 2e signalement. | SEC-06 |
| Grossesse et course + ateliers HYROX | Efforts contrôlés au test de la parole, sans burpees. | SEC-09 |
| Malade avec fièvre, puis une semaine sans séance | Pause jusqu'à "Feeling better", puis jours faciles. 7 jours pleins ou plus sans séance : reprise courte (CHG-11) en plus. | SEC-16, CHG-11 |
| Malade au-dessus du cou un jour de fractionné | Footing de 30 min au plus à RPE 6 ou moins. | SEC-16 |
| Mouvement au poids du corps gardé malgré la douleur | 20 % de répétitions en moins : 12 pompes la dernière fois, 10 aujourd'hui. | SEC-04 |
| 1re fois sur un mouvement, zone douloureuse | Sans historique ni maximum connu, le départ léger s'applique sans baisse de 20 %. | SEC-04 |
| "Sore or in pain" au check-in | Aucune zone enregistrée : pas d'échange automatique, pas de compteur kiné. | SEC-07 |
| Bandeau kiné et autre message en même temps | Un seul message à la fois sur Today : changement d'unités et semaine réorganisée passent avant. | SEC-06 |
| Membre de 16 ou 17 ans | Même entraînement qu'une adulte. Seule la nutrition change. | SEC-10 |
| Grossesse cochée | Nutrition adaptée. Entraînement à 7/10 au plus, fractionné contrôlé, pas de sauts, course +0 %, avec un message sur Today, une fois : "Training while pregnant. Check your plan with your midwife or doctor before you train." | SEC-06, SEC-09 |
| Allaitement, bébé né il y a moins de 12 semaines | Course-marche au palier 1 et ligne périnée. "No" : rien ne change. Profil force seule : la question n'est pas posée. | SEC-09 |
| Membre de 62 ans | Course +5 % par semaine au plus. Musculation inchangée. | SEC-10 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | Mouvement au poids du corps gardé malgré une zone douloureuse : la note de séance dit "20% lighter", mais le code fait monter les répétitions comme d'habitude. Décision : 20 % de répétitions en moins (SEC-04) | Corrigé le 17 déc. 2026 |
| 2 | La consigne "stop the set if pain goes above 3 out of 10" est calculée pour chaque mouvement, mais l'écran de séance de musculation n'affiche pas ces lignes. L'aperçu dit seulement "pain-free range only". Décision : la 1re série du mouvement affiche la consigne (SEC-04) | Corrigé le 17 déc. 2026 |
| 3 | Reprise et douleur sur un même mouvement chargé : la baisse de 20 % pour douleur saute. coaching-engine.md ne le dit pas. Décision : la plus légère des 2 charges (SEC-04) | Corrigé le 17 déc. 2026 |
| 4 | coaching-engine.md (section 5) : course −30 % pour genou, cheville, hanche. La course-marche n'applique aucune baisse. Décision : la course-marche fait 30 % de répétitions en moins, même palier, avec la consigne 3/10 (SEC-05) | Corrigé le 17 déc. 2026 |
| 5 | Résumé de fin de séance, "How your plan works" et note de séance : zone protégée "until 2 sessions in a row are pain-free". Le code la libère aussi après 10 jours sans nouveau signalement. Textes alignés | Corrigé le 17 déc. 2026 |
| 6 | coaching-engine.md (section 10) : "Rare cases: illness, pregnancy, injury rehab. The app advises a professional." L'écran santé ne change que la nutrition. Aucun message ne parle d'entraînement pendant une grossesse. Décision : grossesse cochée, un message sur Today demande une fois de valider l'entraînement avec une sage-femme ou un médecin (SEC-06) | Corrigé le 17 déc. 2026 |
| 7 | La carte des zones de coaching-engine.md (section 5) oublie 7 exceptions : goblet squat, leg curl, rowing haltère, chest press machine, trap bar, hip thrust, planche. Carte complétée | Corrigé le 17 déc. 2026 |
| 8 | coaching-engine.md parle d'un "physio". L'écran dit "physical therapist". Doc alignée | Corrigé le 17 déc. 2026 |

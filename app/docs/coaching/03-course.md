# COU · Course

Le coach prépare chaque course de la semaine : sa durée, son allure, sa zone cardiaque et le nombre de répétitions.
Il fait grandir le volume pas à pas, avec 3 garde-fous : un plafond par semaine, un plafond par sortie et une charge d'entraînement qui suit ses 4 dernières semaines.
Les échauffements des courses sont décrits dans [01-echauffement.md](01-echauffement.md) (ECH-09) et ne sont pas répétés ici.

## Règles

### COU-01 · Les types de course
- **Quand** : un membre hybride a une course dans sa semaine.
- **Le coach fait** : chaque course a un type, une zone cible et un repère principal (cardio ou allure).
  - Footing (Easy run) : zone 2, "Conversational: you can speak full sentences". Le cardio commande, l'allure est un repère.
  - Sortie longue (Long run) : zone 2 du début à la fin. Le texte demande de ralentir ou marcher quand le cardio dépasse le haut de la zone.
  - Course de qualité : l'allure commande. Le texte dit d'ignorer le cardio pendant les répétitions (retard de 30 à 60 s).
  - Côtes : à l'effort, montée dure, retour en trottinant.
  - Lignes droites (strides) : 4 × 20 s rapides et souples, 60 s de marche entre chaque, à la fin d'un footing. Elles remplacent les 5 dernières minutes du footing.
  - Course-marche : pour qui ne court pas encore 30 min sans s'arrêter (COU-20).
  - Échauffement et retour au calme : voir ECH-09.
- **Source** : Seiler, 2010 (80 % du temps en endurance facile). Lettre Hybridman zone-2-vs-intervals.
- **Écran** : séance (écran de course), Plan, Today.
- **Code** : `src/engine/plan.ts` (`easyPlan`, `intervalsPlan`, `walkPlan`, `rawRunPlan`), `src/engine/quality.ts` (`qSpec`).

### COU-02 · Durée de base des footings et sorties longues
- **Quand** : chaque semaine de construction d'un bloc de 4 semaines.
- **Le coach fait** : la durée dépend de la semaine dans le bloc, du numéro du bloc, du niveau et de la priorité.
  - Footing : 30, 35, 35 min sur les 3 semaines de construction, +5 min par bloc terminé, +15 min au maximum.
  - Sortie longue : 45, 50, 55 min, +5 min par bloc terminé, +20 min au maximum.
  - Débutant : footing 5 min de moins, sortie longue 10 min de moins.
  - Ancien bloc de 5 semaines (membres d'avant la beta 12) : une 4e marche, footing 40 min, sortie longue 60 min.
  - Force d'abord : footing limité à 35 min (durée moins 5), sortie longue à 60 min (85 % de la durée), sauf pendant la préparation d'une course (CMP-06).
  - Course d'abord : footing +5 min, sortie longue +10 min.
  - Toutes les durées sont arrondies à 5 min, jamais sous 10 min.
- **Exemple** : intermédiaire équilibré, bloc 3, semaine 2 : footing 35 + 10 = 45 min.
- **Source** : lettre Hybridman lifting-and-running-same-week (bloc de 4 semaines). Durées : Non précisée dans le code.
- **Écran** : Plan, séance.
- **Code** : `src/engine/plan.ts` (`baseMins`, `buildStep`, `blockNum`).

### COU-03 · Point de départ : "How much do you run a week?"
- **Quand** : guide des chiffres, après la réponse "30 min or more" à "How long can you run non-stop?".
- **Le coach fait** : chaque réponse donne un volume en km, le milieu de la tranche.
  - "Not running now" 0 km, "Under 10 km" 7 km, "10 to 20 km" 15 km, "20 to 30 km" 25 km, "30 km or more" 35 km. "I don't know" : pas de point de départ.
  - En miles, les étiquettes changent (Under 6 mi, 6 to 12 mi, 12 to 18 mi, 18 mi or more), les km gardés sont les mêmes.
  - Les km deviennent des minutes avec l'allure facile : allure 5K × 1,27, sinon 6:30 par km.
  - Sous 10 km par semaine (en minutes) : le 1er bloc se court en footing avec lignes droites, comme un débutant (COU-04).
  - Dès que son volume dépasse la semaine type du coach, quelle que soit la réponse, footings et sorties longues sont multipliés par son rapport, entre 1 et 1,5. Puis footing 60 min au plus, sortie longue 120 min au plus. Les limites de priorité et de course s'appliquent après.
  - La semaine type compte footing 30 min, sortie longue 45 min, qualité 45 min, avec les écarts débutant et course d'abord.
  - Son volume sert aussi de référence au plafond hebdomadaire avant sa 1re course enregistrée (COU-11).
- **Exemple** : 5K en 25:00, réponse "10 to 20 km", équilibré 4 jours : 95 min déclarées pour 75 min de semaine type. Le footing passe de 30 à 40 min.
- **Source** : décision fondateur, 16 déc. 2026. Confirmé le 17 déc. 2026 : le code garde la règle du rapport.
- **Écran** : guide des chiffres.
- **Code** : `src/engine/guide.ts` (`VOL_ANSWERS`, `volLabel`, `volAnswer`, `guideSteps`), `src/engine/plan.ts` (`runStartMin`, `lowStart`, `volK`, `VOL_MAX`).

### COU-04 · Une course de qualité chaque semaine
- **Quand** : la semaine a une séance "Intervals" dans le plan.
- **Le coach fait** : cette séance devient la course de qualité de la semaine (COU-05).
  - Débutant, ou point de départ sous 10 km par semaine : tout le 1er bloc, la qualité devient un footing avec 4 lignes droites. Note : "Your first block: easy runs with 4 short strides."
  - La semaine d'affûtage et la semaine de course gardent leur qualité, même dans le 1er bloc.
  - Débutant : en équilibré 3 jours et en course d'abord 4 jours, la place de la qualité est un footing dès le départ.
  - Force d'abord : une séance de qualité seulement à 6 jours par semaine.
  - Après le 1er bloc, un débutant fait la qualité avec 1 répétition de moins.
- **Source** : lettre Hybridman zone-2-vs-intervals ("Keep 1 hard session"). "New to running? Easy runs only for 4 weeks". Décision fondateur, 16 déc. 2026.
- **Écran** : Plan, séance.
- **Code** : `src/engine/plan.ts` (`hardWeek`, `sessionsFor`, `rawRunPlan`).

### COU-05 · Choix et rotation de la qualité selon l'objectif
- **Quand** : une semaine de construction avec sa course de qualité.
- **Le coach fait** : la séance suit l'objectif de course. Elle tourne sur 2 blocs de 3 semaines de construction.
  - 5K : seuil, 4 × 4 min, côtes, puis 1 km à allure 5K, 4 × 4 min, 1 km à allure 5K.
  - 10K : seuil, 4 × 4 min, côtes, puis seuil, 4 × 4 min, 2 km à allure 10K.
  - Pourquoi (décision fondateur, 18 déc. 2026) : l'allure 5K est au-dessus du seuil (environ 95 % du VO2max), l'allure 10K juste au-dessus. Avec 1 séance qualité par semaine, chacune entraîne ce que la course demande. Le 1er bloc construit le moteur, le 2e colle à la course. Le sous-seuil (environ l'allure semi) reste pour le semi, le marathon, HYROX et sans course.
  - Semi-marathon : sous-seuil 10 min, seuil, 2 km à allure semi, puis sous-seuil 5 min, 4 × 4 min, 2 km à allure semi.
  - Marathon : allure marathon, sous-seuil 10 min, allure marathon, puis sous-seuil 10 min, seuil, allure marathon. Pas de 4 × 4 min.
  - HYROX, ATHX, DEKA FIT, DEKA MILE : 4 × 4 min, km à allure HYROX, sous-seuil 5 min, puis seuil, km à allure HYROX, 4 × 4 min.
  - Sans course (et DEKA STRONG) : 4 × 4 min, seuil, côtes, puis fartlek, sous-seuil 5 min, 4 × 4 min.
- **Les séances** (répétitions au bloc 1, maximum, récupération) :
  - 4 × 4 min : 4 rép., max 5, 3 min. 1 km : 5 rép., max 6, 2:30.
  - Seuil : 5 × 3 min, max 6, 1 min. Sous-seuil 5 min : 6 rép., max 7, 1 min. Sous-seuil 10 min : 3 rép., max 4, 1 min.
  - Allure marathon : 2 × 15 min, max 3, 2 min. Côtes : 8 × 1 min, max 10, descente 1:30. Fartlek : 8 × 1 min, max 10, 1 min.
  - 2 km allure 10K ou semi : 3 rép., max 4, 2 min. Km allure HYROX : 5 rép., max 7, 2 min.
- **Répétitions** : +1 par bloc terminé (+2 au maximum), sans dépasser le maximum. Débutant : 1 de moins. Jamais moins de 2.
- **Source** : Helgerud, 2007 (4 × 4 min, VO2max +7,2 % en 8 semaines). Barnes, 2013 (côtes). Daniels, 2014. Pfitzinger, 2020. Brandt, 2025 (HYROX). Décision fondateur, 16 déc. 2026.
- **Écran** : Plan, séance.
- **Code** : `src/engine/quality.ts` (`ROTATION`, `qSpec`, `qGoal`), `src/engine/plan.ts` (`qualityKind`, `intervalsPlan`).

### COU-06 · 80/20 compté en temps
- **Quand** : chaque course de qualité, sauf la semaine d'affûtage.
- **Le coach fait** : le temps de travail dur reste à 20 % au plus du temps de course de la semaine.
  - Le temps facile compte les autres courses de la semaine à leur durée réelle prévue : footings, sorties longues et courses ajoutées, après croissance par la charge et plafonds. Une course déjà faite compte sa durée enregistrée.
  - S'y ajoutent 20 min d'échauffement et de retour au calme, et les récupérations.
  - Quand la charge allonge les footings, le coach relit la qualité à chaque pas : la semaine reste sous le plafond hebdomadaire et sous la charge.
  - Une course lue seule, hors de sa semaine, prend les durées de base (courses ajoutées à 30 min).
  - Course + ateliers (CMP-13) : format fixe, sans réduction 80/20. Son temps de course et d'ateliers compte comme temps dur.
  - Trop de travail : 1 répétition de moins à la fois, jusqu'au minimum utile de la séance. Note : "N reps this week: hard running stays at 20% of your run time at most, 80% stays easy."
  - Sous le minimum : le coach essaie le seuil, puis les côtes. Si rien ne tient, footing avec 4 lignes droites et une note.
  - Le focus du membre (5K étoilé ou cible "Run faster") ajoute sa répétition après ce calcul.
- **Exemple** : équilibré 4 jours, semaine 1 : 30 min de footing. Le 4 × 4 min devient 3 × 4 min.
- **Source** : Seiler, 2010. Sylta, 2014. Rosenblat, 2025. Décision fondateur, 16 déc. 2026. Durées réelles : décision fondateur, 17 déc. 2026.
- **Écran** : séance (notes du coach), Plan.
- **Code** : `src/engine/quality.ts` (`HARD_SHARE`, `hardRoom`, `repWorkSec`), `src/engine/plan.ts` (`intervalsPlan`, `easyOfWeek`, `RunOpts.easyMin`, `weekPlan`, `hardMin`).

### COU-07 · Allures à partir du 5K
- **Quand** : le membre a un temps sur 5K.
- **Le coach fait** : chaque allure est un multiple de l'allure 5K (temps 5K divisé par 5).
  - Footing × 1,27. Sortie longue × 1,30. Échauffement et retour au calme × 1,30.
  - 4 × 4 min × 0,98. 1 km et fartlek × 1,00. Allure 10K × 1,04. Allure semi × 1,09. Allure marathon et HYROX × 1,15.
  - Seuil : × 1,07 pour un 5K en 20 min, jusqu'à × 1,04 pour un 5K en 35 min.
  - Sous-seuil : seuil × 1,03 (répétitions de 5 min) ou × 1,045 (répétitions de 10 min).
  - Côtes : à l'effort, sans allure.
  - Sans 5K : tout se court à l'effort et en zone. Texte : "No 5K time yet: run by effort. Add one in Profile and every pace becomes exact."
- **D'où vient le 5K** : guide des chiffres, Profile ("Recent 5K time", de 15:00 à 45:00), ou un résultat de course dans Progress avec "Update my run paces" (formule de Riegel, exposant 1,06).
- **Unités** : allures par km ou par mile. Les répétitions restent en mètres.
- **Source** : équations VDOT de Daniels, formule de Riegel. Vickers, 2016 (allure marathon à 1,15).
- **Écran** : séance, Profile, Progress, guide des chiffres.
- **Code** : `src/engine/quality.ts` (`thrK`, `qSpec`), `src/engine/guide.ts` (`fiveKPaces`), `src/engine/plan.ts` (`easyPlan`, `intervalsPlan`), `src/engine/metrics.ts` (`fiveKFrom`).

### COU-08 · Allure facile apprise
- **Quand** : le membre a au moins 1 footing ou sortie longue enregistré (plus de 0,5 km et plus de 10 min, hors course-marche et qualité).
- **Le coach fait** : le repère d'allure des footings vient de ses 3 dernières sorties faciles.
  - Chaque sortie : son allure réelle, +10 s par km si son cardio moyen a dépassé la zone 2. Sans cardio : +10 s si l'effort noté est de 6/10 ou plus.
  - Le repère est la moyenne de ces 3 allures.
  - Avec un 5K connu, il reste entre 85 % et 125 % de l'allure facile issue du 5K.
  - Sortie longue : ce repère × 1,02.
  - Texte : "the average of your last 3 easy runs, corrected by heart rate and effort."
- **Source** : Non précisée dans le code.
- **Écran** : séance.
- **Code** : `src/engine/coach.ts` (`learnedEasyPace`), `src/engine/plan.ts` (`easyPlan`).

### COU-09 · Zones cardiaques
- **Quand** : le membre a rempli Heart rate dans Profile.
- **Le coach fait** : il prend la méthode la plus personnelle disponible.
  - Test de 30 min (seuil) : zones à 65-84 %, 85-89 %, 90-94 %, 95-99 %, 100-106 % du cardio de seuil.
  - Repos et max (ou âge) : réserve cardiaque, 50-60 %, 60-70 %, 70-80 %, 80-90 %, 90-100 % de (max moins repos), plus le repos.
  - Âge seul : max = 208 moins 0,7 × âge, mêmes % du max. Écart annoncé : environ ±10 bpm.
  - Sans réglage : les zones se lisent au ressenti ("Conversational: full sentences" pour la zone 2).
  - La zone 2 sert aussi à COU-08 et COU-10.
- **Source** : Tanaka (âge), Karvonen (réserve), Friel (test de seuil), cités dans le code.
- **Écran** : Profile (Heart rate), séance.
- **Code** : `src/engine/hr.ts` (`zones`, `hrMethod`, `maxFromAge`, `ZONE_INFO`).

### COU-10 · Même durée quand le footing a semblé dur
- **Quand** : la semaine passée, un footing ou une sortie longue a eu un cardio moyen 5 bpm ou plus au-dessus de la zone 2, ou un effort de 7/10 ou plus.
- **Le coach fait** : la course garde la durée de base de la semaine passée, si elle était plus courte.
  - Note : "Same N min as last week: … Volume goes up once easy feels easy again."
  - Pas en semaine de décharge, ni en semaine 1 du plan.
  - Cette note bloque aussi la croissance par la charge (COU-14).
- **Source** : Non précisée dans le code.
- **Écran** : séance (note du coach).
- **Code** : `src/engine/plan.ts` (`easyPlan`, bloc "Hold").

### COU-11 · Plafond hebdomadaire du temps de course
- **Quand** : chaque semaine, sauf décharge, semaine de course, semaine après la course, reprise après une pause et course-marche.
- **Le coach fait** : le temps de course de la semaine reste sous un plafond.
  - Référence : le plus gros temps de course enregistré sur les 2 semaines précédentes. Il faut au moins 1 séance enregistrée la semaine passée.
  - Plafond : référence + 20 % si elle est sous 10 km par semaine (en minutes à son allure facile), + 10 % au-dessus.
  - Avant sa 1re course enregistrée : la référence est son volume déclaré (COU-03), qui grandit au même rythme chaque semaine. Sans réponse : pas de plafond.
  - Plancher : la semaine type du coach, ou 40 min si son point de départ est plus bas.
  - La qualité compte telle quelle. Les footings et sorties longues rétrécissent ensemble, jusqu'à 40 % de leur durée au minimum.
  - Note : "Run time capped at X this week: 10% above the Y you ran in a recent week."
  - Départ à zéro ("Not running now") : plafond de 40 min. Note : "Run time capped at 40 min this week: you start with short runs, and the cap grows with each run you log."
  - Après une course : tant que les 2 semaines lues contiennent la semaine de course ou une semaine de récupération, la référence devient la dernière semaine de construction complète avant la course × le facteur de récupération de la semaine (CMP-11). Note : "Run time capped at X this week, from your last full week before the race. Running builds back step by step."
  - Pourquoi (décision fondateur, 18 déc. 2026) : la référence lisait les 2 semaines légères autour de la course, et le plafond freinait le retour pendant environ 5 semaines.
- **Source** : Buist, 2008 (pas d'effet protecteur de la règle des 10 % chez les débutants). Nielsen, 2014 (moins de 30 % sur 2 semaines). Décision fondateur, 16 déc. 2026 (20 % sous 10 km).
- **Écran** : séance (note du coach).
- **Code** : `src/engine/plan.ts` (`runCap`, `postRaceRef`, `runRate`, `RUN_UP`, `LOW_KM`, `START_FLOOR`, `weekPlan`).

### COU-12 · Garde-fou sur une seule sortie
- **Quand** : un footing, une sortie longue ou une course ajoutée, dès qu'une course a été enregistrée dans les 30 derniers jours.
- **Le coach fait** : la sortie ne dépasse pas sa plus longue course des 30 derniers jours + 10 %, avec un plancher de 20 min.
  - Toutes les courses enregistrées comptent, qualité comprise. Une course-marche compte son temps de course (répétitions × durée de course, au plus celles du footing de l'étape) : 30 min à l'étape 8, sortie longue comprise.
  - Pourquoi (décision fondateur, 18 déc. 2026) : la course-marche ne comptait pas, et la 1re course continue après l'étape 8 n'avait aucune référence. Elle part maintenant des 30 min déjà courues.
  - La qualité n'est pas concernée.
  - Note : "X this time: 10% longer than your longest run of the last 30 days (Y) at most."
- **Source** : Frandsen, 2025 (5 200 coureurs : une sortie 10 à 30 % au-dessus de la plus longue des 30 jours augmente le risque de blessure de 64 %).
- **Écran** : séance (note du coach).
- **Code** : `src/engine/plan.ts` (`SPIKE`, `easyPlan`).

### COU-13 · Charge d'entraînement en points
- **Quand** : le membre a enregistré des séances sur 2 semaines différentes ou plus.
- **Le coach fait** : chaque séance compte effort × minutes. 150 unités font 1 point.
  - Course : l'effort noté (1 à 10). Sans note : footing 3, sortie longue 4, qualité 7.
  - Musculation : moyenne des efforts des exercices moins 1 (de 1 à 10), sinon 7. Sans durée, 45 min.
  - Historique : moyenne pondérée sur 4 semaines (poids 0,4 pour la semaine la plus récente).
  - Une semaine légère prévue (décharge, affûtage, semaine de course, semaine après) ne baisse pas l'historique. Une semaine sans entraînement le baisse.
  - Plafond de la semaine : historique × 1,10, 24 points au plus.
  - Au-dessus : footings et sorties longues raccourcissent, de 40 % au plus. Note : "Lighter runs this week: your training grows about 10% a week at most…"
  - Pas de calcul en décharge, affûtage, semaine de course, semaine après, reprise ou course-marche.
- **Source** : Foster, 2001. Williams, 2017. Impellizzeri, 2020 (le rapport charge récente sur charge longue n'est jamais utilisé pour prédire une blessure). 10 % et 24 points : décision fondateur, 16 déc. 2026, choix raisonnés.
- **Écran** : aucun pour la charge elle-même. La note apparaît dans la séance.
- **Code** : `src/engine/load.ts` (`LOAD`, `EFFORT`, `sessionLoad`, `loadHistory`, `loadCap`), `src/engine/plan.ts` (`weekPlan`, section charge).

### COU-14 · Croissance des footings par la charge
- **Quand** : la charge prévue reste sous le plafond (COU-13), un plafond hebdomadaire existe (COU-11) et ne coupe rien, priorité équilibrée ou course d'abord.
- **Le coach fait** : un même facteur allonge tous les footings et sorties longues encore sous leur maximum.
  - Le facteur utilise la marge de charge et la marge de temps de course. Il va de 1 à 3, appliqué seulement au-dessus de 1,05.
  - Maximum : footing 75 min, sortie longue 90 min, ou le plafond de sa course quand il est plus haut (semi 105, marathon 150).
  - Une course n'est jamais raccourcie par ce calcul. Le garde-fou d'une sortie (COU-12) s'applique après.
  - Pas de croissance avec une note "Hold", une reprise, une douleur, en décharge ou autour de la course.
  - Force d'abord garde ses courses courtes.
  - Invisible : ni note du coach, ni ligne d'allure. La course est juste plus longue. Une note n'apparaît que si une course est raccourcie.
  - La qualité relit ces minutes (COU-06) : la croissance garde la semaine sous le plafond et sous la charge.
- **Source** : décision fondateur, 16 déc. 2026 ("invisible pour le membre"), confirmé le 17 déc. 2026 ("invisible, powerful load mechanics").
- **Écran** : séance (durée).
- **Code** : `src/engine/plan.ts` (`GROW_MAX`, `growTop`, `weekPlan`, `easyPlan`).

### COU-15 · Courses plus longues pour les gros volumes
- **Quand** : le membre a couru 300 min par semaine ou plus en moyenne sur ses 4 dernières semaines (environ 60 km). Une semaine vide compte 0.
- **Le coach fait** : les maximums de COU-14 montent : footing 90 min, sortie longue 120 min. Un marathon garde 150 min.
  - Avec 5 courses, environ 440 min par semaine.
  - Les courses ajoutées partent de 30 min, puis grandissent avec la charge comme les autres, jusqu'à ces maximums.
- **Source** : décision fondateur, 16 déc. 2026 (étape 3), seuil raisonné. Frandsen, 2025 pour le garde-fou d'une sortie.
- **Écran** : séance.
- **Code** : `src/engine/plan.ts` (`GROW_BIG`, `bigRunner`, `growTop`).

### COU-16 · Course ajoutée, proposée d'abord
- **Quand** : toutes ces conditions sont réunies.
  - Hybride, équilibré ou course d'abord, pas débutant, plan construit par le coach (pas "Build your own"). Ces 2 exclusions valent aussi pour Profile (COU-18).
  - Après le 1er bloc, moins de 2 courses déjà ajoutées.
  - Toutes les courses prévues faites les 2 semaines précédentes.
  - Pas en décharge, affûtage, semaine de course, semaine après, reprise ou course-marche.
  - Ses courses sont au plus long : sortie longue à 5 min de son maximum (COU-14, COU-15). Sans sortie longue : chaque footing à 5 min de son maximum.
  - Ses autres footings font 50 min ou plus (45 min pour la 5e course).
  - Pas de "non" dans les 6 dernières semaines, et moins de 2 "non" au total.
- **Le coach fait** : une bannière Today "Ready for a 3rd run?", puis une fiche.
  - Le numéro suit ses courses du coach et ses courses déjà ajoutées : 2 courses, une 3e. 3 courses, une 4e. 1 course (course d'abord 3 jours), une 2e.
  - Fiche : "Your 2 runs are at their longest. From here, more running comes safely from one more run, not longer ones."
  - Jour libre : "From next week, <jour>: 30 min easy. It grows with you from there."
  - Jour partagé avec une musculation : "From next week, <jour>: 30 min easy, same day as your <séance>: run first, lift at least 6 hours later." Même consigne que la note de séance (SEM-07).
  - Prix du non : "Without it, your running stops growing." Puis "The coach asks again in 6 weeks, or add it in Profile", ou au 2e non : "You can add it later in Profile."
  - "Add the run" ajoute la course dès la semaine suivante. "Keep N runs" compte un non.
  - "Not now" sur la bannière ouvre la fiche, sans compter de non.
- **Source** : décision fondateur, 16 déc. 2026. Frandsen, 2025 (plus de courses plutôt que des courses toujours plus longues). Numéro et consigne du jour partagé : décision fondateur, 17 déc. 2026.
- **Écran** : Today.
- **Code** : `src/engine/plan.ts` (`extraRunOffer`, `EXTRA_ASK_AGAIN`, `EXTRA_NO_MAX`, `extraRunsPatch`, `baseRunCount`), `src/screens/Today.tsx` (bannière et fiche "extra", `ordinal`).

### COU-17 · Vie de la course ajoutée
- **Quand** : le membre a dit oui (Today) ou l'a ajoutée dans Profile.
- **Le coach fait** : un footing de plus, à partir de la semaine suivante.
  - Jour : un jour d'entraînement libre d'abord. Sinon après une séance de musculation, haut du corps d'abord, puis full body, puis jambes.
  - Jamais un jour qui a déjà une course, jamais 2 courses ajoutées le même jour. Sans jour possible, la séance est retirée de la semaine.
  - Elle commence à 30 min. Sa durée de base reste 30 min chaque semaine, puis elle grandit avec la charge comme les autres courses (COU-14).
  - Mêmes règles que les autres footings : décharge (20 min), affûtage, plafond hebdomadaire, garde-fou d'une sortie.
  - Ligne d'allure : "Your added run: it started at 30 min and grows with your training."
  - En force d'abord, les courses ajoutées disparaissent du plan (elles restent enregistrées). Même chose pour une débutante.
- **Source** : décision fondateur, 16 déc. 2026. Lettre Hybridman lifting-and-running-same-week (un footing peut suivre la musculation).
- **Écran** : Plan, Today, séance.
- **Code** : `src/engine/plan.ts` (`EXTRA_RUNS`, `EXTRA_MIN`, `placeExtras`, `phaseSessions`, `sessionsFor`, `easyPlan`).

### COU-18 · "Runs a week" dans Profile
- **Quand** : hybride, priorité équilibrée ou course d'abord, pas débutant, plan construit par le coach. Sinon la ligne est cachée, comme l'offre de COU-16.
- **Le coach fait** : 3 boutons : ses courses du coach, +1, +2.
  - Une course ajoutée commence la semaine suivante, à 30 min. Une course gardée garde sa 1re semaine.
  - Revenir à +0 retire les 2 courses ajoutées.
  - Tout choix ici efface les "non" de COU-16.
  - Ligne : "Your added run starts at 30 min easy, then grows with your training."
  - Le plafond hebdomadaire, la charge et le garde-fou d'une sortie s'appliquent toujours.
- **Source** : décision fondateur, 16 déc. 2026 (étape 3). Ligne cachée aux débutants : décision fondateur, 17 déc. 2026.
- **Écran** : Profile (Training).
- **Code** : `src/screens/Profile.tsx` (ligne "Runs a week"), `src/engine/plan.ts` (`extraRunsPatch`, `baseRunCount`).

### COU-19 · Réglage du fractionné
- **Quand** : une course de qualité de construction ou d'affûtage, après au moins 1 qualité enregistrée hors décharge.
- **Le coach fait** :
  - Les allures de qualité suivent l'entraînement depuis son dernier temps sur 5 km (19 déc. 2026) : 1,5 % plus rapides à chaque paire de qualités notées 6,5/10 ou moins, cumulées.
  - Dernière qualité notée 9,5/10 ou plus : 1 répétition de moins, et l'allure revient de 1,5 %. Note : "Your last intervals felt maximal: 1 fewer rep, 1,5 % de moins"
  - Plafond : 6 % plus rapide que le 5K tant qu'aucun nouveau 5K n'est noté. Note : "Log a 5K result to reset every pace."
  - Un nouveau temps sur 5 km (Progress, Profile, guide) remet le compte à zéro (`fiveKAt`).
  - Une qualité faite en footing ne compte pas. Exemple : 4 qualités faciles de suite → allures 3 % plus rapides (avant : 1,5 %, puis retour à 0 dès une séance à 7/10).
- **Source** : Non précisée dans le code. Cumul : audit du 19 déc. 2026, les allures restaient figées sur le 5K de l'inscription.
- **Écran** : séance (note du coach).
- **Code** : `src/engine/coach.ts` (`intervalTune`, `PACE_STEP`, `PACE_MAX`), `src/engine/plan.ts` (`intervalsPlan`), `src/store.tsx` (`fiveKAt`).

### COU-20 · Course-marche
- **Quand** : réponse "10 to 30 min" ou "Under 10 min" à "How long can you run non-stop?", au guide des chiffres ou dans Profile.
  - Profile pose la même question, avec les 4 mêmes réponses : "30 min or more", "10 to 30 min", "Under 10 min", "I don't know".
  - Dans Profile, la réponse change seulement la course-marche. Son temps sur 5K reste.
  - Un profil d'avant le guide lit son ancien choix : "Not yet" devient "10 to 30 min", "Yes" devient "30 min or more".
- **Le coach fait** : toutes les courses deviennent de la course-marche, en 8 étapes (course, marche, répétitions).
  - 1 min, 1:30, × 8 · 1:30, 1:30, × 8 · 2 min, 1 min, × 8 · 3 min, 1 min, × 6.
  - 5 min, 1 min, × 5 · 8 min, 1 min, × 3 · 10 min, 1 min, × 3 · 15 min, 1 min, × 2.
  - Sortie longue : 30 % de répétitions en plus. Décharge : 25 % de répétitions en moins (2 au minimum), même étape.
  - 5 min de marche rapide avant, 5 min de marche après.
  - 2 séances notées 6/10 ou moins à l'étape en cours : étape suivante. Une séance à 9/10 ou plus : 1 étape en arrière.
  - Après l'étape 8 : 4 semaines de transition, puis le plan complet.
    - La fin de la semaine de l'étape 8 compte comme semaine 1. Les 4 semaines de transition sont 4 semaines complètes.
    - Semaine 1 : footings et sorties longues à 30 min sans s'arrêter.
    - Semaines 2 à 4 : chaque course grandit de 10 % au plus par le garde-fou d'une sortie (COU-12) : 30, 33, 36 min. Le plan type reste le plafond, 30 min au minimum.
    - Pas de qualité pendant les 4 semaines, quel que soit le niveau en musculation : footing avec 4 lignes droites. Note : "Week N of 4 after run-walk: an easy run with 4 short strides. Your legs get used to running non-stop before the first quality run."
    - Pourquoi (décision fondateur, 18 déc. 2026) : après l'étape 8, la membre recevait tout le plan d'un coup, avec la qualité pour une non-débutante. Le pont laisse les jambes s'habituer à courir sans pause.
- **Source** : logique Couch-to-5K (environ 8 semaines jusqu'à 30 min), citée dans coaching-engine.md.
- **Écran** : séance, Plan, Profile, guide des chiffres.
- **Code** : `src/engine/coach.ts` (`WALK_STAGES`, `walkStage`, `walkBridge`, `BRIDGE`, `walkRunSec`), `src/engine/plan.ts` (`walkPlan`, `rawRunPlan`, `easyPlan`), `src/engine/guide.ts` (`runAnswer`, `RUN_ANSWERS`, `RUN_ANSWER_LABEL`), `src/screens/Profile.tsx`.

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Qualité la veille, le jour ou le lendemain de jambes lourdes | Elle devient un footing de 30 min au plus, avec la raison | Planning de la semaine (SEM) |
| Course et musculation le même jour | Footing : musculation d'abord, footing juste après ou plus tard. Course d'abord avec jambes : footing d'abord, 30 min au plus. Qualité, course + ateliers, sortie longue : course d'abord, musculation 6 h après au moins (force d'abord : musculation d'abord) | SEM-07 |
| Check-in "Tired" ou "Sore" avant une qualité | Elle devient un footing complet en zone 2 | CHG |
| Check-in "Tired" ou "Sore" avant un footing | 75 % de la durée. Le résumé suit : "1h15 long run" devient "56 min long run" | CHG |
| Check-in sur une course-marche | Rien ne change, le texte conseille de marcher plus longtemps | COU-20 |
| Douleur genou, cheville ou hanche récente | Qualité en footing, footings 30 % plus courts | SEC |
| Reprise après 12 jours ou plus | Qualité en footing 1 ou 2 semaines, durée de 40 à 85 % | CHG |
| Décharge prévue | Courses 35 % plus courtes (25 % sous 150 min par semaine), footing 20 min et sortie longue 30 min au minimum. Qualité : 4 à 8 × 400 m à allure 5K | CHG |
| Décharge avancée par la fatigue | Courses 40 % plus courtes, qualité en footing avec 4 lignes droites, puis 10 % de moins la semaine suivante | CHG |
| "Not running now" au guide | Plafond de 40 min par semaine jusqu'à la 1re course enregistrée : sorties de 10 à 20 min. La note dit "you start with short runs" | COU-03, COU-11 |
| Aucune séance enregistrée la semaine passée | Pas de plafond hebdomadaire cette semaine. Le garde-fou d'une sortie reste | COU-11 |
| Musculation enregistrée mais aucune course la semaine passée | Plafond au niveau de la semaine type, texte "Your recent runs were missed" | COU-11 |
| Course-marche | Pas de plafond hebdomadaire, pas de charge, pas de garde-fou d'une sortie, pas de course ajoutée. Après l'étape 8 : 4 semaines de transition sans qualité | COU-20 |
| Changement d'objectif | Semaines de rampe : toutes les courses rétrécissent pour tenir le plafond de rampe (50 % au minimum) | CHG |
| Membre en miles | Allures par mile, répétitions en mètres | COU-07 |
| Aucun 5K connu | Allures à l'effort, distances estimées à 6:30 par km | COU-07 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | La bannière et la fiche Today disent "Ready for a 4th run?" et "Your 3 runs" en dur. Avec 2 courses (équilibré 4 jours, course d'abord 4 jours), la course ajoutée est la 3e. Profile affiche le bon nombre | Corrigé le 17 déc. 2026 |
| 2 | coaching-engine.md : le volume déclaré agrandit les courses seulement à "30 km or more". Le code les agrandit dès que le volume dépasse la semaine type (15 km : footing 30 → 40 min) | Corrigé le 17 déc. 2026 |
| 3 | coaching-engine.md : la croissance par la charge se fait "with no note". La ligne d'allure de la séance dit pourtant "A little longer than the base plan: your last 4 weeks show you are ready for it." | Corrigé le 17 déc. 2026 |
| 4 | La fiche de course ajoutée dit "after your upper body". Le même jour, la note de séance dit "run first, lift at least 6 hours later" et la course passe en premier | Corrigé le 17 déc. 2026 |
| 5 | La proposition de course ajoutée exclut les débutants et "Build your own". coaching-engine.md ne le dit pas. La ligne "Runs a week" de Profile s'affiche aux débutants | Corrigé le 17 déc. 2026 |
| 6 | coaching-engine.md décrit la course-marche après "Not yet" à "Can you run 30 minutes without stopping?". Le guide demande "How long can you run non-stop?" (4 réponses). Profile garde "Run 30 min non-stop: Yes / Not yet" | Corrigé le 17 déc. 2026 |
| 7 | "Not running now" : le plafond reste à 40 min par semaine tant qu'aucune course n'est enregistrée (sorties de 10 à 20 min). La note dit "you run about 0 min a week now" | Corrigé le 17 déc. 2026 |
| 8 | Le calcul 80/20 compte les footings et sorties longues à leur durée de base : il ignore les courses ajoutées, la croissance par la charge et les plafonds | Corrigé le 17 déc. 2026 |
| 9 | Check-in "Tired" sur une course de 60 min ou plus : le résumé remplace les premiers chiffres. "1h15 long run" devient "56h15 long run" | Corrigé le 17 déc. 2026 |
| 10 | Le glossaire dit "Intervals: Short fast reps … They raise your speed." Les qualités incluent aussi 3 × 10 min sous le seuil et 2 × 15 min à allure marathon | Corrigé le 17 déc. 2026 |
| 11 | Plan ("How your plan works") dit que les qualités "rotate every week". Le code tourne sur les 3 semaines de construction, la décharge a ses 400 m, l'affûtage sa séance de course | Corrigé le 17 déc. 2026 |
| 12 | `sessionFocus` (plan.ts) dit "Speed: … at your 5K race pace" pour toute qualité. Aucun écran ne l'utilise plus | Corrigé le 17 déc. 2026 |
| 13 | La durée de base d'une course ajoutée reste 30 min chaque semaine. coaching-engine.md dit "It grows with her load like the others" sans préciser qu'elle repart de 30 min | Corrigé le 17 déc. 2026 |

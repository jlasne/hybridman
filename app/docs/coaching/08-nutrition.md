# NUT · Nutrition

Le coach donne une cible de calories et une cible de protéines par jour, calculées depuis le corps de la membre, les séances prévues de la semaine et son objectif corporel.
Les règles de sécurité passent avant tout calcul et peuvent bloquer un déficit, jamais en créer un.

Ordre de calcul : qui reçoit un chiffre (NUT-01) → dépense (NUT-02, NUT-03, NUT-04) → objectif et rythme (NUT-05 à NUT-07) → planchers (NUT-08) → protéines et autres nutriments (NUT-09, NUT-10) → affichage et suivi au quotidien (NUT-11 à NUT-15) → contrôles et compétitions (NUT-16 à NUT-18).

## Règles

### NUT-01 · Qui reçoit un chiffre
- **Quand** : à chaque calcul, avant toute formule.
- **Le coach fait** : il applique les exclusions dans cet ordre, la 1re nomme le cas.
  - Pas de taille, poids ou âge valides (âge 10 à 100, taille 120 à 230 cm, poids 30 à 300 kg) : aucun chiffre, "Add your weight, height and age in Profile to see your calorie and protein targets."
  - Moins de 18 ans : pas de calories, pas d'objectif, pas de pesées. Protéines seulement, après la question santé.
  - Question santé pas encore répondue : maintien seulement, sans protéines. Elle est reposée à chaque nouvel objectif de perte.
  - Enceinte : aucun chiffre, aucune protéine, aucun objectif.
  - Trouble alimentaire (actuel ou passé) : pas de déficit, pas d'objectif, calories cachées par défaut, protéines en fourchette.
  - Maladie rénale : pas de déficit, protéines cachées. Une prise de poids reste possible.
  - Allaitement : maintien, ni déficit ni surplus, plus une note "+330 kcal (6 premiers mois) ou +400 (mois 6 à 12)".
  - Diabète sous traitement ou régime suivi par un médecin : maintien jusqu'à "My doctor said OK".
  - Perte de poids sous l'IMC plancher (20, ou 22 dès 70 ans), actuel ou visé : objectif refusé, maintien. Aucun minimum n'est proposé.
  - Sur Fuel, une exclusion affiche sa phrase du moteur et un bouton par action attendue : "Answer the health question", "Start the check-in", "My doctor said OK", "Add my body numbers". Objectif refusé sans autre action : "Change my goal".
  - Saisie des repas fermée (trouble alimentaire, moins de 18 ans, grossesse) : la même carte, avec les chiffres que le moteur garde (protéines en fourchette, par exemple).
  - Trouble alimentaire : la carte des numéros d'écoute suit, aussi quand les cibles sont coupées dans Profile.
- **Source** : R1 et section 3 de `nutrition.md` (AAP 2016, GLIM 2019, KDIGO 2024, Dietary Guidelines 2020 à 2025, IOM 2009).
- **Écran** : onboarding (question "Any of these?"), Profile ("Health answers", "My doctor said OK"), Fuel (carte d'exclusion, fenêtre de la question santé, carte des numéros d'écoute).
- **Code** : `src/engine/nutrition.ts` (`nutritionTarget`, `ADULT_AGE`, `BMI_FLOOR`, `BMI_FLOOR_70`, `goalAllowed`), `src/engine/fuel.ts` (`healthPatch`, `fuelNotice`, `NOTICE_ACT`, `cellsOf`), `src/engine/food.ts` (`foodGate`), `src/ui/FuelCard.tsx` (`Notice`, `Helpline`), `src/screens/Fuel.tsx`.

### NUT-02 · Dépense de base
- **Quand** : à chaque calcul.
- **Le coach fait** :
  - Métabolisme de repos : formule ten Haaf (construite sur des athlètes) pour intermédiaire et avancé, Mifflin-St Jeor pour débutante. "Show me both" (anciens comptes) : moyenne homme et femme.
  - Vie quotidienne = repos × 1,4 (ten Haaf) ou × 1,5 (Mifflin).
  - Réglage "Outside training, I'm mostly" : assise +0, debout une partie du jour +0,15, debout la plupart du jour +0,3.
  - Poids utilisé : la tendance si une pesée date de 14 jours ou moins, sinon un poids prédit au rythme prévu.
- **Source** : R2 et R3 (O'Neill 2023, Frankenfield 2005, FAO/WHO/UNU 2001, NASEM 2023).
- **Écran** : Profile ("Daily fuel").
- **Code** : `src/engine/nutrition.ts` (`bmr`, `tenHaaf`, `mifflin`, `palBase`, `PAL_TEN_HAAF`, `PAL_MIFFLIN`, `ACTIVITY_ADD`, `FRESH_DAYS`).
- **Exemple** : homme, 30 ans, 180 cm, 88 kg, intermédiaire : repos 2 085 kcal, vie quotidienne 2 900 kcal.

### NUT-03 · Les séances de la semaine, réparties sur 7 jours, sans déficit les grosses journées
- **Quand** : à chaque calcul, à partir des séances prévues de la semaine.
- **Le coach fait** :
  - Il ajoute seulement ce que chaque séance brûle au-dessus de la vie quotidienne : jambes et full body 5 MET, haut du corps 3,5 MET, course 1 kcal par kg et par km (marche 0,6), moins la part déjà comptée.
  - Le total de la semaine est divisé par 7 : un jour d'entraînement et un jour de repos ont le même maintien.
  - Grosse journée (90 min de course prévues ou plus ce jour-là, ou 2 séances le même jour) en période de perte : pas de déficit ce jour-là, la cible est le maintien de la semaine (calculé comme aujourd'hui, depuis les séances figées le lundi). Les autres jours gardent le déficit habituel, rien n'est reporté sur eux. L'écran montre toujours un seul chiffre : celui du jour. Planchers et exclusions inchangés. La perte attendue par semaine ne compte que les jours avec déficit, pour que les pesées (NUT-14) ne reportent pas l'écart sur les autres jours. La date d'objectif, le premier palier, la courbe du plan (Weight), la projection des objectifs, le contrôle de compétition et l'estimation des écrans d'objectif suivent la même règle (18 déc. 2026) : perte de la semaine × (7 − grosses journées) / 7, avec les grosses journées de la semaine en cours. 2 grosses journées : objectif environ 7/5 plus loin. Sur Fuel : "Big training day: no cut today, you eat at maintenance to fuel it." Dans "Why this number" : "Today is a big training day: no cut. Other days: {cut} kcal less, so about {T} kcal."
  - Pourquoi (décision fondateur, 18 déc. 2026) : une longue sortie ou une double journée en déficit vide les réserves et gâche la séance. On mange au maintien ces jours-là sans compenser ailleurs : la perte est un peu plus lente, l'entraînement est protégé.
  - Semaine d'inscription : les séances de la semaine 1. Semaine de course : la course est ajoutée (allure de footing, ateliers HYROX comptés à 7,5 MET pendant 0,55 h). Compétitions de force et physique : rien d'ajouté.
  - Pas de "calories brûlées" de la montre, pas de bonus après l'effort.
- **Source** : R4, R5, R6 (Compendium 2024, ACSM, Hall 2011, Brandt 2025).
- **Écran** : Fuel (la cible du jour).
- **Code** : `src/engine/nutrition.ts` (`weekLoads`, `loadKcal`, `exerciseKcalPerDay`, `MET`, `RUN_KCAL_KG_KM`, `STATION_MET`, `HEAVY_RUN_MIN`, `nutritionTarget` : `bigToday`, `cutDays` ; `cutShareOf`, `projectKg`, `weeksTo`, `weekCutShare`).
- **Exemple** : le même homme, équilibré 4 jours : +250 kcal par jour, maintien 3 150 kcal. En force seule 3 jours : +150, maintien 3 050. En perte de 500 kcal, un jour avec une sortie longue de 1h45 : environ 3 150 ce jour-là, environ 2 650 les autres jours.

### NUT-04 · Le chiffre est figé le lundi
- **Quand** : la 1re ouverture de l'app dans une nouvelle semaine.
- **Le coach fait** :
  - Il enregistre les séances prévues de la semaine. Une séance manquée, déplacée ou une décharge avancée ne baisse jamais la cible.
  - Un changement d'entraînement fait par la membre relit la semaine tout de suite : mode, jours, niveau, matériel, temps au 5K, priorité, course, cible, focus, remplacements de mouvements, date de départ.
  - Depuis le 17 déc. 2026, aussi : "Build your own", une course ajoutée, "Edit" puis "All next ones", "This week is different", les km par semaine, une 1re séance déplacée, la rampe d'un nouvel objectif.
  - Une semaine différente posée en cours de semaine baisse donc sa cible tout de suite.
  - "Just this session" reste dans la semaine en cours et n'est jamais relu : une séance déplacée ou retirée ne baisse pas la cible.
  - Un changement de poids ou d'objectif met aussi la cible à jour en cours de semaine.
- **Source** : R4 (`nutrition.md`, "Dropped or moved sessions never lower the number", après revue).
- **Écran** : aucun écran propre (automatique).
- **Code** : `src/engine/fuel.ts` (`freezePatch`, `planKey`, `PLAN_FIELDS`), `src/App.tsx`, `src/screens/Profile.tsx`.

### NUT-05 · Objectif corporel et poids visé
- **Quand** : onboarding ("Your body goal?" puis "Your goal weight?"), Profile ("Your body goal") ou Fuel (carte du poids).
- **Le coach fait** :
  - 3 choix : "Lose fat", "Build muscle", "Maintain my weight". "Maintain" n'enregistre aucun poids visé.
  - Sens choisi d'après le poids du jour où l'objectif est posé : à 2 % près, c'est du maintien.
  - Onboarding, Profile et Fuel ont les mêmes contrôles, dans une seule fenêtre de code. Cadran d'un seul côté, départ à 5 % du poids, prise de 20 kg au maximum.
  - Refus sous l'IMC plancher : "That goal is below the range we support for your height." Puis bande de 2 % et interrupteur de compétition (NUT-18).
  - Durée estimée au rythme réellement donné (`goalEstimate`). Onboarding : 250 kcal les 3 premières semaines, puis le rythme plein. Exemple, de 88 à 82 kg : "About 16 weeks: 0.2 kg a week for 3 weeks, then 0.4 kg."
  - Profile et Fuel : les pesées de la membre. Sans pesées : "About 27 weeks at 0.2 kg a week. Daily weigh-ins allow up to 0.4 kg."
  - Le sens tient jusqu'à ce que le poids franchisse le but, puis maintien : "You reached your goal: you eat at maintenance to hold it."
  - Un nouvel objectif repart de zéro : date et poids de départ du jour, pause levée, question santé et check-in reposés pour une perte.
  - Objectif à plus de 10 % sous le poids de départ : 1re étape à 90 % du poids de départ.
  - L'objectif corporel ne change aucune séance.
- **Source** : R7 (Barakat 2020). Bande de 2 % : `nutrition.md` la marque UNSOURCED.
- **Écran** : onboarding, Profile, Fuel.
- **Code** : `src/engine/nutrition.ts` (`pickMode`, `MODE_BAND`, `goalEstimate`, `goalEstimateLine`, `NEW_MEMBER_FEEDBACK`), `src/engine/fuel.ts` (`goalPatch`, `bodyPatch`), `src/ui/GoalSheet.tsx` (`BodyGoal`, la seule fenêtre d'objectif, ouverte depuis Profile et Fuel), `src/screens/Onboarding.tsx` (étapes `goaldir`, `goalkg`).

### NUT-06 · Rythme de perte
- **Quand** : objectif de perte, sans exclusion, check-in fait.
- **Le coach fait** :
  - Déficit = 0,5 % du poids par semaine × 1 100 kcal, gardé entre 250 et 500 kcal par jour.
  - Pesées hebdomadaires pas activées, ou pas de pesée depuis 14 jours : 250 kcal au maximum ("Without regular weigh-ins, we keep the cut small.").
  - Pesées activées mais couvrant moins de 21 jours : 250 kcal ("We keep the cut small until your weigh-ins cover 3 weeks.").
  - Course de 8 à 2 semaines (équilibré et course d'abord) : 250 kcal pour 5K, 10K et courses hybrides, 0 pour semi et marathon.
  - Semaine d'affûtage, semaine de course et semaine d'après : 0.
  - Force d'abord : déficit normal jusqu'à l'affûtage.
  - Date de l'objectif : le poids avance semaine par semaine au rythme réel. Sans pesées : 250 kcal tout du long. Pendant l'attente de 21 jours : 250 kcal les semaines restantes, puis le déficit plein.
  - Guide Fuel ("Pace") : "About 0.5% a week", 500 kcal au maximum, 250 sans pesées, "too fast" au-delà de 0,9 %, pause au-delà de 1 %.
- **Source** : R8 (Garthe 2011, Helms 2014, ACSM/AND/DC 2016). Règle des 21 jours : revue L4, OK fondateur, 5 déc. 2026.
- **Écran** : Fuel, onboarding (durée estimée).
- **Code** : `src/engine/nutrition.ts` (`deficitPlan`, `weeksTo`, `goalPace`, `LOSS_RATE`, `DEFICIT_MIN`, `DEFICIT_MAX`, `NO_FEEDBACK_DEFICIT`, `RACE_BLOCK_DEFICIT`, `LONG_RACES`), `src/screens/fuelGuide.ts`.
- **Exemple** : homme de 88 kg, objectif 82 kg, sans pesées : 2 900 kcal (déficit 250). Avec 3 semaines de pesées : 2 650 kcal (déficit 500, plafonné).

### NUT-07 · Rythme de prise
- **Quand** : objectif de prise, sans exclusion.
- **Le coach fait** :
  - Surplus = taux × poids × 1 100 kcal, 480 kcal par jour au maximum.
  - Taux par semaine : 0,5 % débutante, 0,35 % intermédiaire, 0,25 % avancé.
  - 0 pendant l'affûtage, la semaine de course et la semaine d'après.
  - Le guide Fuel et la durée estimée utilisent ce taux par niveau (`goalPace`).
- **Source** : R9 (Iraki 2019, Helms 2023, Slater 2019).
- **Écran** : Fuel.
- **Code** : `src/engine/nutrition.ts` (`surplusPlan`, `GAIN_RATE`, `SURPLUS_MAX`).
- **Exemple** : homme de 88 kg intermédiaire, objectif 95 kg : +350 kcal, 3 500 kcal par jour.

### NUT-08 · Planchers de sécurité
- **Quand** : un déficit est calculé, ou une correction des pesées fait baisser la cible.
- **Le coach fait** :
  - Plancher = le plus haut de 3 valeurs : 1 200 kcal (formule femme) ou 1 500 (homme ou "both") · 30 kcal par kg de masse maigre + coût brut des séances / 7 · (4 × protéines + 4 × 3 g/kg de glucides) / 0,8, pour garder 20 % de lipides.
  - Masse maigre : graisse estimée (Deurenberg) moins 8,2 points, 5 % au minimum. Un "Body fat %" saisi dans Profile peut seulement la relever.
  - Sous le plancher, le déficit rétrécit. S'il reste moins de 250 kcal : maintien, "Your training needs all of it".
  - Une correction négative des pesées ne passe jamais sous le plancher.
  - Le plancher n'est jamais affiché.
- **Source** : R10 (IOC REDs 2023, ACSM/AND/DC 2016, AHA/ACC/TOS 2013, Deurenberg 1991).
- **Écran** : aucun (calcul interne), Profile ("Body fat").
- **Code** : `src/engine/nutrition.ts` (`ffmFor`, `EA_FLOOR`, `ABS_FLOOR_FEMALE`, `ABS_FLOOR_MALE`, `CARB_FLOOR`, `FAT_SHARE`, `FLOOR_SE`).

### NUT-09 · Protéines
- **Quand** : la question santé est répondue, sans maladie rénale ni grossesse.
- **Le coach fait** :
  - 2,2 g par kg pendant un déficit, 1,8 g par kg sinon, arrondi à 5 g.
  - Poids de référence : le plus bas entre le poids et le poids à IMC 30.
  - Trouble alimentaire : une fourchette (1,6 à 2,2 g/kg, ou 1,8 à 2,4 en déficit), pas de chiffre seul.
  - Sur Fuel, la zone du jour va de 90 % à 115 % de la cible.
- **Source** : R11 (Morton 2018, Kato 2016, ISSN 2017, Weijs 2024).
- **Écran** : Fuel.
- **Code** : `src/engine/nutrition.ts` (`refKgOf`, `PROTEIN_DEFICIT`, `PROTEIN_BASE`, `PROTEIN_RANGE`), `src/engine/meal.ts` (`zonesOf`).
- **Exemple** : 88 kg : 160 g au maintien, 195 g en déficit.

### NUT-10 · Glucides, lipides et fibres sur Fuel
- **Quand** : la carte "Today" de Fuel, quand le chiffre de calories est visible.
- **Le coach fait** :
  - Lipides : zone de 0,8 à 1,2 g par kg de poids.
  - Glucides : le reste des calories après protéines et lipides moyens, zone de 85 % à 115 % de ce reste (100 g au minimum).
  - Fibres : 30 à 40 g par jour.
  - Énergie : zone de 95 % à 105 % de la cible.
  - Chaque ligne dit "To eat", "In the zone" ou "High today". L'énergie dit "Room left" (plus de 300 kcal restants), "On target" (de 150 au-dessus à 300 en dessous) ou "A bit over".
  - Calories cachées : protéines et fibres seulement, "{x} to {y} g protein left".
  - C'est la seule règle de lipides et glucides. L'ancienne règle `macroGoals` (lipides à 28 %) est supprimée le 17 déc. 2026. Le guide Fuel suit `zonesOf` : "Carbs the rest", "Fat 0.8–1.2 g/kg".
- **Source** : fibres : Reynolds, Lancet 2019, et ACSM 2016 (commentaire du code). Zones de lipides et glucides : "prototype zones", Non précisée dans le code.
- **Écran** : Fuel (carte "Today").
- **Code** : `src/engine/meal.ts` (`zonesOf`, `dayGoals`, `zoneStatus`, `energyStatus`), `src/screens/Fuel.tsx` (`TodayCard`, `mixOf`), `src/screens/fuelGuide.ts`.
- **Exemple** : 88 kg, 3 150 kcal, 160 g de protéines : lipides 70 à 106 g, glucides 365 à 494 g, fibres 30 à 40 g.

### NUT-11 · Arrondis et ton des chiffres
- **Quand** : tout chiffre de nutrition affiché.
- **Le coach fait** :
  - Calories arrondies à 50, toujours précédées de "about" ou "≈". En déficit, jamais sous le plancher arrondi à 50 au-dessus.
  - Maintien et prise : fourchette probable de 85 % à 115 %. Déficit : seulement le haut, "Your real need may be up to {x}: eat more on hungry or heavy days."
  - Après une correction par les pesées : "Based on your weigh-ins", sans fourchette.
  - Sur Fuel, sous les barres : "Target ≈ {x} kcal." puis la ligne de fourchette. Protéines seules : "Target: {g} g of protein a day."
  - "Show my calorie number" coupé (Profile) : protéines seulement. Il est coupé par défaut avec un trouble alimentaire.
  - Jamais : calories brûlées, rouge et vert, séries de jours ("streaks"), badges sur les calories ou le poids.
- **Source** : R12 (O'Neill 2023, Bajunaid 2025, Eikey 2021, Levinson 2017).
- **Écran** : Fuel, Profile.
- **Code** : `src/engine/nutrition.ts` (`RANGE`, `kcalUpTo`, `rangeLine`), `src/screens/Fuel.tsx` (`targetLine`), `src/screens/Profile.tsx`.

### NUT-12 · La carte du jour sur Fuel
- **Quand** : la membre ouvre Fuel.
- **Le coach fait** :
  - Une phrase selon la journée, dans cet ordre : plus de 150 kcal au-dessus ("A bit over today. No stress: the week evens it out.") · séance prévue aujourd'hui (course : "a light carb snack 1 to 2 hours before", musculation : "protein and carbs at the meal before") · séance faite et protéines basses ("protein and carbs at your next meal to recover") · protéines sous la moitié après 14 h ("Protein first: 25 to 40 g at your next meal.") · sinon "All good today."
  - La journée d'entraînement change la phrase, jamais la cible.
  - Le matin, avec les pesées activées, la pesée passe en tête. Une fois faite ou passée ("Skip today"), le repas passe en tête.
  - Ordre de l'écran : carte d'exclusion ou de check-in (NUT-01, NUT-16), carte d'alerte (NUT-14), pesée, saisie, carte "Today", tendance, numéros d'écoute.
  - La ligne de cible ouvre "Why this number" : fourchette, situation, taux de protéines, calcul avec ses chiffres, conseils.
  - Conseils de la semaine sous la carte "Today" (NUT-17).
- **Source** : prototype "Fuel today", 9 déc. 2026. Non précisée dans le code pour les seuils.
- **Écran** : Fuel.
- **Code** : `src/screens/Fuel.tsx` (`todaySay`, `TodayCard`), `src/ui/FuelCard.tsx` (`WhySheet`).

### NUT-13 · Noter ce qu'on mange
- **Quand** : la membre tape ou dicte un repas sur Fuel.
- **Le coach fait** :
  - Il découpe la phrase en aliments ("and", "with", virgules), lit les quantités (grammes, cuillères, tranches) et cherche dans une liste hors ligne de 5 232 aliments USDA. Un mot inconnu est souligné.
  - Sans quantité : une portion normale. Beurre, huile, miel : une cuillère.
  - Chaque jour noté garde la cible du jour, pour juger ce jour plus tard.
  - Un ajout rapide protéines seules (calories vides) ne compte jamais comme journée de calories complète.
  - Calendrier : un jour passé est "On target" si les protéines atteignent 90 % de leur cible et l'énergie est à 10 % près. Sur 28 jours, 80 % de jours réussis ou plus = "Steady". Il faut 7 jours notés.
  - Tout reste sur le téléphone.
- **Source** : `nutrition.md` section 9 (USDA FNDDS 2021 à 2023). Seuil de 80 % : UNSOURCED (règle 80/20). Calendrier : décision fondateur, 10 déc. 2026.
- **Écran** : Fuel (champ de saisie, "Eaten today", calendrier).
- **Code** : `src/engine/meal.ts` (`parseParts`, `usualPortion`, `dayMark`, `steadiness`, `STEADY`), `src/engine/food.ts` (`addFoodPatch`, `countsKcal`, `loggedDays`), `src/screens/FuelCalendar.tsx`.

### NUT-14 · Pesées et ajustement automatique de la cible
- **Quand** : la membre active les pesées (bouton "Turn on" ou 1re pesée enregistrée). Jamais avant 18 ans.
- **Le coach fait** :
  - Tendance lissée : chaque pesée pèse 1 - 0,9^(jours depuis la précédente).
  - Une pesée par jour au plus, la dernière saisie gagne.
  - Données suffisantes : 16 pesées en 28 jours avec 4 par semaine sur 3 semaines, ou 1 par semaine sur 6 semaines. Les pesées des 7 jours après un nouvel objectif, une pause ou un changement prévu de 200 kcal ou plus sont ignorées.
  - Ajustement : 28 jours après l'objectif, 14 jours après le dernier ajustement, si l'écart avec le rythme prévu dépasse 0,15 kg par semaine et 2 erreurs types. Écart jusqu'à 0,25 kg : 100 kcal, au-delà : 150 kcal. Appliqué tout seul, avec "Saved. Your target rises by {x} kcal." (ou "drops").
  - Perte de plus de 1 % du poids par semaine pendant un déficit : déficit en pause tout de suite, maintien, "Saved. Your cut is paused." Hors déficit : +150 kcal.
  - Le +150 kcal hors déficit attend aussi 14 jours depuis le dernier ajustement. La pause en déficit n'attend pas.
  - Poids qui monte alors que la cible est au plancher : pas de baisse, "check with a dietitian or doctor". Carte affichée sur Fuel.
  - Faible apport noté (environ 600 kcal par jour sous la cible, 2 semaines de suite, 4 jours notés par semaine) : carte sur Fuel avec "Answer 4 quick questions" (le check-in de NUT-16).
  - Sans pesées, 2 poids saisis à 21 jours d'écart ou plus (check-in, Profile) peuvent déclencher la pause.
- **Source** : R13 (Hall et Chow 2011, Turicchi 2020, Helms 2014). Application automatique : décision du 10 déc. 2026 (commentaire du code).
- **Écran** : Fuel (carte "Your weight trend", fenêtre de pesée, carte d'alerte).
- **Code** : `src/engine/food.ts` (`careCard`, `lowIntake`), `src/ui/FuelCard.tsx` (`Care`), `src/engine/nutrition.ts` (`weightTrend`, `weightSlope`, `weighInCheck`, `DEAD_BAND`, `BIG_GAP`, `STEP_SMALL`, `STEP_BIG`, `SPACING_DAYS`, `START_DAYS`, `FAST_LOSS`), `src/engine/fuel.ts` (`weighInPatch`, `logPatch`).

### NUT-15 · Lecture de la tendance sur Fuel
- **Quand** : la carte "Your weight trend", pesées activées.
- **Le coach fait** :
  - Pesées coupées : "Weight trend off", bouton "Turn on". Aucune pesée : "Start your trend". Moins de 4 pesées : "Learning you". Plus de 6 jours sans pesée : "Trend paused".
  - Rythme lu sur les 14 derniers jours (10 au minimum), en % du poids par semaine.
  - Perte : "Losing slowly" sous 0,25 %, "Losing too fast" au-dessus de 0,9 %, sinon "Losing at the right pace".
  - Prise : "Gaining slowly" sous 0,1 %, "Gaining too fast" au-dessus de 0,5 %.
  - Maintien : "Drifting" au-delà de 0,25 %, sinon "Holding steady". Fourchette affichée : 1 kg autour du poids de départ.
  - Tuiles "Fat" et "Muscle" à partir de 21 jours de pesées ("Fat and muscle show from week 3.").
  - Durée jusqu'au but : au rythme actuel, et au "bon rythme", celui du plan (`goalPace`). Perte : 0,5 % par semaine, entre 250 et 500 kcal. Prise : le taux du niveau (NUT-07).
  - La cible ne bouge que par NUT-14 : "Your target adjusts itself at your next weigh-ins. Nothing to do."
- **Source** : prototype v24 "Fuel today", 9 déc. 2026. Non précisée dans le code pour les seuils.
- **Écran** : Fuel.
- **Code** : `src/engine/meal.ts` (`verdictOf`, `weeklyRate`, `paceWord`, `bodyTiles`, `actionOf`), `src/engine/nutrition.ts` (`goalPace`), `src/screens/Fuel.tsx` (`VerdictCard`, `GoalRow`).

### NUT-16 · Check-in de sous-alimentation
- **Quand** : avant le 1er déficit, puis tous les 28 jours tant qu'un déficit tourne.
- **Le coach fait** :
  - Questions : fracture de fatigue dans les 2 ans (tout le monde) · 3 règles manquées d'affilée et cycles de plus de 35 jours (femme sans contraception hormonale) · baisse de libido (femme sous contraception hormonale) · baisse de libido ou d'érections matinales (homme). "I don't get periods for another reason" ne compte jamais comme oui.
  - Le poids du jour est demandé à chaque fois (sauf à l'onboarding, déjà saisi).
  - Un seul oui : maintien, conseil de voir un médecin. Redémarrer dans les 12 semaines demande "My doctor said OK".
  - Pas de réponse 7 jours après l'échéance (35 jours) : maintien.
  - Fuel le propose en tête, pesées activées ou non. Échéance : "Your 4-week check-in is due. Answer it by {date} to keep your current target."
  - Après 35 jours : "Your 4-week check-in is waiting. Your cut is paused until you answer it." Les deux avec "Start the check-in".
- **Source** : R14 (IOC REDs 2023). Intervalle de 4 semaines et 12 semaines : UNSOURCED.
- **Écran** : onboarding ("Quick check-in"), Fuel (carte en tête, après un nouvel objectif de perte, carte de faible apport), Profile ("Hormonal birth control", "My doctor said OK").
- **Code** : `src/engine/nutrition.ts` (`redsQuestions`, `CHECKIN_DAYS`, `GRACE_DAYS`, `RESTART_DOCTOR_DAYS`), `src/engine/fuel.ts` (`checkInPatch`, `checkInStatus`, `checkInDueDate`, `fuelNotice`), `src/ui/CheckInForm.tsx`.

### NUT-17 · Journées lourdes et courses
- **Quand** : 90 min de course ou plus le même jour, 2 séances le même jour, ou une semaine de semi ou marathon.
- **Le coach fait** :
  - Journée lourde : "{Day}, {1h45 run | 2 sessions}: eat a carb-rich snack before and refuel after." En perte, la phrase finit par "No cut that day: you eat at maintenance." (NUT-03). Sans déficit : "Your daily number stays the same."
  - Pourquoi (décision fondateur, 18 déc. 2026) : la cible de ces jours-là n'a plus de déficit en perte, le conseil le dit au lieu de promettre la même cible.
  - Semi et marathon, semaine de course : 10 à 12 g de glucides par kg les 2 jours avant, 30 à 60 g par heure pendant, jusqu'à 90 g au-delà de 2h30.
  - Pas de conseil avec un trouble alimentaire, sous 18 ans ou pendant une grossesse.
  - Fuel montre les conseils des journées lourdes à partir d'aujourd'hui, et ceux de la course. Un jour passé disparaît.
- **Source** : R6 et section 3 (ACSM/AND/DC 2016). Seuil de 90 min : UNSOURCED.
- **Écran** : Fuel (sous la carte "Today", et dans "Why this number").
- **Code** : `src/engine/nutrition.ts` (`HEAVY_RUN_MIN`, `tips`, `tipsAhead`), `src/screens/Fuel.tsx` (`TodayCard`).

### NUT-18 · Poids de catégorie pour une compétition de force
- **Quand** : compétition de powerlifting ou streetlifting datée, objectif de perte ou de prise, interrupteur "Make weight for my meet" activé.
- **Le coach fait** :
  - Le poids visé est à atteindre 7 jours avant la compétition. Cette dernière semaine se fait au maintien, en buvant normalement. Jamais de perte d'eau.
  - Rythme : l'écart restant divisé par les semaines restantes, jamais plus vite que NUT-06 ou NUT-07. Un surplus calé ne descend pas sous 100 kcal.
  - Si le rythme sûr n'y arrive pas : "At a safe pace you reach about {kg} by your meet on {date}. Aim for a heavier class, or a meet from {date}."
- **Source** : R15 (v1.8 beta 5). 7 jours et 100 kcal : UNSOURCED.
- **Écran** : onboarding (sous le cadran du poids visé), Profile et Fuel ("Your body goal").
- **Code** : `src/engine/nutrition.ts` (`meetOf`, `meetPace`, `meetPlan`, `meetPreview`, `MEET_ARRIVE_DAYS`, `MEET_MIN_SURPLUS`, `WEIGH_IN_KINDS`), `src/engine/fuel.ts` (`makeWeightPatch`).

## Cas particuliers

| Situation | Ce qui se passe | Règle |
|---|---|---|
| Jour de repos | Même cible que les jours d'entraînement : la semaine est répartie sur 7 jours. En perte, seule une grosse journée (90 min de course ou 2 séances) monte au maintien. | NUT-03 |
| Séance manquée ou déplacée | La cible du jour ne baisse pas avant le lundi suivant. | NUT-04 |
| Objectif à 2 % du poids ou moins | Maintien (recomposition). | NUT-05 |
| Objectif de perte sans check-in | Maintien, "Answer a few quick health questions to start your cut." | NUT-16 |
| Pesées activées depuis moins de 3 semaines | Déficit limité à 250 kcal. | NUT-06 |
| Plus de pesée depuis 14 jours | Le poids est prédit au rythme prévu, le déficit retombe à 250 kcal. | NUT-02, NUT-06 |
| Semi ou marathon dans 2 à 8 semaines | Maintien, "you eat at maintenance while your long run grows". | NUT-06 |
| Force seule avec une compétition | Pas de fenêtre de course (la date sert au compte à rebours). | NUT-06 |
| Trouble alimentaire | Fuel affiche "Your plan fuels your training: no cut and no goal weight. Support is one tap away.", la fourchette de protéines et les numéros d'écoute. Pas de saisie des repas. | NUT-01 |
| Moins de 18 ans | Fuel affiche "You're still growing, so your plan fuels training and growth." et les protéines seulement. | NUT-01 |
| Grossesse | Fuel affiche "Your midwife or doctor sets your nutrition during pregnancy.", aucun chiffre. | NUT-01 |
| Question santé pas répondue | Fuel affiche la phrase du moteur et "Answer the health question". | NUT-01 |
| Check-in manqué, pesées coupées | Fuel affiche "Your 4-week check-in is waiting. Your cut is paused until you answer it." | NUT-16 |
| "Show daily fuel" coupé dans Profile | Fuel affiche "Calorie and protein targets are off." | NUT-11 |
| Hydratation | Aucune cible d'eau dans le code. Seule la semaine avant une compétition de force dit "drink as usual". | NUT-18 |
| Unités en lb | Mêmes calculs en kg, affichage en lb ("1 g per lb" pour 2,2 g/kg). | NUT-09 |

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | Depuis l'onglet Fuel (v1.9), la carte `FuelCard` n'est montée nulle part. Résultat : aucune carte d'aide (numéros d'écoute) pour un trouble alimentaire, aucune phrase d'exclusion ("paused", objectif refusé, check-in manquant), aucune fourchette, aucun "Why this number", aucun conseil de course ou de journée lourde. Les écrans `Weight` et `Food` ne sont pas montés non plus (carte de faible apport comprise). | Corrigé le 17 déc. 2026 |
| 2 | Sur Fuel, la ligne de check-in n'apparaît que dans la carte du poids, pesées activées. Pesées coupées : le check-in des 28 jours n'est jamais proposé et le déficit passe au maintien sans rien dire après 35 jours. L'état "missed" n'est jamais affiché. | Corrigé le 17 déc. 2026 |
| 3 | `nutrition.md` R13 : un ajustement normal demande un "oui" à "Did you eat close to your target most days?". Le code l'applique seul depuis le 10 déc. 2026, la question n'est plus posée. Le +150 kcal pour perte rapide hors déficit attend aussi 14 jours dans le code, la doc dit "hors espacement". | Corrigé le 17 déc. 2026 |
| 4 | Guide Fuel ("Energy") : "Run days burn 400 to 800 kcal more: your target moves with your training" et, en force, "your target moves less from day to day". Le code donne une seule cible pour toute la semaine. | Corrigé le 17 déc. 2026 |
| 5 | Guide Fuel ("Pace") : "Lose 0.5 to 1% of your weight a week". Le code vise 0,5 % (500 kcal au maximum, 250 sans pesées), la carte dit "too fast" dès 0,9 % et met en pause au-delà de 1 %. | Corrigé le 17 déc. 2026 |
| 6 | 3 règles différentes pour les lipides et glucides : `macroGoals` (lipides 28 % des calories, sans effet visible), `zonesOf` (0,8 à 1,2 g/kg, la seule affichée), guide Fuel (50/25/25 en hybride, 45/30/25 en force). | Corrigé le 17 déc. 2026 |
| 7 | La fenêtre d'objectif de Fuel (`GoalSheet`) n'a ni refus sous l'IMC plancher, ni limite de +20 kg, ni bande de 2 %, ni interrupteur de compétition. Départ à ±3,5 kg (5 % ailleurs). "Bon rythme" de prise fixé à 0,25 % au lieu du taux par niveau. "Maintain" promet "within 1 kg", le moteur utilise 2 %. | Corrigé le 17 déc. 2026 |
| 8 | Onboarding, poids visé : "About {n} weeks at {x} kg a week" utilise le rythme plein (jusqu'à 500 kcal). Une nouvelle membre démarre à 250 kcal tant que ses pesées ne couvrent pas 3 semaines. | Corrigé le 17 déc. 2026 |
| 9 | Fuel, question santé pas répondue : le message dit "Add your body numbers to see your fuel." au lieu de demander la question santé. | Corrigé le 17 déc. 2026 |
| 10 | Le gel du lundi ne se relit pas après "Build your own", une course ajoutée, une modification de séance ou "This week is different" (absents de `planKey`). `nutrition.md` dit "a plan change from any screen". | Corrigé le 17 déc. 2026 |
| 11 | `nutrition.md` (tl;dr) dit "There is no meal logging" et place la carte sur le Dashboard. La saisie des repas existe sur Fuel. Le commentaire de Profile dit aussi "The number itself lives on the Dashboard". | Corrigé le 17 déc. 2026 |
| 12 | `nutrition.md` section 9 : une pesée par semaine, le mercredi par défaut. Fuel propose une pesée chaque matin ; le jour de pesée (`weighDay`) ne sert plus à aucun écran monté. | Corrigé le 17 déc. 2026 |
| 13 | L'en-tête de `Fuel.tsx` annonce "one meal idea". `mealIdea` existe dans `meal.ts` mais aucun écran ne l'affiche. | Corrigé le 17 déc. 2026 |

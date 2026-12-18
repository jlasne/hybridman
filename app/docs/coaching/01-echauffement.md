# ECH · Échauffement

Avant chaque séance de musculation, le coach prépare les articulations, puis chaque mouvement avant ses séries de travail.
Les séries d'échauffement se cochent, mais ne sont jamais enregistrées dans l'historique.

Ordre dans une séance : cardio facile et articulations (ECH-01) → sauts d'activation en hybride (MUS-20, sans série d'échauffement) → montée en charge sur le 1er gros mouvement de chaque zone (ECH-02) → une série plus légère sur chaque autre mouvement (ECH-03 à ECH-05) → séries de travail.

## Règles

### ECH-01 · Échauffement articulaire
- **Quand** : une nouvelle séance de musculation démarre. Pas sur une séance reprise en cours.
- **Le coach fait** : un écran "Warm-up" liste des lignes à cocher. 1re ligne "Easy cardio · 3 min", puis 1 exercice dosé par articulation que la séance sollicite, environ 5 min en tout :
  - "Hips · 10 leg swings a side"
  - "Knees · 10 bodyweight squats"
  - "Ankles · 10 knee-to-wall rocks a side"
  - "Shoulders · 15 arm circles, then 15 band pull-aparts or 10 scapular push-ups"
  - "Elbows and wrists · 10 wrist circles and 10 push-ups" ("incline push-ups" pour une débutante)
  - Jambes seulement : hanches, genoux, chevilles. Haut du corps seulement (poussée ou tirage) : épaules, coudes et poignets. Les deux : les 5 lignes.
  - Course terminée il y a 2 h ou moins (heure de départ et durée enregistrées) : pas de ligne cardio.
  - Zone douloureuse active (mouvement gardé avec la douleur ou remplacé à cause d'elle) : 1 exercice de plus, juste sous sa ligne, et 1 série de montée de plus à 40 % (ECH-02). Hanche "10 glute bridges", genou "30 s wall sit", cheville "15 slow calf raises", épaule "10 wall slides", coude "10 wrist rocks on all fours", dos "Lower back · 10 cat-cows" (en dernière ligne).
  - Pas de phrase ni de citation sur l'écran : seulement les lignes et le bouton "Let’s go".
  - Pourquoi (décision fondateur, 18 déc. 2026) : cocher "hanches, genoux" ne dit pas quoi faire. Un vrai exercice avec une dose rend l'échauffement faisable en 5 min. Après une course, le corps est déjà chaud. Une zone douloureuse a besoin d'un peu plus de préparation.
- **Source** : décision fondateur, 16 déc. 2026, puis 18 déc. 2026.
- **Écran** : séance, avant le 1er mouvement (vue focus) ou en haut de la liste (vue séance entière, en pastilles "Hips · 10 leg swings a side").
- **Code** : `src/engine/warmup.ts` (`jointWarmup`, `JOINTS`, `jointArea`, `ranRecently`, `WARMUP_SEC`), `src/screens/Workout.tsx`.

### ECH-02 · Montée en charge complète
- **Quand** : le 1er gros mouvement de chaque zone dans la séance (jambes, poussée, tirage), avec un poids de travail connu de 30 kg ou plus. Gros mouvement : un mouvement principal du plan, ou un polyarticulaire à la barre.
- **Le coach fait** : plusieurs séries de plus en plus lourdes, en % du poids de travail.
  - 30 à 59 kg : 50 % × 8, 75 % × 3.
  - 60 à 99 kg : barre vide × 10, 40 % × 5, 60 % × 3, 80 % × 1.
  - 100 kg et plus : barre vide × 10, 40 % × 5, 55 % × 3, 70 % × 2, 85 % × 1.
  - La barre vide n'existe que sur un mouvement à la barre. Les poids sont arrondis au pas du matériel (kg ou lb), jamais sous la barre.
- **Zone douloureuse** : 1 série de plus à 40 % du poids de travail, sur le 1er mouvement qui porte la zone. 5 répétitions dans une montée complète, les répétitions de travail avant une série plus légère. Exemple : douleur au genou, squat 100 kg → barre vide × 10, 40 × 5, 40 × 5, 55 × 3, 70 × 2, 85 × 1. Douleur au dos, RDL 85 kg × 10 après le squat → 35 × 10, 50 × 10. Pas de série en plus si le poids est déjà au minimum.
  - Pourquoi (décision fondateur, 18 déc. 2026) : une zone qui a fait mal monte plus doucement vers le poids de travail.
- **Une seule fois par zone** : le squat ouvre la séance jambes et monte en charge, le hip thrust qui suit ne le refait pas. Le développé couché après les jambes monte en charge, car le haut du corps est encore froid.
- **Source** : Fradkin et al., 2010 (échauffement et performance). Décision fondateur, 16 déc. 2026.
- **Écran** : écran "Warm-up" avant la 1re série (vue focus), lignes "W" sous le mouvement (vue liste).
- **Code** : `src/engine/progress.ts` (`warmupFor`), `src/engine/warmup.ts` (`rampAt`, `rampKind`, `warmupOf`).

### ECH-03 · Une série plus légère avant chaque autre mouvement
- **Quand** : tout mouvement chargé qui n'a pas la montée en charge complète. Aussi un gros mouvement sous 30 kg.
- **Le coach fait** : 1 série à 60 % du poids de travail, pour le même nombre de répétitions. Plus léger en poids, jamais en répétitions.
  - Exemple : RDL 85 kg × 10 après le squat → 50 kg × 10.
  - Si le poids est déjà au minimum (barre vide, plus petit haltère), la série reste à ce poids.
- **Source** : décision fondateur, 16 déc. 2026, précisée le 17 déc. 2026 ("toujours une série plus légère, en poids").
- **Écran** : écran "Warm-up" (vue focus), ligne "W" (vue liste).
- **Code** : `src/engine/progress.ts` (`feelerFor`), `src/engine/warmup.ts` (`warmupOf`).

### ECH-04 · Première fois sur un mouvement
- **Quand** : le mouvement n'a pas encore de poids de travail (1re séance, réponse "I don't know" sans poids de départ, mouvement nouveau).
- **Le coach fait** :
  1. D'abord la fenêtre "First time on …" qui explique comment trouver son poids de départ.
  2. Puis l'échauffement : barre vide × répétitions de travail sur un mouvement à la barre, sinon "Light" × répétitions de travail.
  3. La ligne du dessous dit "Then 3 × your weight × 8".
- **Source** : décision fondateur, 17 déc. 2026.
- **Code** : `src/engine/progress.ts` (`feelerFor` sans poids), `src/screens/Workout.tsx` (ordre fenêtre puis échauffement).

### ECH-05 · Mouvements au poids du corps
- **Quand** : tractions, dips et autres mouvements au poids du corps.
- **Le coach fait** : 1 série au poids du corps, pour la moitié des répétitions de travail (3 au minimum). Le poids ne peut pas baisser, ce sont donc les répétitions qui baissent.
- **Code** : `src/engine/progress.ts` (`feelerFor`, cas poids du corps).

### ECH-06 · Gainage, exercices en temps et sauts
- **Quand** : planche et tout exercice tenu en secondes. Depuis le 18 déc. 2026, aussi les sauts d'activation (MUS-20), qui sont déjà un échauffement.
- **Le coach fait** : pas de série d'échauffement.
- **Code** : `src/engine/warmup.ts` (`rampKind` renvoie rien, `isPrimer`).

### ECH-07 · Affichage et suivi
- L'écran "Warm-up" s'affiche une seule fois par mouvement, avant sa 1re série, après la question de vue et l'écran articulations.
- Chaque série se coche. Rien n'est enregistré dans l'historique ni dans la progression.
- Les séries cochées restent cochées quand on change de vue (focus ou liste).
- **Code** : `src/screens/Workout.tsx` (`rampOf`, `wuDone`).

### ECH-08 · Temps de séance
- La durée annoncée d'une séance de musculation compte l'échauffement articulaire tel que l'écran le montre : 3 min de cardio, puis 1 min par ligne (jambes 6 min, haut du corps 5 min, full body 8 min, 1 min de plus par zone douloureuse). Puis 75 s par série de montée en charge.
  - Pourquoi (décision fondateur, 18 déc. 2026) : les 10 min fixes ne correspondaient plus à l'échauffement réel. La ligne cardio est toujours comptée, même quand elle disparaît après une course.
- Les séries comptées sont celles que l'écran de séance montre (`warmupOf`), avec les charges de travail connues au moment du plan :
  - montée complète (ECH-02) : ses 2 à 5 séries ;
  - autre mouvement chargé (ECH-03) : 1 série plus légère ;
  - poids du corps et exercices en temps (ECH-05, ECH-06) : aucune.
- Sans membre connue (aperçu générique) : 3 séries par mouvement principal chargé, 2 pour une débutante, plus 1 par zone douloureuse.
- **Exemple** : full body A en hybride équilibré, squat 120 kg : 8 min d'échauffement articulaire, 2 séries de sauts, 10 séries de montée (12:30). Séance affichée 70 min (SEM-13).
- **Source** : décision fondateur, 17 déc. 2026 (le temps compte les vraies séries).
- **Code** : `src/engine/plan.ts` (`SESSION_TIME`, `rampCount`, `rampSets`, `strengthTime`), `src/engine/warmup.ts` (`warmupOf`, `rampKind`, `jointWarmupSec`, `painExtraAt`).

### ECH-09 · Échauffement des courses
- Fractionné, seuil, côtes : 10 min de footing très facile avant, 10 min de retour au calme après.
- HYROX course + ateliers : 10 min de footing très facile avec 3 accélérations courtes, 10 min de retour au calme.
- Course-marche (débutante) : 5 min de marche rapide avant.
- Footing facile et sortie longue : pas d'étape à part. La course démarre en zone 2, conversationnelle.
- **Code** : `src/engine/plan.ts` (`intervalsPlan`, `stationsPlan`, `walkPlan`, `easyPlan`).

### ECH-10 · Musculation le lendemain d'une course dure
- **Quand** : une séance jambes tombe le lendemain d'un fractionné ou d'une sortie longue.
- **Le coach fait** : une note "keep the first sets light until you feel warm".
- **Code** : `src/engine/plan.ts` (explication de placement).

## Cas particuliers

| Situation | Ce qui se passe |
|---|---|
| Séance reprise en cours | Pas d'écran articulations. Les mouvements déjà commencés ne réaffichent pas l'échauffement. |
| Mouvement remplacé (swap) | L'échauffement est recalculé pour le nouveau mouvement, à sa place dans la séance. |
| Gros mouvement sous 30 kg | Pas de montée en charge complète, une série plus légère (ECH-03). |
| Poids déjà au minimum | La série plus légère garde ce poids : "Empty bar" sur une barre. |
| Semaine de décharge ou de voyage | Mêmes règles : l'échauffement suit le poids de travail du jour, donc il baisse avec lui. |
| Unités en lb | Mêmes %, arrondis au pas en lb, barre de 45 lb. |
| Course il y a moins de 2 h | Pas de ligne "Easy cardio". La durée annoncée la compte quand même. |
| Zone douloureuse active | 1 exercice articulaire de plus et 1 série de montée de plus à 40 % (ECH-01, ECH-02). |

## Parcours (calculés avec le moteur, 17 déc. 2026)

Depuis le 18 déc. 2026 : en hybride équilibré ou course d'abord, Full body A et Bas du corps commencent par 2 séries de sauts, sans échauffement (ECH-06). Les mollets en fin de Full body B et Bas du corps B prennent 1 série au poids du corps pour la moitié des répétitions (ECH-05).

Les poids viennent du moteur de l'app, pas d'une estimation.

**Léa · débutante · salle · équilibré · 3 jours · "I don't know" partout**
- Semaine 1, Full body A : squat barre vide × 6 · développé couché barre vide × 6 · rowing barre vide × 8 · planche : rien.
- Semaine 1, Full body B : RDL barre vide × 6 · développé militaire barre vide × 8 · tractions poids du corps × 3 · fentes 10 kg × 10.
- Semaine 2 (après avoir trouvé squat 40 kg, couché 30 kg, rowing 30 kg) : squat barre vide × 8, 30 kg × 3 · couché barre vide × 8, 22,5 kg × 3 · rowing barre vide × 8, 22,5 kg × 3. Chaque 1er mouvement de zone passe à 30 kg ou plus : montée en charge complète.

**Marc · avancé · salle · force d'abord · 4 jours · squat 140, couché 100, soulevé de terre 180**
- Bas du corps : squat 100 kg × 8 → barre vide × 10, 40 × 5, 55 × 3, 70 × 2, 85 × 1 · RDL 85 kg × 10 → 50 kg × 10 · fentes (1re fois) → light × 10 · planche : rien.
- Full body B : RDL 90 kg × 8 (1er mouvement jambes) → barre vide × 10, 35 × 5, 55 × 3, 70 × 1 · développé militaire (1re fois) → barre vide × 8 · tractions → poids du corps × 3.

**Sofia · intermédiaire · maison · course d'abord · 4 jours · aucun poids connu**
- Full body A : squat, couché et rowing à la barre vide pour leurs répétitions de travail · planche : rien.
- Full body B : RDL et militaire à la barre vide · tractions poids du corps × 3 · fentes haltères → light × 10.

## Écarts entre le code et la doc

| # | Écart | État |
|---|---|---|
| 1 | Le texte "How your plan works" (écran Plan) disait "60 % pour la moitié des répétitions" | Corrigé le 17 déc. 2026 |
| 2 | Le temps de séance compte 2 ou 3 séries de montée en charge par mouvement principal. Il ignore le vrai nombre (2 à 5) et les séries plus légères des autres mouvements | Corrigé le 17 déc. 2026 |
| 3 | Le moteur calcule encore une liste d'échauffement pour les mouvements principaux (`suggest`, champ `warmup`) que plus aucun écran n'affiche. Champ retiré, l'écran calcule l'échauffement lui-même | Corrigé le 17 déc. 2026 |

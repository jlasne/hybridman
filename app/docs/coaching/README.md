# Règles du coach Hybridman

La carte de toutes les règles que le coach applique, écrite pour être relue par des humains.
Source unique : ce dossier. La page de lecture est générée à partir d'ici.

## Comment lire une règle

Chaque règle a un numéro fixe (ex. `ECH-03`), qui ne change jamais, même si la règle évolue.

| Champ | Ce qu'il dit |
|---|---|
| Quand | La situation qui déclenche la règle |
| Le coach fait | Ce qui se passe, avec les chiffres |
| Source | Lettre Hybridman, étude ou décision du fondateur (avec la date) |
| Écran | Où la membre le voit dans l'app |
| Code | Le fichier où la règle vit |

Règle d'or : ce dossier décrit le code tel qu'il est. Un écart entre les deux est listé dans la section "Écarts" du domaine.

## Domaines

| Code | Domaine | Fichier | État |
|---|---|---|---|
| ECH | Échauffement | [01-echauffement.md](01-echauffement.md) | Fait (pilote, 17 déc. 2026) |
| MUS | Musculation et progression | [02-musculation.md](02-musculation.md) | Fait (17 déc. 2026) |
| COU | Course | [03-course.md](03-course.md) | Fait (17 déc. 2026) |
| CMP | Course visée et compétition | [04-competition.md](04-competition.md) | Fait (17 déc. 2026) |
| CHG | Charge, récupération, décharge, reprise | [05-charge.md](05-charge.md) | Fait (17 déc. 2026) |
| SEC | Douleur et sécurité | [06-securite.md](06-securite.md) | Fait (17 déc. 2026) |
| SEM | Planning de la semaine | [07-semaine.md](07-semaine.md) | Fait (17 déc. 2026) |
| NUT | Nutrition | [08-nutrition.md](08-nutrition.md) | Fait (17 déc. 2026) |
| PAR | Parcours : 4 membres types sur 12 semaines, calculés par le moteur | [09-parcours.md](09-parcours.md) | Généré |

## Régénérer

`npm run docs:coaching` (dans `app/`) recalcule les parcours avec le moteur, puis construit la page de lecture dans `.docs-out/regles-coach.html`.

L'historique des versions reste dans [../coaching-engine.md](../coaching-engine.md) (section Changelog) jusqu'à la migration complète.

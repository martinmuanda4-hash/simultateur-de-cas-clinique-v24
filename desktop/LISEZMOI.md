# MEDIC'S pour ordinateur (Windows .exe)

L'application tourne **sans Internet** : tous les fichiers sont dans l'installateur. Quand l'ordinateur est connecté, elle compare sa version à celle du site en ligne et télécharge toute seule la nouvelle (elle se recharge ensuite). L'IA (anamnèse) ne marche qu'en ligne ; sans réseau, le moteur local prend le relais.

## Obtenir le fichier .exe (sans rien installer sur ton PC)
1. Sur GitHub, ouvre le dépôt > onglet **Actions** > **Application ordinateur (Windows .exe)** > **Run workflow**.
2. Attends environ 5 à 8 minutes. Ouvre l'exécution terminée, section **Artifacts** : télécharge **MEDICS-Windows**.
3. Dans le zip : `MEDIC'S Setup 1.0.0.exe` (installateur avec raccourci) et une version « portable » (à lancer sans installer, utile sur une clé USB).
4. Windows peut afficher « Windows a protégé votre ordinateur » (l'application n'est pas signée) : **Informations complémentaires > Exécuter quand même**.

## Mise à jour
- Le site en ligne est la référence : à chaque nouvelle version publiée, l'application la récupère à la connexion suivante.
- Il faut refaire un .exe seulement pour changer l'application elle-même (icône, fenêtre), pas pour le contenu.

## Réglages
- `config.json` : adresse du site en ligne (`site`). Vide ou fausse = pas de mise à jour ni d'IA, mais tout le reste marche.
- La progression est liée au port fixe 47321 : ne pas le changer, sinon elle repart de zéro.

## Tests faits ici
`node desktop/test-localserver.js` (serveur, sécurité, mise à jour depuis un faux site). L'assemblage de l'installateur lui-même (Electron) ne peut pas être essayé dans cet environnement : le premier lancement du workflow est le vrai test.

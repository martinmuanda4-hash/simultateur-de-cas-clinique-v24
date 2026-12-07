# Module Quiz (révision espacée, système de Leitner)

## Fichiers
- `quiz-engine.js` : toute la logique (validation, fusion, boîtes, choix de la question, statistiques, décision de rappel, correcteurs). Aucun lien avec l'écran. Testée par `node tools/test-quiz.js`.
- `quiz-store.js` : stockage local, en trois enregistrements séparés (questions, progression, réglages).
- `quiz-notifications.js` : rappels locaux (partagé avec `sw.js`).
- `quiz-ui.js` : les écrans. Les textes français sont dans `data/interface.json`, rubrique `quiz`.
- `data/quiz.json` : le fichier de questions (exemple de 12 questions).

## Format de quiz.json
Comme dans votre cahier des charges. Précisions :
- `id` : nombre entier unique, ne jamais le réutiliser pour une autre question.
- `difficulte` : 1, 2 ou 3.
- `type` : `qcm` ou `ouverte`.
- `reponse` (QCM) : **numéro de la bonne option en commençant à 0** (0 = première option).
- `points_cles` et `explication` sont facultatifs.

## Mettre à jour les questions
1. Remplacez `data/quiz.json` sur le site en **augmentant `version`** : les appareils fusionnent le fichier automatiquement à l'ouverture du quiz (ajouts et modifications seulement, rien n'est jamais supprimé).
2. Ou bien, dans l'application : Quiz, Réglages, « Importer des questions ». Le fichier est vérifié, un résumé est affiché, et les questions absentes du nouveau fichier ne sont supprimées que si vous le confirmez.

## Règles
- Intervalles par défaut : 1, 2, 3, 5, 8 jours (courts, pour une préparation d'examen de quelques semaines) (modifiables dans les réglages, ou dans `DEFAULT_SETTINGS` de `quiz-engine.js`).
- Bonne réponse : boîte + 1. Une réussite en boîte 5 rend la question « acquise » (plus proposée, sauf en révision libre). Mauvaise : boîte 1. Partielle : même boîte.
- Un retard ne fait jamais descendre une question. Une révision en avance compte normalement.
- Prochaine question : les questions dont la date de révision est arrivée passent en premier ; quand plus aucune n'est due, les nouvelles (qui démarrent en boîte 1) suivent. Le tirage se fait au hasard : on tire d'abord une boîte, puis un thème (différent du précédent quand c'est possible), puis une question. Si le thème est choisi, le tirage se fait dans ce thème. Sans rien de dû ni de nouveau : révision libre, au hasard aussi.
- Objectif quotidien : 30 par défaut, c'est un minimum visé, jamais un arrêt. Le quiz ne s'arrête pas et ne pose plus de question au-delà.

## Corriger automatiquement plus tard
L'écran appelle un « correcteur » : `QuizEngine.correctors.autoEvaluation` aujourd'hui. Pour une correction par mots-clés ou IA, ajoutez `QuizEngine.correctors.mots_cles` (ou `.ia`) avec une méthode `grade(question, reponse) -> { result: "correct" | "partial" | "wrong" }` : `quiz-ui.js` l'utilise dès qu'il existe, sans autre changement. `QuizEngine.detectKeyPoints` repère déjà les points clés dans le texte de l'étudiant, à titre indicatif.

## Rappels : ce qui est possible
Sans serveur d'envoi, un téléphone ne peut pas être réveillé à la minute près. Le module combine : vérification chaque minute quand l'application est ouverte, vérification à l'ouverture, et vérification en arrière-plan quand le navigateur l'autorise (application installée sur Chrome Android). Sur iPhone, les rappels hors application nécessitent un serveur de notifications (étape suivante possible).

## Format « cartes » (le quiz d'anatomie)

Un fichier peut contenir `"cartes"` au lieu de `"questions"`. Chaque carte porte **une seule idée**, avec jusqu'à 4 variantes : `reconnaissance` (`qcm` ou `vrai_faux`), `association`, `trou`, `libre`. L'application choisit la variante selon la boîte Leitner (`formats_par_boite`, par défaut : boîte 1 reconnaissance, boîtes 2-3 trou, boîtes 4-5 libre). Si la variante voulue manque, elle prend la plus proche. `reponse` d'un QCM = numéro de la bonne option, **en commençant à 0**. Une carte avec `"a_verifier": true` affiche un rappel de confirmer avec le cours. Les sous-thèmes servent de filtres. Le champ `lies` est conservé mais pas encore utilisé.
Le fichier `data/quiz.json` est maintenant le quiz d'anatomie ; l'ancien quiz d'exemple est dans `tools/fixtures/`.

### Mélange des types de questions
Pour une carte, l'application tire une variante au hasard selon la boîte (boîte 1 : surtout QCM/vrai-faux ; boîtes 4-5 : surtout réponse tapée), en ignorant les variantes que la carte n'a pas. `formats_par_boite` double la chance de la variante nommée. Pour une réponse libre, les points clés repérés servent à **suggérer** une auto-évaluation ; c'est l'étudiant qui juge.

## Sauvegarde de la progression
Réglages du quiz → « Exporter ma progression » crée un fichier `medics-progression-AAAA-MM-JJ.json` (boîtes, dates, réglages ; pas les questions). « Restaurer une sauvegarde » le relit sur n'importe quel téléphone qui a le même quiz.

## Cartes de médecine interne (v24)
`python3 tools/ajouter-cartes-nephro.py` ajoute les cartes de néphrologie et d'HTA secondaire (ids 32 et plus) à `data/quiz.json`, version 2. Une carte peut porter son propre `domaine` (sinon le `theme` du fichier). Pour la suite : ajouter des cartes dans ce script (ou directement dans le JSON) en augmentant `version`.

## Retirer des cartes
Le fichier peut contenir `"retirer_ids": [90, 91]` : ces cartes sont retirées une fois sur chaque appareil quand la `version` augmente.

## Date d'examen et calendrier
- Réglages, « Date de l'examen ou du jury » : les révisions ne sont jamais repoussées au-delà des 5 derniers jours avant l'examen (réparties selon l'id de la question pour ne pas tout concentrer sur un jour). L'accueil du quiz affiche le compte à rebours et le nombre de révisions prévues pour les 7 prochains jours.
- `"reglages_imposes": {"intervalles": [...], "dateExamen": "AAAA-MM-JJ"}` dans quiz.json : appliqué une fois sur chaque appareil quand la `version` augmente.

## Fonctions de préparation d'examen (v30)
- **Départements** : le champ `domaine` des cartes. Les 5 départements du jury sont toujours listés avec un objectif de 500 questions (`objectifParDomaine`). Toucher un département filtre le quiz.
- **Mode jury** : série au hasard dans un département (thèmes en alternance), sans correction avant la fin ; les résultats alimentent le calendrier Leitner.
- **Erreurs du jour** : rattrapage des questions ratées ou hésitées aujourd'hui ; ne modifie pas le calendrier.
- **Confiance** : « Sûr·e » / « J'hésite » avant de répondre. Réussite hésitante = la question ne monte pas ; erreur sûre = boîte 1 et retour le jour même.
- **Ajouter une question** : écrite sur le téléphone (ids à partir de 100000, champ `perso`), jamais supprimée par une mise à jour du fichier, incluse dans « Exporter ma progression ».

## Mettre mes questions écrites sur le téléphone dans le fichier de base
1. Quiz, « Ajouter une question », « Exporter mes questions » : un fichier `medics-mes-questions-AAAA-MM-JJ.json` est créé (la sauvegarde de progression convient aussi).
2. Le donner à Claude, ou lancer `python3 tools/importer-questions-perso.py fichier.json` : les questions reçoivent un id officiel, `version` augmente et `migrations_perso` est rempli.
3. Au prochain chargement, chaque téléphone transfère la progression de la question perso vers la question officielle et supprime la copie perso (aucun doublon, aucune progression perdue).

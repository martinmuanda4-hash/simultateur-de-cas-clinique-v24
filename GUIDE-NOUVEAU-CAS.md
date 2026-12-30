# Guide : écrire un nouveau cas clinique

Le cas « méningite / paludisme » sert de modèle. Un nouveau cas ne demande **aucun code** : on remplit un fichier JSON.

## 1. Les 5 étapes

1. Copiez `modeles/modele-cas.json` vers `data/cas-NOM-DU-CAS.json`.
2. Remplissez tous les champs « À remplir » (voir les sections ci-dessous).
3. Vérifiez le fichier :
   ```bash
   node tools/validate-case.js data/cas-NOM-DU-CAS.json
   ```
   (ou, sans Node, relisez la liste de contrôle en fin de guide).
4. Ajoutez le cas dans `data/cas-index.json` :
   ```json
   { "id": "cas-nom-du-cas", "fichier": "data/cas-NOM-DU-CAS.json",
     "service": "medecine-interne", "titre": "Titre affiché dans le menu",
     "difficulte": "Intermédiaire", "duree": "10 minutes",
     "resume": "Une ligne : qui est le patient et pourquoi il est là." }
   ```
   `service` doit être l'un des `id` de `accueil.services` dans `data/interface.json` (medecine-interne, urgences, reanimation, gynéco-obstétrique…). Le cas apparaît alors dans ce service du menu. Ajoutez `"aLaUne": true` pour en faire le « Cas du jour ».
   L'application s'ouvre sur le menu d'accueil. Pour ouvrir directement un cas (lien à partager) : `https://votre-site.vercel.app/?cas=cas-nom-du-cas`.
5. Ajoutez le fichier dans la liste `APP_SHELL` de `sw.js` et changez `medics-v12` en `medics-v12` (pour le mode hors ligne), puis publiez sur GitHub.

## 2. Ce que contient un cas

| Section | Rôle |
|---|---|
| `metadonnees` | Difficulté et durée affichées sur l'écran d'accueil |
| `regles` | `penaliteAide` (points perdus par indice) et `tentativesDiagnosticAvantReponse` |
| `introduction` | Lieu, contexte, motif : écran « Aperçu » (les constantes viennent de l'étape 2) |
| `etape1_anamnese` | Conversation avec la famille : éléments (questions clés, utiles, standard), récit spontané, accueil |
| `etape2_examen_physique` | Constantes et manœuvres de l'examen clinique (clés, utiles, par défaut) |
| `etape3_paraclinique` | Examens prioritaires, examens acceptables, malus d'examen inutile |
| `etape4_diagnostic` | Diagnostics attendus avec leurs points |
| `etape5_traitement` | Classes de traitement obligatoires, erreurs fatales |
| `etape6_debriefing` | Points à retenir (format « Titre : explication ») |

## 3. Règles de score

- On part de `scoreInitial` (100) et il n'y a **que des pénalités**. Le score ne passe jamais sous 0.
- Indice « Besoin d'aide ? » : `penaliteAide` (une fois par étape).
- Anamnèse : **aucune pénalité** (seulement le retour du débriefing).
- Examen clinique : `malusSiOubli` si l'étudiant part sans avoir réalisé aucune manœuvre clé.
- Examen sans rapport à l'étape 3 : `malusExamenInutile` (une seule fois par texte identique).
- Diagnostic que l'étudiant n'a pas trouvé (il clique sur « Voir la réponse ») : les `points` du diagnostic.
- Examen sensible demandé sans précaution préalable (ex. PL sans imagerie) : `malus` du `prerequis` (une seule fois par examen).
- Erreur fatale à l'étape 5 : `punition`.
- Total des pénalités fixes à garder sous le score initial (le validateur vous prévient).

## 4. Écrire de bons mots-clés

- Écrivez-les **sans accent, en minuscules**. Le moteur ignore de toute façon accents, majuscules et ponctuation.
- Un mot de **3 lettres ou moins** (`pl`, `ge`, `tdm`) doit apparaître comme mot entier : « pl » ne se déclenche pas dans « plasmodium ».
- Un mot de plus de 3 lettres est trouvé **à l'intérieur** d'un mot : `cepha` reconnaît « céphalées ».
- Les mots de 6 lettres ou plus tolèrent **une faute de frappe** (deux pour 10 lettres ou plus) : « ceftriaxon » est reconnu.
- Prévoyez les synonymes, les abréviations courantes et les noms commerciaux.
- Une négation juste avant un mot de l'étape 5 annule l'erreur fatale (« pas de midazolam »).

## 5. Anamnèse : une conversation avec la famille

L'étudiant pose ses questions librement. La famille répond à la première personne, comme dans la vraie vie. Rien n'est affiché à l'avance : chaque information doit être demandée. L'étudiant peut **terminer quand il veut** ; les remarques arrivent au débriefing, sans pénalité.

### Les 4 rubriques (dans cet ordre)

1. **Symptôme dominant** : motif de consultation, installation du symptôme principal
2. **Antécédents** : médicaux, chirurgicaux, gynéco-obstétrique, médicaments habituels, allergies, familiaux, vaccination
3. **Histoire de la maladie actuelle** : caractérisation de la plainte (OLDCARTS : apparition, localisation, durée/évolution, caractère, facteurs aggravants/atténuants, irradiation, chronologie, intensité), symptômes associés, traitements reçus avant la consultation
4. **Compléments d'anamnèse** : mode de vie, environnement/voyage/prévention, revue des systèmes

### Les questions standard (réutilisées dans tous les cas)

`data/interface.json`, bloc `anamnese.questionsStandard`, contient les questions classiques avec leurs mots-clés, une question type, une explication pédagogique et, pour certaines, une **réponse normale par défaut** (comme pour les constantes). Un cas n'écrit que ce qui le distingue :

- **Question standard avec réponse par défaut** (antécédents, allergies, tabac, revue des systèmes…) : si le cas ne la mentionne pas, la famille répond « normal ». Pour la changer ou la rendre importante, ajoutez un élément avec le même `id`.
- **Question standard sans réponse par défaut** (grossesse, caractère, localisation, facteurs, irradiation, chronologie, gravité, prévention du paludisme, symptômes associés) : le cas **doit** fournir la réponse, sinon la question n'existe pas dans ce cas.
- **Question propre au cas** (fièvre, midazolam à domicile…) : élément complet avec `rubrique`, `sousRubrique`, `libelle`, `questionExemple`, `motsCles`, `reponse`.

### Un élément du cas

```json
{ "id": "automedication", "rubrique": "histoire_maladie", "sousRubrique": "prise_en_charge",
  "pertinence": "cle",
  "libelle": "Automédication",
  "questionExemple": "A-t-elle pris des médicaments pour ses maux de tête ? Lesquels ?",
  "motsCles": ["=ains", "anti inflammatoire", "paracetamol"],
  "exclusions": ["habituel"],
  "reponse": "Oui, elle a pris des anti-inflammatoires qu'on avait à la maison.",
  "note": "Automédication par AINS",
  "pourquoi": "L'automédication peut masquer la fièvre et retarder la prise en charge.",
  "aValider": true }
```

| Champ | Rôle |
|---|---|
| `pertinence` | `cle` (l'étudiant doit la poser), `utile`, ou `systematique` (par défaut pour une question standard) |
| `reponse` | Ce que dit la famille, **à la première personne, ton naturel** |
| `note` | Phrase courte écrite dans le carnet de l'étudiant |
| `pourquoi` | Explication du débriefing (surtout pour les questions clés) |
| `motsCles` | Mots en plus de ceux de la question standard |
| `exclusions` | Si un de ces mots est présent, la question ne se déclenche pas (évite les confusions) |
| `inclut` | Liste d'autres `id` marqués comme obtenus quand cette réponse est donnée |
| `aValider` | À vrai si la réponse est une proposition à faire relire par un médecin |

### Comportement de la famille

- Une question précise donne la réponse correspondante. Une même question peut déclencher plusieurs réponses (3 au maximum) ; au-delà, la famille demande de poser les questions **une par une**.
- Une **question ouverte** (« racontez-moi… ») fait raconter 2 éléments de la liste `recitSpontane`, dans l'ordre. N'y mettez pas les éléments qui doivent être demandés précisément (par exemple un sédatif donné à domicile).
- Une question sans rapport : « je ne sais pas, pouvez-vous reformuler ? ». Une question déjà posée : « je vous l'ai déjà dit ».
- Salutation, présentation, empathie et synthèse sont repérées et commentées au débriefing (**sans note**).
- Le bouton « Besoin d'aide ? » (-2) désigne la première rubrique non explorée, puis ajoute l'`aide` du cas.

### Mots-clés

- Écrits en **minuscules, sans accent, sans apostrophe** (le moteur ignore de toute façon accents et majuscules).
- 3 lettres ou moins : mot entier. Pour forcer un mot entier plus long, écrivez `=ains` (sinon « certains » le déclencherait).
- Plus de 3 lettres : trouvé à l'intérieur d'un mot (`cepha` reconnaît « céphalées »). Fautes de frappe légères tolérées à partir de 6 lettres.
- Testez avec de vraies phrases d'étudiants (`node tools/test-engine.js` contient une batterie à imiter).

### Relecture médicale

`node tools/export-a-valider.js > A-VALIDER.md` produit la liste de tout ce qui reste à faire valider par un clinicien : réponses marquées `aValider`, réponses par défaut utilisées, textes « pourquoi » des questions clés.

## 5b. Examen clinique : l'étudiant mène l'examen

À l'étape 2, une silhouette du patient et cinq outils (Inspecter, Palper, Percuter, Ausculter, Neuro). L'étudiant choisit un outil puis touche une zone du corps (tête et cou, thorax, abdomen, membres, corps entier). Les résultats s'affichent et vont dans le « Carnet d'examen ».

- Le **catalogue** de manœuvres est commun à tous les cas (`data/interface.json`, bloc `examenPhysique`). Chaque manœuvre a une région (pour le débriefing), une `zone` du corps, une `technique` (donc un outil) et un **résultat normal par défaut**.
- Un cas ne liste dans `manoeuvres` que ce qui le distingue : `id` (celui du catalogue), `resultat`, `pertinence` (`cle`, `utile`, `systematique`), `pourquoi`, `aValider`.
- Une manœuvre **clé** doit avoir son propre `resultat` (le validateur refuse le résultat normal par défaut).
- Une manœuvre **utile** sans `resultat` garde le résultat normal : écrivez seulement le `pourquoi` (ex. chercher un purpura ou une splénomégalie).
- Une manœuvre **propre au cas** (absente du catalogue) demande `region`, `zone`, `libelle`, `technique`, `resultat`.
- Un outil appliqué sur une zone sans manœuvre correspondante donne « Rien de particulier à noter ». Aucune pénalité.
- Si l'étudiant continue sans aucune manœuvre clé : `malusSiOubli` points en moins, et les manœuvres clés sont ajoutées à son carnet.
- Au débriefing : une carte repliée « Examen clinique » (manœuvres clés réalisées, détail par région au clic).

## 5c. Menu d'accueil et thème

- Le menu (services, modes express, cas du jour) est piloté par `data/interface.json`, bloc `accueil`. Un service avec au moins un cas dans `data/cas-index.json` est ouvert ; les autres affichent « Bientôt ».
- Pour ajouter un service : une entrée dans `accueil.services` (`id`, `nom`, `couleur`, `icone`).
- Le mode clair/sombre se règle avec le bouton soleil/lune (choix mémorisé ; sinon suit le réglage du téléphone). Les couleurs sont des variables dans `styles.css` (`:root` et `:root[data-theme="dark"]`).

## 6. Adapter le cas au contexte (les « nuances »)

Ces champs changent l'esprit du cas sans toucher au moteur :

- **Lieu et ressources** : `introduction.lieu` et `introduction.contexte` (zone d'endémie, structure isolée, consultation, domicile...).
- **Constantes** : ne renseignez que celles qui sont citées ou pathologiques. Toutes les autres sont complétées automatiquement par des **valeurs normales** (`constantesParDefaut` dans `data/interface.json` : TA 120/80, FC 80, FR 16, SpO₂ 98 %, T° 37,0 °C, glycémie 100 mg/dl). Les six constantes sont toujours visibles dans l'aperçu, à l'examen physique et sur le moniteur. Une valeur du cas remplace la valeur normale.
- **Examens acceptables** : listez les examens raisonnables mais non prioritaires, avec `malus: 0` (ou un petit malus). Sans `resultat`, l'étudiant voit « aucun résultat disponible dans ce cas ».
- **Traitement** : une `groupesTraitement` par classe thérapeutique exigée. L'étudiant doit en couvrir **chacune**.
- **Difficulté** : jouez sur le nombre d'informations essentielles, les pièges (examen utile mais non prioritaire, erreur fatale plausible) et `tentativesDiagnosticAvantReponse`.

## 7. Examens avec prérequis (ex. imagerie avant la PL)

Certains examens exigent une précaution préalable. Dans `examensValides` :

- Les examens qui peuvent se **substituer** l'un à l'autre portent le même `groupeAlternatif` (ex. imagerie cérébrale **ou** fond d'œil). Un seul suffit pour valider le groupe.
- L'examen sensible porte un `prerequis` : `groupe` (le groupe à faire d'abord), `malus`, `libelleJournal` (intitulé dans le débriefing) et `message` (explication affichée à l'étudiant).
- Si l'étudiant demande l'examen sensible trop tôt : il est **bloqué** (pas de résultat), le malus s'applique une seule fois, puis l'examen passe dès qu'un examen du groupe est fait.
- Si les deux sont demandés dans le même message dans le bon ordre (« scanner puis PL »), aucune pénalité.
- Le bilan est complet quand tous les examens sans groupe sont faits **et** qu'un examen de chaque groupe est fait.

Voir `modeles/modele-cas.json` pour un exemple complet.

## 7b. Bilan paraclinique : la demande d'examens

Dans l'application, l'examen clinique et le bilan complémentaire sont sur **la même page** (deux onglets) ; les données restent dans `etape2_examen_physique` et `etape3_paraclinique`. L'étudiant **coche** les examens par catégorie (Biologie, Parasitologie, Imagerie, Examens ciblés), puis envoie la demande ; il peut aussi écrire un examen absent de la liste.

- Le **catalogue** de la demande est commun à tous les cas (`data/interface.json`, bloc `bilan`). Chaque nom du catalogue est comparé aux `motsCles` des examens du cas, comme si l'étudiant l'avait écrit.
- Examen du cas (`examensValides`) = prioritaire, avec `resultat`, `pourquoi` (débriefing) et `aValider`. Examen de `examensAcceptables` = raisonnable, malus 0 en général. Tout le reste du catalogue est « sans intérêt ici » : `malusExamenInutile` (une fois par examen).
- Un nouvel examen du catalogue (par exemple « Radiographie du rachis ») s'ajoute dans `bilan.categories` ; vérifiez qu'il ne déclenche pas un examen du cas par erreur (`node tools/test-engine.js` contient la correspondance du cas actuel).
- Plusieurs examens envoyés ensemble : ceux qui ont un `prerequis` (ponction lombaire) sont traités en dernier, donc « imagerie + PL » dans la même demande ne coûte rien.
- Au débriefing : carte repliée « Bilan paraclinique » (prioritaires demandés ou non, avec résultat et pourquoi ; examens raisonnables ; demandés trop tôt ; sans intérêt).

## 8. Liste de contrôle avant publication

- [ ] Constantes cohérentes avec les résultats de l'examen (même fréquence cardiaque, etc.)
- [ ] Chaque manœuvre clé de l'examen a son résultat et son « pourquoi » ; les résultats par défaut ne contredisent pas le cas
- [ ] Masculin/féminin cohérent partout (patient ou patiente)
- [ ] Chaque étape a un `aide` (sauf traitement et débriefing)
- [ ] L'anamnèse a 5 à 10 questions clés, chacune avec un `pourquoi`, et aucune réponse n'est un récit (la famille parle à la première personne)
- [ ] Les réponses marquées `aValider` ont été relues par un clinicien
- [ ] Aucun mot-clé d'examen acceptable n'est aussi un examen prioritaire
- [ ] Chaque examen prioritaire a un « pourquoi » et peut être demandé depuis le catalogue (le validateur prévient sinon)
- [ ] Les examens à risque (PL, etc.) ont leur `prerequis` si une précaution est nécessaire
- [ ] Aucun médicament attendu n'est aussi une erreur fatale
- [ ] Le cas a été joué en entier, une fois sans faute et une fois avec des erreurs
- [ ] Contenu médical relu et validé par un clinicien


### Résultats normaux
Chaque examen du catalogue `ui.bilan` a un champ `normal` : il est affiché quand l'étudiant demande un examen non prioritaire (acceptable sans `resultat`, ou sans intérêt, ce dernier coûtant `malusExamenInutile`). À faire valider par un clinicien quand l'examen serait en réalité perturbé dans la maladie du cas (ex. NFS, CRP dans un paludisme grave).


## Ajouts (v23)
- `introduction.patient.sexe: "M"` : l'application met automatiquement les textes de l'interface au masculin.
- Un bloc `interface` dans un cas remplace les textes partagés (messages, examenPhysique.messageAucuneCle).
- Les cas `cas-mi-*` sont générés depuis `sources-cas/medecine-interne-lot-1.json` par `python3 tools/convertir-cas-source.py` (brouillon, tout est `aValider`). Contrôle : `node tools/test-cas-mi.js`.

---

## Résultats chiffrés, images et sons (v42)

**Valeurs d'un examen** (biologie, gaz du sang…) : dans `examensValides` ou `examensAcceptables`, ajoutez `valeurs`. L'application affiche un tableau « Paramètre / Résultat / Valeurs usuelles » et marque ↑ ou ↓ toute valeur hors fourchette.

```json
"valeurs": [
  { "nom": "Hémoglobine", "unite": "g/L", "valeur": { "F": "82", "M": "90" }, "ref": { "F": "120–160", "M": "130–170" } },
  { "nom": "CRP", "unite": "mg/L", "valeur": "148", "ref": "< 5" }
]
```
`valeur` et `ref` peuvent être un texte unique ou un objet `{ "F": …, "M": … }` (selon `introduction.patient.sexe`). Les valeurs normales de tous les examens du catalogue (NFS, ionogramme, bilan hépatique…) sont déjà dans `data/interface.json` ; un examen normal non précisé par le cas les affiche tout seul. Un examen « groupe » peut en couvrir plusieurs : `"catalogue": ["nfs", "iono", "creat", "crp"]`.

**Images et sons** : ajoutez `media` à un examen du bilan (radio, scanner…) ou à une manœuvre de l'examen physique (auscultation, par exemple).

```json
"media": [
  { "type": "image", "src": "medias/rx-thorax-pneumonie.webp", "legende": "Radiographie du thorax de face", "alt": "Opacité alvéolaire du lobe inférieur droit" },
  { "type": "audio", "src": "medias/crepitants.mp3", "legende": "Crépitants des bases" }
]
```
Placez les fichiers dans un dossier `medias/` et ajoutez-les à la liste de `sw.js` pour le mode hors ligne. **Vérifiez la licence de chaque image ou son avant tout usage commercial** : beaucoup de banques (Radiopaedia, par exemple) sont en licence non commerciale.

`node tools/test-anamnese-phrases.js` vérifie aussi que chaque valeur « normale » du catalogue est bien dans sa propre fourchette, pour les deux sexes.

## Cas issus des comptes rendus de garde (v49)

Flux de travail :
1. Le contenu anonymisé (jamais de nom de patient/soignant, ni de date exacte de garde) est saisi dans `sources-cas/base-cas-cliniques.json` (référence unique).
2. Le cas jouable est construit par `tools/construire-cas-garde.py` (helpers `std/cust/man/exam/val`), qui écrit `data/cas-<nom>.json` et met à jour `data/cas-index.json`.
3. Contrôle : `node tools/validate-case.js`.
4. Export Word : `NODE_PATH=$(npm root -g) node tools/exporter-base-word.js sources-cas/MEDICS_base_cas_cliniques.docx`. Le Word est un export : pour corriger, modifier le JSON (ou demander à Claude), puis régénérer.

Options de moteur utiles :
- `exclusions` sur un examen (bilan) : mots qui annulent la correspondance (ex. `"exclusions": ["thorac"]` pour que « scanner thoracique » ne valide pas le scanner cérébral).
- `etapes.etape5_traitement.effetsMedicaments[idMedicament] = {effets:[{constante,delta,min,max}], reaction, objectifs}` : effets propres au cas (le catalogue n'est jamais modifié).
- `objectifsAttendus` : objectifs thérapeutiques attendus ; `erreursFatales` est facultatif.
- `interface.messages` (`traitementPartiel`, `traitementComplet`) : messages propres au cas.
- Résultat absent des sources : mettre « non renseigné » plutôt qu'inventer une valeur. Tout contenu reste `aValider` jusqu'à relecture par un praticien.

## Sauvegarde, apprentissage (v50)
- La progression d'un cas est sauvegardée au début de chaque étape (clé `medics:case-save:v1`, un seul cas à la fois) ; « Reprendre » apparaît sur l'accueil et dans la liste des cas. On reprend au début de l'étape en cours.
- Une entrée de `data/cas-index.json` avec un champ `statut` affiche l'étiquette « Brouillon à valider » ; supprimez `statut` une fois le cas validé par un praticien.
- Mode apprentissage (Réglages) : indices gratuits et correction affichée en quittant chaque étape.
- Les étapes terminées dans la barre du haut sont cliquables : elles rouvrent l'entretien (étape 1) ou le dossier (étapes suivantes).
- Mentions légales : `mentions.html` (à compléter avec l'identité complète et le contact avant toute vente).

## Trousse d'urgence (v54)
- Fichiers : `urgences.js` (moteur), `data/urgences.json` (9 urgences, 27 gestes, textes), `tools/test-urgences.js`.
- Un bouton « Urgence » apparaît sur le bord droit pendant les étapes 1 à 4. Il s'allume quand une urgence est détectée à partir du moniteur (SpO₂ < 92, T ≥ 38,5, TA systolique < 90, glycémie < 60) ou déclarée par le cas.
- Si rien n'est fait, le patient s'aggrave peu à peu (après 45 s, puis toutes les 15 à 30 s selon l'urgence). Un geste indiqué suspend l'aggravation 90 s. Réglage « Le patient s'aggrave si on ne fait rien » ; automatiquement désactivé en mode apprentissage (où les indications sont aussi expliquées sans pénalité).
- Notation : premier geste rapide +2, tardif −3, geste sans indication −2, geste dangereux −10, danger vital non traité −5, urgence stabilisée +2. Tout est dans le journal du débriefing, avec une section « Gestes d'urgence ».
- Dans un cas (JSON, clé facultative `urgences` au premier niveau) :
  - déclarer une urgence qui n'a pas de constante : `"urgences": {"douleur": {"eva": 8}, "convulsion": true, "hemorragie": true, "anaphylaxie": true, "bronchospasme": true}` ;
  - supprimer une urgence détectée : `"ignorer": ["fievre"]` ;
  - interdire un geste dans ce cas : `"gestes": {"remplissage": {"interdit": "OAP : le remplissage aggrave la surcharge."}}` ;
  - limiter l'effet d'un geste : `"gestes": {"o2_mhc": {"plafond": {"saturation": 90}, "note": "BPCO : viser 88 à 92 %."}}`.
- Le contenu clinique des gestes est à valider par un praticien (statut indiqué dans `data/urgences.json`).

## Urgences v56 : mode expert, pièges, famille, protocole
- Chaque problème de `data/urgences.json` a : `pieges` (gestes à ne pas faire, −3 points, effets nocifs), `famille` (`mieux`, `stable`, `pire` : phrases de la famille, bulle + historique de l'entretien + voix), `protocole` (« ce qu'il fallait faire », affiché au débrief).
- Mode expert (Réglages, `medics:urgexpert`, actif par défaut, coupé en mode apprentissage) : liste mélangée sans indices = bons gestes + pièges + 3 médicaments sans rapport (−2).
- Halo vert fluo : léger après un geste indiqué, complet à la stabilisation.
- Décor de Noël : `saison.js`, actif du 20 décembre au 2 janvier chaque année, aperçu forcé avec `?noel=1`, désactivable dans Réglages.

## Doses v57
- Les doses viennent de `data/doses.json`, généré par `python3 tools/build-doses.py` (à modifier dans ce script, puis relancer). Chaque médicament a une règle `adulte` et/ou `enfant` (calcul au poids, poids estimé d'après l'âge, ou `introduction.patient.poidsKg` dans le cas), avec la dose de référence, une note et 3-4 propositions (bon / faible / excessif / dangereux).
- Choix de dose facultatif (« Je ne précise pas ») : +2 bonne dose (si le médicament est justifié), 0 sous-dosage, −2 surdosage, −5 surdosage dangereux ; rien en mode apprentissage (correction immédiate à la place). Le débrief a une section « Doses » avec « sonnette d'alarme » pour les surdosages.
- Dans la trousse d'urgence : champ `dose` sur un geste de `urgences.json` = id d'une règle de `doses.json`.
- Test : `node tools/test-doses.js`.

## Ajouter une image ou un son (v60)
`node tools/ajouter-media.js <id-du-cas> <examen|manoeuvre> <cle> <fichier> "<légende>" ["<alt>"]` : réduit l'image (WebP 1400 px) ou convertit le son (MP3 mono, 45 s max), le range dans `medias/`, l'ajoute au cas et à la liste hors ligne de `sw.js`. Images : aucun nom, date ni visage ; vérifier la licence.

## Canevas et complétude (v61)
- `sources-cas/MEDICS_canevas_cas_clinique.docx` : le canevas à remplir (✱ jouable · ◇ complet · ★ excellent).
- `node tools/completude-cas.js [fichier]` : donne le niveau de chaque cas (Incomplet / Jouable / Complet / Excellent) et la liste exacte de ce qui manque.
- Le dossier du patient (volet de gauche) affiche en section VI les soins d'urgence reçus (heure, geste, dose choisie).

## Phrases non comprises (v62)
Réglages > « Améliorer l'anamnèse » : liste locale des phrases mal comprises (rien, hésitation, choix après hésitation, reconnue par l'IA, signalée). « Copier la liste » puis la coller dans la conversation ; `node tools/traiter-phrases.js liste.txt` la met en forme pour le tri.

## Score, anamnèse et bilan du traitement (v63)
- Le score ne fait que baisser : un bon geste affiche « ✓ » mais ne rend pas de points.
- Quitter l'anamnèse coûte : −2 par question essentielle (« clé ») non posée (plafond −12), −1 par étape de communication oubliée (salutation, présentation, empathie, synthèse). Pas de malus en mode apprentissage.
- Les remarques sur les objectifs de traitement sont données au débriefing (« Bilan du traitement »). Un objectif peut porter un champ `nuance` pour expliquer quand il est à discuter.
- Résultat d'examen chiffré : renseigner `valeurs` (nom, unité, valeur, ref) pour un tableau lisible comme la NFS.
- Phrase non comprise : l'élève choisit le sens ; elle est apprise sur l'appareil (`medics:anamnese:appris`) et ajoutée à la liste exportable (type `sens` pour le texte libre).

## Score par axe et questions « médicaments » (v64)
- Le débrief affiche les points perdus par axe (anamnèse, examen, diagnostic, traitement) et l'axe à travailler en priorité.
- Malus anamnèse en plus des questions clés : −1 par question « utile » non posée (max −5) et −1 par question « systématique » (max −5).
- Champ `avecReponse` d'un élément d'anamnèse : liste d'autres éléments qui sortent AVEC leur propre réponse (ex. « a-t-elle pris des médicaments ? » fait sortir l'automédication ET le midazolam). Si le cas ne contient aucun médicament, ne mettez simplement pas l'élément.

## Précision du diagnostic (v65)
Dans `etape4_diagnostic.diagnosticsAttendus[]`, un diagnostic peut avoir une `gradation` :
`{ "precis": "Méningo-encéphalite", "motsCles": ["encephalite"], "justification": "…ce qui distingue méningite simple / méningo-encéphalite / méningisme…", "signes": ["signe du dossier 1", "…"], "aValider": true }`
Le diagnostic général reste accepté sans pénalité ; le débrief indique « Diagnostic complet » si l'élève a écrit la forme précise (un de `motsCles`), sinon « la forme plus précise est… » avec les signes du dossier qui la justifient. Mettre `aValider: true` tant qu'un praticien n'a pas validé.

## Mise à jour qui n'arrive pas (v66)
Réglages → « Mise à jour » affiche la version (v66) et un bouton « Forcer la mise à jour » (vide le cache, garde la progression). L'appli se recharge seule quand une nouvelle version prend la main. En mode normal, les messages « bon/mauvais » (bilan complet, diagnostic validé, remarques de traitement) sont reportés au débriefing ; ils restent immédiats en mode apprentissage.

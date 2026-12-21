# Brancher l'IA (débriefing et correction des réponses libres)

L'application fonctionne sans IA. Dès que la clé est ajoutée, deux choses apparaissent toutes seules :
- en fin de cas, le bouton **« Analyser ma prise en charge »** (analyse personnalisée) ;
- dans le quiz, après une réponse libre tapée, un bloc **« Correction IA »** qui suggère « Je savais / Partiellement / Je ne savais pas ». L'étudiant garde le dernier mot.

## Mise en route (une seule fois)

1. Créez un compte sur **console.anthropic.com**, ajoutez un moyen de paiement, puis **API keys → Create key**. Copiez la clé (elle commence par `sk-ant-`). Ne l'envoyez à personne et ne la mettez jamais dans GitHub.
2. Dans la console, **fixez une limite de dépense mensuelle** (Limits). C'est la vraie protection contre les abus.
3. Sur **vercel.com** : votre projet → **Settings → Environment Variables** → ajoutez `ANTHROPIC_API_KEY` = votre clé (cochez Production). Facultatif : `ANTHROPIC_MODEL_QUIZ` (défaut `claude-haiku-5-5`) et `ANTHROPIC_MODEL_DEBRIEF` (défaut `claude-sonnet-5-5`).
4. Envoyez le dossier **`api/`** sur GitHub avec le reste (il doit rester à la racine, à côté de `index.html`). Vercel redéploie.
5. **Redéployez une fois** après avoir ajouté la variable (Deployments → ⋯ → Redeploy), sinon elle n'est pas prise en compte.
6. Test : ouvrez `https://votre-site/api/ia`. Vous devez voir `{"enabled":true}`.

## Comment l'IA reste fiable
- Elle ne reçoit que la **référence** : la réponse modèle, les points clés et l'explication de la carte du quiz ; les points clés, les diagnostics attendus et le déroulé de l'étudiant pour un cas. Elle a la consigne de n'inventer ni définition, ni dose, ni source, et d'écrire « à vérifier avec votre cours » pour ce qui n'est pas dans la référence.
- Une bonne réponse correcte mais absente de la référence peut donc être jugée « partielle » : c'est pourquoi la **qualité des réponses modèles et des points clés** décide de la qualité de la correction. Plus ils sont complets, meilleure est la correction.
- Le texte de l'étudiant est traité comme une donnée, pas comme une consigne (protection contre « ignore les règles »).

## Limites et coûts
- Chaque correction ou débriefing est un appel payant (faible pour une correction de quiz, plus élevé pour un débriefing). Surveillez la consommation dans la console.
- Une limite simple de 12 demandes par minute et par adresse est appliquée, et seul le site lui-même peut appeler la fonction. Ce n'est pas une protection absolue : gardez votre plafond de dépense.
- Sans connexion, ou si le service est indisponible, l'application revient au fonctionnement normal (auto-évaluation, débriefing standard).
- Les réponses des étudiants envoyées à l'IA quittent l'appareil : prévenez les utilisateurs dans vos conditions d'utilisation. Aucune donnée n'est enregistrée par l'application.

---

## IA gratuite pour l'anamnèse (Groq, avec Gemini en secours)

Le moteur local comprend déjà la plupart des questions. L'IA gratuite n'intervient que lorsque le moteur n'est pas sûr : elle choisit, parmi les questions connues du cas, celle que l'étudiant a voulu poser. Elle ne rédige aucune réponse médicale et ne peut rien inventer (le serveur refuse tout identifiant qui n'est pas dans la liste). Sans clé, l'application fonctionne exactement comme avant.

1. Créez une clé gratuite sur **console.groq.com** (API Keys), sans carte bancaire. Facultatif, en secours : une clé gratuite sur **aistudio.google.com**.
2. Sur Vercel : Settings → Environment Variables → ajoutez `GROQ_API_KEY` (et éventuellement `GEMINI_API_KEY`). Production cochée. Ne mettez jamais la clé dans GitHub.
3. Redéployez une fois (Deployments → ⋯ → Redeploy).
4. Test : ouvrez `https://votre-site/api/anamnese`. Vous devez voir `{"enabled":true,"provider":"groq"}`.

Réglages facultatifs : `GROQ_MODEL_ANAMNESE` (défaut `openai/gpt-oss-20b`; l’ancien `llama-3.1-8b-instant` est arrêté depuis août 2026), `GEMINI_MODEL_ANAMNESE` (défaut `gemini-2.5-flash-lite`, à vérifier dans AI Studio car les noms changent), `IA_PROVIDER` (`groq` ou `gemini`).

Limites : les quotas gratuits sont partagés entre tous vos utilisateurs et peuvent changer ; une même question n'est jamais envoyée deux fois (mémoire du serveur). Si le quota est atteint, l'application continue avec le moteur local. Ne mettez jamais de données réelles de patients dans un cas : les textes des cas partent vers le fournisseur.

Tests sans réseau : `node tools/test-anamnese-api.js` (serveur) et `node tools/test-anamnese-phrases.js` (compréhension des phrases ; ajoutez-y chaque phrase mal comprise rencontrée en vrai).

Les étudiants peuvent signaler une réponse qui ne correspond pas à leur question : les phrases sont enregistrées sur leur appareil (`medics:anamnese:signalements`) en attendant un export.

## Savoir qui répond : l'algorithme ou l'IA
- L'algorithme du code répond **toujours en premier**. L'IA n'est appelée que lorsqu'il n'est pas sûr (aucune réponse claire, ou hésitation), puis elle choisit **une question connue de la liste**. Elle n'écrit jamais de réponse médicale.
- Mode diagnostic : ouvrez l'application avec `?diag=1` à la fin de l'adresse (ex. `https://votre-site.vercel.app/?diag=1`). Après chaque question de l'anamnèse, une bulle « Diagnostic » indique : *algorithme*, *algorithme (hésitation)*, *algorithme (rien trouvé)* ou *IA (a reconnu la question)*.
- Pour l'activer durablement dans un navigateur : `localStorage.setItem("medics:diag","1")`.

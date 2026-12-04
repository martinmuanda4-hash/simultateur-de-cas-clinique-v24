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

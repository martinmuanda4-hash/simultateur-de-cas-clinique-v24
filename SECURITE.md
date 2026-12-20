# Sécurité de MEDIC'S

## Déjà en place
- Les clés (Groq, Gemini, Anthropic) vivent uniquement dans Vercel → Settings → Environment Variables. Jamais dans le code ni sur GitHub.
- `vercel.json` : en-têtes de sécurité (CSP qui n'autorise que vos propres scripts, anti-iframe, HSTS, nosniff, referrer, permissions).
- `api/_guard.js` : seuls les appels venant du site lui-même sont acceptés (un appel direct sans en-tête Origin est refusé), plus un plafond quotidien (variable `IA_DAILY_CAP`, défaut 1500 appels par fonction et par jour).
- Limite de 20 appels/minute par adresse, taille des requêtes bornée, réponse IA limitée à un identifiant connu.
- `node tools/check-secrets.js` : cherche des clés oubliées dans le dépôt. Lancez-le avant chaque envoi.

## À faire sur vos comptes (10 minutes)
1. Double authentification (2FA) sur GitHub, Vercel, Groq, Google.
2. Mot de passe unique et long par service (gestionnaire de mots de passe ou passkey).
3. Dépôt GitHub en **privé** si possible (Settings → General → Danger zone → Change visibility).
4. Groq/Gemini : rester sur le palier gratuit sans carte bancaire. Pas de facture possible.
5. Si une clé a pu fuiter : la révoquer chez le fournisseur, en créer une nouvelle, la remplacer dans Vercel, redéployer.

## Limites connues
- Le compteur quotidien et la limite par minute sont en mémoire : ils repartent à zéro quand le serveur redémarre. Pour un compteur partagé et durable, ajouter Upstash Redis (palier gratuit).
- Tout ce qui est dans le navigateur (cas, questions) est lisible par un visiteur. Pour protéger du contenu payant, il faudra un accès par licence vérifié côté serveur.

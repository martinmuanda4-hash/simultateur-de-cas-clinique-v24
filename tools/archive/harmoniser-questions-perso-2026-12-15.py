#!/usr/bin/env python3
"""Intègre au fichier de base les 27 questions écrites sur le téléphone du 2026-12-09 au 2026-12-15
(gynéco-obstétrique : manœuvres de Léopold, HTA et grossesse, surveillance fœtale), relues et harmonisées :
orthographe médicale, une idée par point clé, mots-clés + variantes, variantes à trous, thèmes regroupés.
Deux paires de doublons sont fusionnées (facteurs de risque ; traitement préventif).
ATTENTION : les ids perso repartent de 100000 sur le téléphone ; l'ancienne table `migrations_perso`
(100000-100022 -> 140-162, déjà appliquée) est donc REMPLACÉE par la nouvelle. Relançable sans effet."""
import json, os
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "quiz.json")
GO = "Gynéco-obstétrique"
EXAM, HTAG, SURV, TERM = "Examen obstétrical", "HTA et grossesse", "Surveillance fœtale", "Terminologie obstétricale"
def P(idee, *mots): return {"idee": idee, "mots_cles": list(mots)}
def L(q, m, pts): return {"question": q, "reponse_modele": m, "points_cles": pts}
def T(texte, *reps): return {"texte": texte, "reponses": list(reps)}

# (perso_ids, date, sous_theme, libre, trou|None, a_verifier, explication)
C = [
 ([100000], "2026-12-09", EXAM, L("À quoi consiste la 3e manœuvre de Léopold ?",
   "Elle consiste à déterminer la partie fœtale (présentation) qui se trouve au niveau du détroit supérieur, c'est-à-dire dans le bassin maternel.",
   [P("Déterminer la partie fœtale (la présentation)", "présentation", "partie fœtale", "déterminer"),
    P("Celle qui est au niveau du détroit supérieur (bassin maternel)", "détroit supérieur", "bassin")]), None, False, ""),
 ([100001], "2026-12-09", EXAM, L("Quel paramètre évalue-t-on à la 3e manœuvre de Léopold ?", "La présentation.",
   [P("La présentation", "présentation")]), T("Le paramètre évalué à la 3e manœuvre de Léopold est la ____.", "présentation"), False, ""),
 ([100002], "2026-12-09", TERM, L("Qu'entendez-vous par présentation ?",
   "La présentation est la partie du fœtus qui se trouve au niveau du détroit supérieur (bassin maternel) et qui s'y engage.",
   [P("Partie du fœtus au niveau du détroit supérieur (bassin maternel)", "partie du fœtus", "détroit supérieur", "bassin"),
    P("Celle qui s'y engage", "engage", "engager")]), None, True,
   "« noves » lu comme « niveau » dans ta réponse d'origine : à relire."),
 ([100003], "2026-12-09", TERM, L("Qu'entendez-vous par position ?",
   "La position est le rapport entre les repères de la présentation et les repères du bassin maternel.",
   [P("Rapport entre les repères de la présentation…", "repères", "présentation", "rapport"),
    P("… et les repères du bassin maternel", "bassin", "bassin maternel")]), None, False, ""),
 ([100004], "2026-12-09", EXAM, L("À quoi consiste la 4e manœuvre de Léopold ?",
   "Elle consiste à déterminer le degré de descente (degré d'engagement) de la présentation.",
   [P("Déterminer le degré de descente", "degré de descente", "descente", "déterminer"),
    P("C'est-à-dire le degré d'engagement", "engagement", "degré d'engagement")]), None, False, ""),
 ([100005], "2026-12-09", EXAM, L("Combien de degrés d'engagement distingue-t-on ?",
   "4 degrés : mobile, amorcé, fixé, engagé.",
   [P("4 degrés", "4", "quatre"), P("Mobile", "mobile"), P("Amorcé", "amorcé", "amorce"), P("Fixé", "fixé", "fixe"), P("Engagé", "engagé")]),
   T("On distingue ____ degrés d'engagement : mobile, amorcé, fixé, engagé.", "4", "quatre"), False, ""),
 ([100006], "2026-12-09", TERM, L("Qu'appelle-t-on engagement ?",
   "C'est le franchissement du détroit supérieur par la présentation (par le plus grand diamètre de la présentation).",
   [P("Franchissement du détroit supérieur par la présentation", "franchissement", "détroit supérieur", "présentation"),
    P("Par le plus grand diamètre de la présentation", "plus grand diamètre", "diamètre")]),
   T("L'engagement est le franchissement du ____ supérieur par le plus grand diamètre de la présentation.", "détroit", "detroit"), False, ""),
 ([100007], "2026-12-12", HTAG, L("Définissez la pré-éclampsie.",
   "La pré-éclampsie est une pathologie gravidique caractérisée par une HTA apparaissant à partir de la 20e semaine de grossesse, associée à une protéinurie.",
   [P("Pathologie gravidique", "gravidique", "pathologie de la grossesse"),
    P("HTA à partir de la 20e semaine", "HTA", "20", "20 SA"),
    P("Associée à une protéinurie", "protéinurie")]), T("La pré-éclampsie associe une HTA à partir de la 20e semaine de grossesse et une ____.", "protéinurie", "proteinurie"), False, ""),
 ([100008], "2026-12-12", HTAG, L("Qu'entendez-vous par HTA gravidique ?",
   "C'est une HTA apparaissant à partir de la 20e SA, sans protéinurie.",
   [P("HTA à partir de la 20e SA", "HTA", "20", "20 SA"), P("Sans protéinurie", "sans protéinurie", "protéinurie")]), None, False, ""),
 ([100009], "2026-12-12", HTAG, L("Qu'entendez-vous par HTA chronique (ou essentielle) ?",
   "C'est une HTA présente avant la 20e SA (préexistante à la grossesse) ; la femme reste hypertendue toute sa vie.",
   [P("HTA présente avant la 20e SA (préexistante)", "avant 20", "avant la 20", "préexistante", "20 SA"),
    P("Elle persiste toute la vie (après la grossesse)", "persiste", "toute sa vie", "reste")]), None, True,
   "Ta réponse d'origine disait « femme non connue hypertendue », ce qui contredit « reste HTA toute sa vie » et la définition de la pré-éclampsie surajoutée : reformulé en « HTA avant 20 SA / préexistante ». À confirmer avec ton cours."),
 ([100010], "2026-12-12", HTAG, L("Qu'entendez-vous par pré-éclampsie surajoutée ?",
   "C'est la survenue d'une protéinurie chez une femme connue hypertendue (HTA chronique).",
   [P("Survenue d'une protéinurie", "protéinurie", "s'ajoute"),
    P("Chez une femme connue hypertendue (HTA chronique)", "hypertendue", "HTA chronique", "connue")]), None, False, ""),
 ([100011, 100013], "2026-12-15", HTAG, L("Citez les facteurs de risque de la pré-éclampsie.",
   "1. Antécédent de pré-éclampsie\n2. Primiparité\n3. Âge extrême (< 18-20 ans et > 35-40 ans)\n4. Grossesse gémellaire\n5. Espace intergénésique > 5 ans\n6. Comorbidités (HTA, diabète, obésité)",
   [P("Antécédent de pré-éclampsie", "antécédent", "atcd", "pré-éclampsie"),
    P("Primiparité", "primiparité", "primipare", "première grossesse"),
    P("Âge extrême (< 18-20 ans et > 35-40 ans)", "âge extrême", "âge", "extrême"),
    P("Grossesse gémellaire", "gémellaire", "jumeaux", "multiple"),
    P("Espace intergénésique > 5 ans", "intergénésique", "espace", "5 ans"),
    P("Comorbidités : HTA, diabète, obésité", "comorbidités", "HTA", "diabète", "DBT", "obésité")]), None, False,
   "Fusion de tes deux versions de cette question (12-12 et 12-15)."),
 ([100012, 100014], "2026-12-15", HTAG, L("Qui peut bénéficier du traitement préventif de la pré-éclampsie ?",
   "1. Les femmes avec un antécédent de pré-éclampsie\n2. Les femmes avec plusieurs facteurs de risque",
   [P("Les femmes avec un antécédent de pré-éclampsie", "antécédent", "atcd", "pré-éclampsie"),
    P("Les femmes avec plusieurs facteurs de risque", "plusieurs facteurs", "facteurs de risque", "plusieurs")]), None, False,
   "Fusion de tes deux versions de cette question (12-12 et 12-15)."),
 ([100015], "2026-12-15", HTAG, L("Quelles sont les formes cliniques de la pré-éclampsie ?",
   "Deux formes :\n- Modérée : TAS 140-159 mmHg, TAD 90-109 mmHg, œdèmes modérés, protéinurie modérée\n- Sévère : TAS ≥ 160 et/ou TAD ≥ 110 mmHg, œdèmes généralisés, protéinurie massive, ou signes de pré-éclampsie + au moins une complication",
   [P("Deux formes : modérée et sévère", "modérée", "sévère", "deux"),
    P("Modérée : TAS 140-159, TAD 90-109, œdèmes et protéinurie modérés", "140", "159", "90", "109", "modérés"),
    P("Sévère : TAS ≥ 160 et/ou TAD ≥ 110", "160", "110"),
    P("Sévère : œdèmes généralisés, protéinurie massive", "généralisés", "massive"),
    P("Ou signes de pré-éclampsie + au moins une complication", "complication")]), None, True,
   "« > 160 » écrit dans tes notes, remplacé par « ≥ 160 et/ou TAD ≥ 110 » (seuils usuels) : à confirmer avec ton cours."),
 ([100016], "2026-12-15", HTAG, L("Quelles sont les complications maternelles de la pré-éclampsie ?",
   "Tête : éclampsie, AVC, rétinopathie hypertensive.\nThorax : OAP, cardiopathie hypertensive.\nAbdomen : IRA, HELLP syndrome, ascite.",
   [P("Tête : éclampsie", "éclampsie"), P("Tête : AVC", "AVC", "accident vasculaire"), P("Tête : rétinopathie hypertensive", "rétinopathie"),
    P("Thorax : OAP", "OAP", "œdème aigu du poumon"), P("Thorax : cardiopathie hypertensive", "cardiopathie"),
    P("Abdomen : IRA", "IRA", "insuffisance rénale"), P("Abdomen : HELLP syndrome", "HELLP"), P("Abdomen : ascite", "ascite")]), None, False, ""),
 ([100017], "2026-12-15", HTAG, L("Qu'est-ce que l'éclampsie ?",
   "L'éclampsie est la complication ultime de la pré-éclampsie, caractérisée par des convulsions.",
   [P("Complication ultime de la pré-éclampsie", "complication", "ultime", "pré-éclampsie"), P("Caractérisée par des convulsions", "convulsions", "crises convulsives")]),
   T("L'éclampsie est la complication ultime de la pré-éclampsie, caractérisée par des ____.", "convulsions"), False, ""),
 ([100018], "2026-12-15", HTAG, L("Qu'entendez-vous par prodrome éclamptique ?",
   "C'est l'ensemble des signes qui précèdent l'éclampsie.",
   [P("Ensemble des signes qui précèdent l'éclampsie", "signes", "précèdent", "éclampsie")]), None, False, ""),
 ([100019], "2026-12-15", HTAG, L("Quels sont les signes du prodrome éclamptique ?",
   "1. Céphalées\n2. Vertiges\n3. Flou visuel\n4. Acouphènes\n5. Épigastralgie en barre",
   [P("Céphalées", "céphalées", "maux de tête"), P("Vertiges", "vertiges"), P("Flou visuel", "flou visuel", "troubles visuels", "visuel"),
    P("Acouphènes", "acouphènes", "bourdonnements"), P("Épigastralgie en barre", "épigastralgie", "épigastrique", "barre")]), None, True,
   "« en barre de chaussure » abrégé en « en barre » (formule classique) : à relire."),
 ([100020], "2026-12-15", HTAG, L("Qu'entendez-vous par HELLP syndrome ?",
   "C'est un syndrome associant : hémolyse, élévation des transaminases et thrombopénie.\nCliniquement : ictère, douleur de l'épigastre et de l'hypocondre droit.",
   [P("Hémolyse", "hémolyse"), P("Élévation des transaminases", "transaminases", "cytolyse hépatique"), P("Thrombopénie", "thrombopénie", "plaquettes"),
    P("Cliniquement : ictère", "ictère"), P("Cliniquement : douleur de l'épigastre et de l'hypocondre droit", "épigastre", "hypocondre droit", "épigastralgie")]),
   T("Le HELLP syndrome associe une hémolyse, une élévation des transaminases et une ____.", "thrombopénie", "thrombopenie"), False, ""),
 ([100021], "2026-12-15", HTAG, L("Quelles sont les complications fœtales de la pré-éclampsie ?",
   "1. Souffrance fœtale chronique (SFC)\n2. Retard de croissance intra-utérin (RCIU)\n3. Hématome rétroplacentaire (HRP)\n4. Mort fœtale in utero (MFIU)\n5. Prématurité",
   [P("Souffrance fœtale chronique (SFC)", "souffrance fœtale", "SFC"), P("Retard de croissance intra-utérin (RCIU)", "RCIU", "retard de croissance"),
    P("Hématome rétroplacentaire (HRP)", "HRP", "hématome rétroplacentaire"), P("Mort fœtale in utero (MFIU)", "MIU", "MFIU", "mort fœtale", "mort in utero"),
    P("Prématurité", "prématurité", "prématuré")]), None, False, ""),
 ([100022], "2026-12-15", SURV, L("Qu'entendez-vous par NST (non stress test) ?",
   "C'est la surveillance du rythme cardiaque fœtal en dehors des contractions utérines.",
   [P("Surveillance du rythme cardiaque fœtal", "rythme cardiaque", "RCF", "surveillance"), P("En dehors des contractions utérines", "en dehors", "hors contractions")]),
   T("Le NST est la surveillance du rythme cardiaque fœtal en ____ des contractions utérines.", "dehors"), False,
   "« no stress test » corrigé en « non stress test »."),
 ([100023], "2026-12-15", SURV, L("Qu'entendez-vous par CST (contraction stress test) ?",
   "C'est la surveillance du rythme cardiaque fœtal pendant les contractions utérines spontanées.",
   [P("Surveillance du rythme cardiaque fœtal", "rythme cardiaque", "RCF", "surveillance"), P("Pendant les contractions utérines spontanées", "pendant", "spontanées")]), None, False, ""),
 ([100024], "2026-12-15", SURV, L("Qu'entendez-vous par OCT (oxytocin challenge test) ?",
   "C'est la surveillance du rythme cardiaque fœtal pendant les contractions utérines provoquées (par l'ocytocine).",
   [P("Surveillance du rythme cardiaque fœtal", "rythme cardiaque", "RCF", "surveillance"), P("Pendant les contractions utérines provoquées (ocytocine)", "provoquées", "ocytocine")]), None, False,
   "Développé : OCT = oxytocin challenge test (contractions provoquées par l'ocytocine)."),
 ([100025], "2026-12-15", SURV, L("Qu'est-ce que le score de Manning ?",
   "C'est le score biophysique à partir duquel on peut décider d'un accouchement par voie basse chez une femme pré-éclamptique modérée.",
   [P("Score biophysique", "biophysique", "score"), P("Permet de décider de l'accouchement par voie basse", "voie basse", "accouchement"),
    P("Chez une pré-éclamptique modérée", "modérée", "pré-éclamptique")]), None, True,
   "« maning » corrigé en Manning : à relire."),
 ([100026], "2026-12-15", SURV, L("De quoi est composé le score de Manning ?",
   "4 éléments échographiques (liquide amniotique, mouvements fœtaux, mouvements respiratoires diaphragmatiques, tonus fœtal) + le NST. Chaque élément est coté de 0 à 2. Le score est bon s'il est coté à au moins 7/10.",
   [P("4 éléments échographiques : liquide amniotique", "liquide amniotique", "LA"), P("Mouvements fœtaux", "mouvements fœtaux"),
    P("Mouvements respiratoires diaphragmatiques", "respiratoires", "diaphragmatiques"), P("Tonus fœtal", "tonus"), P("NST", "NST", "non stress test"),
    P("Chaque élément coté de 0 à 2", "0", "2", "coté"), P("Bon si au moins 7/10", "7", "10")]), None, True,
   "Seuil « au moins 7/10 » repris de tes notes ; beaucoup de sources donnent ≥ 8/10 comme score normal : à vérifier dans ton cours."),
]

d = json.load(open(PATH, encoding="utf-8"))
if d.get("migrations_perso", {}).get("100026", 0) >= 163:
    print("déjà intégré"); raise SystemExit
nxt = max(c["id"] for c in d["cartes"]) + 1
assert nxt >= 163 and nxt > max(d["retirer_ids"])
migr = {}
for pids, date, theme, libre, trou, verif, expl in C:
    card = {"id": nxt, "domaine": GO, "sous_theme": theme, "difficulte": 2, "source": "Mes questions", "lies": [],
            "a_verifier": verif, "explication": expl, "ajoute_le": date}
    if trou: card["trou"] = trou
    card["libre"] = libre
    d["cartes"].append(card)
    for p in pids: migr[str(p)] = nxt
    nxt += 1
d["migrations_perso"] = migr  # remplace l'ancienne table (mêmes ids perso réutilisés par le téléphone)
d["version"] += 1
json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("ajoutées:", len(C), "total:", len(d["cartes"]), "version", d["version"])

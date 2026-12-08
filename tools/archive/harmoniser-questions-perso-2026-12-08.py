#!/usr/bin/env python3
"""Intègre au fichier de base les 23 questions écrites sur le téléphone le 2026-12-08, relues et harmonisées
(orthographe médicale, une idée par point clé, mots-clés + variantes, thèmes regroupés).
Les ids perso 100000-100022 sont migrés vers les nouveaux ids officiels (progression conservée). Relançable sans effet."""
import json, os
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "quiz.json")
MI, GO = "Médecine interne", "Gynéco-obstétrique"
CHOC, TERM, EXAM = "Choc septique", "Terminologie obstétricale", "Examen obstétrical"

def P(idee, *mots): return {"idee": idee, "mots_cles": list(mots)}
def L(question, modele, points): return {"question": question, "reponse_modele": modele, "points_cles": points}
def T(texte, *reps): return {"texte": texte, "reponses": list(reps)}

# (perso_id, domaine, sous_theme, libre, trou|None, a_verifier, explication)
CARTES = [
 (100000, MI, CHOC, L("Pourquoi donne-t-on des corticoïdes en cas de choc septique ?",
   "1. Restauration de la sensibilité aux catécholamines\n2. Insuffisance surrénalienne relative\n3. Modulation de l'inflammation et de la microcirculation\n4. Effet minéralocorticoïde",
   [P("Restauration de la sensibilité aux catécholamines", "catécholamines", "sensibilité"),
    P("Insuffisance surrénalienne relative", "surrénalienne", "surrénale", "insuffisance"),
    P("Modulation de l'inflammation et de la microcirculation", "inflammation", "microcirculation"),
    P("Effet minéralocorticoïde", "minéralocorticoïde")]), None, False, ""),
 (100001, MI, CHOC, L("Expliquez la restauration de la sensibilité aux catécholamines par les corticoïdes dans le choc septique.",
   "Au cours du choc septique, les récepteurs adrénergiques vasculaires peuvent être désensibilisés ou sous-exprimés. Les corticoïdes restaurent la réponse vasoconstrictrice à la noradrénaline.",
   [P("Récepteurs adrénergiques vasculaires désensibilisés ou sous-exprimés", "récepteurs adrénergiques", "désensibilisés", "sous-exprimés"),
    P("Restauration de la réponse vasoconstrictrice à la noradrénaline", "vasoconstrictrice", "noradrénaline", "vasoconstriction")]), None, False, ""),
 (100002, MI, CHOC, L("Expliquez l'insuffisance surrénalienne relative dans le choc septique.",
   "L'agression septique peut entraîner une réponse corticoïde insuffisante par rapport aux besoins métaboliques et hémodynamiques du patient. L'apport d'hydrocortisone compense ce déficit fonctionnel.",
   [P("Réponse corticoïde insuffisante par rapport aux besoins métaboliques et hémodynamiques", "insuffisante", "besoins", "réponse corticoïde"),
    P("L'hydrocortisone compense le déficit fonctionnel", "hydrocortisone", "compense", "déficit")]), None, True,
   "Titre corrigé à partir de « Réponses surrénalienne relative » : à relire."),
 (100003, MI, CHOC, L("Expliquez l'effet anti-inflammatoire des corticoïdes dans le choc septique.",
   "Les corticoïdes freinent l'activation des facteurs pro-inflammatoires et limitent l'excès de monoxyde d'azote, inhibant ainsi la vasoplégie.",
   [P("Frein de l'activation des facteurs pro-inflammatoires", "pro-inflammatoires", "inflammatoires", "freinent"),
    P("Limitation de l'excès de monoxyde d'azote : moins de vasoplégie", "monoxyde d'azote", "NO", "vasoplégie")]), None, False, ""),
 (100004, MI, CHOC, L("Expliquez l'effet minéralocorticoïde des corticoïdes dans le choc septique.",
   "La rétention sodée.", [P("Rétention sodée", "rétention", "sodée", "sodium")]), T("L'effet minéralocorticoïde des corticoïdes dans le choc septique est la ____ sodée.", "rétention"), False, ""),
 (100005, GO, TERM, L("Définissez la parité.",
   "C'est le nombre d'accouchements (grossesses ayant atteint l'âge de viabilité).",
   [P("Nombre d'accouchements / grossesses ayant atteint l'âge de viabilité", "accouchements", "grossesses", "viabilité")]), None, False, ""),
 (100006, GO, TERM, L("Pourquoi dit-on que la grande multiparité est un facteur de risque de certaines pathologies obstétricales ?",
   "1. À cause des multiples cicatrices dans la muqueuse utérine (placenta praevia)\n2. À cause de l'atonie utérine (hémorragie du post-partum)",
   [P("Multiples cicatrices de la muqueuse utérine : placenta praevia", "cicatrices", "placenta praevia", "placenta prævia", "muqueuse"),
    P("Atonie utérine : hémorragie du post-partum", "atonie", "hémorragie", "post-partum")]), None, True,
   "Sujet « la grande multiparité » ajouté (absent de l'original), « agonie » lu comme atonie, « post parfum » comme post-partum : à relire."),
 (100007, GO, TERM, L("Définissez la gestité.", "C'est le nombre de grossesses déjà portées.",
   [P("Nombre de grossesses déjà portées", "grossesses", "portées", "nombre")]), None, False, ""),
 (100008, GO, TERM, L("Définissez l'abortus (nombre d'avortements, identité gynécologique).",
   "C'est le nombre d'expulsions du produit de conception avant l'âge de viabilité fœtale, qu'elles soient provoquées ou spontanées.",
   [P("Expulsion du produit de conception avant l'âge de viabilité", "expulsion", "produit de conception", "avortement"),
    P("Qu'elle soit provoquée ou spontanée", "provoquée", "spontanée")]), None, False, ""),
 (100009, GO, TERM, L("Qu'entendez-vous par viabilité ?",
   "La viabilité est l'âge à partir duquel le fœtus peut survivre en dehors de l'utérus.",
   [P("Âge à partir duquel le fœtus peut survivre hors de l'utérus", "survivre", "en dehors de l'utérus", "hors de l'utérus", "âge")]), None, False, ""),
 (100010, GO, TERM, L("Qu'entendez-vous par vitalité ?",
   "La vitalité renvoie à la présence de signes de vie du fœtus (activité cardiaque, mouvements).",
   [P("Présence de signes de vie du fœtus", "signes de vie", "vivant"),
    P("Activité cardiaque et mouvements", "activité cardiaque", "mouvements", "BCF")]), None, False, ""),
 (100011, GO, TERM, L("Qu'entendez-vous par terme probable ?", "Le terme probable est la date estimée de l'accouchement.",
   [P("Date estimée de l'accouchement", "date", "estimée", "accouchement")]), T("Le terme probable est la ____ estimée de l'accouchement.", "date"), False, ""),
 (100012, GO, TERM, L("Différenciez le terme du terme probable.",
   "Le terme est la période à laquelle la femme est censée accoucher (de 37 SA à 42 SA), tandis que le terme probable est la date estimée de l'accouchement.",
   [P("Terme : période où la femme est censée accoucher (37 à 42 SA)", "période", "37", "42", "censée accoucher"),
    P("Terme probable : date estimée de l'accouchement", "date", "estimée")]), None, False, ""),
 (100013, GO, EXAM, L("Quelles informations peut-on tirer de la hauteur utérine ?",
   "1. Le nombre de fœtus\n2. La quantité de liquide amniotique\n3. Elle oriente sur les dimensions du fœtus",
   [P("Nombre de fœtus", "nombre de fœtus", "grossesse multiple"),
    P("Quantité de liquide amniotique", "liquide amniotique", "amniotique"),
    P("Dimensions du fœtus", "dimensions", "taille")]), None, False, ""),
 (100014, GO, EXAM, L("Qu'entendez-vous par manœuvres de Léopold ?",
   "Ce sont l'ensemble des gestes réalisés par l'examinateur lors de l'examen de l'abdomen d'une gestante aux 2e et 3e trimestres de la grossesse.",
   [P("Ensemble de gestes de l'examinateur sur l'abdomen", "gestes", "examinateur", "abdomen"),
    P("Chez la gestante, aux 2e et 3e trimestres", "2e et 3e trimestre", "deuxième et troisième trimestre", "gestante")]), None, False, ""),
 (100015, GO, EXAM, L("À quoi consiste la 1re manœuvre de Léopold ?",
   "La 1re manœuvre de Léopold consiste à délimiter le fond utérin et à déterminer la partie fœtale qui l'occupe.",
   [P("Délimiter le fond utérin", "délimiter", "fond utérin"),
    P("Déterminer la partie fœtale qui l'occupe", "partie fœtale", "déterminer")]), None, False, ""),
 (100016, GO, EXAM, L("Quel paramètre est associé à la 1re manœuvre de Léopold ?", "La hauteur utérine.",
   [P("Hauteur utérine", "hauteur utérine", "hauteur")]), T("La 1re manœuvre de Léopold est associée à la mesure de la ____ utérine.", "hauteur"), False, ""),
 (100017, GO, EXAM, L("Quel est le diagnostic différentiel d'un fond utérin élevé (hauteur utérine trop grande) ?",
   "1. Grossesse multiple\n2. Hydramnios (polyhydramnios)\n3. Macrosomie fœtale\n4. Grossesse sur utérus myomateux\n5. Panicule adipeux important",
   [P("Grossesse multiple", "grossesse multiple", "gémellaire", "jumeaux"),
    P("Hydramnios (polyhydramnios)", "hydramnios", "polyhydramnios"),
    P("Macrosomie fœtale", "macrosomie", "gros fœtus"),
    P("Grossesse sur utérus myomateux", "myomateux", "myome", "fibrome"),
    P("Panicule adipeux important", "panicule adipeux", "obésité", "graisse")]), None, True,
   "« Macrospore » lu comme macrosomie, « foeutal » comme fœtal : à relire."),
 (100018, GO, EXAM, L("Quel est le diagnostic différentiel d'un fond utérin faible (hauteur utérine trop petite) ?",
   "1. Retard de croissance intra-utérin (RCIU)\n2. Oligoamnios (oligohydramnios)\n3. Mort fœtale in utero (MFIU)\n4. Erreur de terme",
   [P("Retard de croissance intra-utérin (RCIU)", "RCIU", "retard de croissance"),
    P("Oligoamnios (oligohydramnios)", "oligoamnios", "oligohydramnios"),
    P("Mort fœtale in utero", "mort fœtale", "MFIU", "MIU", "mort in utero"),
    P("Erreur de terme", "erreur de terme", "terme")]), None, False, ""),
 (100019, GO, EXAM, L("À quoi consiste la 2e manœuvre de Léopold ?",
   "La 2e manœuvre consiste à déterminer de quel côté de l'abdomen de la mère se trouve le dos du fœtus.",
   [P("Déterminer le côté de l'abdomen où se trouve le dos du fœtus", "côté", "dos", "déterminer")]), None, False, ""),
 (100020, GO, EXAM, L("Quel paramètre est associé à la 2e manœuvre de Léopold ?", "Les bruits du cœur fœtal (BCF).",
   [P("Bruits du cœur fœtal (BCF)", "BCF", "bruits du cœur fœtal", "bruits du cœur")]), T("Le paramètre associé à la 2e manœuvre de Léopold est le ____ du cœur fœtal (BCF).", "bruits", "bruit"), False, ""),
 (100021, GO, EXAM, L("Quelle est la valeur normale des BCF ?", "120 à 160 battements par minute (bpm).",
   [P("120 à 160 bpm", "120", "160")]), T("Les BCF normaux sont compris entre 120 et ____ bpm.", "160"), False, ""),
 (100022, GO, EXAM, L("Quel est le diagnostic différentiel d'une tachycardie fœtale ?",
   "1. Souffrance fœtale aiguë (SFA)\n2. Fièvre maternelle\n3. Anémie maternelle\n4. Hyperthyroïdie maternelle\n5. Cardiopathie fœtale",
   [P("Souffrance fœtale aiguë (SFA)", "souffrance fœtale", "SFA"),
    P("Fièvre maternelle", "fièvre"),
    P("Anémie maternelle", "anémie"),
    P("Hyperthyroïdie maternelle", "hyperthyroïdie"),
    P("Cardiopathie fœtale", "cardiopathie")]), None, False, ""),
]

d = json.load(open(PATH, encoding="utf-8"))
migr = d.setdefault("migrations_perso", {})
nxt = max(max(c["id"] for c in d["cartes"]) + 1, 140)  # 90-139 : ids retirés (luxation de la hanche), à ne pas réutiliser
n = 0
for pid, dom, theme, libre, trou, verif, expl in CARTES:
    if str(pid) in migr: continue
    card = {"id": nxt, "domaine": dom, "sous_theme": theme, "difficulte": 2, "source": "Mes questions", "lies": [],
            "a_verifier": verif, "explication": expl, "ajoute_le": "2026-12-08"}
    if trou: card["trou"] = trou
    card["libre"] = libre
    d["cartes"].append(card); migr[str(pid)] = nxt; nxt += 1; n += 1
if n: d["version"] += 1
json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("ajoutées:", n, "total:", len(d["cartes"]), "version", d["version"])

#!/usr/bin/env python3
"""Ajoute à data/quiz.json les cartes de néphrologie / HTA secondaire (ids 32 et plus).
Idempotent : retire d'abord les cartes dont la source commence par « Néphro » ou « HTA ».
Usage : python3 tools/ajouter-cartes-nephro.py"""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PATH = os.path.join(ROOT, "data", "quiz.json")
DOM = "Médecine interne"
cards = []
_next = [32]

def pts(*items):
    return [{"idee": i, "mots_cles": m} for i, m in items]

def C(sous, diff, src, expl, qcm=None, vf=None, trou=None, libre=None, asso=None, verif=False, lies=None):
    cid = _next[0]; _next[0] += 1
    card = {"id": cid, "domaine": DOM, "sous_theme": sous, "difficulte": diff, "source": src,
            "lies": lies or [], "a_verifier": verif, "explication": expl}
    if qcm:
        q, good, bad = qcm
        opts = list(bad); pos = cid % (len(bad) + 1); opts.insert(pos, good)
        card["reconnaissance"] = {"type": "qcm", "question": q, "options": opts, "reponse": pos}
    elif vf:
        card["reconnaissance"] = {"type": "vrai_faux", "affirmation": vf[0], "reponse": vf[1]}
    if asso:
        card["association"] = {"consigne": asso[0], "paires": asso[1]}
    if trou:
        card["trou"] = {"texte": trou[0], "reponses": trou[1]}
    if libre:
        card["libre"] = {"question": libre[0], "reponse_modele": libre[1], "points_cles": libre[2]}
    cards.append(card)
    return cid

N = "Néphro cahier"
# ---------------- IRA ----------------
C("IRA", 1, N+" p.1", "Définition de l'insuffisance rénale aiguë (IRA).",
  qcm=("L'insuffisance rénale aiguë (IRA) est :", "Une détérioration rapide, sévère et réversible de la fonction rénale",
       ["Une atteinte rénale évoluant depuis plus de 3 mois", "Une destruction lente et irréversible des néphrons"]),
  trou=("L'IRA est une détérioration rapide, sévère et ____ de la fonction rénale.", ["réversible", "reversible"]),
  libre=("Définissez l'insuffisance rénale aiguë.",
         "Détérioration rapide, sévère et réversible de la fonction rénale, conduisant à une rétention des déchets azotés, des troubles hydroélectrolytiques et acido-basiques.",
         pts(("rapide, sévère, réversible", ["rapide", "reversible"]), ("rétention de déchets azotés", ["azote", "dechets"]), ("troubles hydroélectrolytiques et acido-basiques", ["hydroelectrolytique", "acido"]))))
C("IRA", 1, N+" p.1", "Oligurie : diurèse < 500 ml/24 h ou < 0,5 ml/kg/h.",
  qcm=("L'oligurie correspond à une diurèse inférieure à :", "500 ml/24 h", ["100 ml/24 h", "1 000 ml/24 h"]),
  trou=("Oligurie : diurèse < ____ ml/24 h ou < 0,5 ml/kg/h.", ["500"]),
  libre=("Définissez l'oligurie.", "Diurèse < 500 ml/24 h ou < 0,5 ml/kg/h.", pts(("500 ml/24 h", ["500"]), ("0,5 ml/kg/h", ["0,5", "0.5"]))))
C("IRA", 1, N+" p.1", "Anurie : diurèse < 100 ml/24 h.",
  qcm=("L'anurie correspond à une diurèse inférieure à :", "100 ml/24 h", ["500 ml/24 h", "50 ml/24 h"]),
  trou=("Anurie : diurèse < ____ ml/24 h.", ["100"]),
  libre=("Définissez l'anurie.", "Diurèse < 100 ml/24 h.", pts(("100 ml/24 h", ["100"]))))
C("IRA", 1, N+" p.1", "Trois types d'IRA : prérénale, rénale (parenchymateuse) et post-rénale.",
  qcm=("Combien de types d'IRA distingue-t-on ?", "3 (prérénale, rénale, post-rénale)", ["2 (fonctionnelle, organique)", "4"]),
  trou=("On distingue l'IRA prérénale, l'IRA ____ (parenchymateuse) et l'IRA post-rénale.", ["rénale", "renale"]),
  libre=("Quels sont les types d'IRA ?", "IRA prérénale, IRA rénale (parenchymateuse), IRA post-rénale.",
         pts(("prérénale", ["prerenale"]), ("rénale / parenchymateuse", ["parenchymateuse", "renale"]), ("post-rénale", ["post renale", "postrenale", "post-renale"]))))
C("IRA", 1, N+" p.1", "IRA prérénale : baisse du flux sanguin rénal, sans lésion directe du tissu rénal.",
  qcm=("L'IRA prérénale est secondaire à :", "Une baisse du flux sanguin rénal, sans lésion directe du tissu rénal",
       ["Une obstruction empêchant l'évacuation de l'urine", "Une destruction directe des structures rénales"]),
  trou=("L'IRA prérénale est secondaire à une baisse du ____ sanguin rénal, sans lésion directe du tissu rénal.", ["flux", "débit", "debit"]),
  libre=("Qu'est-ce qu'une IRA prérénale ?", "IRA secondaire à une baisse du flux sanguin rénal, sans lésion directe du tissu rénal.",
         pts(("baisse du flux sanguin rénal", ["flux", "debit"]), ("sans lésion directe du tissu rénal", ["sans lesion", "lesion"]))))
C("IRA", 2, N+" p.1", "Causes d'IRA prérénale : déshydratation sévère, hémorragie, choc septique, insuffisance cardiaque, paludisme grave.",
  qcm=("Laquelle est une cause d'IRA prérénale ?", "Le choc septique", ["Les calculs rénaux", "Les médicaments néphrotoxiques"]),
  trou=("Causes d'IRA prérénale : déshydratation sévère, hémorragie, choc ____, insuffisance cardiaque, paludisme grave.", ["septique"]),
  libre=("Citez des causes d'IRA prérénale.", "Déshydratation sévère, hémorragie, choc septique, insuffisance cardiaque, paludisme grave.",
         pts(("déshydratation", ["deshydratation"]), ("hémorragie", ["hemorragie"]), ("choc septique", ["septique"]), ("insuffisance cardiaque", ["cardiaque"]), ("paludisme grave", ["paludisme"]))))
C("IRA", 2, N+" p.2", "Cause fonctionnelle : déshydratation (fièvre, vomissements, diarrhée) ou baisse du débit sanguin.",
  qcm=("Dans le paludisme, quelle est la cause fonctionnelle d'IRA ?", "La déshydratation (fièvre, vomissements, diarrhée) ou la baisse du débit sanguin",
       ["L'hémoglobinurie", "L'obstruction des voies urinaires"]),
  trou=("Dans le paludisme, la cause fonctionnelle d'IRA est liée à la ____ (fièvre, vomissements, diarrhée) ou à la baisse du débit sanguin.", ["déshydratation", "deshydratation"]),
  libre=("Comment le paludisme peut-il entraîner une IRA par un mécanisme fonctionnel ?", "Par déshydratation (fièvre, vomissements, diarrhée) ou par baisse du débit sanguin.",
         pts(("déshydratation", ["deshydratation"]), ("fièvre, vomissements, diarrhée", ["fievre", "vomissement", "diarrhee"]), ("baisse du débit sanguin", ["debit"]))))
C("IRA", 2, N+" p.2", "Cause organique : destruction des globules rouges, hémoglobinurie, nécrose tubulaire aiguë (NTA).",
  qcm=("Dans le paludisme, la destruction des globules rouges entraîne une IRA par :", "Hémoglobinurie puis nécrose tubulaire aiguë (NTA)",
       ["Obstruction par des calculs", "Hypertrophie de la prostate"]),
  trou=("Paludisme : destruction des globules rouges, puis hémoglobinurie, puis ____ (NTA).", ["nécrose tubulaire aiguë", "necrose tubulaire aigue", "NTA"]),
  libre=("Quelle est la cause organique d'IRA dans le paludisme ?", "Destruction des globules rouges, hémoglobinurie, puis nécrose tubulaire aiguë (NTA).",
         pts(("destruction des globules rouges", ["globules rouges", "hemolyse"]), ("hémoglobinurie", ["hemoglobinurie"]), ("NTA / nécrose tubulaire aiguë", ["nta", "necrose tubulaire"]))))
C("IRA", 1, N+" p.2", "IRA rénale (parenchymateuse) : destruction ou inflammation directe des structures rénales.",
  qcm=("L'IRA rénale (parenchymateuse) est secondaire à :", "La destruction ou l'inflammation directe des structures rénales",
       ["Une baisse du flux sanguin rénal sans lésion", "Une obstruction des voies urinaires"]),
  trou=("L'IRA rénale est secondaire à la destruction ou à l'____ directe des structures rénales.", ["inflammation"]),
  libre=("Qu'est-ce qu'une IRA rénale (parenchymateuse) ?", "IRA secondaire à la destruction ou à l'inflammation directe des structures rénales.",
         pts(("destruction ou inflammation", ["destruction", "inflammation"]), ("des structures rénales", ["structure", "renal"]))))
C("IRA", 2, N+" p.2", "Causes d'IRA rénale : médicaments néphrotoxiques, plantes médicinales toxiques, infections sévères.",
  qcm=("Laquelle est une cause d'IRA rénale ?", "Les médicaments néphrotoxiques", ["L'hypertrophie de la prostate", "L'hémorragie"]),
  trou=("Causes d'IRA rénale : médicaments ____, plantes médicinales toxiques, infections sévères.", ["néphrotoxiques", "nephrotoxiques"]),
  libre=("Citez des causes d'IRA rénale.", "Médicaments néphrotoxiques, plantes médicinales toxiques, infections sévères.",
         pts(("médicaments néphrotoxiques", ["nephrotoxique"]), ("plantes médicinales toxiques", ["plante"]), ("infections sévères", ["infection"]))))
C("IRA", 1, N+" p.2", "IRA post-rénale : obstruction empêchant l'évacuation de l'urine hors des voies urinaires.",
  qcm=("L'IRA post-rénale est secondaire à :", "Une obstruction empêchant l'évacuation de l'urine hors des voies urinaires",
       ["Une baisse du flux sanguin rénal", "Une inflammation directe du parenchyme"]),
  trou=("L'IRA post-rénale est secondaire à une ____ empêchant l'évacuation de l'urine hors des voies urinaires.", ["obstruction"]),
  libre=("Qu'est-ce qu'une IRA post-rénale ?", "IRA secondaire à une obstruction empêchant l'évacuation de l'urine hors des voies urinaires.",
         pts(("obstruction", ["obstruction"]), ("évacuation de l'urine", ["evacuation", "urine"]))))
C("IRA", 2, N+" p.2", "Causes d'IRA post-rénale : calculs rénaux, hypertrophie de la prostate, tumeur pelvienne.",
  qcm=("L'hypertrophie de la prostate peut entraîner une IRA de type :", "Post-rénale", ["Prérénale", "Rénale (parenchymateuse)"]),
  trou=("Causes d'IRA post-rénale : calculs rénaux, hypertrophie de la ____, tumeur pelvienne.", ["prostate"]),
  libre=("Citez des causes d'IRA post-rénale.", "Calculs rénaux, hypertrophie de la prostate, tumeur pelvienne.",
         pts(("calculs rénaux", ["calcul"]), ("hypertrophie de la prostate", ["prostate"]), ("tumeur pelvienne", ["tumeur", "pelvien"]))))
C("IRA", 1, N+" p.3", "Marqueurs de la fonction rénale : DFG (débit de filtration glomérulaire) / débit urinaire, et créatinine plasmatique.",
  qcm=("Quel est un marqueur de la fonction rénale ?", "La créatinine plasmatique", ["La troponine", "L'hémoglobine glyquée"]),
  trou=("Marqueurs de la fonction rénale : le DFG / débit urinaire et la ____ plasmatique.", ["créatinine", "creatinine"]),
  libre=("Quels sont les marqueurs de la fonction rénale ?", "Le DFG / débit urinaire et la créatinine plasmatique.",
         pts(("DFG / débit urinaire", ["dfg", "debit", "diurese"]), ("créatinine plasmatique", ["creatinine"]))))
C("IRA", 3, N+" p.3", "Biomarqueurs de l'IRA : KIM-1, NGAL, NAG, IL-18, L-FABP.",
  qcm=("Lequel est un biomarqueur de l'IRA ?", "NGAL", ["BNP", "HbA1c"]),
  asso=("Associez chaque biomarqueur à sa signification.",
        [["KIM-1", "Kidney injury molecule-1"], ["NGAL", "Neutrophil gelatinase-associated lipocalin"], ["NAG", "N-acétyl-glucosaminidase"]]),
  trou=("Biomarqueurs de l'IRA : KIM-1, NGAL, NAG, IL-18 et ____.", ["L-FABP", "LFABP"]),
  libre=("Citez des biomarqueurs de l'IRA.", "KIM-1 (Kidney injury molecule-1), NGAL (Neutrophil gelatinase-associated lipocalin), NAG (N-acétyl-glucosaminidase), IL-18, L-FABP.",
         pts(("KIM-1", ["kim"]), ("NGAL", ["ngal"]), ("NAG", ["nag"]), ("IL-18", ["il-18", "il18", "interleukine"]), ("L-FABP", ["fabp"]))))
C("IRA", 2, N+" p.3", "La créatinine n'est pas un bon marqueur précoce : elle augmente tardivement.",
  qcm=("Pourquoi la créatinine est-elle un marqueur imparfait de l'IRA ?", "Parce qu'elle augmente tardivement", ["Parce qu'elle baisse au début", "Parce qu'elle n'est pas filtrée"]),
  trou=("La créatinine est un marqueur imparfait de l'IRA car elle augmente ____.", ["tardivement", "lentement", "tard"]),
  libre=("Pourquoi dit-on que la créatinine est un marqueur imparfait de l'IRA ?", "Parce qu'elle augmente tardivement (d'où l'intérêt des nouveaux biomarqueurs).",
         pts(("augmente tardivement", ["tardivement", "lentement", "tard"]))),
  verif=True)
C("IRA", 2, N+" p.3", "Facteurs de risque d'IRA : âge, défaillance circulatoire, néphrotoxicité (aminosides, AINS, IEC, produits de contraste), chimiothérapie, insuffisance cardiaque, cancer. Le cahier porte une abréviation rayée (« PDC ») : lue comme produits de contraste, à confirmer.",
  qcm=("Lequel est un facteur de risque d'IRA ?", "La prise d'AINS", ["Un jeune âge", "Une bonne hydratation"]),
  trou=("Médicaments néphrotoxiques favorisant l'IRA : aminosides, AINS et ____.", ["IEC"]),
  libre=("Quels sont les facteurs de risque d'une IRA ?", "Âge, défaillance circulatoire, néphrotoxicité (aminosides, AINS, IEC…), chimiothérapie, insuffisance cardiaque, cancer.",
         pts(("âge", ["age"]), ("défaillance circulatoire", ["circulatoire"]), ("néphrotoxicité", ["nephrotox", "aminoside", "ains", "iec"]), ("chimiothérapie", ["chimiotherapie"]), ("insuffisance cardiaque", ["cardiaque"]), ("cancer", ["cancer"]))),
  verif=True)
C("IRA", 2, N+" p.5", "Acidose de l'IRA : rétention d'acides (H2SO4, acide lactique, acide phosphorique). Le cahier dit « acides organiques » ; on parle plutôt d'acides fixes : à confirmer avec le cours.",
  qcm=("À quoi est due l'acidose dans l'IRA ?", "À la rétention d'acides", ["À une perte excessive de bicarbonates par les poumons", "À une hypokaliémie"]),
  trou=("L'acidose de l'IRA est due à la ____ d'acides (H2SO4, acide lactique, acide phosphorique).", ["rétention", "retention"]),
  libre=("À quoi est due l'acidose dans l'IRA ?", "À la rétention d'acides (H2SO4, acide lactique, acide phosphorique).",
         pts(("rétention d'acides", ["retention", "acide"]), ("exemples : H2SO4, lactique, phosphorique", ["h2so4", "lactique", "phosphorique"]))),
  verif=True)
C("IRA", 1, N+" p.5", "Objectifs du traitement d'une IRA : suppléer la fonction rénale, forcer la diurèse, traiter l'étiologie, traiter les complications.",
  qcm=("Quel est un objectif du traitement d'une IRA ?", "Suppléer à la fonction rénale", ["Réduire la diurèse", "Arrêter toute hydratation"]),
  trou=("Objectifs du traitement de l'IRA : suppléer à la fonction rénale, forcer la ____, traiter l'étiologie, traiter les complications.", ["diurèse", "diurese"]),
  libre=("Quels sont les objectifs du traitement d'une IRA ?", "Suppléer à la fonction rénale, forcer la diurèse, traiter l'étiologie, traiter les complications.",
         pts(("suppléer la fonction rénale", ["suppl"]), ("forcer la diurèse", ["diurese"]), ("traiter l'étiologie", ["etiologie"]), ("traiter les complications", ["complication"]))))
# AKIN
AK = "Néphro cahier p.4 + photo AKIN"
C("IRA", 3, AK, "Classification AKIN/KDIGO, stade 1 : créatinine × 1,5 à 1,9 ou augmentation aiguë ≥ 0,3 mg/dl ; diurèse < 0,5 ml/kg/h pendant 6 h. Sur la photo le seuil se lit « ≥ 3 mg/dl » : la valeur de référence est 0,3 mg/dl, à confirmer avec le cours.",
  qcm=("Créatinine multipliée par 1,5 à 1,9 : quel stade AKIN ?", "Stade 1", ["Stade 2", "Stade 3"]),
  trou=("AKIN stade 1 : créatinine × ____ ; diurèse < 0,5 ml/kg/h pendant 6 h.", ["1,5-1,9", "1,5 à 1,9", "1,5 a 1,9", "1.5-1.9", "1,5"]),
  libre=("Quels sont les critères du stade 1 de la classification AKIN ?", "Créatinine × 1,5 à 1,9 ou augmentation aiguë ≥ 0,3 mg/dl ; diurèse < 0,5 ml/kg/h pendant 6 h.",
         pts(("créatinine × 1,5-1,9", ["1,5", "1.5"]), ("augmentation aiguë ≥ 0,3 mg/dl", ["0,3", "0.3"]), ("diurèse < 0,5 ml/kg/h pendant 6 h", ["6 h", "6h", "0,5"]))), verif=True)
C("IRA", 3, AK, "Classification AKIN/KDIGO, stade 2 : créatinine × 2 à 2,9 ; diurèse < 0,5 ml/kg/h pendant 12 h.",
  qcm=("Créatinine multipliée par 2 à 2,9 : quel stade AKIN ?", "Stade 2", ["Stade 1", "Stade 3"]),
  trou=("AKIN stade 2 : créatinine × ____ ; diurèse < 0,5 ml/kg/h pendant 12 h.", ["2-2,9", "2 à 2,9", "2 a 2,9", "2.9", "2"]),
  libre=("Quels sont les critères du stade 2 de la classification AKIN ?", "Créatinine × 2 à 2,9 ; diurèse < 0,5 ml/kg/h pendant 12 h.",
         pts(("créatinine × 2-2,9", ["2,9", "2.9", "2"]), ("diurèse < 0,5 ml/kg/h pendant 12 h", ["12"]))))
C("IRA", 3, AK, "Classification AKIN/KDIGO, stade 3 : créatinine × ≥ 3, ou ≥ 4,0 mg/dl, ou augmentation aiguë ≥ 0,5 mg/dl ; diurèse < 0,3 ml/kg/h pendant ≥ 24 h ou anurie ≥ 12 h.",
  qcm=("Une anurie de 12 heures ou plus correspond à quel stade AKIN ?", "Stade 3", ["Stade 1", "Stade 2"]),
  trou=("AKIN stade 3 : créatinine × ≥ 3 ou ≥ 4,0 mg/dl ; diurèse < ____ ml/kg/h pendant 24 h, ou anurie ≥ 12 h.", ["0,3", "0.3"]),
  libre=("Quels sont les critères du stade 3 de la classification AKIN ?", "Créatinine × ≥ 3 ou ≥ 4,0 mg/dl (augmentation aiguë ≥ 0,5 mg/dl) ; diurèse < 0,3 ml/kg/h pendant ≥ 24 h ou anurie ≥ 12 h.",
         pts(("créatinine × ≥ 3 ou ≥ 4,0 mg/dl", ["4,0", "4.0", "3"]), ("diurèse < 0,3 ml/kg/h ≥ 24 h", ["0,3", "0.3", "24"]), ("ou anurie ≥ 12 h", ["anurie"]))))
# ---------------- Syndrome urémique ----------------
C("Syndrome urémique", 2, N+" p.3", "Le dernier élément de la liste du cahier est illisible et n'est pas repris ici.",
  qcm=("Laquelle est une manifestation du syndrome urémique ?", "L'encéphalopathie urémique", ["L'hyperglycémie", "La bradycardie sinusale constante"]),
  trou=("Syndrome urémique : encéphalopathie, parotidite, ____ urémique, gastrite, diathèse hémorragique.", ["péricardite", "pericardite"]),
  libre=("Citez les manifestations du syndrome urémique de la tête aux pieds.", "Encéphalopathie urémique, parotidite urémique, péricardite urémique, troubles digestifs (gastrite urémique avancée), diathèse hémorragique.",
         pts(("encéphalopathie", ["encephalopathie"]), ("parotidite", ["parotid"]), ("péricardite", ["pericardite"]), ("troubles digestifs / gastrite", ["digestif", "gastrite"]), ("diathèse hémorragique", ["diathese", "hemorragique"]))), verif=True)
C("Syndrome urémique", 2, N+" p.4", "L'urée entraîne une thrombasthénie (dysfonction plaquettaire).",
  qcm=("Quelle est l'origine de la diathèse hémorragique du syndrome urémique ?", "Une thrombasthénie provoquée par l'urée", ["Un déficit en vitamine K", "Une thrombopénie immune"]),
  trou=("Dans le syndrome urémique, l'urée entraîne une ____ (diathèse hémorragique).", ["thrombasthénie", "thrombasthenie"]),
  libre=("Quelle est l'origine de la diathèse hémorragique dans le syndrome urémique ?", "L'urée entraîne une thrombasthénie.",
         pts(("urée", ["uree"]), ("thrombasthénie", ["thrombasthenie"]))))
# ---------------- Dialyse ----------------
C("Dialyse", 2, N+" p.5", "Indications absolues : hyperkaliémie sévère, OAP réfractaire aux diurétiques, acidose métabolique sévère, syndrome urémique sévère, anurie.",
  qcm=("Laquelle est une indication absolue de dialyse ?", "L'hyperkaliémie sévère", ["Une HTA modérée", "Une hypocalcémie légère"]),
  trou=("Indication absolue de dialyse : œdème aigu du poumon ____ aux diurétiques.", ["réfractaire", "refractaire"]),
  libre=("Quelles sont les indications absolues de la dialyse ?", "Hyperkaliémie sévère, OAP réfractaire aux diurétiques, acidose métabolique sévère, syndrome urémique sévère, anurie.",
         pts(("hyperkaliémie sévère", ["hyperkaliemie"]), ("OAP réfractaire aux diurétiques", ["oap", "refractaire"]), ("acidose métabolique sévère", ["acidose"]), ("syndrome urémique sévère", ["uremique"]), ("anurie", ["anurie"]))))
C("Dialyse", 2, N+" p.5", "Indications relatives : certaines intoxications, insuffisance cardiaque (un troisième élément est rayé dans le cahier).",
  qcm=("Laquelle est une indication relative de dialyse ?", "Certaines intoxications", ["Une anurie", "Une hyperkaliémie sévère"]),
  trou=("Indications relatives de dialyse : certaines intoxications et l'insuffisance ____.", ["cardiaque"]),
  libre=("Quelles sont les indications relatives de la dialyse ?", "Certaines intoxications, insuffisance cardiaque.",
         pts(("certaines intoxications", ["intoxication"]), ("insuffisance cardiaque", ["cardiaque"]))))
C("Dialyse", 2, N+" p.5", "Contre-indications : absence de capital veineux, coagulopathie, instabilité hémodynamique.",
  qcm=("Laquelle est une contre-indication de la dialyse ?", "L'instabilité hémodynamique", ["L'hyperkaliémie sévère", "L'anurie"]),
  trou=("Contre-indications de la dialyse : absence de capital ____, coagulopathie, instabilité hémodynamique.", ["veineux"]),
  libre=("Quelles sont les contre-indications de la dialyse ?", "Absence de capital veineux, coagulopathie, instabilité hémodynamique.",
         pts(("absence de capital veineux", ["capital veineux", "veineux"]), ("coagulopathie", ["coagulopathie"]), ("instabilité hémodynamique", ["instabilite", "hemodynamique"]))))
# ---------------- MRC ----------------
M = "Néphro cahier p.6"
C("MRC", 1, M, "La MRC est définie par l'existence d'une atteinte rénale depuis plus de 3 mois, sur des critères fonctionnels et morphologiques.",
  qcm=("La maladie rénale chronique (MRC) est une atteinte rénale évoluant depuis plus de :", "3 mois", ["1 mois", "6 semaines"]),
  trou=("La MRC est définie par une atteinte rénale depuis plus de ____ mois.", ["3", "trois"]),
  libre=("Définissez la maladie rénale chronique.", "Atteinte rénale existant depuis plus de 3 mois, définie par des critères fonctionnels et morphologiques.",
         pts(("depuis plus de 3 mois", ["3 mois", "trois mois"]), ("critères fonctionnels", ["fonctionnel"]), ("critères morphologiques", ["morphologique"]))))
C("MRC", 2, M, "Éléments fonctionnels : DFG < 60 ml/min/1,73 m² et/ou anomalie dans la composition du sang et de l'urine (protéinurie, sédiment urinaire anormal, électrolytes).",
  qcm=("Quel DFG définit un critère fonctionnel de MRC ?", "< 60 ml/min/1,73 m²", ["< 90 ml/min/1,73 m²", "< 30 ml/min/1,73 m²"]),
  trou=("Critère fonctionnel de MRC : DFG < ____ ml/min/1,73 m².", ["60"]),
  libre=("Quels sont les éléments fonctionnels de la MRC ?", "DFG < 60 ml/min/1,73 m² et/ou anomalie de la composition du sang et de l'urine (protéinurie, sédiment urinaire anormal, électrolytes).",
         pts(("DFG < 60", ["60", "dfg"]), ("anomalie sang et urine", ["composition", "anomalie"]), ("protéinurie, sédiment, électrolytes", ["proteinurie", "sediment", "electrolyte"]))))
C("MRC", 2, M, "Éléments morphologiques : anomalie rénale morphologique (volume, échostructure, calculs) et anomalie histologique.",
  qcm=("Laquelle est un élément morphologique de MRC ?", "Une anomalie du volume ou de l'échostructure des reins", ["Une protéinurie", "Un DFG < 60 ml/min/1,73 m²"]),
  trou=("Éléments morphologiques de la MRC : anomalie du volume, de l'____, calculs, et anomalie histologique.", ["échostructure", "echostructure"]),
  libre=("Quels sont les éléments morphologiques de la MRC ?", "Anomalie rénale morphologique (volume, échostructure, calculs) et anomalie histologique.",
         pts(("anomalie morphologique : volume, échostructure, calculs", ["volume", "echostructure", "calcul"]), ("anomalie histologique", ["histologique"]))))
C("MRC", 2, M, "Trois causes principales : néphropathies vasculaires et hypertensives (HTA), néphropathie diabétique, glomérulonéphrites chroniques (GNC).",
  qcm=("Laquelle est une des principales causes de MRC ?", "La néphropathie diabétique", ["La lithiase biliaire", "La grippe saisonnière"]),
  trou=("Causes de MRC : néphropathies vasculaires et hypertensives, néphropathie ____, glomérulonéphrites chroniques.", ["diabétique", "diabetique"]),
  libre=("Quelles sont les trois principales causes de MRC ?", "Néphropathies vasculaires et hypertensives (HTA), néphropathie diabétique, glomérulonéphrites chroniques (GNC).",
         pts(("néphropathies vasculaires / HTA", ["vasculaire", "hta", "hypertens"]), ("néphropathie diabétique", ["diabetique"]), ("glomérulonéphrites chroniques", ["glomerulonephrite", "gnc"]))))
C("MRC", 3, M, "La réponse n'est pas notée dans le cahier : stades ajoutés d'après la classification KDIGO courante (G1 ≥ 90 ; G2 60-89 ; G3a 45-59 ; G3b 30-44 ; G4 15-29 ; G5 < 15 ml/min/1,73 m²). À confirmer avec le cours.",
  qcm=("Combien de stades compte la classification de la MRC (stades de DFG) ?", "5 stades (le stade 3 se divise en 3a et 3b)", ["3 stades", "7 stades"]),
  trou=("MRC terminale (stade 5) : DFG < ____ ml/min/1,73 m².", ["15"]),
  libre=("Quels sont les stades de la MRC ?", "G1 ≥ 90 ; G2 60-89 ; G3a 45-59 ; G3b 30-44 ; G4 15-29 ; G5 < 15 ml/min/1,73 m².",
         pts(("G1 ≥ 90", ["90"]), ("G2 60-89", ["60"]), ("G3 30-59 (3a, 3b)", ["45", "30"]), ("G4 15-29", ["15"]), ("G5 < 15", ["15", "terminal"]))), verif=True)
# ---------------- Hypervolémie ----------------
H = "Néphro cahier p.7"
C("Hypervolémie et diurétiques", 1, H, "Signes cliniques de l'hypervolémie : HTA, turgescence des veines jugulaires, œdèmes, gain pondéral.",
  qcm=("Quel est un signe clinique d'hypervolémie ?", "La turgescence des veines jugulaires", ["Le pli cutané persistant", "Les yeux enfoncés"]),
  trou=("Signes d'hypervolémie : HTA, turgescence des veines ____, œdèmes, gain pondéral.", ["jugulaires"]),
  libre=("Quels sont les signes cliniques de l'hypervolémie ?", "HTA, turgescence des veines jugulaires, œdèmes, gain pondéral.",
         pts(("HTA", ["hta"]), ("turgescence des jugulaires", ["jugulaire"]), ("œdèmes", ["oedeme"]), ("gain pondéral", ["gain", "poids", "pondere"]))))
C("Hypervolémie et diurétiques", 1, H, "Complications de l'hypervolémie : œdème aigu du poumon (OAP) et épanchements séreux.",
  qcm=("Laquelle est une complication de l'hypervolémie ?", "L'œdème aigu du poumon (OAP)", ["La déshydratation", "L'hypoglycémie"]),
  trou=("Complications de l'hypervolémie : l'____ aigu du poumon (OAP) et l'épanchement séreux.", ["œdème", "oedème", "oedeme"]),
  libre=("Citez les complications de l'hypervolémie.", "OAP (œdème aigu du poumon) et épanchement séreux.",
         pts(("OAP", ["oap", "oedeme aigu"]), ("épanchement séreux", ["epanchement"]))))
C("Hypervolémie et diurétiques", 2, H, "Signes cliniques de l'OAP : dyspnée de décubitus, polypnée, expectorations mousseuses, râles en marée montante.",
  qcm=("Quel est un signe clinique d'OAP ?", "Les râles crépitants en marée montante", ["Une bradypnée", "Une toux sèche chronique isolée"]),
  trou=("Signes d'OAP : dyspnée de décubitus, polypnée, expectorations ____, râles en marée montante.", ["mousseuses"]),
  libre=("Quels sont les signes cliniques d'un OAP ?", "Dyspnée de décubitus, polypnée, expectorations mousseuses, râles en marée montante.",
         pts(("dyspnée de décubitus", ["dyspnee", "decubitus"]), ("polypnée", ["polypnee"]), ("expectorations mousseuses", ["mousseuse", "expectoration"]), ("râles en marée montante", ["rale", "maree"]))))
C("Hypervolémie et diurétiques", 1, H, "Principe du traitement de l'hypervolémie : éliminer l'eau et baisser la pression artérielle.",
  qcm=("Quel est le principe du traitement d'une hypervolémie ?", "Éliminer l'eau et baisser la pression artérielle", ["Perfuser du sérum salé", "Augmenter les apports en sel"]),
  trou=("Traitement de l'hypervolémie : éliminer l'____ et baisser la pression artérielle.", ["eau", "H2O"]),
  libre=("Quel est le principe du traitement d'une hypervolémie ?", "Éliminer l'eau (H2O) et baisser la pression artérielle.",
         pts(("éliminer l'eau", ["eau", "h2o"]), ("baisser la pression artérielle", ["pression", "tension"]))))
C("Hypervolémie et diurétiques", 1, H, "Indications des diurétiques : états œdémateux et HTA.",
  qcm=("Quelle est une indication des diurétiques ?", "Les états œdémateux", ["Le choc hémorragique", "La déshydratation sévère"]),
  trou=("Indications des diurétiques : les états œdémateux et l'____.", ["HTA"]),
  libre=("Quelles sont les indications des diurétiques ?", "Les états œdémateux et l'HTA.", pts(("états œdémateux", ["oedemateux", "oedeme"]), ("HTA", ["hta"]))))

# ---------------- HTA secondaire ----------------
P = "HTA polycopié"
cat_first = C("HTA secondaire", 2, P+" p.1-3", "Six catégories : (1) cause primaire / facteurs constitutionnels, (2) étiologies rénales, (3) endocriniennes, (4) vasculaires et mécaniques, (5) toxiques, médicamenteuses et hygiène de vie, (6) autre cause syndromique fréquente (SAOS).",
  qcm=("Combien de catégories d'étiologies de l'HTA le polycopié distingue-t-il ?", "6", ["3", "10"]),
  trou=("Catégories d'étiologies de l'HTA : primaire, rénales, ____, vasculaires et mécaniques, toxiques/médicamenteuses, syndromique.", ["endocriniennes", "endocrines"]),
  libre=("Citez les grandes catégories d'étiologies de l'hypertension artérielle.", "Cause primaire/constitutionnelle (HTA essentielle) ; rénales ; endocriniennes ; vasculaires et mécaniques ; toxiques, médicamenteuses et hygiène de vie ; autre cause syndromique (SAOS).",
         pts(("primaire / essentielle", ["essentielle", "primaire"]), ("rénales", ["renale"]), ("endocriniennes", ["endocrin"]), ("vasculaires et mécaniques", ["vasculaire", "mecanique"]), ("toxiques, médicamenteuses", ["toxique", "medicament"]), ("syndromique (SAOS)", ["saos", "syndromique"]))))
C("HTA secondaire", 1, P+" p.1", "Les causes rénales sont les causes les plus fréquentes d'HTA secondaire.",
  qcm=("Quelles sont les causes les plus fréquentes d'HTA secondaire ?", "Les causes rénales", ["Les causes endocriniennes", "Les causes vasculaires"]),
  trou=("Les causes les plus fréquentes d'HTA secondaire sont les causes ____.", ["rénales", "renales"]),
  libre=("Quelles sont les causes les plus fréquentes d'HTA secondaire ?", "Les étiologies rénales.", pts(("rénales", ["renale", "rein"]))))

def E(n, nom, cat, desc, mech_q, bad, trou, libre_model, libre_pts, diff=2, verif=False):
    """Une carte par étiologie : identifier l'étiologie, compléter, expliquer."""
    C("HTA secondaire", diff, P + " n°%d" % n, "%d. %s : %s" % (n, nom, desc),
      qcm=(mech_q, nom, bad), trou=trou,
      libre=("Quel est le mécanisme de l'HTA dans : %s ?" % nom, libre_model, libre_pts), verif=verif)

E(1, "HTA essentielle (primaire)", "primaire", "cause la plus fréquente en pratique clinique ; interaction cumulative entre facteurs génétiques (antécédents familiaux) et environnementaux (vieillissement, sédentarité, apport sodé élevé).",
  "Quelle HTA résulte d'une interaction entre facteurs génétiques et environnementaux (vieillissement, sédentarité, sel) ?", ["Coarctation de l'aorte", "Phéochromocytome"],
  ("L'HTA essentielle résulte de facteurs génétiques et ____ (vieillissement, sédentarité, apport sodé élevé).", ["environnementaux"]),
  "Interaction complexe et cumulative entre facteurs génétiques (antécédents familiaux) et environnementaux (vieillissement, sédentarité, apport sodé élevé).",
  pts(("facteurs génétiques", ["genetique", "familiaux"]), ("facteurs environnementaux", ["environnement", "vieillissement", "sedentarite", "sode", "sel"])), 1)
E(2, "Sténose de l'artère rénale (HTA rénovasculaire)", "rénale", "rétrécissement d'une ou des deux artères rénales (athérome chez le sujet âgé, dysplasie fibromusculaire chez la femme jeune) ; active puissamment le SRAA.",
  "Quelle étiologie correspond au rétrécissement d'une ou des deux artères rénales, activant le système rénine-angiotensine-aldostérone ?", ["Polykystose rénale autosomique dominante", "Pyélonéphrite chronique"],
  ("La sténose de l'artère rénale est due à l'athérome chez le sujet âgé et à la dysplasie ____ chez la femme jeune.", ["fibromusculaire"]),
  "Rétrécissement d'une ou des deux artères rénales (athérome chez le sujet âgé, dysplasie fibromusculaire chez la femme jeune), activant puissamment le SRAA.",
  pts(("rétrécissement des artères rénales", ["stenose", "retrecissement"]), ("athérome (sujet âgé) / dysplasie fibromusculaire (femme jeune)", ["atherome", "fibromusculaire"]), ("activation du SRAA", ["sraa", "renine"])))
E(3, "Glomérulonéphrite chronique", "rénale", "inflammation prolongée des glomérules rénaux, entraînant une perte progressive de la capacité de filtration et une rétention hydrosodée secondaire.",
  "Quelle étiologie correspond à une inflammation prolongée des glomérules avec rétention hydrosodée secondaire ?", ["Néphropathie diabétique", "Sténose de l'artère rénale"],
  ("La glomérulonéphrite chronique entraîne une perte progressive de filtration et une rétention ____ secondaire.", ["hydrosodée", "hydrosodee"]),
  "Inflammation prolongée des glomérules rénaux, avec perte progressive de la capacité de filtration et rétention hydrosodée secondaire.",
  pts(("inflammation prolongée des glomérules", ["glomerule", "inflammation"]), ("perte de filtration", ["filtration"]), ("rétention hydrosodée", ["hydrosodee", "retention"])))
E(4, "Polykystose rénale autosomique dominante", "rénale", "maladie génétique caractérisée par de multiples kystes bilatéraux dans les reins, comprimant le parenchyme sain et le réseau vasculaire rénal.",
  "Quelle maladie génétique est caractérisée par de multiples kystes rénaux bilatéraux comprimant le parenchyme sain et les vaisseaux ?", ["Pyélonéphrite chronique", "Glomérulonéphrite chronique"],
  ("La polykystose rénale autosomique dominante est une maladie génétique avec de multiples ____ bilatéraux dans les reins.", ["kystes"]),
  "Maladie génétique : développement de multiples kystes bilatéraux dans les reins, comprimant le parenchyme sain et le réseau vasculaire rénal.",
  pts(("maladie génétique", ["genetique"]), ("kystes bilatéraux", ["kyste"]), ("compression du parenchyme et des vaisseaux", ["comprim", "parenchyme", "vasculaire"])))
E(5, "Néphropathie diabétique", "rénale", "atteinte rénale microvasculaire secondaire à un diabète prolongé et mal contrôlé, altérant profondément la filtration glomérulaire.",
  "Quelle étiologie est une atteinte rénale microvasculaire secondaire à un diabète prolongé et mal contrôlé ?", ["Polykystose rénale autosomique dominante", "Glomérulonéphrite chronique"],
  ("La néphropathie diabétique est une atteinte rénale ____ secondaire à un diabète prolongé et mal contrôlé.", ["microvasculaire"]),
  "Atteinte rénale microvasculaire secondaire à un diabète prolongé et mal contrôlé, altérant profondément la fonction de filtration glomérulaire.",
  pts(("atteinte microvasculaire", ["microvasculaire"]), ("diabète prolongé et mal contrôlé", ["diabete", "mal controle"]), ("altération de la filtration glomérulaire", ["filtration", "glomerulaire"])), 1)
E(6, "Pyélonéphrite chronique", "rénale", "infection et inflammation chronique du tissu interstitiel rénal, menant à des destructions parenchymateuses et à une fibrose cicatricielle.",
  "Quelle étiologie associe infection et inflammation chroniques du tissu interstitiel rénal, destruction parenchymateuse et fibrose cicatricielle ?", ["Glomérulonéphrite chronique", "Néphropathie diabétique"],
  ("La pyélonéphrite chronique est une infection et inflammation chronique du tissu ____ rénal, avec fibrose cicatricielle.", ["interstitiel"]),
  "Infection et inflammation chronique du tissu interstitiel rénal, menant à des destructions parenchymateuses et à une fibrose cicatricielle.",
  pts(("infection et inflammation chronique", ["infection", "inflammation"]), ("tissu interstitiel", ["interstitiel"]), ("destruction parenchymateuse, fibrose cicatricielle", ["fibrose", "parenchym"])))
E(7, "Hyperaldostéronisme primaire (syndrome de Conn)", "endocrine", "production excessive, autonome et inappropriée d'aldostérone par la corticosurrénale (adénome de Conn ou hyperplasie bilatérale) : rétention de sodium, fuite urinaire de potassium (hypokaliémie).",
  "Quelle étiologie associe HTA, rétention de sodium et hypokaliémie par excès d'aldostérone de la corticosurrénale ?", ["Syndrome de Cushing", "Phéochromocytome"],
  ("Dans le syndrome de Conn, l'excès d'aldostérone provoque une rétention de sodium et une fuite urinaire de ____ (hypokaliémie).", ["potassium"]),
  "Production excessive, autonome et inappropriée d'aldostérone par la corticosurrénale (adénome de Conn ou hyperplasie bilatérale), avec rétention de sodium et fuite urinaire de potassium (hypokaliémie).",
  pts(("excès d'aldostérone (corticosurrénale)", ["aldosterone", "corticosurrenale"]), ("adénome de Conn ou hyperplasie bilatérale", ["adenome", "hyperplasie"]), ("rétention de sodium", ["sodium"]), ("fuite de potassium / hypokaliémie", ["potassium", "hypokaliemie"])), 3)
E(8, "Phéochromocytome", "endocrine", "tumeur neuroendocrine (le plus souvent médullosurrénale) sécrétant des catécholamines (adrénaline, noradrénaline) de façon paroxystique ou continue, responsable de crises hypertensives sévères.",
  "Quelle tumeur neuroendocrine médullosurrénale sécrète des catécholamines et provoque des crises hypertensives sévères ?", ["Adénome de Conn", "Adénome hypophysaire à GH"],
  ("Le phéochromocytome sécrète des ____ (adrénaline, noradrénaline) de façon paroxystique ou continue.", ["catécholamines", "catecholamines"]),
  "Tumeur neuroendocrine (le plus souvent médullosurrénale) sécrétant des catécholamines (adrénaline, noradrénaline), de façon paroxystique ou continue, avec crises hypertensives sévères.",
  pts(("tumeur neuroendocrine médullosurrénale", ["neuroendocrine", "medullosurrenale"]), ("catécholamines : adrénaline, noradrénaline", ["catecholamine", "adrenaline"]), ("paroxystique ou continue, crises hypertensives", ["paroxystique", "crise"])))
E(9, "Syndrome de Cushing", "endocrine", "excès chronique et pathologique de glucocorticoïdes (cortisol), endogène (adénome hypophysaire ou surrénalien) ou exogène (iatrogène).",
  "Quelle étiologie correspond à un excès chronique de glucocorticoïdes (cortisol), endogène ou iatrogène ?", ["Hyperaldostéronisme primaire", "Acromégalie"],
  ("Le syndrome de Cushing est un excès chronique de ____ (cortisol), endogène ou iatrogène.", ["glucocorticoïdes", "glucocorticoides", "cortisol"]),
  "Excès chronique et pathologique de glucocorticoïdes (cortisol), d'origine endogène (adénome hypophysaire ou surrénalien) ou exogène (iatrogène).",
  pts(("excès de glucocorticoïdes / cortisol", ["glucocorticoide", "cortisol"]), ("endogène : adénome hypophysaire ou surrénalien", ["hypophysaire", "surrenalien", "endogene"]), ("exogène iatrogène", ["iatrogene", "exogene"])))
E(10, "Hyperthyroïdie", "endocrine", "augmentation du débit cardiaque global et de la sensibilité des récepteurs bêta-adrénergiques, avec hausse principalement de la pression artérielle systolique.",
  "Quelle étiologie endocrinienne augmente le débit cardiaque et la sensibilité des récepteurs bêta-adrénergiques, élevant surtout la PA systolique ?", ["Hypothyroïdie", "Hyperparathyroïdie primaire"],
  ("L'hyperthyroïdie augmente surtout la pression artérielle ____.", ["systolique"]),
  "Augmentation du débit cardiaque global et de la sensibilité des récepteurs bêta-adrénergiques, entraînant surtout une hausse de la PA systolique.",
  pts(("augmentation du débit cardiaque", ["debit cardiaque"]), ("sensibilité des récepteurs bêta-adrénergiques", ["beta", "adrenergique"]), ("PA systolique", ["systolique"])))
E(11, "Hypothyroïdie", "endocrine", "augmentation marquée des résistances vasculaires périphériques, classiquement par élévation de la pression diastolique.",
  "Quelle étiologie endocrinienne élève les résistances vasculaires périphériques et classiquement la PA diastolique ?", ["Hyperthyroïdie", "Acromégalie"],
  ("L'hypothyroïdie augmente les résistances vasculaires ____ et élève la pression diastolique.", ["périphériques", "peripheriques"]),
  "Augmentation marquée des résistances vasculaires périphériques, se traduisant classiquement par une élévation de la pression diastolique.",
  pts(("augmentation des résistances vasculaires périphériques", ["resistance", "peripherique"]), ("élévation de la PA diastolique", ["diastolique"])))
E(12, "Hyperparathyroïdie primaire", "endocrine", "l'hypercalcémie induite augmente directement la contractilité des cellules musculaires lisses des parois vasculaires, élevant les résistances périphériques.",
  "Quelle étiologie provoque une HTA par hypercalcémie, qui augmente la contractilité des cellules musculaires lisses vasculaires ?", ["Hypothyroïdie", "Syndrome de Cushing"],
  ("Dans l'hyperparathyroïdie primaire, l'____ induite augmente la contractilité des cellules musculaires lisses vasculaires.", ["hypercalcémie", "hypercalcemie"]),
  "L'hypercalcémie induite augmente directement la contractilité des cellules musculaires lisses des parois vasculaires, élevant les résistances périphériques.",
  pts(("hypercalcémie", ["hypercalcemie", "calcium"]), ("contractilité des cellules musculaires lisses", ["contractilite", "musculaire", "lisse"]), ("élévation des résistances périphériques", ["resistance"])))
E(13, "Acromégalie", "endocrine", "excès d'hormone de croissance (GH) et d'IGF-1, induisant une hypervolémie chronique et une hypertrophie structurelle du réseau cardiovasculaire.",
  "Quelle étiologie correspond à un excès de GH et d'IGF-1, avec hypervolémie chronique et hypertrophie du réseau cardiovasculaire ?", ["Syndrome de Cushing", "Hyperthyroïdie"],
  ("L'acromégalie est un excès d'hormone de croissance (GH) et d'____, avec hypervolémie chronique.", ["IGF-1", "IGF1", "IGF 1"]),
  "Excès de GH et d'IGF-1, induisant une hypervolémie chronique et une hypertrophie structurelle du réseau cardiovasculaire.",
  pts(("excès de GH et d'IGF-1", ["gh", "igf"]), ("hypervolémie chronique", ["hypervolemie"]), ("hypertrophie cardiovasculaire", ["hypertrophie"]))
  )
E(14, "Coarctation de l'aorte", "vasculaire", "rétrécissement congénital localisé de l'aorte (souvent près de l'isthme) : HTA majeure aux membres supérieurs avec hypotension ou diminution des pouls aux membres inférieurs.",
  "Quelle étiologie vasculaire donne une HTA aux membres supérieurs avec pouls diminués aux membres inférieurs ?", ["Rigidité artérielle liée à l'âge", "Sténose de l'artère rénale"],
  ("La coarctation de l'aorte donne une HTA aux membres ____ avec des pouls diminués aux membres inférieurs.", ["supérieurs", "superieurs"]),
  "Rétrécissement congénital localisé de l'aorte (souvent près de l'isthme) : HTA majeure aux membres supérieurs, hypotension ou diminution des pouls aux membres inférieurs.",
  pts(("rétrécissement congénital de l'aorte (isthme)", ["congenital", "isthme", "aorte"]), ("HTA des membres supérieurs", ["superieur"]), ("pouls diminués aux membres inférieurs", ["inferieur", "pouls"])))
E(15, "Rigidité artérielle liée à l'âge", "vasculaire", "perte progressive de l'élasticité et de la compliance des grosses artères (athérosclérose systémique), responsable d'une HTA systolique isolée chez le sujet âgé.",
  "Quelle étiologie, par perte d'élasticité des grosses artères, explique une HTA systolique isolée chez le sujet âgé ?", ["Coarctation de l'aorte", "Sténose de l'artère rénale"],
  ("La rigidité artérielle du sujet âgé est responsable d'une HTA ____ isolée.", ["systolique"]),
  "Perte progressive de l'élasticité et de la compliance des grosses artères (athérosclérose systémique), responsable d'une HTA systolique isolée chez le sujet âgé.",
  pts(("perte d'élasticité des grosses artères", ["elasticite", "compliance"]), ("athérosclérose", ["atherosclerose"]), ("HTA systolique isolée du sujet âgé", ["systolique", "age"])))
E(16, "Consommation excessive d'alcool", "toxique", "facteur de risque réversible majeur, augmentant l'activité du système nerveux sympathique et altérant la vasoréactivité périphérique.",
  "Quel facteur réversible majeur augmente l'activité du système nerveux sympathique et altère la vasoréactivité périphérique ?", ["Prise d'AINS", "Prise de corticoïdes au long cours"],
  ("La consommation excessive d'alcool augmente l'activité du système nerveux ____.", ["sympathique"]),
  "Facteur de risque réversible majeur : augmente l'activité du système nerveux sympathique et altère la vasoréactivité périphérique.",
  pts(("facteur réversible", ["reversible"]), ("↑ activité du système nerveux sympathique", ["sympathique"]), ("altération de la vasoréactivité", ["vasoreactivite"])), 1)
E(17, "Corticoïdes au long cours", "toxique", "rétention hydrosodée par un effet minéralocorticoïde croisé à forte dose.",
  "Quelle prise médicamenteuse provoque une HTA par rétention hydrosodée via un effet minéralocorticoïde croisé à forte dose ?", ["Contraceptifs oraux œstroprogestatifs", "AINS"],
  ("Les corticoïdes au long cours provoquent une rétention hydrosodée par un effet ____ croisé à forte dose.", ["minéralocorticoïde", "mineralocorticoide"]),
  "Rétention hydrosodée par un effet minéralocorticoïde croisé à forte dose.",
  pts(("rétention hydrosodée", ["hydrosodee", "retention"]), ("effet minéralocorticoïde croisé à forte dose", ["mineralocorticoide"]))
  )
E(18, "Contraceptifs oraux œstroprogestatifs", "toxique", "stimulent la synthèse hépatique d'angiotensinogène, activant de façon inappropriée la cascade du SRAA.",
  "Quelle prise médicamenteuse stimule la synthèse hépatique d'angiotensinogène et active le SRAA ?", ["Corticoïdes au long cours", "AINS"],
  ("Les contraceptifs œstroprogestatifs stimulent la synthèse hépatique d'____.", ["angiotensinogène", "angiotensinogene"]),
  "Stimulent la synthèse hépatique d'angiotensinogène, activant ainsi de façon inappropriée la cascade du SRAA.",
  pts(("synthèse hépatique d'angiotensinogène", ["angiotensinogene", "hepatique"]), ("activation du SRAA", ["sraa"])))
E(19, "Anti-inflammatoires non stéroïdiens (AINS)", "toxique", "inhibent la synthèse des prostaglandines rénales vasodilatatrices (PGE2, PGI2), favorisant la vasoconstriction intrarénale et la rétention de sodium.",
  "Quelle classe médicamenteuse inhibe les prostaglandines rénales vasodilatatrices (PGE2, PGI2) et favorise la rétention de sodium ?", ["Contraceptifs oraux œstroprogestatifs", "Corticoïdes au long cours"],
  ("Les AINS inhibent la synthèse des ____ rénales vasodilatatrices (PGE2, PGI2).", ["prostaglandines"]),
  "Inhibent la synthèse des prostaglandines rénales vasodilatatrices (PGE2, PGI2), favorisant la vasoconstriction intrarénale et la rétention de sodium.",
  pts(("inhibition des prostaglandines vasodilatatrices (PGE2, PGI2)", ["prostaglandine", "pge2", "pgi2"]), ("vasoconstriction intrarénale", ["vasoconstriction"]), ("rétention de sodium", ["sodium"])))
E(20, "Syndrome d'apnées obstructives du sommeil (SAOS)", "syndromique", "les épisodes répétés d'hypoxie et d'hypercapnie nocturnes activent intensément et continuellement le système nerveux sympathique, empêchant la baisse tensionnelle nocturne physiologique (profil non-dipper).",
  "Quelle cause syndromique fréquente donne un profil tensionnel « non-dipper » par hypoxie et hypercapnie nocturnes répétées ?", ["Acromégalie", "Hyperthyroïdie"],
  ("Dans le SAOS, la baisse tensionnelle nocturne physiologique est abolie : profil ____.", ["non-dipper", "non dipper", "nondipper"]),
  "Épisodes répétés d'hypoxie et d'hypercapnie nocturnes : activation intense et continue du système nerveux sympathique, qui empêche la baisse tensionnelle nocturne physiologique (profil non-dipper).",
  pts(("hypoxie et hypercapnie nocturnes", ["hypoxie", "hypercapnie"]), ("activation du système sympathique", ["sympathique"]), ("profil non-dipper", ["dipper"])), 3)

def main():
    d = json.load(open(PATH, encoding="utf-8"))
    d["cartes"] = [c for c in d["cartes"] if not str(c.get("source", "")).startswith(("Néphro", "HTA"))]
    base = max(c["id"] for c in d["cartes"])
    assert base == 31, base
    d["cartes"].extend(cards)
    d["quiz"] = "MEDIC'S - Révision (anatomie, médecine interne)"
    d["theme"] = "Anatomie"
    d["version"] = 2
    json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("cartes ajoutées :", len(cards), "; total :", len(d["cartes"]))

main()

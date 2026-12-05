#!/usr/bin/env python3
"""Ajoute à data/quiz.json les cartes de l'exposé « Luxation de la hanche » (orthopédie-traumatologie).
Idempotent : retire d'abord les cartes dont la source commence par « Exposé hanche ».
Usage : python3 tools/ajouter-cartes-luxation-hanche.py"""
import json, os
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "quiz.json")
DOM = "Orthopédie-traumatologie"
SRC = "Exposé hanche"
cards = []
d = json.load(open(PATH, encoding="utf-8"))
d["cartes"] = [c for c in d["cartes"] if not str(c.get("source", "")).startswith(SRC)]
nid = [max(c["id"] for c in d["cartes"]) + 1]

def pts(*items): return [{"idee": i, "mots_cles": m} for i, m in items]

def K(sous, diff, note, q, good, bad, trou, trou_rep, lq, model, points, asso=None, verif=False):
    cid = nid[0]; nid[0] += 1
    opts = list(bad); pos = cid % (len(bad) + 1); opts.insert(pos, good)
    c = {"id": cid, "domaine": DOM, "sous_theme": "Hanche - " + sous, "difficulte": diff, "source": SRC,
         "lies": [], "a_verifier": verif, "explication": note,
         "reconnaissance": {"type": "qcm", "question": q, "options": opts, "reponse": pos},
         "trou": {"texte": trou, "reponses": trou_rep},
         "libre": {"question": lq, "reponse_modele": model, "points_cles": pts(*points)}}
    if asso: c["association"] = {"consigne": asso[0], "paires": asso[1]}
    cards.append(c)

G, A, M, S, I, T, X = "Généralités", "Anatomie", "Mécanismes", "Sémiologie", "Imagerie", "Prise en charge", "Complications"

K(G,1,"Perte de contact total et permanent entre la tête fémorale et l'acétabulum (cotyle).",
  "La luxation de la hanche est :", "La perte de contact total et permanent entre la tête fémorale et l'acétabulum",
  ["La perte de contact partielle, spontanément réductible", "Une fracture du col du fémur"],
  "Luxation de la hanche : perte de contact ____ et permanent entre la tête fémorale et l'acétabulum.", ["total"],
  "Définissez la luxation de la hanche.", "Perte de contact total et permanent entre la tête fémorale et l'acétabulum (cotyle).",
  [("perte de contact total", ["total"]), ("permanent", ["permanent"]), ("tête fémorale / acétabulum", ["tete", "acetabulum", "cotyle"])])
K(G,1,"Dans la subluxation, la perte de contact est partielle et spontanément réductible.",
  "Dans la subluxation de la hanche, la perte de contact entre tête et cotyle est :", "Partielle et spontanément réductible",
  ["Totale et permanente", "Toujours associée à une fracture du cotyle"],
  "Subluxation : perte de contact seulement ____ et spontanément réductible.", ["partielle"],
  "Quelle différence entre luxation et subluxation de la hanche ?", "Luxation : perte de contact total et permanent. Subluxation : perte de contact partielle, spontanément réductible.",
  [("luxation : total et permanent", ["total", "permanent"]), ("subluxation : partielle, spontanément réductible", ["partielle", "reductible"])])
K(G,1,"Selon la cause : traumatique (la plus fréquente), sur prothèse totale, congénitale (dysplasie), pathologique (infection, neurologique, tumorale).",
  "Quelle est la cause la plus fréquente de luxation de la hanche ?", "Traumatique", ["Congénitale", "Sur prothèse totale de hanche"],
  "Selon la cause : traumatique (la plus fréquente), sur prothèse, congénitale et ____.", ["pathologique"],
  "Classez les luxations de la hanche selon la cause.", "Traumatique (la plus fréquente), sur prothèse totale de hanche, congénitale (dysplasie de hanche), pathologique (infection, neurologique, tumorale).",
  [("traumatique", ["traumatique"]), ("sur prothèse", ["prothese"]), ("congénitale", ["congenitale", "dysplasie"]), ("pathologique", ["pathologique"])])
K(G,1,"Postérieure (iliaque ou ischiatique) : environ 90 % des cas.",
  "Quelle position de la tête fémorale est la plus fréquente ?", "Postérieure (environ 90 %)", ["Antérieure (environ 90 %)", "Centrale (environ 50 %)"],
  "La luxation postérieure représente environ ____ % des cas.", ["90"],
  "Classez les luxations selon la position de la tête fémorale, avec les fréquences.", "Postérieure (iliaque ou ischiatique) environ 90 % ; antérieure (pubienne ou obturatrice) environ 10 % ; centrale (protrusion dans le bassin).",
  [("postérieure ~90 %", ["posterieure", "90"]), ("antérieure ~10 %", ["anterieure", "10"]), ("centrale", ["centrale"])])
K(G,2,"Antérieure : pubienne ou obturatrice, environ 10 % des cas.",
  "La luxation antérieure de la hanche peut être :", "Pubienne ou obturatrice", ["Iliaque ou ischiatique", "Cotyloïdienne ou fovéale"],
  "Luxation antérieure : pubienne ou ____.", ["obturatrice"],
  "Quelles sont les variétés de luxation antérieure ?", "Pubienne et obturatrice (environ 10 % des cas).", [("pubienne", ["pubienne"]), ("obturatrice", ["obturatrice"])])
K(G,2,"Luxation centrale : protrusion de la tête dans le bassin, toujours associée à une fracture du cotyle.",
  "La luxation centrale de la hanche est toujours associée à :", "Une fracture du cotyle", ["Une fracture du col fémoral", "Une atteinte du nerf fémoral"],
  "Luxation centrale : protrusion de la tête dans le bassin, toujours associée à une fracture du ____.", ["cotyle", "acetabulum", "acétabulum"],
  "Qu'est-ce qu'une luxation centrale ?", "Protrusion de la tête fémorale dans le bassin, toujours associée à une fracture du cotyle.",
  [("protrusion de la tête dans le bassin", ["protrusion", "bassin"]), ("fracture du cotyle", ["cotyle"])])
K(A,1,"Énarthrose (articulation sphéroïde) très congruente, à trois degrés de liberté. Sa stabilité explique qu'il faille une force importante pour la luxer.",
  "Quel type d'articulation est la hanche ?", "Une énarthrose (sphéroïde), à trois degrés de liberté", ["Une trochoïde à un degré de liberté", "Une articulation plane"],
  "La hanche est une ____ très congruente, à trois degrés de liberté.", ["énarthrose", "enarthrose"],
  "Quelles sont les caractéristiques articulaires de la hanche ?", "Énarthrose (sphéroïde) très congruente, à trois degrés de liberté : flexion-extension, abduction-adduction, rotation interne-externe.",
  [("énarthrose", ["enarthrose", "spheroide"]), ("3 degrés de liberté", ["3", "trois"]), ("flexion-extension, abduction-adduction, rotations", ["flexion", "abduction", "rotation"])])
K(A,2,"Ligament ilio-fémoral (Bertin) : le plus puissant, en Y inversé, limite l'extension et la rotation externe. Sa solidité explique la rareté des luxations antérieures.",
  "Quel ligament, le plus puissant, explique la rareté des luxations antérieures ?", "Le ligament ilio-fémoral (Bertin)", ["Le ligament ischio-fémoral", "Le ligament rond"],
  "Le ligament ilio-fémoral (de ____) est le plus puissant, en Y inversé.", ["Bertin"],
  "Que sait-on du ligament ilio-fémoral (Bertin) ?", "Le plus puissant, en Y inversé ; limite l'extension et la rotation externe ; sa solidité explique la rareté des luxations antérieures.",
  [("le plus puissant, en Y inversé", ["puissant", "y inverse"]), ("limite extension et rotation externe", ["extension", "rotation externe"]), ("rareté des luxations antérieures", ["anterieure", "rarete"])])
K(A,2,"Ligament ischio-fémoral : le plus faible ; limite la rotation interne et l'adduction en flexion, d'où la fréquence des luxations postérieures.",
  "Quel ligament de la hanche est le plus faible ?", "Le ligament ischio-fémoral", ["Le ligament ilio-fémoral", "Le ligament pubo-fémoral"],
  "Le ligament ____ est le plus faible et explique la fréquence des luxations postérieures.", ["ischio-fémoral", "ischio-femoral", "ischio femoral", "ischiofemoral"],
  "Quel ligament est le plus faible et pourquoi est-ce important ?", "Le ligament ischio-fémoral : il limite la rotation interne et l'adduction en flexion ; sa faiblesse explique la fréquence des luxations postérieures.",
  [("ligament ischio-fémoral", ["ischio"]), ("le plus faible", ["faible"]), ("luxations postérieures fréquentes", ["posterieure"])])
K(A,2,"Le ligament rond va de la fovea au ligament transverse, contient l'artère du ligament rond et se rompt lors de la luxation.",
  "Que contient le ligament rond ?", "L'artère du ligament rond", ["Le nerf sciatique", "L'artère circonflexe médiale"],
  "Le ligament rond va de la ____ capitis au ligament transverse.", ["fovea"],
  "Que sait-on du ligament rond lors d'une luxation ?", "Il va de la fovea au ligament transverse, contient l'artère du ligament rond, et il est rompu lors de la luxation.",
  [("de la fovea au ligament transverse", ["fovea", "transverse"]), ("contient l'artère du ligament rond", ["artere"]), ("rompu lors de la luxation", ["rompu"])])
K(A,2,"Artère circonflexe fémorale médiale : principale vascularisation de la tête chez l'adulte. Cette vascularisation fragile explique l'ostéonécrose après luxation.",
  "Quelle artère assure la principale vascularisation de la tête fémorale chez l'adulte ?", "L'artère circonflexe fémorale médiale", ["L'artère circonflexe latérale", "L'artère du ligament rond"],
  "La principale vascularisation de la tête fémorale chez l'adulte vient de l'artère circonflexe fémorale ____.", ["médiale", "mediale"],
  "Quelle est la vascularisation de la tête fémorale et quelle conséquence en découle ?", "Principalement l'artère circonflexe fémorale médiale (branches rétinaculaires) ; la circonflexe latérale et l'artère du ligament rond contribuent peu. Cette fragilité explique le risque d'ostéonécrose.",
  [("circonflexe fémorale médiale", ["circonflexe", "mediale"]), ("contribution faible de la latérale et du ligament rond", ["laterale", "ligament rond"]), ("risque d'ostéonécrose", ["osteonecrose"])], )
K(A,2,"Le nerf sciatique (L4-S3) sort par le foramen sous-piriforme, passe juste en arrière de l'articulation et est menacé par la tête luxée en arrière. Le contingent fibulaire est le plus souvent atteint.",
  "Quel nerf est menacé par la luxation postérieure de la hanche ?", "Le nerf sciatique", ["Le nerf fémoral", "Le nerf obturateur"],
  "La luxation postérieure menace le nerf ____ (L4-S3), surtout son contingent fibulaire.", ["sciatique"],
  "Quels nerfs sont menacés selon le type de luxation ?", "Postérieure : nerf sciatique (contingent fibulaire le plus atteint). Antérieure : nerf et vaisseaux fémoraux (triangle de Scarpa). Obturatrice : nerf et pédicule obturateurs.",
  [("postérieure : sciatique", ["sciatique"]), ("antérieure : fémoraux", ["femoral", "scarpa"]), ("obturatrice : obturateur", ["obturateur"])])
K(A,3,"Capsule et ligament ischio-fémoral plus faibles en arrière ; mécanisme habituel : force axiale sur le fémur, hanche fléchie et en adduction.",
  "Pourquoi la luxation postérieure domine-t-elle ?", "Capsule et ligament ischio-fémoral plus faibles en arrière, avec une force axiale sur le fémur hanche fléchie en adduction",
  ["Le ligament ilio-fémoral est plus faible en arrière", "Le nerf sciatique tire la tête vers l'arrière"],
  "La luxation postérieure domine car la capsule et le ligament ischio-fémoral sont plus ____ en arrière.", ["faibles", "minces"],
  "Pourquoi la luxation postérieure est-elle la plus fréquente ?", "La capsule et le ligament ischio-fémoral sont plus faibles en arrière, et le mécanisme habituel est une force axiale sur le fémur, hanche fléchie et en adduction.",
  [("capsule et ligament ischio-fémoral plus faibles en arrière", ["faible", "ischio", "capsule"]), ("force axiale, hanche fléchie et en adduction", ["axiale", "flechie", "adduction"])])
K(M,1,"Cause principale : accident de la voie publique ; terrain typique : adulte jeune, souvent polytraumatisé. La hanche native est stable : traumatisme à haute énergie.",
  "Quelle est la principale circonstance de luxation traumatique de la hanche ?", "L'accident de la voie publique", ["Une chute de sa hauteur chez le sujet âgé", "Un effort de soulèvement"],
  "Circonstance principale de la luxation de hanche : l'accident de la voie ____.", ["publique"],
  "Quelles sont les circonstances de survenue d'une luxation traumatique de la hanche ?", "Traumatisme à haute énergie : accident de la voie publique (principale cause), chute de grande hauteur, accident du travail, écrasement, sports à fort impact ; adulte jeune, souvent polytraumatisé.",
  [("AVP", ["avp", "voie publique"]), ("chute de grande hauteur, écrasement", ["chute", "ecrasement"]), ("sports à fort impact", ["sport"]), ("adulte jeune, polytraumatisé", ["jeune", "polytraumatise"])])
K(M,2,"Postérieure : choc sur le genou fléchi, hanche fléchie et en adduction, force transmise le long du fémur (« dashboard injury »).",
  "Quel mécanisme produit une luxation postérieure (« dashboard injury ») ?", "Choc sur le genou fléchi, hanche fléchie et en adduction", ["Hyperabduction avec rotation externe", "Choc direct sur le grand trochanter hanche en abduction"],
  "Luxation postérieure : choc sur le genou fléchi, hanche fléchie et en ____ (« dashboard injury »).", ["adduction"],
  "Décrivez le mécanisme de la luxation postérieure.", "Choc sur le genou fléchi, hanche fléchie et en adduction, la force étant transmise le long du fémur : c'est la « dashboard injury ».",
  [("genou fléchi", ["genou"]), ("hanche fléchie et en adduction", ["flechie", "adduction"]), ("dashboard injury", ["dashboard", "tableau"])])
K(M,2,"Antérieure : hyperabduction avec rotation externe ; hanche en extension (pubienne) ou en flexion (obturatrice).",
  "Quel mécanisme produit une luxation antérieure ?", "Hyperabduction avec rotation externe", ["Adduction avec rotation interne, hanche fléchie", "Choc direct sur le grand trochanter"],
  "Luxation antérieure : ____ avec rotation externe.", ["hyperabduction"],
  "Décrivez le mécanisme de la luxation antérieure.", "Hyperabduction avec rotation externe ; hanche en extension (pubienne) ou en flexion (obturatrice).",
  [("hyperabduction", ["hyperabduction", "abduction"]), ("rotation externe", ["rotation externe"]), ("extension : pubienne ; flexion : obturatrice", ["extension", "flexion"])])
K(M,2,"Centrale : choc direct sur le grand trochanter ou sur le genou, hanche en abduction.",
  "Quel mécanisme produit une luxation centrale ?", "Choc direct sur le grand trochanter ou sur le genou, hanche en abduction", ["Hyperabduction avec rotation externe", "Choc sur le genou fléchi, hanche en adduction"],
  "Luxation centrale : choc direct sur le grand ____ ou sur le genou, hanche en abduction.", ["trochanter"],
  "Décrivez le mécanisme de la luxation centrale.", "Choc direct sur le grand trochanter ou sur le genou, hanche en abduction.", [("choc direct sur le grand trochanter ou le genou", ["trochanter", "genou"]), ("hanche en abduction", ["abduction"])])
K(M,2,"Lésions associées fréquentes : fracture du cotyle (environ 70 % des postérieures selon une source), de la tête ou du col fémoral, lésion du genou, fracture du fémur ou du bassin, traumatisme crânien ou thoracique.",
  "Quelle lésion est fréquemment associée à la luxation postérieure ?", "La fracture du cotyle", ["La fracture de la clavicule", "La luxation de l'épaule"],
  "Lésion associée fréquente : la fracture du ____ (environ 70 % des postérieures selon une source).", ["cotyle"],
  "Citez les lésions associées à une luxation de la hanche.", "Fracture du cotyle, de la tête ou du col fémoral, lésion du genou, fracture du fémur ou du bassin, traumatisme crânien ou thoracique.",
  [("fracture du cotyle", ["cotyle"]), ("fracture de la tête ou du col fémoral", ["tete", "col"]), ("lésion du genou", ["genou"]), ("fémur, bassin", ["femur", "bassin"]), ("crâne, thorax", ["cranien", "thoracique"])])
K(S,1,"Contexte violent, douleur intense, impotence fonctionnelle totale, déformation, parfois engourdissement du pied. À préciser : l'heure du traumatisme (le délai conditionne le pronostic).",
  "Quelle information de l'interrogatoire conditionne le pronostic ?", "L'heure du traumatisme", ["Le métier du patient", "La latéralité"],
  "À l'interrogatoire, préciser l'____ du traumatisme : le délai conditionne le pronostic.", ["heure"],
  "Que recherche-t-on à l'interrogatoire devant une luxation de hanche ?", "Contexte traumatique violent, douleur intense, impotence fonctionnelle totale, déformation, troubles du pied (sciatique) ; préciser l'heure du traumatisme, le mécanisme, les antécédents, une prothèse.",
  [("contexte traumatique violent", ["traumatique", "accident"]), ("douleur et impotence fonctionnelle totale", ["douleur", "impotence"]), ("engourdissement ou faiblesse du pied", ["pied", "sciatique"]), ("heure du traumatisme", ["heure"])])
K(S,2,"Examen après évaluation hémodynamique et antalgie (ABCDE) ; décubitus dorsal, comparatif ; aucune mobilisation forcée ; examen neurovasculaire documenté avant toute réduction.",
  "Avant toute réduction, il faut documenter :", "L'examen neurovasculaire", ["Uniquement la mobilité de la hanche", "Le périmètre de la cuisse"],
  "Aucune mobilisation ____ ; examen neurovasculaire documenté avant toute réduction.", ["forcée", "forcee"],
  "Quelles sont les conditions de l'examen d'une luxation de hanche ?", "Après évaluation hémodynamique et antalgie (ABCDE), décubitus dorsal, patient déshabillé, comparatif ; aucune mobilisation forcée ; examen neurovasculaire documenté avant toute réduction.",
  [("évaluation hémodynamique et antalgie (ABCDE)", ["abcde", "hemodynamique"]), ("comparatif avec le côté sain", ["comparatif", "sain"]), ("aucune mobilisation forcée", ["forcee"]), ("examen neurovasculaire documenté", ["neurovasculaire"])])
K(S,2,"Postérieure iliaque : flexion modérée, adduction, rotation interne, raccourcissement marqué.",
  "Quelle est l'attitude vicieuse d'une luxation postérieure iliaque ?", "Flexion modérée, adduction, rotation interne, raccourcissement marqué", ["Extension, abduction, rotation externe", "Flexion, abduction, rotation externe, membre allongé"],
  "Luxation postérieure iliaque : flexion modérée, adduction, rotation ____, raccourcissement marqué.", ["interne"],
  "Décrivez l'attitude vicieuse de la luxation postérieure iliaque.", "Flexion modérée, adduction, rotation interne, avec raccourcissement marqué du membre.", [("flexion modérée", ["flexion"]), ("adduction", ["adduction"]), ("rotation interne", ["rotation interne"]), ("raccourcissement marqué", ["raccourcissement"])])
K(S,3,"Postérieure ischiatique : flexion plus marquée, adduction, rotation interne, raccourcissement modéré.",
  "Comment distingue-t-on l'ischiatique de l'iliaque ?", "Flexion plus marquée et raccourcissement modéré", ["Rotation externe et allongement", "Extension et abduction"],
  "Luxation postérieure ischiatique : flexion plus marquée, adduction, rotation interne, raccourcissement ____.", ["modéré", "modere"],
  "Décrivez l'attitude vicieuse de la luxation postérieure ischiatique.", "Flexion plus marquée, adduction, rotation interne, raccourcissement modéré.", [("flexion plus marquée", ["flexion"]), ("adduction, rotation interne", ["adduction", "rotation interne"]), ("raccourcissement modéré", ["modere"])])
K(S,2,"Antérieure pubienne : extension, abduction modérée, rotation externe ; longueur normale ou léger allongement.",
  "Quelle est l'attitude d'une luxation antérieure pubienne ?", "Extension, abduction modérée, rotation externe", ["Flexion, adduction, rotation interne", "Attitude peu modifiée"],
  "Luxation antérieure pubienne : extension, abduction modérée, rotation ____.", ["externe"],
  "Décrivez l'attitude vicieuse de la luxation antérieure pubienne.", "Extension, abduction modérée, rotation externe ; longueur normale ou léger allongement.", [("extension", ["extension"]), ("abduction modérée", ["abduction"]), ("rotation externe", ["rotation externe"]), ("longueur normale ou léger allongement", ["normale", "allongement"])])
K(S,2,"Antérieure obturatrice : flexion, abduction, rotation externe ; membre allongé.",
  "Quelle luxation donne flexion, abduction, rotation externe et membre allongé ?", "Antérieure obturatrice", ["Postérieure iliaque", "Centrale"],
  "Luxation obturatrice : flexion, abduction, rotation externe, membre ____.", ["allongé", "allonge"],
  "Décrivez l'attitude vicieuse de la luxation obturatrice.", "Flexion, abduction, rotation externe, membre allongé.", [("flexion", ["flexion"]), ("abduction", ["abduction"]), ("rotation externe", ["rotation externe"]), ("allongé", ["allonge"])])
K(S,3,"Luxation centrale : attitude peu modifiée, léger raccourcissement.",
  "Quelle luxation modifie peu l'attitude du membre ?", "La luxation centrale", ["La luxation postérieure iliaque", "La luxation obturatrice"],
  "Luxation centrale : attitude peu ____, léger raccourcissement.", ["modifiée", "modifiee"],
  "Décrivez l'attitude de la luxation centrale.", "Attitude peu modifiée, léger raccourcissement.", [("attitude peu modifiée", ["peu modifiee"]), ("léger raccourcissement", ["raccourcissement"])],
  asso=("Associez chaque type de luxation à son attitude.", [["Postérieure iliaque", "Flexion, adduction, rotation interne, raccourci"], ["Antérieure pubienne", "Extension, abduction, rotation externe"], ["Antérieure obturatrice", "Flexion, abduction, rotation externe, allongé"], ["Centrale", "Attitude peu modifiée"]]))
K(S,2,"Palpation : grand trochanter ascensionné et saillant en arrière dans la postérieure, comblé dans l'antérieure ; tête parfois palpable sous la fesse (postérieure) ou dans le pli de l'aine / région obturatrice (antérieure).",
  "Dans la luxation postérieure, le grand trochanter est :", "Ascensionné et saillant en arrière", ["Comblé", "Normal"],
  "Luxation postérieure : grand trochanter ascensionné et saillant en ____.", ["arrière", "arriere"],
  "Quels sont les signes de palpation d'une luxation de hanche ?", "Grand trochanter ascensionné et saillant en arrière (postérieure) ou comblé (antérieure) ; tête parfois palpable sous la fesse ou dans le pli de l'aine ; triangle de Scarpa comblé ou vide ; pouls comparatifs.",
  [("trochanter ascensionné en arrière (postérieure)", ["ascensionne", "trochanter"]), ("tête palpable sous la fesse / pli de l'aine", ["fesse", "aine"]), ("pouls comparatifs", ["pouls"])])
K(S,2,"Le sciatique est atteint dans environ 7 à 18 % des luxations postérieures ; examen à documenter avant et après réduction. Déficit de la dorsiflexion = pied tombant, steppage (contingent fibulaire).",
  "Quel est le déficit typique d'une atteinte du contingent fibulaire du sciatique ?", "Pied tombant (steppage)", ["Impossibilité d'étendre le genou", "Déficit de l'adduction de la cuisse"],
  "Le nerf sciatique est atteint dans environ 7 à ____ % des luxations postérieures.", ["18"],
  "Comment explore-t-on le nerf sciatique après une luxation de hanche ?", "Dorsiflexion de la cheville et des orteils (fibulaire), éversion du pied, flexion plantaire (tibial), sensibilité du dos du pied et de la plante, réflexe achilléen (S1) ; à documenter avant et après réduction.",
  [("dorsiflexion cheville et orteils (fibulaire)", ["dorsiflexion", "fibulaire"]), ("flexion plantaire (tibial)", ["plantaire", "tibial"]), ("sensibilité dos du pied et plante", ["sensibilite"]), ("réflexe achilléen S1", ["achilleen", "s1"])])
K(S,2,"Nerf fémoral/obturateur : déficit dans les luxations antérieures (extension du genou, sensibilité de la face antérieure de la cuisse ; adduction de la cuisse).",
  "Quel nerf explore-t-on dans une luxation obturatrice via l'adduction de la cuisse ?", "Le nerf obturateur", ["Le nerf sciatique", "Le nerf fibulaire"],
  "Nerf fémoral : extension du genou et sensibilité de la face ____ de la cuisse.", ["antérieure", "anterieure"],
  "Quels nerfs explorer dans une luxation antérieure ?", "Nerf fémoral (extension du genou, sensibilité de la face antérieure de la cuisse) et nerf obturateur (adduction de la cuisse).", [("nerf fémoral : extension du genou", ["femoral", "extension du genou"]), ("nerf obturateur : adduction", ["obturateur", "adduction"])])
K(S,3,"Vasculaire : pouls fémoral, poplité, tibial postérieur, pédieux, comparatifs ; coloration, température, temps de recoloration. Pouls abolis ou pied froid : écho-Doppler ou angio-scanner.",
  "Devant des pouls abolis ou un pied froid après luxation, on demande :", "Un écho-Doppler ou un angio-scanner", ["Une IRM de la hanche", "Un électromyogramme"],
  "Pouls abolis ou pied froid : écho-Doppler ou ____.", ["angio-scanner", "angioscanner", "angio scanner"],
  "Comment fait-on l'examen vasculaire d'une luxation de hanche ?", "Pouls comparés (fémoral, poplité, tibial postérieur, pédieux), température, coloration, temps de recoloration capillaire, œdème, hématome ; si anomalie : Doppler ou angio-scanner.",
  [("pouls comparés", ["pouls"]), ("coloration, température, recoloration", ["coloration", "temperature", "recoloration"]), ("Doppler ou angio-scanner si anomalie", ["doppler", "angio"])])
K(S,3,"Manœuvres réservées au suivi ou aux séquelles (non réalisables à la phase aiguë) : Thomas (flessum), Trendelenburg (fessier moyen), Ober (tenseur du fascia lata), FABER/Patrick (hanche ou sacro-iliaque), log roll (douleur intra-articulaire, fracture du col).",
  "Quelle manœuvre évalue l'insuffisance du fessier moyen ?", "Le test de Trendelenburg", ["Le test de Thomas", "Le test d'Ober"],
  "Le test de Thomas recherche un ____ de hanche.", ["flessum"],
  "Associez les manœuvres de la hanche à ce qu'elles évaluent.", "Thomas : flessum ; Trendelenburg : insuffisance du fessier moyen ; Ober : rétraction du tenseur du fascia lata ; FABER/Patrick : douleur de hanche ou sacro-iliaque ; log roll : douleur intra-articulaire, fracture du col.",
  [("Thomas : flessum", ["thomas", "flessum"]), ("Trendelenburg : fessier moyen", ["trendelenburg", "fessier"]), ("Ober : tenseur du fascia lata", ["ober", "fascia"]), ("FABER : hanche ou sacro-iliaque", ["faber", "patrick"]), ("log roll : fracture du col", ["log roll"])],
  asso=("Associez chaque manœuvre à ce qu'elle évalue.", [["Thomas", "Flessum de hanche"], ["Trendelenburg", "Insuffisance du fessier moyen"], ["Ober", "Rétraction du tenseur du fascia lata"], ["Log roll", "Douleur intra-articulaire, fracture du col"]]))
K(S,2,"Le diagnostic repose sur l'attitude vicieuse caractéristique et le signe du ressort, confirmés par la radiographie du bassin.",
  "Sur quoi repose le diagnostic clinique d'une luxation de hanche ?", "L'attitude vicieuse caractéristique et le signe du ressort", ["Une fièvre et une douleur inguinale", "Un craquement à la marche"],
  "Diagnostic : attitude vicieuse caractéristique et signe du ____, confirmés par la radiographie du bassin.", ["ressort"],
  "Sur quoi repose le diagnostic de luxation traumatique de la hanche ?", "Sur une attitude vicieuse caractéristique et le signe du ressort, confirmés par la radiographie du bassin.", [("attitude vicieuse", ["attitude"]), ("signe du ressort", ["ressort"]), ("confirmation par radio du bassin", ["radio", "bassin"])])
K(I,1,"Radiographie du bassin de face indispensable, complétée par une hanche de face et de profil ; clichés avant et après réduction ; incidences de Judet (obliques à 45°) pour le cotyle.",
  "Quel est l'examen d'imagerie de première intention ?", "La radiographie du bassin de face", ["Le scanner", "L'IRM"],
  "Première intention : radiographie du ____ de face.", ["bassin"],
  "Quelle radiographie demander devant une luxation de hanche ?", "Bassin de face (indispensable), complété par une hanche de face et de profil, avant et après réduction ; éventuellement incidences de Judet (obliques à 45°) pour le cotyle.",
  [("bassin de face", ["bassin"]), ("hanche de face et de profil", ["profil"]), ("avant et après réduction", ["avant", "apres"]), ("incidences de Judet", ["judet"])])
K(I,2,"Rupture de la ligne de Shenton (arc cervico-obturateur) et perte du contact tête-cotyle.",
  "Quel signe radiologique traduit la perte du contact tête-cotyle ?", "La rupture de la ligne de Shenton", ["Une ligne de Shenton harmonieuse", "Un élargissement de la symphyse pubienne"],
  "Signe radiologique : rupture de la ligne de ____ (arc cervico-obturateur).", ["Shenton"],
  "Quels signes radiologiques cherche-t-on sur le bassin de face ?", "Perte du contact tête-cotyle, rupture de la ligne de Shenton, comparaison de la taille des têtes fémorales, position du petit trochanter, fractures associées.", [("perte du contact tête-cotyle", ["contact"]), ("rupture de la ligne de Shenton", ["shenton"]), ("taille des têtes comparée", ["taille"]), ("fractures associées", ["fracture"])])
K(I,3,"Postérieure : tête au-dessus et en arrière du cotyle, petit trochanter masqué (rotation interne), tête plus petite. Antérieure : tête en dedans et en bas près du trou obturé, petit trochanter visible (rotation externe), tête plus grosse.",
  "Sur une luxation postérieure, la tête fémorale paraît :", "Plus petite, avec le petit trochanter masqué", ["Plus grosse, avec le petit trochanter bien visible", "De taille normale, avec protrusion dans le bassin"],
  "Luxation antérieure : petit trochanter bien visible (rotation ____), tête plus grosse.", ["externe"],
  "Comparez la radiographie d'une luxation postérieure et d'une antérieure.", "Postérieure : tête au-dessus et en arrière du cotyle, plus petite, petit trochanter masqué (rotation interne). Antérieure : tête en dedans et en bas près du trou obturé, plus grosse, petit trochanter visible (rotation externe).",
  [("postérieure : tête en haut et arrière, petite, petit trochanter masqué", ["posterieure", "petite", "masque"]), ("antérieure : tête en dedans et en bas, grosse, petit trochanter visible", ["anterieure", "grosse", "visible"])])
K(I,2,"Fractures associées : mur postérieur du cotyle (la plus fréquente), tête fémorale (classification de Pipkin), col fémoral. Rechercher une fracture du col avant toute réduction.",
  "Quelle classification décrit les fractures de la tête fémorale associées ?", "La classification de Pipkin", ["La classification de Garden", "La classification de Judet"],
  "La fracture associée la plus fréquente touche le mur ____ du cotyle.", ["postérieur", "posterieur"],
  "Quelles fractures associées rechercher sur les radiographies ?", "Mur postérieur du cotyle (la plus fréquente), tête fémorale (Pipkin), col fémoral ; la fracture du col doit être recherchée avant toute manœuvre de réduction.", [("mur postérieur du cotyle", ["mur", "cotyle"]), ("tête fémorale (Pipkin)", ["pipkin", "tete"]), ("col fémoral", ["col"]), ("avant toute réduction", ["avant", "reduction"])])
K(I,2,"Scanner obligatoire après réduction pour toute hanche native : fragments intra-articulaires, fractures de la tête ou du cotyle, congruence. Peut être fait avant en cas de doute, sans retarder la réduction.",
  "Quand le scanner est-il obligatoire pour une hanche native luxée ?", "Après la réduction", ["Seulement en cas d'échec de la réduction", "Jamais avant la chirurgie"],
  "Le ____ est obligatoire après réduction pour toute hanche native.", ["scanner", "tdm"],
  "Quel est l'intérêt du scanner après réduction ?", "Recherche des fragments osseux ou cartilagineux intra-articulaires, des fractures de la tête ou du cotyle, et vérifie la congruence.", [("fragments intra-articulaires", ["fragment"]), ("fractures de la tête ou du cotyle", ["fracture"]), ("congruence", ["congruence"])])
K(I,2,"IRM : pas d'indication en urgence chez l'adulte ; lésions du labrum et du cartilage ; suivi de l'ostéonécrose. Écho-Doppler ou angio-scanner si lésion artérielle ; EMG à distance si atteinte nerveuse.",
  "Quelle est la place de l'IRM chez l'adulte ?", "Pas d'indication en urgence ; labrum, cartilage et suivi de l'ostéonécrose", ["Examen de première intention", "Obligatoire avant la réduction"],
  "IRM : pas d'indication en ____ chez l'adulte.", ["urgence"],
  "Quelle est la place de l'IRM et des autres examens ?", "IRM : pas en urgence chez l'adulte ; lésions du labrum et du cartilage, suivi de l'ostéonécrose. Écho-Doppler ou angio-scanner si lésion artérielle ; électromyogramme à distance si atteinte nerveuse ; bilan sanguin et préopératoire.", [("IRM pas en urgence", ["urgence"]), ("labrum, cartilage, ostéonécrose", ["labrum", "osteonecrose"]), ("Doppler/angio-scanner si artère", ["doppler", "angio"]), ("EMG à distance", ["emg", "electromyogramme"])])
K(T,1,"Urgence thérapeutique : réduction le plus tôt possible, de préférence dans les 6 heures (certains auteurs : 12 heures).",
  "Dans quel délai idéal doit-on réduire une luxation traumatique de la hanche ?", "Dans les 6 heures", ["Dans les 48 heures", "Après 72 heures de repos"],
  "Réduction de préférence dans les ____ heures.", ["6", "six"],
  "Quel est le principe de la prise en charge d'une luxation traumatique de la hanche ?", "Urgence thérapeutique : réduction le plus tôt possible, de préférence dans les 6 heures ; au-delà, le risque d'ostéonécrose augmente nettement (certains auteurs retiennent 12 heures).", [("urgence thérapeutique", ["urgence"]), ("réduction dans les 6 heures", ["6", "six"]), ("risque d'ostéonécrose après", ["osteonecrose"])])
K(T,2,"Prise en charge initiale : ABCDE, voie veineuse, antalgie efficace (titration de morphine), immobilisation en position de confort sans manipulation avant le bilan radiographique.",
  "Quelle antalgie initiale est proposée ?", "Une titration de morphine", ["Du paracétamol seul par voie orale", "Aucune antalgie avant la réduction"],
  "Prise en charge initiale : ABCDE, voie veineuse, antalgie par titration de ____.", ["morphine"],
  "Décrivez la prise en charge initiale.", "ABCDE (polytraumatisé), voie veineuse, antalgie efficace (titration de morphine), immobilisation en position de confort sans manipulation avant bilan, radiographies, bilan sanguin, examen neurovasculaire documenté, préparation à l'anesthésie.", [("ABCDE", ["abcde"]), ("voie veineuse et morphine", ["voie veineuse", "morphine"]), ("immobilisation sans manipulation", ["immobilisation"]), ("radios, bilan, examen neurovasculaire", ["radio", "bilan", "neurovasculaire"])])
K(T,2,"Réduction à foyer fermé sous anesthésie générale avec curarisation (ou sédation profonde), pour un relâchement musculaire complet. Principes : exagérer la déformation, tirer dans l'axe du fémur, réduire, ne pas forcer (risque de fracture iatrogène du col).",
  "Sous quelle anesthésie réduit-on une luxation de hanche ?", "Anesthésie générale avec curarisation (ou sédation profonde)", ["Anesthésie locale simple", "Sans anesthésie, par traction brusque"],
  "Réduction sous anesthésie générale avec ____ pour obtenir un relâchement musculaire complet.", ["curarisation", "curare"],
  "Quels sont les principes de la réduction à foyer fermé ?", "Sous AG avec curarisation (ou sédation profonde) : exagérer la déformation, tirer dans l'axe du fémur, réduire, ne pas forcer (risque de fracture iatrogène du col).", [("AG avec curarisation", ["curarisation", "anesthesie"]), ("exagérer la déformation", ["exagerer"]), ("traction dans l'axe du fémur", ["axe"]), ("ne pas forcer", ["forcer"])])
K(T,2,"Manœuvre d'Allis (la plus utilisée pour la postérieure) : décubitus dorsal, un aide stabilise le bassin, hanche fléchie à 90°, traction dans l'axe du fémur, puis légères rotations ; un claquement signe la réduction.",
  "Quelle manœuvre est la plus utilisée pour la luxation postérieure ?", "La manœuvre d'Allis", ["La manœuvre de Stimson", "La manœuvre de Thomas"],
  "Allis : décubitus ____, aide stabilisant le bassin, hanche fléchie à 90°, traction dans l'axe du fémur.", ["dorsal"],
  "Décrivez la manœuvre d'Allis.", "Décubitus dorsal, un aide stabilise le bassin, hanche fléchie à 90°, traction dans l'axe du fémur puis légères rotations ; un claquement signe la réduction.", [("décubitus dorsal, bassin stabilisé", ["dorsal", "bassin"]), ("hanche fléchie à 90°", ["90"]), ("traction dans l'axe du fémur", ["traction", "axe"]), ("claquement", ["claquement"])])
K(T,2,"Stimson : décubitus ventral, membre pendant hors de la table, hanche et genou à 90°, pression douce sur la jambe. Bigelow : décrite en 1870, la première technique.",
  "Quelle manœuvre se fait en décubitus ventral, membre pendant hors de la table ?", "La manœuvre de Stimson", ["La manœuvre d'Allis", "La manœuvre de Bigelow"],
  "Stimson : décubitus ____, membre pendant hors de la table, hanche et genou à 90°.", ["ventral"],
  "Décrivez la manœuvre de Stimson et citez Bigelow.", "Stimson : décubitus ventral, membre pendant hors de la table, hanche et genou à 90°, pression douce sur la jambe. Bigelow : décrite en 1870, la première technique.",
  [("Stimson : décubitus ventral", ["ventral"]), ("hanche et genou à 90°, pression douce", ["90", "pression"]), ("Bigelow 1870", ["bigelow", "1870"])],
  asso=("Associez chaque manœuvre à sa particularité.", [["Allis", "Décubitus dorsal, hanche fléchie à 90°, traction dans l'axe"], ["Stimson", "Décubitus ventral, membre pendant hors de la table"], ["Bigelow", "Décrite en 1870, la première technique"]]))
K(T,2,"Après réduction : radiographie du bassin et scanner (congruence, fragments, fractures), test de stabilité, nouvel examen neurovasculaire documenté. Luxation antérieure : traction dans l'axe avec rotation externe contrôlée.",
  "Que fait-on après la réduction ?", "Radiographie du bassin, scanner, test de stabilité et nouvel examen neurovasculaire", ["On renvoie le patient sans contrôle", "Un simple pansement"],
  "Après réduction : radiographie du bassin, ____, test de stabilité, examen neurovasculaire.", ["scanner", "tdm"],
  "Quel est le contrôle après réduction ?", "Radiographie du bassin et scanner (congruence, fragments, fractures), test de stabilité, nouvel examen neurovasculaire documenté.", [("radiographie du bassin", ["radio", "bassin"]), ("scanner", ["scanner"]), ("test de stabilité", ["stabilite"]), ("examen neurovasculaire", ["neurovasculaire"])])
K(T,3,"Chirurgie : échec de la réduction fermée (interposition de capsule, de muscle ou de fragment), fragment intra-articulaire, instabilité, fracture associée déplacée (cotyle, tête, col), lésion vasculaire ou nerveuse nécessitant exploration, luxation ouverte ; prothèse pour lésions très sévères ou luxations négligées.",
  "Laquelle est une indication chirurgicale ?", "L'échec de la réduction fermée", ["Une réduction obtenue et stable", "Une douleur modérée après réduction"],
  "Indication chirurgicale : échec de la réduction ____.", ["fermée", "fermee"],
  "Quelles sont les indications du traitement chirurgical ?", "Échec de la réduction fermée (interposition), fragment intra-articulaire empêchant la congruence, instabilité après réduction, fracture associée déplacée (cotyle, tête, col), lésion vasculaire ou nerveuse, luxation ouverte ; prothèse dans les lésions très sévères ou luxations négligées.",
  [("échec de la réduction fermée", ["echec"]), ("fragment intra-articulaire", ["fragment"]), ("instabilité", ["instabilite"]), ("fracture associée déplacée", ["fracture"]), ("lésion vasculaire ou nerveuse", ["vasculaire", "nerveuse"]), ("luxation ouverte", ["ouverte"])])
K(T,3,"Voies d'abord : postérieure (Kocher-Langenbeck) pour la luxation postérieure, antérieure pour l'antérieure.",
  "Quelle voie d'abord pour une luxation postérieure nécessitant la chirurgie ?", "La voie postérieure de Kocher-Langenbeck", ["La voie antérieure", "La voie latérale directe de Hardinge"],
  "Voie d'abord postérieure : Kocher-____.", ["Langenbeck"],
  "Quelles voies d'abord utilise-t-on ?", "Voie postérieure (Kocher-Langenbeck) pour la luxation postérieure ; voie antérieure pour la luxation antérieure.", [("postérieure : Kocher-Langenbeck", ["kocher", "langenbeck"]), ("antérieure pour l'antérieure", ["anterieure"])])
K(T,1,"Suites : antalgiques, HBPM (prévention thromboembolique), décharge ou appui limité pendant plusieurs semaines, rééducation précoce (mobilisation douce, renforcement, marche), éviter les positions à risque de reluxation, reprise progressive du sport.",
  "Quelle prévention médicamenteuse après réduction ?", "Les HBPM (prévention thromboembolique)", ["Les corticoïdes", "Les antibiotiques systématiques"],
  "Suites : antalgiques, ____ (prévention thromboembolique), décharge, rééducation précoce.", ["HBPM"],
  "Quelles sont les suites de la prise en charge ?", "Antalgiques, HBPM, décharge ou appui limité plusieurs semaines, rééducation précoce (mobilisation douce, renforcement, marche), éviter les positions à risque de reluxation, reprise progressive du sport.", [("antalgiques et HBPM", ["antalgique", "hbpm"]), ("décharge ou appui limité", ["decharge", "appui"]), ("rééducation précoce", ["reeducation"]), ("éviter les positions à risque, reprise progressive du sport", ["reluxation", "sport"])])
K(X,1,"Ostéonécrose de la tête fémorale : risque principal, croissant avec le délai de réduction et la gravité du traumatisme (52,9 % au-delà de 6 h dans une série citée) ; apparition parfois tardive.",
  "Quelle est la complication principale de la luxation de hanche ?", "L'ostéonécrose de la tête fémorale", ["La thrombose veineuse profonde", "La luxation récidivante"],
  "Complication principale : l'____ de la tête fémorale, croissante avec le délai de réduction.", ["ostéonécrose", "osteonecrose"],
  "Que sait-on de l'ostéonécrose après luxation de hanche ?", "Risque principal, croissant avec le délai de réduction et la gravité du traumatisme (52,9 % au-delà de 6 h dans une série citée) ; apparition parfois tardive.", [("risque principal", ["principal"]), ("croît avec le délai de réduction", ["delai"]), ("52,9 % au-delà de 6 h", ["52", "6"]), ("apparition parfois tardive", ["tardive"])])
K(X,2,"Autres complications : coxarthrose post-traumatique (fréquente), atteinte du sciatique (7 à 18 % des postérieures), ossifications hétérotopiques (après chirurgie ou polytraumatisme), instabilité/récidive (plus rare), thrombose veineuse (prévention systématique), lésions vasculaires (rares mais graves).",
  "Quelle complication tardive est fréquente après luxation de hanche ?", "La coxarthrose post-traumatique", ["L'hémophilie", "La luxation controlatérale"],
  "Complications : ostéonécrose, coxarthrose post-traumatique, atteinte du ____, ossifications hétérotopiques, thrombose.", ["sciatique"],
  "Citez les complications d'une luxation de hanche.", "Ostéonécrose de la tête fémorale, coxarthrose post-traumatique, atteinte du nerf sciatique, ossifications hétérotopiques, instabilité/récidive, thrombose veineuse, lésions vasculaires.", [("ostéonécrose", ["osteonecrose"]), ("coxarthrose", ["coxarthrose"]), ("atteinte du sciatique", ["sciatique"]), ("ossifications hétérotopiques", ["ossification", "heterotopique"]), ("thrombose veineuse", ["thrombose"]), ("lésions vasculaires", ["vasculaire"])])
K(X,2,"Le pronostic dépend surtout du délai de réduction, de la violence du traumatisme et des lésions associées (cotyle, tête, nerf). Surveillance clinique et radiologique prolongée.",
  "De quoi dépend surtout le pronostic ?", "Du délai de réduction, de la violence du traumatisme et des lésions associées", ["De l'âge du patient uniquement", "Du type d'anesthésie"],
  "Le pronostic dépend surtout du ____ de réduction.", ["délai", "delai"],
  "De quoi dépend le pronostic d'une luxation de hanche ?", "Du délai de réduction, de la violence du traumatisme et des lésions associées (cotyle, tête, nerf) ; surveillance clinique et radiologique prolongée.", [("délai de réduction", ["delai"]), ("violence du traumatisme", ["violence"]), ("lésions associées", ["associee", "cotyle", "nerf"])])
K(G,2,"Résumé de l'exposé (conclusion).",
  "La luxation traumatique de la hanche est :", "Une urgence orthopédique après un traumatisme à haute énergie, à réduire de préférence en moins de 6 heures", ["Une affection chronique de la personne âgée", "Une complication fréquente de l'ostéoporose"],
  "Luxation traumatique de la hanche : urgence orthopédique, réduction de préférence en moins de ____ heures, sous anesthésie générale.", ["6", "six"],
  "Résumez la luxation traumatique de la hanche (conclusion).", "Urgence orthopédique après un traumatisme à haute énergie ; diagnostic sur l'attitude vicieuse et le signe du ressort, confirmé par la radiographie du bassin ; réduction en urgence (< 6 h) sous AG, contrôle scanographique, surveillance prolongée ; ostéonécrose et arthrose sont les complications majeures.",
  [("urgence, traumatisme à haute énergie", ["urgence", "haute energie"]), ("attitude vicieuse, signe du ressort, radio du bassin", ["attitude", "ressort", "radio"]), ("réduction < 6 h sous AG, scanner de contrôle", ["6", "scanner"]), ("ostéonécrose et arthrose", ["osteonecrose", "arthrose"])])

d["cartes"].extend(cards)
d["version"] = max(d["version"], 3)
d["quiz"] = "MEDIC'S - Révision (anatomie, médecine interne, orthopédie)"
json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("cartes ajoutées :", len(cards), "; total :", len(d["cartes"]), "; version", d["version"])

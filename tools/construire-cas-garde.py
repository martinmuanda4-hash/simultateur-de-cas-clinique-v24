#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Construit les cas jouables tirés des comptes rendus de garde (base Word : sources-cas/base-cas-cliniques.json).

    python3 tools/construire-cas-garde.py

Écrit data/cas-cc001-*.json et data/cas-cc002-*.json et met à jour data/cas-index.json.
Tout est marqué « aValider » : premier jet à relire avec un clinicien (voir le Word, section « Points à corriger »).
Les noms de patients, de soignants et les dates de garde ne figurent jamais ici.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def std(id, pertinence, reponse, note, pourquoi=None, mots=None):
    e = {"id": id, "pertinence": pertinence, "reponse": reponse, "note": note, "aValider": True}
    if mots:
        e["motsCles"] = mots
    if pourquoi:
        e["pourquoi"] = pourquoi
    return e


def cust(id, rubrique, sous, pertinence, libelle, question, mots, reponse, note, pourquoi=None, exclusions=None):
    e = {"id": id, "rubrique": rubrique, "sousRubrique": sous, "pertinence": pertinence, "libelle": libelle,
         "questionExemple": question, "motsCles": mots, "reponse": reponse, "note": note, "aValider": True}
    if pourquoi:
        e["pourquoi"] = pourquoi
    if exclusions:
        e["exclusions"] = exclusions
    return e


def man(id, pertinence, resultat=None, pourquoi=None):
    m = {"id": id, "pertinence": pertinence}
    if resultat:
        m["resultat"] = resultat
    if pourquoi:
        m["pourquoi"] = pourquoi
    m["aValider"] = True
    return m


def exam(libelle, mots, resultat, pourquoi=None, valeurs=None, **extra):
    e = {"libelle": libelle, "motsCles": mots, "resultat": resultat}
    if valeurs:
        e["valeurs"] = valeurs
    if pourquoi:
        e["pourquoi"] = pourquoi
    e.update(extra)
    e["aValider"] = True
    return e


def val(nom, unite, valeur, ref):
    return {"nom": nom, "unite": unite, "valeur": valeur, "ref": ref}


NON_RENSEIGNE = "Examen prévu, mais le résultat n'est pas renseigné dans le compte rendu source : à compléter."

# ---------------------------------------------------------------- CC-001
cc1 = {
    "id": "cas-cc001-detresse-respiratoire",
    "code": "CC-001",
    "titre": "Dyspnée d'installation progressive",
    "specialite": "Médecine Interne",
    "scoreInitial": 100,
    "metadonnees": {"difficulte": "Difficile", "dureeEstimee": "15 minutes", "statut": "À corriger"},
    "regles": {"penaliteAide": 2, "tentativesDiagnosticAvantReponse": 3},
    "introduction": {
        "titre": "Aperçu",
        "description": "Les informations initiales du dossier sont disponibles : lieu de prise en charge, contexte de la consultation et motif de consultation.",
        "lieu": "Service des Urgences d'un hôpital universitaire",
        "contexte": "Patient de 63 ans, transféré pour la prise en charge d'une dyspnée d'installation progressive. Amené par sa famille.",
        "motifConsultation": "Dyspnée d'installation progressive",
        "libelles": {"lieu": "Lieu de prise en charge", "contexte": "Contexte de la consultation",
                     "motifConsultation": "Motif de consultation", "constantes": "Constantes"},
        "patient": {"identite": "Homme, 63 ans", "sexe": "M", "provenance": "Transféré aux urgences, accompagné de sa famille",
                    "antecedents": "À rechercher à l'anamnèse"}
    },
    "etapes": {
        "etape1_anamnese": {
            "titre": "Anamnèse et Histoire",
            "presentationInitiale": "Patient de 63 ans, transféré pour la prise en charge d'une dyspnée d'installation progressive.",
            "accueil": "Docteur, il n'arrive presque plus à respirer, aidez-le s'il vous plaît !",
            "resumeHistoire": "L'histoire remonte à environ deux mois par une toux sèche, automédiquée avec de la terpine codéine sans succès. L'évolution est marquée par l'installation insidieuse d'une dyspnée, devenue dyspnée de repos avec orthopnée, une toux grasse avec expectoration blanchâtre, des crachats hémoptoïques, une fièvre vespérale et un amaigrissement d'environ 20 % du poids. Rien n'a été pris à domicile pour la dyspnée. L'aggravation motive le transfert.",
            "recitSpontane": ["duree", "dyspnee", "toux", "fievre"],
            "elements": [
                std("motif", "cle", "Il est très essoufflé, même au repos. Il tousse depuis longtemps et on l'a transféré ici parce qu'il allait de plus en plus mal.",
                    "Dyspnée progressive, toux ancienne, aggravation motivant le transfert"),
                cust("dyspnee", "symptome_dominant", None, "cle", "Dyspnée (installation, repos, position)",
                     "Depuis quand est-il essoufflé ? Est-ce que ça arrive au repos ? Peut-il se coucher à plat ?",
                     ["dyspn", "essouffl", "respir", "souffle", "orthopn", "couch", "a plat", "oppress", "etouff", "haletant", "manque d air"],
                     "L'essoufflement est venu doucement, après la toux. Maintenant il est essoufflé même assis, et il ne peut plus se coucher à plat : il doit rester à moitié assis.",
                     "Dyspnée progressive, de repos, avec orthopnée",
                     "Une dyspnée de repos avec orthopnée signe la gravité. Elle fait chercher une cause pulmonaire, cardiaque ou rénale (surcharge)."),
                std("duree", "cle", "La toux dure depuis environ deux mois. L'essoufflement s'est installé petit à petit, et il s'est nettement aggravé ces deux dernières semaines.",
                    "Toux depuis environ 2 mois, dyspnée aggravée depuis environ 2 semaines",
                    "Dater la toux et l'essoufflement oriente : un tableau de deux mois évoque une cause chronique (tuberculose, cancer), une aggravation récente une complication."),
                std("apparition", "utile", "Tout a commencé par une toux sèche, sans raison particulière. Puis l'essoufflement est arrivé insidieusement, sans événement précis.",
                    "Début par une toux sèche, essoufflement insidieux"),
                cust("toux", "histoire_maladie", "caracterisation", "cle", "Toux et expectoration",
                     "Comment est sa toux ? Sèche ou grasse ? Est-ce qu'il crache ? De quelle couleur ?",
                     ["toux", "tousse", "crachat", "expector", "glaire", "secretion", "catarrhe"],
                     "Au début la toux était sèche. Maintenant elle est grasse, il crache des glaires blanchâtres.",
                     "Toux d'abord sèche, maintenant grasse avec expectoration blanchâtre",
                     "Le caractère de la toux et des crachats distingue une infection, une tuberculose ou une tumeur."),
                cust("hemoptysie", "histoire_maladie", "associes", "cle", "Crachats de sang (hémoptysie)",
                     "A-t-il craché du sang ?", ["sang", "hemopt", "hemoptoi", "rouge", "sanglant", "crachat de sang"],
                     "Oui, il a craché un peu de sang à plusieurs reprises.", "Crachats hémoptoïques",
                     "L'hémoptysie avec toux chronique, fièvre et amaigrissement fait évoquer en premier une tuberculose ou un cancer broncho-pulmonaire."),
                cust("fievre", "histoire_maladie", "associes", "cle", "Fièvre (présence, horaire)",
                     "Avait-il de la fièvre ? À quel moment de la journée ?", ["fievre", "temperature", "chaud", "frissons", "vesper", "soir", "sueurs"],
                     "Oui, il fait de la fièvre, surtout le soir.", "Fièvre d'allure vespérale",
                     "Une fièvre vespérale prolongée est évocatrice de tuberculose."),
                cust("amaigrissement", "histoire_maladie", "associes", "cle", "Amaigrissement",
                     "A-t-il maigri ? De combien ?", ["maigr", "amaigr", "poids", "perdu du poids", "fondu", "anorexie", "appetit"],
                     "Oui, il a beaucoup maigri, environ un cinquième de son poids.", "Amaigrissement d'environ 20 % du poids",
                     "Un amaigrissement important oriente vers une maladie chronique grave (tuberculose, cancer)."),
                cust("automedication", "histoire_maladie", "prise_en_charge", "cle", "Automédication et traitements reçus",
                     "A-t-il pris des médicaments pour la toux ou l'essoufflement ?",
                     ["medicament", "traitement", "sirop", "terpine", "codeine", "automedic", "pris quelque chose", "soigne", "pharmacie", "pilule"],
                     "Pour la toux, il prenait un sirop à la terpine codéinée, sans effet. Pour l'essoufflement, il n'a rien pris à la maison.",
                     "Terpine codéine sans succès ; rien pour la dyspnée",
                     "Les traitements reçus avant la consultation et leur échec guident la prise en charge."),
                std("contage", "cle", "Oui, quelqu'un de très proche, dans la famille, a eu la tuberculose.", "Contage tuberculeux au 1er degré",
                    "Un contact proche avec un tuberculeux est un facteur de risque majeur : il impose de chercher une tuberculose et d'isoler le patient."),
                std("mode_vie", "cle", "Il fume depuis plus de quarante ans, environ dix cigarettes par jour. Il boit aussi de l'alcool, de tout type.",
                    "Tabagisme > 40 ans, 10 cigarettes/j (20 paquets-années) ; alcool",
                    "Le tabagisme (paquets-années) oriente vers un cancer broncho-pulmonaire ou une BPCO."),
                std("atcd_medicaux", "cle", "Non, on ne lui connaît ni diabète ni hypertension.", "Pas de diabète ni d'HTA connus", None, ["hypertend", "hypertension", "=hta", "tension", "diabet", "sucre", "maladie connue"]),
                cust("ains_plantes", "antecedents", "medicaments", "utile", "AINS et plantes médicinales",
                     "Prend-il des anti-inflammatoires ou des plantes médicinales ?",
                     ["=ains", "anti inflammatoire", "plante", "tisane", "decoction", "tradi", "ibuprofene", "diclofenac"],
                     "Non, pas d'anti-inflammatoires ni de plantes médicinales.", "Pas d'AINS ni de plantes médicinales",
                     "Les AINS et certaines plantes sont néphrotoxiques : à chercher devant une atteinte rénale."),
                std("allergies", "cle", "Non, aucune allergie aux médicaments qu'on connaisse.", "Pas d'allergie médicamenteuse connue",
                    "Avant d'ordonner un antibiotique, il faut exclure une allergie."),
            ],
            "aide": "Demandez à la famille depuis quand il tousse, comment l'essoufflement a débuté, ce qu'il crache et s'il a eu un contact avec un tuberculeux."
        },
        "etape2_examen_physique": {
            "titre": "Examen clinique et bilan",
            "constantes": {"tension": "151/81 mmhg", "frequenceCardiaque": "99 bpm", "frequenceRespiratoire": "44 cpm",
                           "saturation": "66% en air ambiant"},
            "aide": "Regardez d'abord le patient et ses constantes : la saturation est très basse. Ausculter les poumons est indispensable.",
            "malusSiOubli": 10,
            "manoeuvres": [
                man("aspect_general", "utile", "Patient lucide et cohérent, polypnéique, en détresse respiratoire, assis.",
                    "L'inspection générale mesure la gravité d'emblée : détresse respiratoire, conscience conservée."),
                man("conjonctives", "utile", "Conjonctives palpébrales moyennement colorées, conjonctives bulbaires anictériques.",
                    "Une pâleur modérée oriente vers une anémie chronique ou une insuffisance rénale."),
                man("jugulaires", "utile", None, "L'absence de turgescence jugulaire oriente contre une insuffisance cardiaque droite."),
                man("thorax_inspection", "cle", "Thorax symétrique, avec tirage intercostal.",
                    "Le tirage intercostal confirme la détresse respiratoire et son intensité."),
                man("ausc_pulmonaire", "cle", "Râles crépitants dans les deux champs pulmonaires.",
                    "Des crépitants bilatéraux orientent vers une atteinte alvéolaire diffuse : infection, œdème pulmonaire (surcharge), atteinte interstitielle."),
                man("ausc_cardiaque", "systematique", "B1 et B2 bien audibles et réguliers, sans bruit surajouté."),
                man("abd_palpation", "systematique", "Abdomen non ballonné, souple et dépressible, sans organomégalie."),
                man("oedemes", "systematique", "Pas d'œdème des membres inférieurs."),
            ]
        },
        "etape3_paraclinique": {
            "titre": "Bilan Paraclinique",
            "question": "Quels examens complémentaires demandez-vous en urgence ?",
            "examensValides": {
                "nfs": exam("NFS", ["nfs", "fns", "hemogramme", "numeration", "formule sanguine", "gb", "leucocyte"],
                            "Hémogramme : hémoglobine à 12 g/dL, hyperleucocytose à 14850/mm³ à prédominance neutrophile (89 %).",
                            "Une hyperleucocytose à polynucléaires neutrophiles oriente vers une infection bactérienne.",
                            [val("Hémoglobine", "g/dL", "12", "13–17"), val("Leucocytes", "/mm³", "14850", "4000–10000"),
                             val("Polynucléaires neutrophiles", "%", "89", "40–75")]),
                "iono": exam("Ionogramme sanguin", ["iono", "ionogramme", "potassium", "kaliemie", "natremie", "electrolyte", "calcium"],
                             "Ionogramme : potassium à 6,71 mmol/L, sodium à 140 mmol/L, calcium à 4 mEq/L.",
                             "La kaliémie est capitale ici : une hyperkaliémie menace le cœur et se traite en urgence.",
                             [val("Potassium", "mmol/L", "6,71", "3,5–5,0"), val("Sodium", "mmol/L", "140", "135–145"),
                              val("Calcium", "mEq/L", "4", "4,5–5,5")]),
                "creat": exam("Urée et créatinine", ["uree", "creatinine", "creat", "fonction renale", "bilan renal"],
                              "Créatinine à 8,27 mg/dL et urée à 132 mg/dL.",
                              "Une créatinine très élevée traduit une atteinte rénale sévère, qui explique l'hyperkaliémie et change les doses de médicaments.",
                              [val("Créatinine", "mg/dL", "8,27", "0,7–1,3"), val("Urée", "mg/dL", "132", "15–45")]),
                "crp": exam("CRP et procalcitonine", ["crp", "procalcitonine", "pct", "inflammation", "proteine c reactive"],
                            "CRP à 10 mg/L, procalcitonine à 0,46 ng/mL (notée mg/dL dans la source).",
                            "Ces marqueurs appuient l'hypothèse d'une infection bactérienne.",
                            [val("CRP", "mg/L", "10", "< 5"), val("Procalcitonine", "ng/mL", "0,46", "< 0,5")]),
                "bandelette": exam("ECBU et bandelette urinaire", ["bandelette", "ecbu", "=bu", "urines", "urinaire", "examen d urine"],
                                   "Bandelette urinaire : leucocytes +, nitrites +, protéines 4+.",
                                   "Leucocytes et nitrites orientent vers une infection urinaire (pyélonéphrite), une autre porte d'entrée possible du sepsis."),
                "ddimeres": exam("D-dimères", ["d dimere", "ddimere", "dimere", "embolie", "phlebite"],
                                 "D-dimères à 1892,18 ng/mL.",
                                 "Des D-dimères élevés sont peu spécifiques (infection, cancer, âge) : ils n'excluent pas une embolie pulmonaire mais ne la prouvent pas.",
                                 [val("D-dimères", "ng/mL", "1892,18", "< 500")]),
                "rx_thorax": exam("Radiographie du thorax", ["radio thorax", "rx thorax", "radiographie du thorax", "radiographie thorax", "telethorax", "radio pulmonaire", "radio des poumons", "radio"],
                                  "Radiographie du thorax de face : opacités alvéolo-interstitielles bilatérales.",
                                  "L'atteinte bilatérale explique l'hypoxémie et oriente vers une infection diffuse, une surcharge ou une atteinte tumorale."),
                "ecg": exam("ECG", ["ecg", "electrocardiogramme", "trace cardiaque", "tracé cardiaque"],
                            "ECG : onde T ample, pointue et symétrique.",
                            "Des ondes T amples et pointues sont le signe ECG précoce de l'hyperkaliémie : il faut agir vite."),
            },
            "examensAcceptables": [
                {"nom": "Gaz du sang (gazométrie artérielle)", "motsCles": ["gaz du sang", "gazometrie", "gds", "lactate"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "GeneXpert TB et ECBC", "motsCles": ["genexpert", "gene xpert", "ecbc", "crachat", "bk", "bacille", "tuberculose"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Scanner thoracique", "motsCles": ["scanner thoracique", "tdm thoracique", "scanner du thorax", "scanner thorax"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Échographie rénale et vésico-prostatique", "motsCles": ["echographie renale", "echo renale", "reno vesico", "echo reno", "echographie reno", "prostat"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Glycémie", "motsCles": ["glycemie", "dextro", "hgt"], "catalogue": ["glyc"], "malus": 0},
                {"nom": "Hémocultures", "motsCles": ["hemoculture", "hemoc"], "malus": 0},
            ],
            "malusExamenInutile": 8,
            "aide": "Face à une détresse respiratoire avec hypoxémie, pensez au poumon, au cœur et au rein : bilan infectieux, ionogramme avec fonction rénale, radio du thorax et ECG."
        },
        "etape4_diagnostic": {
            "titre": "Poser le Diagnostic",
            "question": "Quels sont vos diagnostics ? Un diagnostic par ligne.",
            "diagnosticsAttendus": [
                {"nom": "Détresse respiratoire aiguë", "points": 10,
                 "motsCles": ["detresse respiratoire", "insuffisance respiratoire", "hypoxemie", "hypoxie", "drpa", "sdra"]},
                {"nom": "Sepsis à porte d'entrée pulmonaire (pneumonie bactérienne spécifique ou non) et/ou urinaire (pyélonéphrite)", "points": 10,
                 "motsCles": ["sepsis", "septicemie", "pneumonie", "bronchopneumonie", "pyelonephrite", "infection pulmonaire", "infection urinaire", "pneumopathie", "tuberculose"]},
                {"nom": "Atteinte rénale aiguë compliquée d'hyperkaliémie", "points": 10,
                 "motsCles": ["insuffisance renale", "atteinte renale", "ira", "hyperkaliemie", "insuffisance renale aigue", "ira"]},
            ],
            "aide": "Trois problèmes : la respiration, une infection probable (poumon ou urines), et le rein avec son retentissement sur le potassium.",
            "diagnosticsEvoques": [
                {"nom": "Cancer broncho-pulmonaire", "motsCles": ["cancer", "tumeur", "neoplasie", "carcinome", "broncho pulmonaire"],
                 "commentaire": "À évoquer et à exclure (tabagisme, hémoptysie, amaigrissement) : le scanner thoracique et la biopsie le trancheront, mais il n'explique pas à lui seul la détresse aiguë.", "aValider": True},
                {"nom": "Tuberculose pulmonaire", "motsCles": ["tuberculose", "bk", "koch"],
                 "commentaire": "Très plausible (contage, fièvre vespérale, hémoptysie, amaigrissement) : GeneXpert et isolement respiratoire.", "aValider": True},
                {"nom": "Embolie pulmonaire", "motsCles": ["embolie", "ep", "thrombo embolique"],
                 "commentaire": "Les D-dimères sont élevés mais peu spécifiques ici ; l'imagerie est à choisir en tenant compte du rein.", "aValider": True},
                {"nom": "Œdème pulmonaire (surcharge)", "motsCles": ["oap", "oedeme pulmonaire", "surcharge", "insuffisance cardiaque"],
                 "commentaire": "Orthopnée, atteinte rénale et opacités bilatérales le rendent possible : échographie cardiaque et bilan de volémie.", "aValider": True},
            ]
        },
        "etape5_traitement": {
            "titre": "Prise en Charge Thérapeutique",
            "objectifsAttendus": ["securite", "cause", "complications", "symptomes"],
            "traitementsObligatoires": ["oxygene", "antibiotique", "hyperkaliemie"],
            "groupesTraitement": [
                {"libelle": "Oxygénothérapie", "motsCles": ["oxygene", "o2", "masque", "mhc", "haute concentration", "oxygenotherapie"]},
                {"libelle": "Antibiothérapie", "motsCles": ["ceftriaxone", "azithromycine", "antibiotique", "antibio", "cefotaxime", "amoxicilline", "rocephine"]},
                {"libelle": "Correction de l'hyperkaliémie", "motsCles": ["gluconate", "calcium", "insuline", "kayexalate", "resine", "salbutamol", "hyperkaliemie", "dialyse"]},
            ],
            "effetsMedicaments": {
                "oxygene": {"effets": [{"constante": "saturation", "delta": 20, "max": 90}, {"constante": "frequenceRespiratoire", "delta": -10, "min": 30}],
                            "reaction": "{Pat} respire un peu mieux sous masque à haute concentration : la saturation remonte mais reste basse. Il faut réévaluer et prévoir un renfort ventilatoire."},
                "salbutamol": {"objectifs": ["complications"], "effets": [{"constante": "frequenceCardiaque", "delta": 8, "max": 120}],
                               "reaction": "Le salbutamol pousse le potassium dans les cellules ; le pouls s'accélère un peu."},
                "insuline": {"objectifs": ["complications"], "effets": [],
                             "reaction": "L'insuline avec du glucose fait baisser le potassium. Surveillez la glycémie pendant plusieurs heures."},
            },
            "erreursFatales": {
                "motsCles": ["chlorure de potassium", "kcl", "spironolactone", "=ains", "ibuprofene", "diclofenac", "aldactone"],
                "punition": 20,
                "message": "Erreur grave : apporter du potassium, un diurétique épargneur de potassium ou un anti-inflammatoire chez un patient en insuffisance rénale avec hyperkaliémie peut déclencher un arrêt cardiaque."
            }
        },
        "etape6_debriefing": {
            "titre": "Débriefing Pédagogique",
            "pointsCles": [
                "Hyperkaliémie : Ondes T amples et pointues avec un potassium à 6,71 mmol/L : protéger le cœur (calcium), faire entrer le potassium dans les cellules (insuline + glucose, salbutamol), l'éliminer (résine, diurèse, dialyse).",
                "Détresse respiratoire : Une saturation à 66 % impose l'oxygène à haut débit, la réévaluation rapide et l'avis de réanimation.",
                "Tuberculose : Contage, fièvre vespérale, hémoptysie et amaigrissement : rechercher le BK et isoler le patient en attendant.",
                "Cause multiple : Pneumonie, infection urinaire, atteinte rénale et embolie sont possibles ensemble : raisonner par problèmes.",
                "Prudence médicamenteuse : En insuffisance rénale, adapter les doses et éviter AINS et apport de potassium."
            ]
        }
    }
}

# ---------------------------------------------------------------- CC-002
cc2 = {
    "id": "cas-cc002-hemiplegie-dysarthrie",
    "code": "CC-002",
    "titre": "Impotence de l'hémicorps droit et dysarthrie",
    "specialite": "Neurologie",
    "scoreInitial": 100,
    "metadonnees": {"difficulte": "Intermédiaire", "dureeEstimee": "12 minutes", "statut": "À corriger"},
    "regles": {"penaliteAide": 2, "tentativesDiagnosticAvantReponse": 3},
    "introduction": {
        "titre": "Aperçu",
        "description": "Les informations initiales du dossier sont disponibles : lieu de prise en charge, contexte de la consultation et motif de consultation.",
        "lieu": "Service des Urgences d'un hôpital universitaire",
        "contexte": "Patiente de 83 ans, amenée par sa famille pour une impotence fonctionnelle de l'hémicorps droit et une dysarthrie.",
        "motifConsultation": "Impotence fonctionnelle de l'hémicorps droit et dysarthrie",
        "libelles": {"lieu": "Lieu de prise en charge", "contexte": "Contexte de la consultation",
                     "motifConsultation": "Motif de consultation", "constantes": "Constantes"},
        "patient": {"identite": "Femme, 83 ans", "sexe": "F", "provenance": "Amenée aux urgences par sa famille",
                    "antecedents": "À rechercher à l'anamnèse"}
    },
    "etapes": {
        "etape1_anamnese": {
            "titre": "Anamnèse et Histoire",
            "presentationInitiale": "Patiente de 83 ans, amenée par sa famille pour impotence fonctionnelle de l'hémicorps droit et dysarthrie.",
            "accueil": "Docteur, elle ne bouge plus tout le côté droit et elle parle bizarrement. Aidez-la !",
            "resumeHistoire": "L'histoire remonte à une semaine par une impotence fonctionnelle de l'hémicorps droit et une dysarthrie. Elle a été traitée à domicile comme un AVC, avec Cervoline buvable, rosuvastatine 10 mg, aspirine 100 mg et paracétamol 1000 mg. La persistance des signes motive la consultation à l'hôpital. Pas de fièvre, de céphalées, de vomissements ni de troubles mictionnels.",
            "recitSpontane": ["duree", "deficit", "automedication"],
            "elements": [
                std("motif", "cle", "Elle ne peut plus bouger le côté droit, le bras et la jambe, et sa parole est pâteuse. On l'amène parce que ça ne passe pas.",
                    "Impotence de l'hémicorps droit et parole pâteuse"),
                cust("deficit", "symptome_dominant", None, "cle", "Déficit moteur et trouble de la parole",
                     "Que se passe-t-il exactement ? Quel côté ne bouge plus ? Comment parle-t-elle ?",
                     ["bouge", "bras", "jambe", "cote droit", "paralys", "faible", "force", "dysarthr", "parle", "parole", "langage", "comprend", "bouche", "visage", "face", "deficit"],
                     "Tout le côté droit est mou : elle ne lève plus le bras ni la jambe. Elle parle de façon pâteuse, on la comprend mal.",
                     "Hémicorps droit déficitaire, dysarthrie",
                     "Un déficit moteur d'un côté associé à un trouble de la parole d'apparition récente évoque d'abord un AVC."),
                std("duree", "cle", "Ça fait une semaine.", "Évolution depuis une semaine",
                    "La date de début décide des traitements possibles : au-delà de quelques heures, la thrombolyse n'est plus indiquée."),
                std("apparition", "cle", "On l'a trouvée comme ça. On ne sait pas exactement à quelle heure ça a commencé, ni si c'était d'un coup.",
                    "Début exact non connu",
                    "L'heure de début et le mode d'installation (brutal ou progressif) orientent vers un AVC et conditionnent le traitement."),
                std("atcd_medicaux", "cle", "Oui, elle est hypertendue depuis plus de trente ans, mais elle est suivie de façon irrégulière. Elle n'est pas connue diabétique.",
                    "HTA connue depuis 30 ans, suivi irrégulier ; pas de diabète",
                    "L'HTA mal contrôlée est le premier facteur de risque d'AVC.", ["hypertend", "hypertension", "=hta", "tension", "diabet", "sucre", "maladie connue"]),
                std("medicaments_habituels", "cle", "Elle prend du Vasocar-T, 10/40 mg, mais pas régulièrement.", "Vasocar-T 10/40 mg, prise irrégulière",
                    "Une prise irrégulière du traitement antihypertenseur explique un mauvais contrôle tensionnel."),
                cust("automedication", "histoire_maladie", "prise_en_charge", "cle", "Traitements reçus avant la consultation",
                     "A-t-elle déjà reçu un traitement ? Lesquels ?",
                     ["medicament", "traitement", "cervoline", "aspirine", "statine", "rosuvastatine", "paracetamol", "doliprane", "domicile", "soigne", "pris"],
                     "À la maison on l'a soignée comme un AVC : Cervoline buvable, rosuvastatine 10 mg, aspirine 100 mg et paracétamol 1000 mg.",
                     "Traitée à domicile comme un AVC : Cervoline, rosuvastatine, aspirine 100 mg, paracétamol",
                     "Une aspirine prise sans imagerie est risquée si l'AVC est hémorragique : il faut connaître ce qui a été donné."),
                std("mode_vie", "utile", "Elle ne boit pas d'alcool et n'a jamais fumé.", "Pas d'alcool, pas de tabac"),
                std("allergies", "cle", "Non, on ne lui connaît aucune allergie.", "Pas d'allergie médicamenteuse connue"),
                cust("fievre", "histoire_maladie", "associes", "utile", "Fièvre", "A-t-elle de la fièvre ?", ["fievre", "temperature", "chaud", "frissons"],
                     "Non, pas de fièvre.", "Pas de fièvre"),
                cust("cephalees", "histoire_maladie", "associes", "utile", "Maux de tête", "Se plaint-elle de maux de tête ?",
                     ["cephal", "tete", "migraine", "mal a la tete"], "Non, elle n'a pas de maux de tête.", "Pas de céphalées",
                     "Des céphalées brutales feraient craindre une hémorragie."),
                cust("vomissements", "histoire_maladie", "associes", "utile", "Vomissements", "A-t-elle vomi ?", ["vomi", "nausee", "vomissement"],
                     "Non, pas de vomissements.", "Pas de vomissements"),
                cust("mictionnels", "histoire_maladie", "associes", "utile", "Troubles urinaires", "Des difficultés ou des douleurs pour uriner ?",
                     ["urine", "uriner", "miction", "pipi", "vessie", "brule"], "Non, pas de problème pour uriner.", "Pas de troubles mictionnels"),
            ],
            "aide": "Demandez depuis quand, quel côté est touché, les antécédents (tension) et ce qui a déjà été donné à la maison."
        },
        "etape2_examen_physique": {
            "titre": "Examen clinique et bilan",
            "constantes": {"tension": "195/87 mmhg", "frequenceCardiaque": "110 bpm", "frequenceRespiratoire": "20 cpm",
                           "saturation": "99% en air ambiant", "temperature": "36,4 °C", "glycemieCapillaire": "100 mg/dl"},
            "aide": "Tension très élevée et tachycardie. Pensez à l'état d'hydratation et à un examen neurologique complet : Glasgow, nuque, force, nerfs crâniens, langage.",
            "malusSiOubli": 10,
            "manoeuvres": [
                man("aspect_general", "utile", "Patiente lucide et cohérente, dysarthrique, afébrile.",
                    "L'inspection générale apprécie la conscience et la gravité d'emblée."),
                man("hydratation", "cle", "Langue et muqueuse buccale peu humides, plis cutanés pâteux : déshydratation.",
                    "La déshydratation est un facteur aggravant (ACSOS) à corriger dans un AVC."),
                man("conjonctives", "systematique", "Conjonctives palpébrales moyennement colorées, bulbaires anictériques."),
                man("pouls", "utile", "Pouls rapide à 110 par minute.",
                    "Une tachycardie impose de chercher une fibrillation atriale, cause fréquente d'AVC embolique."),
                man("ausc_cardiaque", "utile", "Bruits cardiaques audibles et réguliers, tachycardie à 110 par minute.",
                    "L'auscultation cardiaque cherche un souffle ou une arythmie source d'embolie."),
                man("ausc_pulmonaire", "systematique", "Murmure vésiculaire pur, patiente eupnéique à 20 cycles par minute."),
                man("thorax_inspection", "systematique", "Thorax symétrique, de bonne ampliation."),
                man("abd_palpation", "systematique", "Abdomen souple, indolore, sans organomégalie."),
                man("oedemes", "systematique", "Membres inférieurs eutrophiques, sans œdème."),
                man("glasgow", "cle", "Score de Glasgow à 15/15 : yeux ouverts spontanément, réponse verbale adaptée, ordres simples exécutés.",
                    "Le Glasgow chiffre la conscience et sert de référence pour la surveillance."),
                man("pupilles", "utile", "Pupilles isocores et réactives à la lumière.",
                    "L'asymétrie pupillaire signerait une atteinte du tronc ou un engagement."),
                man("raideur_nuque", "cle", "Nuque souple, pas de raideur méningée.",
                    "L'absence de raideur de nuque écarte un syndrome méningé (méningite, hémorragie méningée)."),
                man("kernig", "utile", None, "Absent : pas de signe méningé."),
                man("motricite", "cle", "Hémiplégie flasque droite : mouvement impossible au bras et à la jambe droits, côté gauche normal.",
                    "Le déficit moteur unilatéral localise la lésion dans l'hémisphère gauche."),
                man("nerfs_craniens", "cle", "Paralysie faciale inférieure droite, du même côté que l'hémiplégie (de type central).",
                    "Une paralysie faciale inférieure homolatérale à l'hémiplégie est de type central : elle confirme une lésion cérébrale."),
                man("langage", "cle", "Dysarthrie : la parole est pâteuse et peu articulée.",
                    "La dysarthrie accompagne l'atteinte du territoire cérébral concerné."),
                man("tonus", "utile", "Hypotonie du côté droit (hémiplégie flasque).",
                    "Le tonus est flasque au début d'une atteinte cérébrale aiguë, puis devient spastique."),
            ]
        },
        "etape3_paraclinique": {
            "titre": "Bilan Paraclinique",
            "question": "Quels examens complémentaires demandez-vous en urgence ?",
            "examensValides": {
                "imagerie_cerebrale": exam("Imagerie cérébrale (scanner)", ["scanner", "tdm", "irm", "imagerie cerebrale", "tomodensitometrie", "scanner cerebral"],
                                           "Scanner cérébral réalisé : le résultat n'est pas renseigné dans le compte rendu source. À ce stade l'hémorragie n'est pas exclue.",
                                           "L'imagerie cérébrale est l'examen clé : elle distingue AVC ischémique et hémorragique avant tout antiagrégant ou anticoagulant."),
                "ecg": exam("ECG", ["ecg", "electrocardiogramme", "trace cardiaque", "tracé cardiaque"],
                            NON_RENSEIGNE,
                            "Devant une tachycardie et un AVC, l'ECG cherche une fibrillation atriale."),
            },
            "examensAcceptables": [
                {"nom": "Glycémie capillaire", "motsCles": ["glycemie", "dextro", "hgt"], "resultat": "Glycémie capillaire déjà réalisée : 100 mg/dL.", "malus": 0},
                {"nom": "NFS et ionogramme", "motsCles": ["nfs", "fns", "hemogramme", "iono", "ionogramme", "creatinine", "uree", "fonction renale"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Bilan lipidique", "motsCles": ["lipidogramme", "lipide", "cholesterol", "bilan lipidique"], "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Écho-Doppler des troncs supra-aortiques", "motsCles": ["doppler", "tsa", "troncs supra", "echo doppler", "carotide"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Holter ECG", "motsCles": ["holter"], "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Échographie cardiaque", "motsCles": ["echographie cardiaque", "echo coeur", "echocardio", "echo cardiaque"],
                 "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Bandelette urinaire", "motsCles": ["bandelette", "ecbu", "=bu", "urines"], "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
                {"nom": "Fond d'œil", "motsCles": ["fond d oeil", "fond oeil", "fo"], "resultat": NON_RENSEIGNE, "malus": 0, "aValider": True},
            ],
            "malusExamenInutile": 8,
            "aide": "Avant de choisir un traitement antithrombotique, quelle image faut-il avoir vue ? Pensez aussi au cœur (rythme) à cause de la tachycardie."
        },
        "etape4_diagnostic": {
            "titre": "Poser le Diagnostic",
            "question": "Quels sont vos diagnostics ? Un diagnostic par ligne.",
            "diagnosticsAttendus": [
                {"nom": "AVC ischémique probable (thrombose athéroscléreuse), hémorragie non exclue", "points": 10,
                 "motsCles": ["avc", "accident vasculaire", "ischemique", "ischemie", "infarctus cerebral", "hemiplegie vasculaire", "thrombose"]},
                {"nom": "Hypertension artérielle, a priori essentielle", "points": 5,
                 "motsCles": ["hta", "hypertension", "hypertendue"]},
                {"nom": "Déshydratation mixte modérée (facteur aggravant)", "points": 5,
                 "motsCles": ["deshydratation", "deshydrate", "acsos", "hypovolemie"]},
            ],
            "aide": "Un déficit focal brutal chez une hypertendue : quel est le diagnostic principal, et quel terrain et quel facteur aggravant faut-il aussi nommer ?",
            "diagnosticsEvoques": [
                {"nom": "AVC hémorragique", "motsCles": ["hemorragique", "hematome", "hemorragie cerebrale"],
                 "commentaire": "Non exclu tant que le scanner n'est pas interprété : c'est pourquoi on retarde l'antiagrégant.", "aValider": True},
                {"nom": "Hypoglycémie", "motsCles": ["hypoglycemie"], "commentaire": "Écartée : la glycémie capillaire est à 100 mg/dL.", "aValider": True},
                {"nom": "Méningite ou encéphalite", "motsCles": ["meningite", "encephalite", "meningo"],
                 "commentaire": "Peu probable : pas de fièvre, nuque souple, pas de signe méningé.", "aValider": True},
                {"nom": "Tumeur cérébrale", "motsCles": ["tumeur", "cancer", "metastase"],
                 "commentaire": "Possible en principe, mais l'âge, l'HTA ancienne et le tableau focal vasculaire orientent d'abord vers un AVC.", "aValider": True},
            ]
        },
        "etape5_traitement": {
            "titre": "Prise en Charge Thérapeutique",
            "objectifsAttendus": ["hemodynamique", "prevention"],
            "traitementsObligatoires": ["antiagregant", "statine", "hydratation"],
            "groupesTraitement": [
                {"libelle": "Antiagrégant plaquettaire (après exclusion d'une hémorragie)", "motsCles": ["aspirine", "kardegic", "clopidogrel", "antiagregant", "acide acetylsalicylique"]},
                {"libelle": "Statine (prévention secondaire)", "motsCles": ["rosuvastatine", "atorvastatine", "statine", "crestor", "tahor"]},
                {"libelle": "Correction de la déshydratation", "motsCles": ["serum", "physiologique", "nacl", "perfusion", "hydratation", "remplissage", "ringer", "rehydratation"]},
            ],
            "effetsMedicaments": {
                "nacl": {"objectifs": ["hemodynamique"], "effets": [{"constante": "frequenceCardiaque", "delta": -15, "min": 85}],
                         "reaction": "{Pat} est mieux hydratée : la tachycardie diminue. Surveillez la tension et la respiration chez une patiente de 83 ans."}
            },
            "erreursFatales": {
                "motsCles": ["nicardipine", "loxen", "labetalol", "trandate", "nifedipine", "captopril", "urapidil", "alteplase", "thrombolyse"],
                "punition": 15,
                "message": "Erreur grave : faire baisser la tension activement ou thrombolyser une semaine après le début, sans scanner, expose à l'extension de l'infarctus ou à une hémorragie. Ici la tension est respectée (expectative armée)."
            }
        },
        "etape6_debriefing": {
            "titre": "Débriefing Pédagogique",
            "pointsCles": [
                "Imagerie d'abord : Le scanner cérébral précède tout antiagrégant ou anticoagulant, car une hémorragie n'est pas exclue.",
                "Tension : Dans l'AVC ischémique, on respecte la tension (expectative armée) : une baisse brutale diminue la perfusion cérébrale.",
                "ACSOS : Corriger la déshydratation, la fièvre, l'hypoglycémie et l'hypoxie : ils aggravent la souffrance cérébrale.",
                "Prévention secondaire : Antiagrégant (après imagerie), statine, contrôle de l'HTA, recherche d'une fibrillation atriale.",
                "Sécurité : Test de déglutition avant toute prise orale devant une dysarthrie."
            ]
        }
    }
}


cc1["interface"] = {"messages": {
    "traitementPartiel": "Prise en charge incomplète. Vérifiez qu'elle couvre la détresse respiratoire, l'infection et l'hyperkaliémie.",
    "traitementComplet": "Prise en charge validée : oxygène, antibiothérapie et correction de l'hyperkaliémie."}}
cc2["interface"] = {"messages": {
    "traitementPartiel": "Prise en charge incomplète. Vérifiez qu'elle couvre la prévention secondaire et la correction de la déshydratation.",
    "traitementComplet": "Prise en charge validée : antiagrégant, statine et correction de la déshydratation."}}


def ecrire(cas, nom, service, resume, a_la_une=False):
    chemin = os.path.join(ROOT, "data", "cas-%s.json" % nom)
    sortie = {k: v for k, v in cas.items() if k != "code"}
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return {"id": cas["id"], "fichier": "data/cas-%s.json" % nom, "service": service, "titre": cas["titre"],
            "difficulte": cas["metadonnees"]["difficulte"], "duree": cas["metadonnees"]["dureeEstimee"],
            "code": cas["code"], "statut": cas["metadonnees"]["statut"], "resume": resume}


def main():
    entrees = [
        ecrire(cc1, "cc001-detresse-respiratoire", "medecine-interne",
               "Homme de 63 ans transféré pour une dyspnée d'installation progressive."),
        ecrire(cc2, "cc002-hemiplegie-dysarthrie", "urgences",
               "Femme de 83 ans amenée par sa famille pour une impotence de l'hémicorps droit et une dysarthrie."),
    ]
    chemin = os.path.join(ROOT, "data", "cas-index.json")
    with open(chemin, encoding="utf-8") as f:
        index = json.load(f)
    ids = {e["id"] for e in entrees}
    index["cas"] = [c for c in index["cas"] if c["id"] not in ids] + entrees
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("Cas écrits :", ", ".join(sorted(ids)))


if __name__ == "__main__":
    main()

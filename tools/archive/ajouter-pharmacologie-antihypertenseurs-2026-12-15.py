#!/usr/bin/env python3
"""Ajoute la branche « Pharmacologie » (classe Antihypertenseurs) : questions tirées des 7 fiches de révision.
Chaque carte : libre (+ trou et/ou reconnaissance QCM / vrai-faux). Relançable sans effet."""
import json, os
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "quiz.json")
DOM, TH = "Pharmacologie", "Antihypertenseurs"
def P(idee, *mots): return {"idee": idee, "mots_cles": list(mots)}
def card(fiche, q, modele, pts, trou=None, qcm=None, vf=None, verif=False, note=""):
    c = {"domaine": DOM, "sous_theme": TH, "difficulte": 2, "source": "Fiches pharmacologie", "lies": [], "a_verifier": verif,
         "explication": ("Fiche %s. " % fiche + note).strip(), "ajoute_le": "2026-12-15"}
    if qcm: c["reconnaissance"] = {"type": "qcm", "question": qcm[0], "options": qcm[1], "reponse": qcm[2]}
    if vf: c["reconnaissance"] = {"type": "vrai_faux", "affirmation": vf[0], "reponse": vf[1]}
    if trou: c["trou"] = {"texte": trou[0], "reponses": list(trou[1:])}
    c["libre"] = {"question": q, "reponse_modele": modele, "points_cles": pts}
    return c
F1, F2, F3, F4, F5, F6, F7 = ["%d/7" % i for i in range(1, 8)]
BB = ["β-bloquant", "bêtabloquant", "bêta-bloquant", "beta-bloquant", "bêta bloquant"]
CARDS = [
 # terminaisons (fiche 1)
 card(F1, "À quelle classe appartiennent les médicaments en -lol (aténolol, bisoprolol, nébivolol) ?", "Aux β-bloquants.",
      [P("β-bloquants", *BB)], ("Les médicaments dont le nom se termine en -lol sont des ____.", "β-bloquants", "bêtabloquants", "bêta-bloquants", "beta-bloquants"),
      ("Les médicaments en -lol (aténolol, bisoprolol…) sont :", ["Des β-bloquants", "Des IEC", "Des ARA II", "Des inhibiteurs calciques"], 0)),
 card(F1, "À quelle classe appartiennent les médicaments en -pril (énalapril, périndopril, ramipril) ?", "Aux IEC (inhibiteurs de l'enzyme de conversion).",
      [P("IEC : inhibiteurs de l'enzyme de conversion", "IEC", "enzyme de conversion")], ("Les médicaments en -pril sont des ____ (inhibiteurs de l'enzyme de conversion).", "IEC"),
      ("Les médicaments en -pril (ramipril, périndopril…) sont :", ["Des IEC", "Des β-bloquants", "Des ARA II", "Des diurétiques thiazidiques"], 0)),
 card(F1, "À quelle classe appartiennent les médicaments en -sartan (candésartan, irbésartan, telmisartan) ?", "Aux ARA II (antagonistes des récepteurs de l'angiotensine II).",
      [P("ARA II : antagonistes des récepteurs de l'angiotensine II", "ARA II", "ARAII", "sartan", "récepteurs de l'angiotensine")], ("Les médicaments en -sartan sont des ____ (antagonistes des récepteurs de l'angiotensine II).", "ARA II", "ARAII", "ARA 2"),
      ("Les médicaments en -sartan sont :", ["Des ARA II", "Des IEC", "Des α1-bloquants", "Des diurétiques de l'anse"], 0)),
 card(F1, "À quelle classe appartiennent les médicaments en -dipine (amlodipine, nicardipine) ?", "Aux inhibiteurs calciques (dihydropyridines).",
      [P("Inhibiteurs calciques (dihydropyridines)", "inhibiteurs calciques", "inhibiteur calcique", "ICa", "dihydropyridine")], ("Les médicaments en -dipine sont des inhibiteurs ____ (dihydropyridines).", "calciques", "calcique"),
      ("Les médicaments en -dipine (amlodipine, nicardipine…) sont :", ["Des inhibiteurs calciques", "Des β-bloquants", "Des IEC", "Des anti-aldostérone"], 0)),
 card(F2, "À quelle classe appartiennent l'hydrochlorothiazide et les médicaments en -thiazide ?", "Aux diurétiques thiazidiques (l'indapamide est un diurétique apparenté).",
      [P("Diurétiques thiazidiques", "thiazidique", "thiazide"), P("Indapamide : apparenté", "indapamide", "apparenté")], ("Les médicaments en -thiazide sont des diurétiques ____.", "thiazidiques", "thiazidique"),
      ("L'hydrochlorothiazide est :", ["Un diurétique thiazidique", "Un diurétique de l'anse", "Un anti-aldostérone", "Un β-bloquant"], 0)),
 card(F4, "À quelle classe appartiennent la spironolactone et l'éplérénone ?", "Aux anti-aldostérone (diurétiques épargneurs de potassium).",
      [P("Anti-aldostérone", "anti-aldostérone", "antialdostérone", "aldostérone"), P("Épargneurs de potassium", "épargneurs de potassium", "épargneur", "potassium")], ("La spironolactone est un diurétique ____ de potassium.", "épargneur", "epargneur"),
      ("La spironolactone est :", ["Un anti-aldostérone", "Un diurétique de l'anse", "Un thiazidique", "Un antihypertenseur central"], 0)),
 card(F6, "À quelle classe appartiennent les médicaments en -osine (prazosine, doxazosine) ?", "Aux α1-bloquants.",
      [P("α1-bloquants", "α1", "alpha 1", "alpha-1", "alpha bloquant", "α-bloquant")], ("Les médicaments en -osine sont des ____-bloquants.", "α1", "alpha1", "alpha 1", "alpha"),
      ("Les médicaments en -osine (prazosine, doxazosine) sont :", ["Des α1-bloquants", "Des β-bloquants", "Des IEC", "Des diurétiques thiazidiques"], 0)),
 card(F3, "À quelle classe appartiennent le furosémide et le bumétanide ?", "Aux diurétiques de l'anse.",
      [P("Diurétiques de l'anse", "anse", "anse de Henlé")], ("Le furosémide est un diurétique de l'____.", "anse"),
      ("Le furosémide est :", ["Un diurétique de l'anse", "Un diurétique thiazidique", "Un anti-aldostérone", "Un IEC"], 0)),
 card(F5, "Citez des antihypertenseurs centraux.", "Clonidine, rilménidine, moxonidine, méthyldopa.",
      [P("Clonidine", "clonidine"), P("Rilménidine", "rilménidine"), P("Moxonidine", "moxonidine"), P("Méthyldopa", "méthyldopa")],
      ("La clonidine, la rilménidine et la moxonidine sont des antihypertenseurs ____.", "centraux", "central")),
 # mécanismes
 card("Anti-HTA · β-bloquants", "Quel est le mécanisme d'action des β-bloquants ?", "Antagonistes compétitifs réversibles des récepteurs β1 du cœur : diminution de la fréquence cardiaque et de la pression artérielle.",
      [P("Antagonistes compétitifs réversibles des récepteurs β1 du cœur", "β1", "bêta 1", "récepteurs β", "antagonistes"), P("Diminution de la pression artérielle", "pression artérielle", "diminution")]),
 card("Anti-HTA · IEC", "Quel est le mécanisme d'action des IEC ?", "Ils inhibent l'enzyme de conversion : blocage de la formation d'angiotensine II, donc vasodilatation et baisse de la pression artérielle.",
      [P("Inhibition de l'enzyme de conversion", "enzyme de conversion", "inhibition"), P("Blocage de la formation d'angiotensine II", "angiotensine II", "angiotensine 2"), P("Vasodilatation", "vasodilatation")],
      ("Les IEC bloquent la formation d'____ II, ce qui entraîne une vasodilatation.", "angiotensine")),
 card("Anti-HTA · ARA II", "Quel est le mécanisme d'action des ARA II ?", "Ils bloquent les récepteurs AT1 de l'angiotensine II : vasodilatation et baisse de la pression artérielle.",
      [P("Blocage des récepteurs AT1 de l'angiotensine II", "AT1", "récepteurs", "angiotensine II"), P("Vasodilatation", "vasodilatation")]),
 card("Anti-HTA · Inhibiteurs calciques", "Quel est le mécanisme d'action des inhibiteurs calciques (dihydropyridines) ?", "Blocage des canaux calciques des cellules musculaires lisses vasculaires : vasodilatation et baisse de la pression artérielle.",
      [P("Blocage des canaux calciques des cellules musculaires lisses vasculaires", "canaux calciques", "cellules musculaires lisses", "muscle lisse vasculaire"), P("Vasodilatation", "vasodilatation")]),
 card(F2, "Quel est le mécanisme d'action des diurétiques thiazidiques ?", "Ils bloquent le cotransporteur Na⁺/Cl⁻ du tube contourné distal : natriurèse, baisse de la volémie puis des résistances vasculaires.",
      [P("Blocage du cotransporteur Na⁺/Cl⁻", "Na/Cl", "Na+/Cl-", "cotransporteur", "sodium chlore"), P("Au niveau du tube contourné distal", "tube contourné distal", "TCD", "distal"), P("Natriurèse puis baisse de la volémie", "natriurèse", "volémie")],
      ("Les thiazidiques bloquent le cotransporteur Na⁺/Cl⁻ du tube contourné ____.", "distal")),
 card(F3, "Quel est le mécanisme d'action des diurétiques de l'anse ?", "Ils bloquent le cotransporteur Na⁺/K⁺/2Cl⁻ de la branche ascendante large de l'anse de Henlé : diurèse puissante mais de courte durée.",
      [P("Blocage du cotransporteur Na⁺/K⁺/2Cl⁻", "Na/K/2Cl", "Na+/K+/2Cl-", "cotransporteur"), P("Branche ascendante large de l'anse de Henlé", "Henlé", "branche ascendante", "anse"), P("Diurèse puissante, de courte durée", "puissante", "courte durée")]),
 card(F4, "Quel est le mécanisme d'action de la spironolactone ?", "Elle antagonise les récepteurs de l'aldostérone dans le tube collecteur : diminution de la réabsorption de Na⁺ et de l'excrétion de K⁺.",
      [P("Antagoniste des récepteurs de l'aldostérone (tube collecteur)", "aldostérone", "récepteurs", "tube collecteur"), P("Baisse de la réabsorption de Na⁺ et de l'excrétion de K⁺", "excrétion de K", "potassium", "réabsorption")]),
 card(F5, "Quel est le mécanisme d'action des antihypertenseurs centraux ?", "Agonistes des récepteurs α2 / imidazoliniques centraux : baisse du tonus sympathique, vasodilatation et ralentissement du cœur.",
      [P("Agonistes des récepteurs α2 / imidazoliniques centraux", "α2", "alpha 2", "imidazoline", "agonistes", "centraux"), P("Baisse du tonus sympathique", "tonus sympathique", "sympathique")]),
 card(F6, "Quel est le mécanisme d'action des α1-bloquants ?", "Antagonistes post-synaptiques des récepteurs α1 des vaisseaux : vasodilatation artérielle et veineuse.",
      [P("Antagonistes post-synaptiques des récepteurs α1", "α1", "alpha 1", "post-synaptiques", "antagonistes"), P("Vasodilatation artérielle et veineuse", "vasodilatation")]),
 # effets indésirables
 card("Anti-HTA · IEC", "Quels sont les principaux effets indésirables des IEC ?", "Toux sèche, angio-œdème, hyperkaliémie ; contre-indiqués pendant la grossesse.",
      [P("Toux sèche", "toux"), P("Angio-œdème", "angio-œdème", "angioœdème", "œdème de Quincke", "angioedème"), P("Hyperkaliémie", "hyperkaliémie", "potassium"), P("Contre-indiqués pendant la grossesse", "grossesse")],
      ("L'effet indésirable le plus fréquent des IEC est la toux ____.", "sèche", "seche")),
 card("Anti-HTA · ARA II", "Quelles différences y a-t-il entre les effets indésirables des ARA II et ceux des IEC ?", "Les ARA II ne donnent pas (ou très rarement) de toux, mais comme les IEC ils exposent à l'hyperkaliémie et sont contre-indiqués pendant la grossesse.",
      [P("Pas de toux sèche (ou très rare)", "pas de toux", "sans toux", "toux"), P("Hyperkaliémie comme les IEC", "hyperkaliémie", "potassium"), P("Contre-indiqués pendant la grossesse", "grossesse")]),
 card("Anti-HTA · Inhibiteurs calciques", "Quel est l'effet indésirable typique des dihydropyridines ?", "Les œdèmes des membres inférieurs (chevilles), avec céphalées, bouffées de chaleur et tachycardie réflexe.",
      [P("Œdèmes des membres inférieurs (chevilles)", "œdèmes", "oedèmes", "chevilles", "membres inférieurs"), P("Céphalées, flush, tachycardie réflexe", "céphalées", "flush", "tachycardie")],
      ("L'effet indésirable typique des dihydropyridines est l'____ des chevilles.", "œdème", "oedème", "edème"),
      ("Quel effet indésirable est typique des dihydropyridines ?", ["Œdèmes des chevilles", "Toux sèche", "Gynécomastie", "Hypokaliémie"], 0)),
 card("Anti-HTA · β-bloquants", "Quels sont les principaux effets indésirables des β-bloquants ?", "Bradycardie, bronchospasme, bloc auriculo-ventriculaire, fatigue, troubles sexuels ; ils peuvent masquer les signes d'hypoglycémie.",
      [P("Bradycardie", "bradycardie"), P("Bronchospasme", "bronchospasme", "asthme"), P("Bloc auriculo-ventriculaire", "bloc", "BAV"), P("Fatigue, troubles sexuels", "fatigue", "impuissance", "troubles sexuels")], ("Les β-bloquants peuvent provoquer une ____ et un bronchospasme.", "bradycardie")),
 card(F2, "Quels sont les principaux effets indésirables des diurétiques thiazidiques ?", "Hypokaliémie, hyponatrémie, hyperuricémie (goutte), hyperglycémie, hypercalcémie.",
      [P("Hypokaliémie", "hypokaliémie"), P("Hyponatrémie", "hyponatrémie"), P("Hyperuricémie (crise de goutte)", "hyperuricémie", "goutte"), P("Hyperglycémie, hypercalcémie", "hyperglycémie", "hypercalcémie")],
      ("Les thiazidiques donnent une hypo____ et une hyperuricémie.", "kaliémie", "kaliemie")),
 card(F3, "Quels sont les principaux effets indésirables des diurétiques de l'anse ?", "Hypokaliémie, hypomagnésémie, déshydratation avec hypotension, ototoxicité (forte dose ou injection IV rapide).",
      [P("Hypokaliémie, hypomagnésémie", "hypokaliémie", "hypomagnésémie"), P("Déshydratation, hypotension", "déshydratation", "hypotension"), P("Ototoxicité", "ototoxicité", "surdité", "audition")]),
 card(F4, "Quels sont les principaux effets indésirables de la spironolactone ?", "Hyperkaliémie (surtout associée aux IEC / ARA II), gynécomastie et troubles des règles ; contre-indiquée en insuffisance rénale sévère.",
      [P("Hyperkaliémie", "hyperkaliémie", "potassium"), P("Gynécomastie, troubles des règles", "gynécomastie", "règles"), P("Contre-indication : insuffisance rénale sévère", "insuffisance rénale")],
      ("La spironolactone expose à l'hyper____, surtout associée à un IEC.", "kaliémie", "kaliemie"),
      ("Quel effet indésirable est typique de la spironolactone ?", ["Hyperkaliémie", "Hypokaliémie", "Toux sèche", "Œdèmes des chevilles"], 0)),
 card(F5, "Quels sont les effets indésirables des antihypertenseurs centraux ?", "Somnolence, sécheresse buccale, bradycardie, hypotension orthostatique ; rebond d'HTA à l'arrêt brutal (clonidine).",
      [P("Somnolence, sécheresse buccale", "somnolence", "sécheresse buccale"), P("Bradycardie, hypotension orthostatique", "bradycardie", "hypotension"), P("Rebond d'HTA à l'arrêt brutal (clonidine)", "rebond", "arrêt brutal", "clonidine")]),
 card(F6, "Quel est l'effet indésirable majeur des α1-bloquants et comment l'éviter ?", "L'hypotension orthostatique, surtout à la première prise : prendre la première dose au coucher.",
      [P("Hypotension orthostatique", "hypotension orthostatique", "orthostatique"), P("Surtout à la première prise : au coucher", "première prise", "coucher", "première dose")],
      ("Les α1-bloquants exposent à l'hypotension ____, surtout à la première prise.", "orthostatique")),
 # règles
 card(F7, "Quelles sont les classes d'antihypertenseurs de première intention ?", "IEC / ARA II, inhibiteurs calciques et diurétiques thiazidiques ; les β-bloquants seulement s'il existe une indication particulière.",
      [P("IEC / ARA II", "IEC", "ARA II"), P("Inhibiteurs calciques", "calciques", "ICa"), P("Diurétiques thiazidiques", "thiazidiques", "thiazide"), P("β-bloquants seulement si indication", "β-bloquants", "indication")], verif=True,
      note="Selon les recommandations en vigueur : à confirmer avec ton cours."),
 card(F7, "Peut-on associer un IEC et un ARA II ?", "Non : le double blocage du système rénine-angiotensine-aldostérone n'est pas recommandé (hyperkaliémie, insuffisance rénale).",
      [P("Non, association déconseillée", "non", "déconseillée", "pas recommandé"), P("Double blocage du SRAA : hyperkaliémie, insuffisance rénale", "double blocage", "SRAA", "hyperkaliémie", "insuffisance rénale")],
      vf=("On recommande d'associer un IEC et un ARA II pour mieux contrôler la pression artérielle.", False)),
 card(F7, "Quels antihypertenseurs sont contre-indiqués pendant la grossesse, et lesquels sont possibles ?", "Contre-indiqués : IEC et ARA II. Possibles : méthyldopa, labétalol, nicardipine.",
      [P("Contre-indiqués : IEC et ARA II", "IEC", "ARA II"), P("Possibles : méthyldopa", "méthyldopa"), P("Possibles : labétalol", "labétalol"), P("Possibles : nicardipine", "nicardipine")],
      ("Pendant la grossesse, les IEC et les ____ II sont contre-indiqués.", "ARA", "ARA II"), verif=True, note="Liste à confirmer avec ton cours de gynéco-obstétrique."),
 card(F7, "Pourquoi surveille-t-on la kaliémie sous IEC, ARA II ou spironolactone ?", "Ces médicaments diminuent l'élimination du potassium : risque d'hyperkaliémie, surtout s'ils sont associés ou en cas d'insuffisance rénale.",
      [P("Risque d'hyperkaliémie", "hyperkaliémie", "potassium"), P("Risque majoré par l'association ou l'insuffisance rénale", "association", "insuffisance rénale")]),
 card(F3, "Quand utilise-t-on un diurétique de l'anse dans l'HTA ?", "En cas d'insuffisance rénale sévère ou d'œdèmes (la classe thiazidique est alors peu efficace).",
      [P("Insuffisance rénale sévère", "insuffisance rénale"), P("Ou œdèmes", "œdèmes", "oedèmes")], verif=True, note="À confirmer avec ton cours."),
 card(F4, "Dans quelles situations utilise-t-on la spironolactone ?", "Dans l'HTA résistante et dans l'insuffisance cardiaque.",
      [P("HTA résistante", "résistante"), P("Insuffisance cardiaque", "insuffisance cardiaque")]),
 card(F6, "Les α1-bloquants sont-ils des antihypertenseurs de première intention ?", "Non : ils ne sont jamais utilisés en première intention ; ils sont utiles si un adénome de la prostate est associé.",
      [P("Non, jamais en première intention", "non", "jamais", "première intention"), P("Utiles si adénome prostatique associé", "adénome", "prostate", "prostatique")],
      vf=("Les α1-bloquants sont des antihypertenseurs de première intention.", False)),
]
ASSOC = [
 {"domaine": DOM, "sous_theme": TH, "difficulte": 2, "source": "Fiches pharmacologie", "lies": [], "a_verifier": False,
  "explication": "Fiche 1/7 : la terminaison donne la classe.", "ajoute_le": "2026-12-15",
  "association": {"consigne": "Relie chaque terminaison à sa classe d'antihypertenseurs.", "paires": [["-lol", "β-bloquants"], ["-pril", "IEC"], ["-sartan", "ARA II"], ["-dipine", "Inhibiteurs calciques"], ["-thiazide", "Thiazidiques"], ["-actone", "Anti-aldostérone"], ["-osine", "α1-bloquants"]]},
  "libre": {"question": "Donnez la classe correspondant à chaque terminaison : -lol, -pril, -sartan, -dipine, -thiazide, -actone, -osine.", "reponse_modele": "-lol : β-bloquants. -pril : IEC. -sartan : ARA II. -dipine : inhibiteurs calciques. -thiazide : thiazidiques. -actone : anti-aldostérone. -osine : α1-bloquants.",
   "points_cles": [P("-lol : β-bloquants", "lol", "bloquants"), P("-pril : IEC", "pril", "IEC"), P("-sartan : ARA II", "sartan", "ARA"), P("-dipine : inhibiteurs calciques", "dipine", "calciques"), P("-thiazide : thiazidiques", "thiazide", "thiazidiques"), P("-actone : anti-aldostérone", "actone", "aldostérone"), P("-osine : α1-bloquants", "osine", "α1", "alpha")]}},
 {"domaine": DOM, "sous_theme": TH, "difficulte": 3, "source": "Fiches pharmacologie", "lies": [], "a_verifier": False,
  "explication": "Fiches 1/7 à 7/7 : effet indésirable typique de chaque classe.", "ajoute_le": "2026-12-15",
  "association": {"consigne": "Relie chaque classe à son effet indésirable typique.", "paires": [["IEC", "Toux sèche"], ["Dihydropyridines", "Œdèmes des chevilles"], ["Spironolactone", "Hyperkaliémie"], ["Thiazidiques", "Hypokaliémie, hyperuricémie"], ["β-bloquants", "Bradycardie"], ["α1-bloquants", "Hypotension orthostatique"]]},
  "libre": {"question": "Donnez l'effet indésirable typique de chaque classe : IEC, dihydropyridines, spironolactone, thiazidiques, β-bloquants, α1-bloquants.", "reponse_modele": "IEC : toux sèche. Dihydropyridines : œdèmes des chevilles. Spironolactone : hyperkaliémie. Thiazidiques : hypokaliémie, hyperuricémie. β-bloquants : bradycardie. α1-bloquants : hypotension orthostatique.",
   "points_cles": [P("IEC : toux sèche", "toux"), P("Dihydropyridines : œdèmes des chevilles", "œdèmes", "chevilles"), P("Spironolactone : hyperkaliémie", "hyperkaliémie"), P("Thiazidiques : hypokaliémie, hyperuricémie", "hypokaliémie", "hyperuricémie"), P("β-bloquants : bradycardie", "bradycardie"), P("α1-bloquants : hypotension orthostatique", "orthostatique", "hypotension")]}},
]
d = json.load(open(PATH, encoding="utf-8"))
if any(c.get("domaine") == DOM for c in d["cartes"]):
    print("déjà intégré"); raise SystemExit
nxt = max(c["id"] for c in d["cartes"]) + 1
assert nxt > max(d["retirer_ids"])
for c in CARDS + ASSOC:
    c = dict(c); c["id"] = nxt; nxt += 1
    d["cartes"].append(c)
d["version"] += 1
json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("ajoutées:", len(CARDS) + len(ASSOC), "total:", len(d["cartes"]), "version", d["version"])

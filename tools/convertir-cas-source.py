#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Convertit les cas de sources-cas/medecine-interne-lot-1.json (transcription uniformisée du
polycopié) en cas jouables au format de l'application (data/cas-mi-NN.json) et met à jour
data/cas-index.json.

    python3 tools/convertir-cas-source.py

C'est un PREMIER JET automatique : tout ce qui est généré est marqué « aValider ».
Les réponses de la famille, les mots-clés, les résultats d'examens absents de la source
et les messages sont à relire et à enrichir avec le clinicien (voir A-VALIDER.md).
Seuls les cas dont la source contient hypothèses, bilan ET traitement sont convertis.
"""
import json
import os
import re
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "sources-cas", "medecine-interne-lot-1.json")
ENFANT = "data/cas-mi-%02d.json"

MOTIFS = {  # motif neutre (sans diagnostic) affiché dans l'application
    1: "Otorrhée et toux grasse",
    3: "Fléchissement de l'état de conscience",
    4: "Dyspnée au repos et œdèmes des membres inférieurs",
    6: "Fléchissement de l'état de conscience",
    7: "Transfert pour une hémorragie digestive",
    8: "Altération de l'état de conscience",
    9: "Céphalées intenses de la région occipitale",
    10: "Dyspnée au moindre effort",
    11: "Douleur thoracique",
    12: "Fléchissement de l'état de conscience",
    13: "Dyspnée et toux",
    14: "Fléchissement de l'état de conscience et fièvre",
}


def norm(text):
    text = str(text).lower().replace("œ", "oe").replace("’", "'")
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


ANON = [
    (r"(le |au )?[Cc]entre hospitalier (de la Banque centrale|Roi Baudouin de Masina)", "un centre hospitalier de la ville"),
    (r"(au )?centre de santé du camp Badiadingi", "un centre de santé"),
    (r"(au )?centre de santé Lisungi puis au centre René de Haes de Kimwenza", "un centre de santé puis dans un autre centre"),
    (r"Surveillant à la Petro Congo", "Ancien surveillant dans une entreprise"),
    (r"« Mictalgies » \(sic\)", "Myalgies (« mictalgies » dans la source)"),
]


def clean(text):
    for rx, rep in ANON:
        text = re.sub(rx, rep, text)
    return text


def low1(text):
    return text[:1].lower() + text[1:] if text else text


def cap1(text):
    return text[:1].upper() + text[1:] if text else text


def end(text):
    text = text.strip()
    return text if text.endswith((".", "!", "?")) else text + "."


# ----------------------------------------------------------------------------- anamnèse
STOP = set("""avec sans pour dans depuis cette entre leur plus tres etait elle ils elles sont etre pas
non une des les aux sur par qui que son ses ces precis precise note notee habitude horaire
patient patiente connu connue connus notion prise regulier reguliere""".split())


def mots(text, n=3):
    out = []
    for w in norm(text).split():
        if len(w) >= 5 and w not in STOP:
            stem = w[:9]
            if stem not in out:
                out.append(stem)
    return out[:n]


def split_sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-ZÉÈÀÂÎÔÙ«])", text.strip()) if s.strip()]


def opener(sentence):
    return re.sub(r"^(L'histoire |Les plaintes |Elle |Il )?(remonte[nt]?)\b", "Ça remonte", sentence, flags=re.I)


TRAIT = re.compile(r"soign|trait|reçu|recu|auto-?m[eé]diqu|prescri|a pris|perfusion|transfus|hospitalis", re.I)
ROUTES_SYSTEMES = [
    ("revue_respiratoire", re.compile(r"toux|dyspn|essouffl|respir|expector", re.I)),
    ("revue_digestive", re.compile(r"vomiss|diarrh|ventre|abdom|colique|hoquet|selles|m[eé]l[eé]na|naus", re.I)),
    ("revue_urinaire", re.compile(r"urin|diur[eè]se|anurie|mictio", re.I)),
    ("revue_cutanee", re.compile(r"[eé]ruption|prurit|bouton", re.I)),
]
NEG = re.compile(r"^(pas d|pas de|pas |non |aucun|absence)", re.I)


def clauses(items):
    pos = [low1(i.rstrip(".")) for i in items if not NEG.match(i.strip())]
    neg = [low1(i.rstrip(".")) for i in items if NEG.match(i.strip())]
    if pos and neg:
        return "Oui, " + ", ".join(pos) + ". Mais " + "; ".join(neg) + "."
    if pos:
        return "Oui, " + ", ".join(pos) + "."
    return "Non, " + "; ".join(neg) + "."


def build_anamnese(c, male):
    c = dict(c)
    c["histoire_maladie"] = clean(c["histoire_maladie"])
    c["antecedents"] = [clean(x) for x in c["antecedents"]]
    c["complement_anamnese"] = [clean(x) for x in c["complement_anamnese"]]
    e = "" if male else "e"
    el = []
    motif = MOTIFS[c["id"]]
    el.append({
        "id": "motif", "pertinence": "cle",
        "reponse": "Le motif, docteur : %s." % low1(motif),
        "note": motif, "aValider": True})

    # antécédents
    atcd = c["antecedents"]
    vie, voyage, allergies, meds, autres = [], [], [], [], []
    for item in atcd:
        n = norm(item)
        if re.search(r"alcool|tabac|biere|fume|cigarette|drogue", n):
            vie.append(item)
        elif re.search(r"belgique|sejour|voyage|conge|province", n):
            voyage.append(item)
        elif "allergi" in n:
            allergies.append(item)
        else:
            autres.append(item)
            if re.search(r"\bains\b|sous |traitement|regulier d.", n) and "prise" in n or re.search(r"sous [a-z]", n):
                meds.append(item)
    if autres:
        el.append({"id": "atcd_medicaux", "pertinence": "cle", "reponse": clauses(autres),
                   "note": "; ".join(autres)[:140], "aValider": True})
    if meds:
        el.append({"id": "medicaments_habituels", "pertinence": "utile", "reponse": clauses(meds),
                   "note": "; ".join(meds)[:140], "aValider": True})
    if vie:
        el.append({"id": "mode_vie", "pertinence": "utile", "reponse": clauses(vie),
                   "note": "; ".join(vie)[:140], "aValider": True})
    if voyage:
        el.append({"id": "voyage", "pertinence": "utile", "reponse": clauses(voyage),
                   "note": "; ".join(voyage)[:140], "aValider": True})
    if allergies:
        el.append({"id": "allergies", "pertinence": "utile", "reponse": clauses(allergies),
                   "note": "; ".join(allergies)[:140], "aValider": True})

    # histoire de la maladie
    sentences = split_sentences(c["histoire_maladie"])
    first = sentences[0]
    rest = sentences[1:]
    prise = [s for s in rest if TRAIT.search(s)]
    evol = [s for s in rest if s not in prise]
    el.append({"id": "apparition", "pertinence": "cle", "reponse": end(opener(first)),
               "note": first[:140], "aValider": True})
    recit = ["apparition"]
    if prise:
        el.append({
            "id": "prise_en_charge", "rubrique": "histoire_maladie", "sousRubrique": "prise_en_charge",
            "pertinence": "cle", "libelle": "Traitements reçus avant la consultation",
            "questionExemple": "Où a-t-il été soigné avant ? Quels médicaments a-t-il reçus ?",
            "motsCles": ["traitement", "soigne", "medicament", "recu", "automedic", "centre de sante", "prise en charge",
                         "deja pris", "calmant", "anterieurement"],
            "reponse": " ".join(end(s) for s in prise), "note": "Traitements reçus avant l'admission",
            "pourquoi": "Les traitements déjà reçus peuvent masquer ou modifier le tableau clinique.",
            "aValider": True})
        recit.append("prise_en_charge")
    if evol:
        el.append({"id": "duree", "pertinence": "utile", "reponse": " ".join(end(s) for s in evol),
                   "note": "Évolution : " + evol[0][:110], "aValider": True})
        recit.append("duree")

    # compléments : symptômes associés (ou revue des systèmes)
    systemes = {}
    libres = []
    for item in c["complement_anamnese"]:
        for sid, rx in ROUTES_SYSTEMES:
            if rx.search(item):
                systemes.setdefault(sid, []).append(item)
                break
        else:
            libres.append(item)
    for sid, items in systemes.items():
        el.append({"id": sid, "pertinence": "utile", "reponse": clauses(items),
                   "note": "; ".join(items)[:140], "aValider": True})
    for k, item in enumerate(libres, 1):
        el.append({
            "id": "compl_%d" % k, "rubrique": "histoire_maladie", "sousRubrique": "associes",
            "pertinence": "cle" if k <= 1 else "utile", "libelle": cap1(item.rstrip(".")),
            "questionExemple": "Y a-t-il aussi : %s ?" % low1(item.rstrip(".")),
            "motsCles": mots(item) or ["signe associe"],
            "reponse": clauses([item]), "note": item,
            "pourquoi": "Ce symptôme associé fait partie du tableau décrit dans le cas." if k <= 1 else None,
            "aValider": True})
    for x in el:
        if x.get("pourquoi") is None:
            x.pop("pourquoi", None)

    patient = "Patient" if male else "Patiente"
    return {
        "titre": "Anamnèse et Histoire",
        "presentationInitiale": "%s de %d ans, amené%s pour %s." % (patient, c["patient"]["age"], e, low1(motif)),
        "accueil": "Docteur, aidez-%s s'il vous plaît, %s va de plus en plus mal !" % ("le" if male else "la", "il" if male else "elle"),
        "resumeHistoire": c["histoire_maladie"],
        "recitSpontane": recit,
        "elements": el,
        "aide": "Demandez à la famille comment la maladie a débuté, quels traitements ont déjà été reçus et quels sont les antécédents.",
    }


# ----------------------------------------------------------------------------- examen physique
NEGATIONS = re.compile(r"\b(pas d['e ]\s*\w+|sans \w+|non \w+|absents?|negatifs?|negative?s?)\b")
ABN = re.compile(r"\brales?\b|crepit|raide|positif|(?<!an)icter|obnubil|coma|tachycard|polypn|\bpales?\b|odeme[s]? (prenant|durs)|megalie|hackett|silence|"
                 r"abolition|matite|plegie|paresie|spastique|perforation|otorrhee|souffle|galop|etale|turgescen|kussmaul|deshydrat|"
                 r"persistan|asthen|fievre|agit|confus|eruption|sensible|douleur|bruit surajoute|selles|\bvifs?\b")
CLE_ORDER = ["glasgow", "raideur_nuque", "kernig", "brudzinski", "thorax_percussion", "thorax_palpation", "ausc_pulmonaire",
             "ausc_cardiaque", "foie_rate", "abd_palpation", "motricite", "reflexes", "orl", "oedemes", "jugulaires",
             "hydratation", "conjonctives", "aspect_general"]
REGION_DEFAUT = {
    "general": "aspect_general", "coeur": "ausc_cardiaque", "poumons": "ausc_pulmonaire", "abdomen": "abd_palpation",
    "membres": "oedemes", "membres inferieurs": "oedemes", "etat d hydratation": "hydratation", "peau et teguments": "peau",
    "neurologique": "aspect_general", "cardio pulmonaire": "ausc_cardiaque",
}
RULES = [  # (regex sur texte normalisé, cible)
    (r"glasgow", "glasgow"), (r"kernig", "kernig"), (r"brudzinski", "brudzinski"), (r"nuque", "raideur_nuque"),
    (r"conjonctiv|bulbaire|palpebral", "conjonctives"), (r"ganglion", "ganglions"), (r"jugulaire", "jugulaires"),
    (r"langue|pli cutane|cernes|hydratation|muqueuse|deshydrat", "hydratation"),
    (r"vibration", "thorax_palpation"), (r"hepatomegalie|splenomegalie|foie|rate|hackett|pre hepatique", "foie_rate"),
    (r"reflexe|babinski|cutane plantaire", "reflexes"), (r"pupill", "pupilles"),
    (r"paresie|plegie|deficit|force musc|paralysie", "motricite"), (r"choc de pointe", "ausc_cardiaque"),
    (r"otoscopie|tympan|\bcae\b|otorrhee", "orl"),
]


def sign_text(sign, clause):
    m = re.search(sign + r"[^.;]*?(positifs?|negatifs?|absents?)", norm(clause))
    if not m:
        return None
    word = m.group(1)
    label = "Signe de Kernig" if sign == "kernig" else "Signe de Brudzinski"
    return label + (" positif." if word.startswith("positif") else " négatif.")


def build_examen(c):
    ex = c["examen_physique"]
    const = {}
    for key, value in ex["constantes"].items():
        k = norm(key)
        v = str(value)
        if k == "pa":
            m = re.search(r"(\d+)\s*/\s*(\d+)", v)
            if m:
                const["tension"] = "%s/%s mmhg" % m.groups()
        elif k == "fc":
            m = re.search(r"\d+", v)
            if m:
                const["frequenceCardiaque"] = m.group(0) + " bpm"
        elif k == "fr":
            m = re.search(r"\d+", v)
            if m:
                const["frequenceRespiratoire"] = m.group(0) + " cpm"
        elif k.startswith("t"):
            m = re.search(r"\d+[,.]?\d*", v)
            if m:
                const["temperature"] = m.group(0).replace(".", ",") + " °C"
        elif k.startswith("sao2"):
            m = re.search(r"\d+", v)
            if m:
                const["saturation"] = m.group(0) + "%"
        elif k.startswith("glycemie"):
            m = re.search(r">?\s*\d+", v)
            if m:
                const["glycemieCapillaire"] = re.sub(r"\s+", " ", m.group(0)).strip() + " mg/dl"

    results = {}    # cible -> liste de phrases
    custom = {}
    for constat in ex["constats"]:
        region = norm(constat["region"])
        region = re.sub(r"\(.*", "", region).strip()
        texte = clean(constat["texte"])
        if region.startswith("toucher rectal"):
            custom["toucher_rectal"] = {"region": "abdomen", "zone": "abdomen", "libelle": "Toucher rectal",
                                        "technique": "Palpation", "resultat": end(texte)}
            continue
        if region.startswith("examen vasculaire"):
            custom["examen_vasculaire"] = {"region": "coeur", "zone": "membres", "libelle": "Examen vasculaire (pouls, souffles)",
                                           "technique": "Palpation", "resultat": end(texte)}
            continue
        if region.startswith("orl"):
            results.setdefault("orl", []).append(texte.rstrip("."))
            continue
        default = REGION_DEFAUT.get(region, "aspect_general")
        for sentence in split_sentences(texte):
            for clause in re.split(r",\s+|;\s+", sentence.rstrip(".")):
                n = norm(clause)
                if not n:
                    continue
                targets = []
                for rx, tgt in RULES:
                    if re.search(rx, n):
                        targets.append(tgt)
                        if tgt not in ("kernig", "brudzinski", "raideur_nuque"):
                            break
                if "matite" in n and not targets:
                    targets = ["thorax_percussion" if default == "ausc_pulmonaire" else "foie_rate"]
                if not targets:
                    if default == "oedemes" and "oedeme" not in n:
                        targets = ["oedemes"]
                    else:
                        targets = [default]
                clause = re.sub(r"^avec ", "", clause.strip())
                for tgt in targets:
                    if tgt in ("kernig", "brudzinski"):
                        text = sign_text(tgt, clause)
                    elif tgt == "raideur_nuque":
                        text = "Nuque raide." if "raide" in n else "Nuque souple, flexion passive possible."
                    else:
                        text = clause
                    if not text:
                        continue
                    bucket = results.setdefault(tgt, [])
                    new = norm(text)
                    if tgt == "glasgow":
                        bucket[:] = [text.rstrip(".")]          # en cas de désaccord, la dernière valeur (examen neurologique)
                    elif any(new in norm(old) for old in bucket):
                        continue
                    else:
                        bucket[:] = [old for old in bucket if norm(old) not in new]
                        bucket.append(text.rstrip("."))
    manoeuvres = []
    abnormal = []
    for tgt, parts in results.items():
        text = end(cap1(", ".join([parts[0]] + [low1(x) for x in parts[1:]]))) if tgt not in ("kernig", "brudzinski", "raideur_nuque") else " ".join(end(p) for p in parts)
        stripped = NEGATIONS.sub(" ", norm(text))
        is_abn = bool(ABN.search(stripped))
        if tgt == "glasgow":
            m = re.search(r"(\d+)\s*/\s*15", text)
            is_abn = bool(m and int(m.group(1)) < 15)
        m = {"id": tgt, "resultat": text, "pertinence": "systematique"}
        if is_abn:
            abnormal.append(tgt)
        manoeuvres.append(m)
    key_ids = [t for t in CLE_ORDER if t in abnormal][:3] or [t for t in CLE_ORDER if t in results][:1]
    for m in manoeuvres:
        if m["id"] in key_ids:
            m["pertinence"] = "cle"
        elif m["id"] in abnormal:
            m["pertinence"] = "utile"
        if m["pertinence"] != "systematique":
            m["pourquoi"] = "Constat de ce cas : à interpréter avec les autres éléments pour orienter le diagnostic."
            m["aValider"] = True
    for cid, body in custom.items():
        body.update({"id": cid, "pertinence": "utile", "pourquoi": "Examen noté dans la source de ce cas.", "aValider": True})
        manoeuvres.append(body)
    return {
        "titre": "Examen clinique et bilan",
        "constantes": const,
        "aide": "Vérifiez les constantes, l'état général et de conscience, puis examinez les appareils en fonction de la plainte.",
        "malusSiOubli": 10,
        "manoeuvres": manoeuvres,
    }


# ----------------------------------------------------------------------------- bilan
EXAMS = [  # id, libellé, regex source (texte normalisé), mots-clés
    ("nfs", "Numération formule sanguine (NFS)", r"\bnfs\b|numeration|hemogramme|bilan inflammatoire", ["nfs", "numeration", "hemogramme", "formule sanguine"]),
    ("crp", "CRP et procalcitonine", r"\bcrp\b|procalcitonine|\bpct\b|presepsine|bilan inflammatoire", ["crp", "procalcitonine", "pct"]),
    ("creat", "Urée et créatinine", r"creatinine|\buree\b|fonction renale", ["creatinine", "uree"]),
    ("iono", "Ionogramme sanguin", r"ionogramme", ["ionogramme"]),
    ("glyc", "Glycémie", r"glycemie", ["glycemie", "dextro", "hgt"]),
    ("hba1c", "Hémoglobine glyquée (HbA1c)", r"glyquee|hba1c", ["hemoglobine glyquee", "hba1c"]),
    ("hepat", "Bilan hépatique", r"transaminase|bilan hepatique|bilirubine", ["bilan hepatique", "transaminase", "bilirubine"]),
    ("gaz", "Gaz du sang et lactates", r"gazometrie|gaz du sang|lactate", ["gaz du sang", "gazometrie", "lactate"]),
    ("hemoc", "Hémocultures", r"hemoculture", ["hemoculture"]),
    ("ge", "Goutte épaisse et frottis mince", r"goutte epaisse", ["goutte epaisse", "ge", "frottis"]),
    ("tdm", "Scanner cérébral (TDM)", r"ct scan cerebral|scanner cerebral|ct scan ou irm|ct scan cerebral et facial|\btdm\b", ["tdm", "scanner", "ct scan", "tomodensitometrie"]),
    ("tdmth", "Scanner thoracique", r"scanner thoracique|tdm thoracique", ["scanner thoracique", "tdm thoracique", "scanner du thorax"]),
    ("irm", "IRM cérébrale", r"\birm\b", ["irm"]),
    ("rxthorax", "Radiographie du thorax", r"radiographie du thorax|rx thorax|radiographie thorax", ["radiographie du thorax", "rx thorax", "radio thorax"]),
    ("echo", "Échographie abdominale", r"echographie abdominale", ["echographie abdominale"]),
    ("echocoeur", "Échographie cardiaque", r"echographie cardiaque|echo cardiaque", ["echographie cardiaque", "echocardiographie", "echo cardiaque"]),
    ("echorein", "Échographie rénale", r"echographie renale", ["echographie renale"]),
    ("pl", "Ponction lombaire (PL)", r"ponction lombaire|\blcr\b", ["pl", "ponction lombaire", "lcr"]),
    ("ecg", "ECG", r"\becg\b", ["ecg", "electrocardiogramme"]),
    ("ecbu", "ECBU et bandelette urinaire", r"uroculture|ecbu", ["ecbu", "uroculture", "bandelette"]),
    ("trop", "Troponines et BNP / NT-proBNP", r"troponine|\bbnp\b|nt pro", ["troponine", "bnp", "nt probnp"]),
    ("groupage", "Groupage sanguin", r"groupage", ["groupage", "rhesus"]),
    ("hepatites", "Sérologies hépatites B et C", r"\bhbs\b|\bvhc\b", ["antigene hbs", "hbs", "vhc", "hepatite"]),
    ("endoscopie", "Fibroscopie digestive haute (FOGD)", r"endoscopie|fibroscopie", ["endoscopie", "fibroscopie", "fogd", "gastroscopie"]),
    ("pleural", "Analyse du liquide pleural", r"liquide pleural", ["liquide pleural", "ponction pleurale"]),
    ("bronchoscopie", "Bronchoscopie et biopsie", r"bronchoscopie|biopsie", ["bronchoscopie", "biopsie", "histolog", "anapath"]),
    ("lipides", "Bilan lipidique (lipidogramme)", r"lipidogramme", ["lipidogramme", "bilan lipidique", "cholesterol"]),
    ("fo", "Fond d'œil", r"fond d.?oeil", ["fond d oeil", "fo", "fundus", "fundoscopie"]),
    ("genexpert", "GeneXpert sur crachat", r"genexpert", ["genexpert", "gene xpert", "crachat"]),
    ("ada", "Dosage de l'ADA", r"\bada\b", ["ada"]),
    ("cpeptide", "C-peptide", r"c.peptide", ["c peptide", "peptide c"]),
]
NORMAL_AJOUT = {  # nouveaux examens du catalogue (data/interface.json)
    "biologie": [
        {"id": "trop", "nom": "Troponines et BNP / NT-proBNP", "normal": "Troponines et BNP / NT-proBNP dans les limites de la normale."},
        {"id": "hba1c", "nom": "Hémoglobine glyquée (HbA1c)", "normal": "Hémoglobine glyquée dans les limites de la normale."},
        {"id": "groupage", "nom": "Groupage sanguin", "normal": "Groupage sanguin réalisé : sans particularité."},
        {"id": "lipides", "nom": "Bilan lipidique (lipidogramme)", "normal": "Bilan lipidique sans anomalie notable."},
        {"id": "hepatites", "nom": "Sérologies hépatites B et C", "normal": "Antigène HBs et anticorps anti-VHC négatifs."},
    ],
    "imagerie": [
        {"id": "echocoeur", "nom": "Échographie cardiaque", "normal": "Échographie cardiaque sans anomalie notable."},
        {"id": "echorein", "nom": "Échographie rénale", "normal": "Échographie rénale sans anomalie notable."},
    ],
    "specialises": [
        {"id": "endoscopie", "nom": "Fibroscopie digestive haute (FOGD)", "normal": "Endoscopie digestive haute sans anomalie notable."},
        {"id": "pleural", "nom": "Analyse du liquide pleural", "normal": "Liquide pleural : pas d'épanchement à ponctionner."},
        {"id": "bronchoscopie", "nom": "Bronchoscopie et biopsie", "normal": "Bronchoscopie sans lésion visible."},
    ],
}
PLACEHOLDER = "Résultat non fourni dans la source de ce cas : à compléter avec le clinicien."


def build_bilan(c):
    exams = {}
    for b in c["bilan"]:
        text = b["examens"]
        n = norm(text)
        if b["categorie"].lower() in ("score", "renvoi") or "non detaille" in n or "calculer le score" in n:
            continue
        resultat = text.split(" : ", 1)[1].strip() if " : " in text and not text.lower().startswith("calculer") else None
        for xid, nom, rx, kws in EXAMS:
            if re.search(rx, n):
                e = exams.setdefault(xid, {"libelle": nom, "motsCles": kws, "resultat": None, "pourquoi": [], "aValider": True})
                if resultat and not e["resultat"]:
                    e["resultat"] = end(resultat)
                why = "%s (%s)" % (b["pour"], b["categorie"].lower())
                if why not in e["pourquoi"]:
                    e["pourquoi"].append(why)
    out = {}
    for xid, e in exams.items():
        out[xid] = {
            "libelle": e["libelle"], "motsCles": e["motsCles"],
            "resultat": e["resultat"] or PLACEHOLDER,
            "pourquoi": "Demandé dans la source du cas pour : " + " ; ".join(e["pourquoi"]) + ".",
            "aValider": True,
        }
    if "pl" in out and "tdm" in out:   # ponction lombaire : imagerie d'abord (même règle que le cas modèle)
        out["tdm"]["groupeAlternatif"] = "exclusion_engagement"
        out["fo"] = {"libelle": "Fond d'œil", "groupeAlternatif": "exclusion_engagement",
                     "motsCles": ["fond d oeil", "fo", "fundus", "fundoscopie", "papille"],
                     "resultat": "Pas d'œdème papillaire.", "pourquoi": "Alternative à l'imagerie avant la ponction lombaire.", "aValider": True}
        out["pl"]["prerequis"] = {"groupe": "exclusion_engagement", "malus": 10,
                                  "libelleJournal": "Ponction lombaire sans exclure un engagement cérébral",
                                  "message": "Avant toute ponction lombaire, il faut éliminer un engagement cérébral : demandez d'abord une imagerie cérébrale ou, à défaut, un fond d'œil."}
    return {
        "titre": "Bilan Paraclinique",
        "question": "Quels examens complémentaires demandez-vous ?",
        "examensValides": out,
        "examensAcceptables": [],
        "malusExamenInutile": 3,
        "aide": "Pensez au bilan d'orientation, au bilan de confirmation et au bilan de retentissement.",
    }


# ----------------------------------------------------------------------------- diagnostics
DIAG_SYN = [
    (r"meningo|meningite|encephalite", ["meningo", "encephalite", "meningite", "meninge"]),
    (r"sepsis", ["sepsis", "septicemie", "bacteriemie", "choc septique"]),
    (r"pneumonie|bronchopneumonie|pneumopathie", ["pneumonie", "pneumopathie", "bronchopneumonie", "infection pulmonaire"]),
    (r"diabete", ["diabete"]),
    (r"^hta|hypertension arterielle", ["hta", "hypertension"]),
    (r"urgence hypertensive|encephalopathie hypertensive", ["urgence hypertensive", "encephalopathie hypertensive", "crise hypertensive", "encephalopathie"]),
    (r"choc cardiogenique", ["choc cardiogenique", "cardiogenique", "insuffisance cardiaque"]),
    (r"decompensation cardiaque", ["decompensation", "insuffisance cardiaque", "cardiomyopathie"]),
    (r"hemorragie digestive|ulcere", ["hemorragie digestive", "ulcere", "mugd", "meleana", "ulcus"]),
    (r"atteinte renale|insuffisance renale", ["atteinte renale", "insuffisance renale", "nephropathie", "ira"]),
    (r"paludisme", ["paludisme", "palu", "plasmodium", "malaria"]),
    (r"hyperosmolaire", ["hyperosmolaire", "hyperosmolarite"]),
    (r"acidocetose|cetoacidose", ["acidocetose", "cetoacidose", "acido"]),
    (r"pleuresie|epanchement pleural", ["pleuresie", "epanchement pleural", "pleural"]),
    (r"hemiplegie", ["hemiplegie", "avc", "accident vasculaire", "metastase"]),
    (r"paraplegie|spondylodiscite", ["paraplegie", "spondylodiscite", "spondylite", "compression medullaire", "paraparesie"]),
    (r"otite", ["otite"]),
]
HEAD = re.compile(r"( probablement| probable| à | sur |, | compliqu| favoris| révél|:| avec | d'origine| de type)")


def build_diagnostics(c):
    out = []
    for h in c["hypotheses_diagnostiques"]:
        head = HEAD.split(h)[0]
        n = norm(head)
        kws = []
        for rx, k in DIAG_SYN:
            if re.search(rx, n):
                kws += [x for x in k if x not in kws]
        if not kws:
            kws = mots(head, 3) or [n[:9]]
        out.append({"nom": h, "points": 10, "motsCles": kws})
    return {
        "titre": "Poser le Diagnostic",
        "question": "Quels sont vos diagnostics ? Un diagnostic par ligne.",
        "diagnosticsAttendus": out,
        "aide": "Reprenez le syndrome principal, ses causes possibles et ses complications.",
    }


# ----------------------------------------------------------------------------- traitement
TRAIT_KB = [
    (r"dexamethasone", "Corticoïde (dexaméthasone)", ["dexamethasone", "dexa", "corticoide", "corticotherapie"]),
    (r"insuline|insulinotherapie|mini dose", "Insulinothérapie", ["insuline", "insulinotherapie", "mini dose", "minidose", "actrapid"]),
    (r"antihypertenseur|vasocar|nicardipine", "Antihypertenseur", ["nicardipine", "loxen", "inhibiteur calcique", "antihypertenseur", "amlodipine", "vasocar"]),
    (r"furosemide|lasix", "Diurétique", ["furosemide", "lasix", "diuretique"]),
    (r"dobutamine|noradrenaline", "Amines vasoactives", ["dobutamine", "noradrenaline", "adrenaline", "vasopresseur", "inotrope"]),
    (r"artesunate|artisunate|quinine|antipaludique", "Antipaludique", ["artesunate", "artisunate", "artesunat", "artemether", "quinine", "antipaludique", "antipaludeen"]),
    (r"potassium|hypokaliemie", "Correction du potassium", ["potassium", "kcl", "chlorure de potassium", "hypokaliemie"]),
    (r"lovenox|enoxaparine|heparine", "Anticoagulant préventif", ["lovenox", "enoxaparine", "heparine", "anticoagulant", "hbpm"]),
    (r"pantoprazole|\bipp\b", "Inhibiteur de la pompe à protons", ["pantoprazole", "ipp", "inhibiteur de la pompe", "inexium", "omeprazole", "esomeprazole"]),
    (r"paracetamol|antalgique", "Antalgique / antipyrétique", ["paracetamol", "perfalgan", "doliprane", "antalgique", "antipyretique", "tramadol"]),
    (r"transfusion|culot", "Transfusion", ["transfusion", "culot", "concentre erythrocytaire", "sang"]),
    (r"dialyse", "Dialyse", ["dialyse", "hemodialyse", "epuration"]),
    (r"oxygene", "Oxygénothérapie", ["oxygene", "oxygenotherapie", "o2", "lunettes nasales", "masque"]),
    (r"ponction de liquide pleural|drainage", "Évacuation de l'épanchement", ["ponction", "drainage", "evacuat", "pleural"]),
    (r"chimiotherapie", "Chimiothérapie", ["chimiotherapie", "chimio", "anapath"]),
    (r"diurese", "Surveillance de la diurèse", ["diurese", "surveill", "sonde urinaire"]),
    (r"levy|levine", "Lavage / sonde gastrique (libellé source à clarifier)", ["levy", "levine", "lavage", "sonde gastrique"]),
    (r"serum|hydratation|deficit hydrique|glucose", "Réhydratation", ["serum", "rehydratation", "hydratation", "perfusion", "nacl", "physiologique", "ringer", "cristalloide", "glucose"]),
    (r"ceftriaxone|antibiotherapie", "Antibiotique", ["ceftriaxone", "antibiotique", "antibiotherapie", "rocephine", "cephalosporine", "azithromycine", "amoxicilline", "meropeneme"]),
    (r"antibiotique", "Antibiotique", ["ceftriaxone", "antibiotique", "antibiotherapie", "rocephine", "cephalosporine", "azithromycine", "amoxicilline", "meropeneme"]),
]


def build_traitement(c):
    groupes = {}
    for moyen in c["traitement"]["moyens"]:
        n = norm(moyen)
        if "en fonction de la fevg" in n:
            continue
        for rx, nom, kws in TRAIT_KB:
            if re.search(rx, n):
                groupes.setdefault(nom, kws)
                break
        else:
            first = norm(moyen).split()[0]
            groupes.setdefault(cap1(moyen[:40]), [first])
    return {
        "titre": "Prise en Charge Thérapeutique",
        "traitementsObligatoires": [kws[0] for kws in groupes.values()],
        "groupesTraitement": [{"libelle": nom, "motsCles": kws} for nom, kws in groupes.items()],
        "erreursFatales": {
            "motsCles": ["erreur fatale non definie"],
            "punition": 10,
            "message": "Aucune erreur fatale n'est encore définie pour ce cas (à compléter avec le clinicien).",
        },
    }


def build_debrief(c):
    points = []
    resume = c.get("resume_syndromique") or {}
    if resume.get("texte"):
        points.append("Résumé du cas : " + resume["texte"])
    points.append("Hypothèses retenues : " + " ; ".join(c["hypotheses_diagnostiques"]))
    obj = c["traitement"]["objectifs"]
    points.append("Objectifs du traitement : " + " ; ".join(obj) + ".")
    points.append("Cas de médecine interne issu du polycopié : les résultats d'examens absents de la source sont à compléter.")
    return {"titre": "Débriefing Pédagogique", "pointsCles": points}


# ----------------------------------------------------------------------------- assemblage
def build_case(c):
    male = c["patient"]["sexe"] == "H"
    sexe = "M" if male else "F"
    motif = MOTIFS[c["id"]]
    patient = "Patient" if male else "Patiente"
    transfert = bool(re.search(r"transf", c["histoire_maladie"], re.I))
    provenance = ("Transféré" if male else "Transférée") + " d'un autre centre" if transfert else ("Amené" if male else "Amenée") + " par sa famille"
    titre = "Cas %d : %s" % (c["id"], motif)
    return {
        "id": "cas-mi-%02d" % c["id"],
        "titre": titre,
        "specialite": "Médecine Interne",
        "scoreInitial": 100,
        "metadonnees": {"difficulte": "Intermédiaire", "dureeEstimee": "15 minutes"},
        "regles": {"penaliteAide": 2, "tentativesDiagnosticAvantReponse": 3},
        "introduction": {
            "titre": "Aperçu",
            "description": "Les informations initiales du dossier sont disponibles : lieu de prise en charge, contexte de la consultation, motif de consultation et constantes vitales.",
            "lieu": "Service de médecine interne",
            "contexte": "%s de %d ans, %s en médecine interne pour %s." % (patient, c["patient"]["age"], low1(provenance), low1(motif)),
            "motifConsultation": motif,
            "libelles": {"lieu": "Lieu de prise en charge", "contexte": "Contexte de la consultation",
                         "motifConsultation": "Motif de consultation", "constantes": "Constantes"},
            "patient": {"identite": "%s, %d ans" % ("Homme" if male else "Femme", c["patient"]["age"]),
                        "provenance": provenance, "antecedents": "À rechercher à l'interrogatoire", "sexe": sexe},
        },
        "interface": {
            "messages": {
                "diagnosticIncorrect": "Diagnostic non reconnu. Relisez l'histoire, l'examen et les résultats du bilan.",
                "diagnosticsComplets": "Tous les diagnostics attendus sont identifiés.",
                "traitementPartiel": "Prise en charge incomplète. Vérifiez que chaque objectif thérapeutique est couvert.",
                "traitementComplet": "Prise en charge validée : tous les éléments attendus sont couverts.",
            },
            "examenPhysique": {
                "messageAucuneCle": "Vous quittez l'examen sans avoir réalisé de manœuvre clé : -{points} points. Les résultats clés sont ajoutés à votre carnet.",
            },
        },
        "etapes": {
            "etape1_anamnese": build_anamnese(c, male),
            "etape2_examen_physique": build_examen(c),
            "etape3_paraclinique": build_bilan(c),
            "etape4_diagnostic": build_diagnostics(c),
            "etape5_traitement": build_traitement(c),
            "etape6_debriefing": build_debrief(c),
        },
        "source": {"fichier": "sources-cas/medecine-interne-lot-1.json", "numero": c["numero_source"], "pages": c["pages_source"],
                   "generation": "automatique : tout est à valider (voir A-VALIDER.md)"},
    }, titre, motif, provenance


def main():
    with open(SRC, encoding="utf-8") as f:
        src = json.load(f)
    index_path = os.path.join(ROOT, "data", "cas-index.json")
    with open(index_path, encoding="utf-8") as f:
        index = json.load(f)
    index["cas"] = [x for x in index["cas"] if not x["id"].startswith("cas-mi-")]
    made = []
    for c in src["cas"]:
        ok = c.get("hypotheses_diagnostiques") and c.get("bilan") and c.get("traitement") and c["traitement"].get("moyens") and c["id"] in MOTIFS
        if not ok:
            continue
        data, titre, motif, provenance = build_case(c)
        path = os.path.join(ROOT, ENFANT % c["id"])
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        patient = "Homme" if c["patient"]["sexe"] == "H" else "Femme"
        index["cas"].append({
            "id": data["id"], "fichier": ENFANT % c["id"], "service": "medecine-interne", "titre": titre,
            "difficulte": "Intermédiaire", "duree": "15 minutes",
            "resume": "%s de %d ans : %s." % (patient, c["patient"]["age"], low1(motif)),
        })
        made.append(c["id"])
    with open(index_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)

    # nouveaux examens du catalogue de demande d'examens
    ui_path = os.path.join(ROOT, "data", "interface.json")
    with open(ui_path, encoding="utf-8") as f:
        ui = json.load(f)
    for cat in ui["bilan"]["categories"]:
        cat["examens"] = [x for x in cat["examens"] if x["id"] not in ("tdmth", "endoscopie")]   # anciennes versions
        have = {x["id"] for x in cat["examens"]}
        for x in NORMAL_AJOUT.get(cat["id"], []):
            if x["id"] not in have:
                cat["examens"].append(x)
    with open(ui_path, "w", encoding="utf-8") as f:
        json.dump(ui, f, ensure_ascii=False, indent=2)
    print("Cas convertis :", made)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Ajoute au fichier de base data/quiz.json les questions écrites sur le téléphone.

Usage : python3 tools/importer-questions-perso.py medics-mes-questions-AAAA-MM-JJ.json
Accepte aussi une sauvegarde de progression (« Exporter ma progression »), qui contient les mêmes questions.
Chaque question reçoit un nouvel id officiel ; `migrations_perso` indique aux téléphones de transférer la
progression de la question perso vers la question officielle et de supprimer la copie perso.
Relancer le script avec le même fichier n'ajoute rien de plus.
"""
import json, os, sys
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "quiz.json")

def lire(path):
    data = json.load(open(path, encoding="utf-8"))
    if data.get("medics") == "questions-perso":
        return [(c["perso_id"], c) for c in data.get("cartes", [])]
    if data.get("medics") == "sauvegarde-quiz":
        out = []
        for q in data.get("perso", []):
            v = (q.get("variantes") or {}).get("libre")
            if v:
                out.append((q["id"], {"perso_id": q["id"], "domaine": q.get("domaine") or "Autre", "sous_theme": q["theme"],
                                      "difficulte": q.get("difficulte") or 2, "source": "Mes questions",
                                      "explication": q.get("explication") or "", "libre": v}))
        return out
    sys.exit("Fichier non reconnu : il doit venir de « Exporter mes questions » ou « Exporter ma progression ».")

def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    nouvelles = lire(sys.argv[1])
    d = json.load(open(PATH, encoding="utf-8"))
    migr = d.setdefault("migrations_perso", {})
    prochain = max([c["id"] for c in d["cartes"]] + d.get("retirer_ids", [])) + 1  # jamais un id retiré
    ajoutees = 0
    for perso_id, c in nouvelles:
        if str(perso_id) in migr:
            continue
        card = {"id": prochain, "domaine": c["domaine"], "sous_theme": c["sous_theme"], "difficulte": c["difficulte"],
                "source": "Mes questions", "lies": [], "a_verifier": False, "explication": c.get("explication", ""),
                "libre": c["libre"]}
        d["cartes"].append(card)
        migr[str(perso_id)] = prochain
        prochain += 1
        ajoutees += 1
    if ajoutees:
        d["version"] += 1
    json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("questions ajoutées :", ajoutees, "; total :", len(d["cartes"]), "; version", d["version"])

main()

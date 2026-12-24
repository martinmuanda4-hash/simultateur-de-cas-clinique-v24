#!/usr/bin/env python3
"""Génère data/doses.json (doses de référence, à valider par un praticien).
Verdicts : b = bon, f = faible (sous-dosage), e = excessif, d = dangereux."""
import json
V={"b":"bon","f":"faible","e":"excessif","d":"dangereux"}
def L(label,v,**k):
    o={"l":label,"v":V[v]}; o.update(k); return o
def K(kg,v,s="",u="mg",**k):
    o={"kg":kg,"u":u,"s":s,"v":V[v]}; o.update(k); return o
def R(attendu,options,note=""):
    r={"attendu":attendu,"options":options}
    if note: r["note"]=note
    return r
M={}
def add(id,nom,adulte=None,enfant=None):
    e={"nom":nom}
    if adulte: e["adulte"]=adulte
    if enfant: e["enfant"]=enfant
    M[id]=e

add("paracetamol","Paracétamol",
 R("1 g toutes les 6 h (maximum 4 g/jour)",[L("500 mg toutes les 6 h","f"),L("1 g toutes les 6 h","b"),L("1 g toutes les 4 h (6 g/jour)","e"),L("2 g toutes les 6 h (8 g/jour)","d")],"Au-delà de 4 g/jour : risque d'hépatite toxique (antidote : N-acétylcystéine)."),
 R("15 mg/kg toutes les 6 h (maximum 60 mg/kg/jour)",[K(5,"f","toutes les 6 h"),K(15,"b","toutes les 6 h"),K(25,"e","toutes les 6 h"),K(40,"d","toutes les 6 h")],"Chez l'enfant la dose se calcule au poids : l'erreur de dose est la première cause d'intoxication."))
add("ibuprofene","Ibuprofène",
 R("400 mg toutes les 8 h, pendant les repas",[L("200 mg toutes les 8 h","f"),L("400 mg toutes les 8 h","b"),L("800 mg toutes les 6 h (3,2 g/jour)","e"),L("1,2 g toutes les 8 h","d")],"Dose maximale 2,4 g/jour ; éviter si insuffisance rénale, ulcère, déshydratation."),
 R("10 mg/kg toutes les 8 h (maximum 30 mg/kg/jour)",[K(5,"f","toutes les 8 h"),K(10,"b","toutes les 8 h"),K(20,"e","toutes les 8 h"),K(30,"d","toutes les 8 h")]))
add("tramadol","Tramadol",
 R("50 à 100 mg toutes les 6 h (maximum 400 mg/jour)",[L("25 mg toutes les 6 h","f"),L("50 à 100 mg toutes les 6 h","b"),L("200 mg toutes les 6 h (800 mg/jour)","e"),L("300 mg toutes les 6 h","d")],"Risque de convulsions et de syndrome sérotoninergique en cas de surdosage."),
 R("1 à 2 mg/kg toutes les 6 h (à partir de 3 ans)",[K(0.5,"f","toutes les 6 h"),K(1.5,"b","toutes les 6 h"),K(4,"e","toutes les 6 h"),K(8,"d","toutes les 6 h")]))
add("morphine","Morphine",
 R("Titration : 2 à 3 mg IV toutes les 5 minutes jusqu'à soulagement",[L("0,5 mg IV unique","f"),L("2 à 3 mg IV toutes les 5 min (titration)","b"),L("10 mg IV en bolus d'emblée","e"),L("20 mg IV en bolus","d")],"On titre toujours la morphine IV : dépression respiratoire en cas de bolus fort."),
 R("0,05 à 0,1 mg/kg IV, titrée",[K(0.02,"f","IV"),K(0.07,"b","IV titrée"),K(0.2,"e","IV"),K(0.4,"d","IV")]))
add("diazepam","Diazépam",
 R("10 mg IV lent (ou 0,15 à 0,3 mg/kg), à répéter une fois",[L("2 mg IV","f"),L("10 mg IV lent","b"),L("20 mg IV en bolus","e"),L("40 mg IV","d")],"Surveiller la respiration : risque d'apnée après injection rapide ou répétée."),
 R("0,3 à 0,5 mg/kg IV lent (0,5 mg/kg par voie rectale)",[K(0.1,"f","IV"),K(0.3,"b","IV lent"),K(0.5,"b","rectal"),K(1,"d","IV")]))
add("midazolam","Midazolam",
 R("10 mg IM (ou 5 mg IV lent), à répéter une fois",[L("2 mg IM","f"),L("10 mg IM","b"),L("20 mg IV en bolus","e"),L("40 mg IV","d")],"Dépresseur respiratoire : matériel d'oxygénation à portée de main."),
 R("0,2 mg/kg IM (maximum 10 mg)",[K(0.05,"f","IM"),K(0.2,"b","IM"),K(0.5,"e","IM"),K(1,"d","IM")]))
add("clonazepam","Clonazépam",
 R("1 mg IV lent, à répéter si besoin",[L("0,25 mg IV","f"),L("1 mg IV lent","b"),L("4 mg IV","e"),L("8 mg IV","d")]),
 R("0,03 mg/kg IV lent",[K(0.005,"f","IV"),K(0.03,"b","IV lent"),K(0.1,"e","IV"),K(0.2,"d","IV")]))
add("phenobarbital","Phénobarbital",
 R("Dose de charge 10 à 15 mg/kg IV lent",[K(2,"f","IV"),K(15,"b","IV lent"),K(30,"e","IV"),K(50,"d","IV")],"Longue demi-vie : surveiller la respiration et l'état de conscience."),
 R("Dose de charge 15 à 20 mg/kg IV lent",[K(5,"f","IV"),K(20,"b","IV lent"),K(35,"e","IV"),K(50,"d","IV")]))
add("phenytoine","Phénytoïne",
 R("15 à 20 mg/kg en perfusion lente (maximum 50 mg/min), sous scope",[K(5,"f","perfusion lente"),K(18,"b","perfusion lente sous scope"),K(30,"e","perfusion lente"),K(18,"d","en bolus IV rapide")],"Un passage trop rapide provoque des troubles du rythme et une hypotension."),
 R("15 à 20 mg/kg en perfusion lente",[K(5,"f","perfusion lente"),K(18,"b","perfusion lente"),K(35,"e","perfusion lente"),K(18,"d","en bolus IV rapide")]))
add("dexamethasone","Dexaméthasone",
 R("4 à 8 mg IV (10 mg toutes les 6 h en cas de méningite bactérienne)",[L("1 mg IV","f"),L("8 mg IV","b"),L("10 mg IV toutes les 6 h (méningite)","b"),L("40 mg IV","e")]),
 R("0,15 mg/kg toutes les 6 h (méningite) ou 0,6 mg/kg une fois (laryngite)",[K(0.05,"f","toutes les 6 h"),K(0.15,"b","toutes les 6 h"),K(0.6,"b","dose unique"),K(2,"e","")]))
add("hydrocortisone","Hydrocortisone",
 R("100 mg IV (puis 100 mg toutes les 6 à 8 h)",[L("25 mg IV","f"),L("100 mg IV","b"),L("500 mg IV","e"),L("1 g IV toutes les 6 h","d")]),
 R("4 mg/kg IV (maximum 100 mg)",[K(1,"f","IV"),K(4,"b","IV"),K(10,"e","IV"),K(20,"d","IV")]))
SAL=("Surveiller la tension et le rythme à chaque remplissage ; réévaluer avant de répéter.")
add("nacl","Sérum salé 0,9 % (remplissage)",
 R("500 mL en 15 à 30 minutes, puis réévaluer",[L("100 mL en 30 min","f"),L("500 mL en 15 à 30 min","b"),L("2 L en 15 min","e"),L("4 L en bolus sans réévaluer","d")],SAL),
 R("20 mL/kg en 15 à 30 minutes, puis réévaluer",[K(5,"f","en 30 min",u="mL"),K(20,"b","en 15 à 30 min",u="mL"),K(40,"e","en bolus",u="mL"),K(80,"d","sans réévaluer",u="mL")],SAL))
add("ringer","Ringer lactate (remplissage)",
 R("500 mL en 15 à 30 minutes, puis réévaluer",[L("100 mL en 30 min","f"),L("500 mL en 15 à 30 min","b"),L("2 L en 15 min","e"),L("4 L en bolus sans réévaluer","d")],SAL),
 R("20 mL/kg en 15 à 30 minutes, puis réévaluer",[K(5,"f","en 30 min",u="mL"),K(20,"b","en 15 à 30 min",u="mL"),K(40,"e","en bolus",u="mL"),K(80,"d","sans réévaluer",u="mL")],SAL))
add("glucose10","Glucosé 10 %",
 R("250 mL IV (hypoglycémie : contrôler la glycémie après 15 min)",[L("50 mL IV","f"),L("250 mL IV","b"),L("1 L en bolus","e")]),
 R("2 à 3 mL/kg IV",[K(0.5,"f","IV",u="mL"),K(2.5,"b","IV",u="mL"),K(10,"e","IV",u="mL")]))
add("furosemide","Furosémide",
 R("40 mg IV (œdème aigu du poumon)",[L("10 mg IV","f"),L("40 mg IV","b"),L("120 mg IV en bolus","e"),L("250 mg IV","d")],"Éviter si hypovolémie : risque de choc et de troubles ioniques."),
 R("1 mg/kg IV",[K(0.2,"f","IV"),K(1,"b","IV"),K(4,"e","IV"),K(10,"d","IV")]))
add("nicardipine","Nicardipine",
 R("Perfusion IV débutée à 5 mg/h, augmentée de 2,5 mg/h toutes les 15 min (maximum 15 mg/h)",[L("1 mg/h","f"),L("5 mg/h puis titration","b"),L("15 mg/h d'emblée","e"),L("5 mg en bolus IV","d")],"Une chute brutale de la pression artérielle expose à l'ischémie cérébrale et cardiaque."))
add("labetalol","Labétalol",
 R("20 mg IV lent, à répéter (40 à 80 mg) toutes les 10 min",[L("5 mg IV","f"),L("20 mg IV lent","b"),L("50 mg IV en bolus","e"),L("100 mg IV en bolus","d")],"Contre-indiqué en cas d'asthme ou de bradycardie."))
add("salbutamol","Salbutamol",
 R("5 mg en nébulisation, à répéter toutes les 20 min si besoin",[L("0,5 mg en nébulisation","f"),L("5 mg en nébulisation","b"),L("15 mg en une nébulisation","e"),L("20 mg en nébulisation","d")],"Surveiller la fréquence cardiaque et la kaliémie en cas de doses répétées."),
 R("2,5 mg (moins de 5 ans) à 5 mg (plus de 5 ans) en nébulisation",[L("1 mg en nébulisation","f",p=[0,100]),L("2,5 mg en nébulisation","b",p=[0,20]),L("5 mg en nébulisation","b",p=[18,100]),L("15 mg en nébulisation","d")]))
add("metoclopramide","Métoclopramide",
 R("10 mg IV lent toutes les 8 h",[L("2 mg IV","f"),L("10 mg IV lent","b"),L("30 mg IV en une fois","e")],"Dose maximale 30 mg/jour : risque de syndrome extrapyramidal."),
 R("0,1 mg/kg IV lent (maximum 3 doses/jour), déconseillé avant 1 an",[K(0.01,"f","IV"),K(0.1,"b","IV lent"),K(0.5,"e","IV")]))
add("ondansetron","Ondansétron",
 R("4 à 8 mg IV lent",[L("1 mg IV","f"),L("4 mg IV lent","b"),L("8 mg IV lent","b"),L("32 mg IV en une fois","d")],"Allongement du QT à forte dose."),
 R("0,1 à 0,15 mg/kg IV (maximum 4 mg)",[K(0.02,"f","IV"),K(0.1,"b","IV"),K(0.5,"e","IV")]))
add("omeprazole","Oméprazole",
 R("40 mg IV ou per os (80 mg en bolus en cas d'hémorragie digestive)",[L("10 mg","f"),L("40 mg","b"),L("80 mg IV en bolus (hémorragie digestive)","b"),L("400 mg IV","e")]),
 R("1 mg/kg/jour",[K(0.1,"f","par jour"),K(1,"b","par jour"),K(5,"e","par jour")]))
add("gluconate_ca","Gluconate de calcium IV",
 R("1 g (10 mL de solution à 10 %) IV lent en 10 minutes, sous scope",[L("100 mg IV","f"),L("1 g IV lent en 10 min","b"),L("3 g IV rapide","e"),L("5 g IV en bolus","d")],"Une injection rapide expose à la bradycardie et à l'arrêt cardiaque."))
add("kayexalate","Kayexalate calcique",
 R("15 g trois fois par jour",[L("1 g par jour","f"),L("15 g trois fois par jour","b"),L("60 g par prise","e")]))
add("aspirine","Aspirine",
 R("Dose de charge 160 à 300 mg, puis 75 à 100 mg/jour",[L("30 mg par jour","f"),L("300 mg en dose de charge","b"),L("100 mg par jour (entretien)","b"),L("3 g par jour","d")],"À doses antalgiques (≥ 500 mg), l'effet antiagrégant n'est pas meilleur et le risque hémorragique augmente."))
add("clopidogrel","Clopidogrel",
 R("Charge 300 mg, puis 75 mg/jour",[L("25 mg par jour","f"),L("300 mg en charge puis 75 mg/jour","b"),L("900 mg en charge","e"),L("300 mg toutes les 6 h","d")]))
add("enoxaparine","Énoxaparine (HBPM)",
 R("Préventif 40 mg/jour SC ; curatif 1 mg/kg toutes les 12 h SC",[L("20 mg par jour SC","f"),L("40 mg par jour SC (préventif)","b"),K(1,"b","toutes les 12 h SC (curatif)"),K(2,"d","toutes les 12 h SC")],"Adapter à la fonction rénale : accumulation si clairance < 30 mL/min."))
add("rosuvastatine","Rosuvastatine",
 R("10 à 20 mg par jour",[L("2,5 mg par jour","f"),L("20 mg par jour","b"),L("80 mg par jour","e")]))
add("atorvastatine","Atorvastatine",
 R("40 à 80 mg par jour (80 mg après un syndrome coronarien aigu)",[L("5 mg par jour","f"),L("40 mg par jour","b"),L("80 mg par jour","b"),L("320 mg par jour","e")]))
add("artesunate","Artésunate IV",
 R("2,4 mg/kg IV à H0, H12, H24 puis une fois par jour",[K(1.2,"f","IV à H0, H12, H24"),K(2.4,"b","IV à H0, H12, H24"),K(5,"e","IV à H0, H12, H24"),K(10,"d","IV")],"Sous-doser un paludisme grave favorise l'échec et la résistance."),
 R("3 mg/kg IV si moins de 20 kg, 2,4 mg/kg si plus de 20 kg, à H0, H12, H24",[K(1.2,"f","IV"),K(3,"b","IV (moins de 20 kg)",p=[0,20]),K(2.4,"b","IV (plus de 20 kg)",p=[20,100]),K(6,"e","IV")]))
add("quinine","Quinine IV",
 R("Dose de charge 20 mg/kg en 4 h puis 10 mg/kg toutes les 8 h en perfusion de 4 h",[K(5,"f","toutes les 8 h, perfusion de 4 h"),K(10,"b","toutes les 8 h, perfusion de 4 h"),K(20,"b","en charge, perfusion de 4 h"),K(10,"d","en IV direct rapide")],"Jamais en IV rapide : troubles du rythme, hypoglycémie."),
 R("10 mg/kg toutes les 8 h en perfusion de 4 h",[K(3,"f","toutes les 8 h"),K(10,"b","toutes les 8 h, perfusion de 4 h"),K(20,"e","toutes les 8 h"),K(10,"d","en IV direct rapide")]))
add("artemether","Artéméther-luméfantrine",
 R("4 comprimés par prise, 2 prises par jour pendant 3 jours (6 prises au total)",[L("1 comprimé une fois par jour","f"),L("4 comprimés par prise, 2 prises/jour, 3 jours","b"),L("4 comprimés par prise, 3 prises/jour, 5 jours","e")]),
 R("Selon le poids, 2 prises par jour pendant 3 jours : 1 cp (5-14 kg), 2 cp (15-24 kg), 3 cp (25-34 kg), 4 cp (35 kg et plus)",[L("1 comprimé par prise","b",p=[5,14]),L("2 comprimés par prise","b",p=[15,24]),L("3 comprimés par prise","b",p=[25,34]),L("4 comprimés par prise","b",p=[35,200])]))
add("amoxicilline","Amoxicilline",
 R("1 g toutes les 8 h",[L("250 mg toutes les 8 h","f"),L("1 g toutes les 8 h","b"),L("3 g toutes les 8 h","e")]),
 R("25 à 30 mg/kg toutes les 8 h (80 à 100 mg/kg/jour)",[K(10,"f","toutes les 8 h"),K(30,"b","toutes les 8 h"),K(100,"d","toutes les 8 h")]))
add("amoxclav","Amoxicilline-acide clavulanique",
 R("1 g (amoxicilline) toutes les 8 h",[L("500 mg toutes les 12 h","f"),L("1 g toutes les 8 h","b"),L("3 g toutes les 8 h","e")]),
 R("25 à 30 mg/kg d'amoxicilline toutes les 8 h",[K(10,"f","toutes les 8 h"),K(30,"b","toutes les 8 h"),K(80,"e","toutes les 8 h")]))
add("ceftriaxone","Ceftriaxone IV",
 R("1 à 2 g par jour (2 g toutes les 12 h en cas de méningite)",[L("250 mg par jour","f"),L("1 g par jour","b"),L("2 g toutes les 12 h (méningite)","b"),L("4 g toutes les 6 h","d")]),
 R("50 mg/kg par jour (100 mg/kg/jour en cas de méningite)",[K(10,"f","par jour"),K(50,"b","par jour"),K(100,"b","par jour (méningite)"),K(250,"e","par jour")]))
add("cefotaxime","Céfotaxime IV",
 R("1 à 2 g toutes les 8 h (méningite : 2 g toutes les 6 h)",[L("250 mg toutes les 8 h","f"),L("1 à 2 g toutes les 8 h","b"),L("2 g toutes les 6 h (méningite)","b"),L("8 g toutes les 6 h","d")]),
 R("50 mg/kg toutes les 6 à 8 h",[K(10,"f","toutes les 8 h"),K(50,"b","toutes les 6 à 8 h"),K(150,"e","toutes les 6 h")]))
add("gentamicine","Gentamicine",
 R("3 à 5 mg/kg en une injection par jour (surveiller la fonction rénale)",[K(1,"f","par jour"),K(5,"b","en une injection par jour"),K(3,"e","toutes les 8 h (9 mg/kg/jour)"),K(10,"d","par jour")],"Néphrotoxique et ototoxique : une seule injection par jour."),
 R("5 à 7,5 mg/kg en une injection par jour",[K(1,"f","par jour"),K(6,"b","en une injection par jour"),K(15,"e","par jour")]))
add("metronidazole","Métronidazole",
 R("500 mg IV ou per os toutes les 8 h",[L("100 mg toutes les 8 h","f"),L("500 mg toutes les 8 h","b"),L("1,5 g toutes les 8 h","e")]),
 R("7,5 mg/kg toutes les 8 h",[K(2,"f","toutes les 8 h"),K(7.5,"b","toutes les 8 h"),K(30,"e","toutes les 8 h")]))
add("ciprofloxacine","Ciprofloxacine",
 R("400 mg IV (500 mg per os) toutes les 12 h",[L("100 mg toutes les 12 h","f"),L("400 mg IV toutes les 12 h","b"),L("1,5 g toutes les 12 h","e")],"Déconseillée chez l'enfant et la femme enceinte."))
add("azithromycine","Azithromycine",
 R("500 mg par jour pendant 3 jours",[L("100 mg par jour","f"),L("500 mg par jour pendant 3 jours","b"),L("2 g par jour","e")]),
 R("10 mg/kg par jour pendant 3 jours",[K(2,"f","par jour"),K(10,"b","par jour, 3 jours"),K(30,"e","par jour")]))
# Urgences
add("adrenaline","Adrénaline (anaphylaxie)",
 R("0,5 mg IM (0,5 mL de la solution à 1 mg/mL), face antéro-externe de la cuisse, à répéter après 5 à 15 min",[L("0,1 mg IM","f"),L("0,5 mg IM","b"),L("1 mg IM d'emblée","e"),L("5 mg IM (erreur ×10)","d")],"Erreur classique : confondre les dilutions (1 mg/mL en IM, 0,1 mg/mL en IV). Une dose IV directe de 5 mg est mortelle."),
 R("0,01 mg/kg IM (maximum 0,5 mg)",[K(0.001,"f","IM"),K(0.01,"b","IM"),K(0.03,"e","IM"),K(0.1,"d","IM (erreur ×10)")]))
add("tranexamique","Acide tranexamique",
 R("1 g IV en 10 minutes, puis 1 g sur 8 heures",[L("100 mg IV","f"),L("1 g IV en 10 min","b"),L("3 g IV en bolus","e"),L("6 g IV","d")]),
 R("15 mg/kg IV lent",[K(3,"f","IV"),K(15,"b","IV lent"),K(60,"e","IV")]))
add("glucose30","Glucose 30 % IV",
 R("50 mL IV (15 g), à répéter jusqu'à 100 mL ; recontrôler la glycémie",[L("10 mL IV","f"),L("50 mL IV","b"),L("250 mL IV en bolus","e")]),
 R("1 mL/kg IV (0,3 g/kg) ou 3 mL/kg de glucosé à 10 %",[K(0.2,"f","IV",u="mL"),K(1,"b","IV",u="mL"),K(5,"e","IV",u="mL")]))
add("sucre_oral","Resucrage par voie orale",
 R("15 g de sucre (3 morceaux ou une demi-canette de boisson sucrée), à répéter après 15 min",[L("1 morceau (5 g)","f"),L("3 morceaux (15 g)","b"),L("10 morceaux (50 g) d'un coup","e")]),
 R("0,3 g/kg de sucre (soit environ 1 morceau pour 15 kg)",[K(0.1,"f","de sucre",u="g"),K(0.3,"b","de sucre",u="g"),K(1,"e","de sucre",u="g")]))

# ---- Alignement sur « Quelques doses pédiatriques usuelles pour stagiaire en médecine » (Cliniques universitaires de Kinshasa) ----
SRC="clinique"
def ped(id,attendu,options,note=""):
    r=R(attendu,options,note); r["source"]=SRC; M[id]["enfant"]=r
ped("paracetamol","15 à 20 mg/kg par prise, 4 prises maximum par jour",[K(7,"f","par prise"),K(15,"b","par prise"),K(20,"b","par prise"),K(30,"e","par prise"),K(50,"d","par prise")],"Au-delà de 4 prises par jour, risque d'hépatite toxique.")
ped("ibuprofene","5 à 10 mg/kg par prise, 3 prises maximum par jour",[K(2.5,"f","par prise"),K(5,"b","par prise"),K(10,"b","par prise"),K(20,"e","par prise"),K(30,"d","par prise")])
ped("morphine","0,1 à 0,2 mg/kg IV en bolus toutes les 2 à 4 h (continu : 0,01 à 0,04 mg/kg/h)",[K(0.02,"f","IV"),K(0.1,"b","IV toutes les 2 à 4 h"),K(0.2,"b","IV toutes les 2 à 4 h"),K(0.5,"d","IV")],"Dose du document de la clinique ; surveiller la respiration.")
ped("diazepam","0,3 mg/kg IV dilué, ou 0,5 mg/kg par voie rectale",[K(0.1,"f","IV"),K(0.3,"b","IV dilué"),K(0.5,"b","par voie rectale"),K(1,"d","IV")])
ped("midazolam","0,05 à 0,2 mg/kg IV direct lent",[K(0.01,"f","IV"),K(0.1,"b","IV direct lent"),K(0.2,"b","IV direct lent"),K(0.5,"e","IV"),K(1,"d","IV")])
ped("phenobarbital","Dose d'attaque 10 à 15 mg/kg ; entretien 3 à 5 mg/kg/jour",[K(3,"f","en dose d'attaque"),K(10,"b","en dose d'attaque"),K(15,"b","en dose d'attaque"),K(30,"e","en dose d'attaque"),K(50,"d","en dose d'attaque")])
ped("dexamethasone","Méningite : 0,15 mg/kg toutes les 6 h ; autres indications : 0,25 à 0,5 mg/kg toutes les 12 h",[K(0.05,"f","toutes les 6 h"),K(0.15,"b","toutes les 6 h (méningite)"),K(0.4,"b","toutes les 12 h (autres indications)"),K(2,"e","")])
ped("hydrocortisone","5 mg/kg par prise, 3 prises maximum par jour",[K(1,"f","par prise"),K(5,"b","par prise"),K(10,"e","par prise"),K(20,"d","par prise")])
ped("salbutamol","0,01 à 0,03 mL/kg de solution à 0,5 % par aérosol, à répéter toutes les 20 min",[K(0.003,"f","de solution à 0,5 %",u="mL"),K(0.02,"b","de solution à 0,5 % par aérosol",u="mL"),K(0.1,"e","de solution à 0,5 %",u="mL"),K(0.3,"d","de solution à 0,5 %",u="mL")])
ped("ondansetron","0,2 mg/kg par prise",[K(0.05,"f","par prise"),K(0.2,"b","par prise"),K(0.6,"e","par prise"),K(1,"d","par prise")])
ped("omeprazole","1 à 2 mg/kg/jour, sans dépasser 20 à 40 mg/jour",[K(0.2,"f","par jour"),K(1,"b","par jour"),K(2,"b","par jour"),K(5,"e","par jour")])
ped("furosemide","1 mg/kg",[K(0.2,"f","IV"),K(1,"b","IV"),K(4,"e","IV"),K(10,"d","IV")])
ped("amoxicilline","Voie orale : 30 à 50 mg/kg/jour en 2-3 prises ; IV : 100 à 200 mg/kg/jour en 3 prises",[K(10,"f","par jour"),K(40,"b","par jour en 2-3 prises (voie orale)"),K(150,"b","par jour en 3 prises (IV)"),K(300,"e","par jour")])
ped("amoxclav","Voie orale : 25 à 50 mg/kg/jour en 3 prises (selon l'amoxicilline) ; IV : 100 mg/kg/jour en 3 prises",[K(10,"f","par jour"),K(40,"b","par jour en 3 prises (voie orale)"),K(100,"b","par jour en 3 prises (IV)"),K(200,"e","par jour")])
ped("ceftriaxone","50 à 100 mg/kg/jour en 1 à 2 prises",[K(10,"f","par jour"),K(50,"b","par jour"),K(100,"b","par jour"),K(250,"e","par jour")])
ped("cefotaxime","100 à 200 mg/kg/jour IV en 3 à 4 prises",[K(30,"f","par jour"),K(100,"b","par jour"),K(200,"b","par jour"),K(400,"e","par jour")])
ped("gentamicine","3 à 5 mg/kg/jour en une seule prise",[K(1,"f","par jour"),K(3,"b","par jour, une prise"),K(5,"b","par jour, une prise"),K(15,"e","par jour")],"Néphrotoxique et ototoxique : une seule injection par jour.")
ped("metronidazole","30 mg/kg/jour en 3 prises (10 mg/kg toutes les 8 h)",[K(2,"f","toutes les 8 h"),K(10,"b","toutes les 8 h"),K(30,"e","toutes les 8 h")])
ped("azithromycine","15 à 20 mg/kg/jour en une prise",[K(3,"f","par jour"),K(15,"b","par jour"),K(20,"b","par jour"),K(40,"e","par jour")])
ped("ciprofloxacine","20 mg/kg/jour en 2 prises (usage limité chez l'enfant)",[K(5,"f","par jour"),K(20,"b","par jour en 2 prises"),K(60,"e","par jour")])
M["artemether"]["enfant"]["attendu"]="4 mg/kg/jour d'artéméther en 2 prises, soit selon le poids : 1 cp (5-14 kg), 2 cp (15-24 kg), 3 cp (25-34 kg), 4 cp (35 kg et plus) par prise"
M["artemether"]["enfant"]["source"]=SRC
M["artesunate"]["enfant"]["source"]=SRC
M["quinine"]["enfant"]["source"]=SRC
M["quinine"]["enfant"]["note"]="Quinine sel : 30 mg/kg/jour en 3 prises, dans 5 mL/kg de glucosé 5 % pendant 4 h, avec une pause de 8 h."

USAGE={
"paracetamol":"fièvre et douleur","ibuprofene":"fièvre, douleur et inflammation","tramadol":"douleur modérée","morphine":"douleur sévère",
"diazepam":"convulsions en cours","midazolam":"convulsions en cours","clonazepam":"convulsions","phenobarbital":"convulsions, surtout chez le nouveau-né",
"phenytoine":"état de mal épileptique","dexamethasone":"méningite bactérienne, laryngite, œdème","hydrocortisone":"choc, anaphylaxie, insuffisance surrénale",
"nacl":"choc et déshydratation (remplissage)","ringer":"choc et déshydratation (remplissage)","glucose10":"hypoglycémie du nouveau-né et de l'enfant",
"furosemide":"surcharge (œdème aigu du poumon, insuffisance cardiaque)","nicardipine":"urgence hypertensive","labetalol":"urgence hypertensive",
"salbutamol":"crise d'asthme et bronchospasme","metoclopramide":"nausées et vomissements","ondansetron":"vomissements",
"omeprazole":"reflux, ulcère, protection gastrique","gluconate_ca":"hyperkaliémie, hypocalcémie","kayexalate":"hyperkaliémie",
"aspirine":"antiagrégant (infarctus, AVC ischémique)","clopidogrel":"antiagrégant (syndrome coronarien)","enoxaparine":"prévention et traitement de la thrombose",
"rosuvastatine":"baisse du cholestérol","atorvastatine":"baisse du cholestérol","artesunate":"paludisme grave","quinine":"paludisme grave (alternative à l'artésunate)",
"artemether":"paludisme simple","amoxicilline":"infections respiratoires et ORL à germes sensibles","amoxclav":"infections ORL, respiratoires, urinaires résistantes",
"ceftriaxone":"méningite, septicémie, infections graves","cefotaxime":"méningite, septicémie du nouveau-né","gentamicine":"septicémie (en association)",
"metronidazole":"amibiase, infections à anaérobies","ciprofloxacine":"infections urinaires et digestives résistantes","azithromycine":"infections respiratoires atypiques, typhoïde, choléra",
"adrenaline":"anaphylaxie et arrêt cardiaque","tranexamique":"hémorragie","glucose30":"hypoglycémie sévère","sucre_oral":"hypoglycémie chez le patient conscient"}
for k,v in USAGE.items(): M[k]["usage"]=v
json.dump({"version":1,"statut":"A valider par un praticien avant usage pedagogique","points":{"bon":2,"faible":0,"excessif":-2,"dangereux":-5},"medicaments":M},open("data/doses.json","w"),ensure_ascii=False,indent=1)
print(len(M),"rules")

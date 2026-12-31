"""Readable hospital names. The federal file stores them in capitals."""

import re

KEEP = {"OSF", "UCSF", "HCA", "NYC", "UT", "LBJ", "NYU", "SUNY", "CHI", "II", "VA", "MD"}
SMALL = {"of", "and", "the", "at", "for"}
FIX = {  # fmt: skip
    "BELOVED COMMUNITY FAMILY WELLNESS SATELLITE HEALTH CENTER": "Beloved Community Family Wellness",
    "LCHC AT OLIVE BRANCH MISSION - PULLMAN": "LCHC at Olive Branch Mission, Pullman",
    "UCHICAGO MEDICINE ADVENTHEALTH LA GRANGE": "UChicago Medicine AdventHealth La Grange",
    "UCHICAGO MEDICINE ADVENTHEALTH HINSDALE": "UChicago Medicine AdventHealth Hinsdale",
    "INGALLS MEMORIAL HOSPITAL": "Ingalls Memorial Hospital",
    "OSF LITTLE COMPANY OF MARY MEDICAL CENTER": "Little Company of Mary",
    "ADVOCATE CHRIST HOSPITAL & MEDICAL CENTER": "Advocate Christ Medical Center",
    "FRANCISCAN HEALTH OLYMPIA & CHICAGO HEIGHTS": "Franciscan Health Olympia Fields",
    "METROSOUTH MEDICAL CENTER": "MetroSouth Medical Center",
    "ADVOCATE SOUTH SUBURBAN HOSPITAL": "Advocate South Suburban Hospital",
    "JOHN H STROGER JR HOSPITAL": "John H. Stroger Jr. Hospital",
    "MACNEAL  HOSPITAL": "MacNeal Hospital",
    "WOMANS HOSPITAL OF TEXAS,THE": "Woman's Hospital of Texas",
    "MEMORIAL HERMANN HOSPITAL SYSTEM": "Memorial Hermann Greater Heights",
    "HARRIS HEALTH": "Ben Taub Hospital",
    "COMMUNITY REGIONAL MEDICAL CENTER-FRESNO": "Community Regional Medical Center",
    "KAISER FOUNDATION HOSPITAL - FRESNO": "Kaiser Permanente Fresno",
    "ST. AGNES MEDICAL CENTER": "Saint Agnes Medical Center",
    "KAISER FOUNDATION HOSPITAL - SAN FRANCISCO": "Kaiser Permanente San Francisco",
    "CALIFORNIA PACIFIC MEDICAL CENTER - DAVIES CAMPUS HOSPITAL": "CPMC Davies Campus",
    "CALIFORNIA PACIFIC MEDICAL CENTER - VAN NESS CAMPUS": "CPMC Van Ness Campus",
    "CALIFORNIA PACIFIC MEDICAL CENTER - MISSION BERNAL CAMPUS": "CPMC Mission Bernal Campus",
    "PRISCILLA CHAN & MARK ZUCKERBERG SAN FRANCISCO GENERAL HOSPITAL & TRAUMA CENTER": "Zuckerberg San Francisco General",
    "UCSF HEALTH - ST. MARY'S HOSPITAL": "UCSF Health St. Mary's Hospital",
    "UCSF MEDICAL CENTER": "UCSF Parnassus",
    "UCSF MEDICAL CENTER AT MISSION BAY": "UCSF Mission Bay",
    "Montefiore Medical Center - Henry & Lucy Moses Div": "Montefiore Moses Campus",
    "Montefiore Med Center - Jack D Weiler Hosp of A Einstein College Div": "Montefiore Weiler Campus",
    "Montefiore Medical Center - Montefiore Westchester Square": "Montefiore Westchester Square",
    "Montefiore Medical Center-Wakefield Hospital": "Montefiore Wakefield Campus",
    "Brooklyn Hospital Center - Downtown Campus": "The Brooklyn Hospital Center",
    "New York-Presbyterian/Lower Manhattan Hospital": "NewYork-Presbyterian Lower Manhattan",
    "New York-Presbyterian Hospital - New York Weill Cornell Center": "NewYork-Presbyterian Weill Cornell",
    "New York-Presbyterian Hospital - Columbia Presbyterian Center": "NewYork-Presbyterian Columbia",
    "New York-Presbyterian Hospital - Allen Hospital": "NewYork-Presbyterian Allen Hospital",
    "NewYork-Presbyterian/Queens": "NewYork-Presbyterian Queens",
    "NYU Langone Hospital - Joseph S. and Diane H. Steinberg Ambulatory Care Center": "NYU Langone Cobble Hill",
    "NYU Langone Hospitals": "NYU Langone Tisch Hospital",
    "Mount Sinai Hospital - Mount Sinai Hospital of Queens": "Mount Sinai Queens",
    "Staten Island University Hosp-North": "Staten Island University Hospital North",
    "St Johns Episcopal Hospital So Shore": "St. John's Episcopal Hospital",
    "AMITA HEALTH RESURRECTION MEDICAL CENTER": "Resurrection Medical Center",
}


def pretty(name):
    if name.upper() in FIX:
        return FIX[name.upper()]
    if name in FIX:
        return FIX[name]
    if name.upper().startswith("BAYLOR ST LUKE"):
        return "Baylor St. Luke's Medical Center"
    if name != name.upper():
        return name  # the New York list is already written normally
    name = re.sub(r"\s+\d$", "", re.sub(r"\s+", " ", name)).strip()
    out = []
    for i, w in enumerate(name.split(" ")):
        if w in KEEP:
            out.append(w)
        elif i and w.lower() in SMALL:
            out.append(w.lower())
        else:
            out.append("-".join(p[:1] + p[1:].lower() for p in w.split("-")))
    text = " ".join(out)
    text = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m[1].upper(), text)
    return re.sub(r"\bSt\b(?!\.)", "St.", text)

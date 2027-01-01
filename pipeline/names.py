"""Readable hospital names. The federal file stores them in capitals."""

import re

KEEP = {"AHMC", "JFK", "OSF", "UCSF", "HCA", "NYC", "UT", "LBJ", "NYU", "SUNY", "CHI", "II", "VA", "MD"}
SMALL = {"of", "and", "the", "at", "for"}
FIX = {  # fmt: skip
    "BELOVED COMMUNITY FAMILY WELLNESS SATELLITE HEALTH CENTER": "Beloved Community Family Wellness",
    "LCHC AT OLIVE BRANCH MISSION - PULLMAN": "LCHC at Olive Branch Mission, Pullman",
    "UCHICAGO MEDICINE ADVENTHEALTH LA GRANGE": "UChicago Medicine AdventHealth La Grange",
    "UCHICAGO MEDICINE ADVENTHEALTH HINSDALE": "UChicago Medicine AdventHealth Hinsdale",
    "INGALLS MEMORIAL HOSPITAL": "Ingalls Memorial Hospital",
    "OSF LITTLE COMPANY OF MARY MEDICAL CENTER": "Little Company of Mary",
    "ADVOCATE CHRIST HOSPITAL & MEDICAL CENTER": "Advocate Christ Medical Center",
    "FRANCISCAN HEALTH OLYMPIA & CHICAGO HEIGHTS": "Olympia Fields Hospital",
    "PALOS COMMUNITY HOSPITAL": "Palos Hospital",
    "NORTHSHORE UNIVERSITY HEALTHSYSTEM - EVANSTON HOSPITAL": "Evanston Hospital",
    "PRESENCE SAINTS MARY AND ELIZABETH MEDICAL CENTER": "Saint Mary of Nazareth Hospital",
    "PRESENCE SAINT JOSEPH HOSPITAL - CHICAGO": "Ascension Saint Joseph in Chicago",
    "ALEXIAN BROTHERS MEDICAL CENTER 1": "Ascension Alexian Brothers",
    "ST ALEXIUS MEDICAL CENTER": "Ascension Saint Alexius",
    "METHODIST HOSPITAL OF CHICAGO": "Thorek Memorial Hospital Andersonville",
    "METROSOUTH MEDICAL CENTER": "MetroSouth Medical Center",
    "ADVOCATE SOUTH SUBURBAN HOSPITAL": "Advocate South Suburban Hospital",
    "JOHN H STROGER JR HOSPITAL": "John H. Stroger Jr. Hospital",
    "MACNEAL  HOSPITAL": "MacNeal Hospital",
    "COMMUNITY HOSPITAL": "Community Hospital in Munster",
    "COPLEY MEMORIAL HOSPITAL": "Rush Copley Medical Center",
    "ELMHURST MEMORIAL HOSPITAL": "Elmhurst Hospital",
    "MERCY HARVARD HOSPITAL": "Mercyhealth Hospital in Harvard",
    "MERCYHEALTH HOSPITAL & PHYSICIAN CLINIC-CRYSTAL LA": "Mercyhealth Hospital in Crystal Lake",
    "METHODIST HOSPITALS INC": "Methodist Hospitals Northlake Campus",
    "NORTHWESTERN LAKE FOREST HOSPITAL": "Northwestern Medicine Lake Forest Hospital",
    "NORTHWESTERN MEDICINE CENTRAL DUPAGE HOSPITAL": "Northwestern Medicine Central DuPage Hospital",
    "NORTHWESTERN MEDICINE DELNOR COMMUNITY HOSPITAL": "Northwestern Medicine Delnor Hospital",
    "NORTHWESTERN MEDICINE MCHENRY": "Northwestern Medicine McHenry Hospital",
    "PRESENCE MERCY MEDICAL CENTER": "Mercy Medical Center in Aurora",
    "SAINT JOSEPH HOSPITAL-ELGIN": "Saint Joseph Hospital in Elgin",
    "SAINT JOSEPH MEDICAL CENTER": "Saint Joseph Medical Center in Joliet",
    "SILVER CROSS HOSPITAL  AND MEDICAL CENTERS": "Silver Cross Hospital",
    "ST CATHERINE HOSPITAL INC": "St. Catherine Hospital",
    "ST MARY MEDICAL CENTER INC": "St. Mary Medical Center in Hobart",
    "UCHICAGO MEDICINE ADVENTHEALTH BOLINGBROOK": "UChicago Medicine AdventHealth Bolingbrook",
    "UCHICAGO MEDICINE ADVENTHEALTH GLENOAKS": "UChicago Medicine AdventHealth GlenOaks",
    "UCHICAGO MEDICINE NORTHWEST INDIANA": "UChicago Medicine Crown Point",
    "CHI ST LUKE'S HEALTH BRAZOSPORT": "CommonSpirit St. Luke's Hospital Brazosport",
    "ST LUKE'S SUGAR LAND HOSPITAL": "CommonSpirit St. Luke's Hospital Sugar Land",
    "ST LUKE'S THE WOODLANDS HOSPITAL": "CommonSpirit St. Luke's Hospital The Woodlands",
    "HOUSTON METHODIST SUGARLAND HOSPITAL": "Houston Methodist Sugar Land Hospital",
    "HOUSTON METHODIST THE WOODLANDS HOSPITAL": "Houston Methodist The Woodlands Hospital",
    "OAKBEND MEDICAL CENTER": "OakBend Medical Center Jackson Street",
    "UNIVERSITY OF TEXAS MEDICAL BRANCH GALVESTON": "UTMB Health Galveston",
    "ST LUKE'S PATIENTS MEDICAL CENTER": "CommonSpirit St. Luke's Hospital Pasadena",
    "ST LUKE'S HOSPITAL AT THE VINTAGE": "CommonSpirit St. Luke's Hospital Vintage",
    "MEMORIAL HERMANN MEMORIAL CITY HOSPITAL": "Memorial Hermann Memorial City Medical Center",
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
    "UCSF HEALTH - ST. MARY'S HOSPITAL": "UCSF Health Stanyan Hospital",
    "UCSF MEDICAL CENTER": "UCSF Parnassus",
    "KAISER FOUNDATION HOSPITAL - SOUTH SAN FRANCISCO": "Kaiser Permanente South San Francisco",
    "KAISER FOUNDATION HOSPITAL - REDWOOD CITY": "Kaiser Permanente Redwood City",
    "MILLS-PENINSULA MEDICAL CENTER": "Sutter Mills Peninsula Medical Center",
    "CAREPOINT HEALTH - BAYONNE MEDICAL CENTER": "Bayonne University Hospital",
    "CAREPOINT HEALTH-HOBOKEN UNIVERSITY MEDICAL CENTER": "Hoboken University Hospital",
    "CAREWELL HEALTH MEDICAL CENTER": "CareWell Health Medical Center",
    "ENGLEWOOD HOSPITAL AND MEDICAL CENTER": "Englewood Hospital",
    "HACKENSACK MERIDIAN HEALTH PASCACK VALLEY MEDICAL": "Hackensack Meridian Pascack Valley Medical Center",
    "HACKENSACK MERIDIAN MOUNTAINSIDE MEDICAL": "Hackensack Meridian Mountainside Medical Center",
    "HUDSON REGIONAL HOSPITAL": "Secaucus University Hospital",
    "PALISADES MEDICAL CENTER": "Hackensack Meridian Palisades Medical Center",
    "RARITAN BAY MEDICAL CENTER": "Hackensack Meridian Raritan Bay Medical Center",
    "ROBERT WOOD JOHNSON UNIVERSITY HOSPITAL": "Robert Wood Johnson University Hospital New Brunswick",
    "ROBERT WOOD JOHNSON UNIVERSITY HOSPITAL AT RAHWAY": "Robert Wood Johnson University Hospital Rahway",
    "THE UNIVERSITY HOSPITAL": "University Hospital in Newark",
    "UNIVERSITY MEDICAL CENTER OF PRINCETON AT PLAINSBORO": "Penn Medicine Princeton Medical Center",
    "VALLEY HOSPITAL": "The Valley Hospital",
    "New York-Presbyterian Westchester": "NewYork-Presbyterian Westchester",
    "NewYork-Presbyterian/Hudson Valley Hospital": "NewYork-Presbyterian Hudson Valley Hospital",
    "SJRH - Dobbs Ferry Pavillion": "St. John's Riverside Hospital in Dobbs Ferry",
    "SJRH - St Johns Division": "St. John's Riverside Hospital in Yonkers",
    "South Nassau Communities Hospital Off-Campus Emergency Department": "Mount Sinai South Nassau at Long Beach",
    "St. Joseph's Medical Center": "Saint Joseph's Medical Center in Yonkers",
    "White Plains Hospital Center": "White Plains Hospital",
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
        return "Baylor St. Luke's Bertner Campus"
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

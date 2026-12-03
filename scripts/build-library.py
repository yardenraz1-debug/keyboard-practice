#!/usr/bin/env python3
"""Build src/data/library.json: the searchable catalog of free piano scores the app can open.

Sources (cloned locally first, see the paths below), only collections with a clear free license:
- musetrainer/library: piano MusicXML marked public domain (MuseTrainer).
- craigsapp/{mozart,haydn}-piano-sonatas, scarlatti-keyboard-sonatas, joplin: Humdrum, CC BY-NC-SA 4.0 (Craig Stuart Sapp).
Left out on purpose: collections without a stated license (all rights reserved by default) or with
"rights reserved" in their files (e.g. Beethoven sonatas, Chopin preludes/mazurkas, Bach WTC).

Usage: python3 scripts/build-library.py /path/to/clones
"""
import html, json, os, re, sys, zipfile

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/lib"
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "data", "library.json")

KERN = [
    # repo dir, GitHub repo, branch
    ("mozart-piano-sonatas", "craigsapp/mozart-piano-sonatas", "main"),
    ("haydn-piano-sonatas", "craigsapp/haydn-piano-sonatas", "master"),
    ("scarlatti-keyboard-sonatas", "craigsapp/scarlatti-keyboard-sonatas", "main"),
    ("joplin", "craigsapp/joplin", "main"),
]
KERN_LICENSE = "CC BY-NC-SA 4.0 · Craig Stuart Sapp"
MT_LICENSE = "Public domain · MuseTrainer / MuseScore"

COMPOSERS_HE = {
    "mozart": "מוצרט", "haydn": "היידן", "scarlatti": "סקרלטי", "joplin": "ג'ופלין", "beethoven": "בטהובן",
    "bach": "באך", "chopin": "שופן", "debussy": "דביסי", "satie": "סאטי", "liszt": "ליסט", "schubert": "שוברט",
    "pachelbel": "פכלבל", "tchaikovsky": "צ'ייקובסקי", "brahms": "ברהמס", "rimsky": "רימסקי-קורסקוב",
    "handel": "הנדל", "paganini": "פגניני", "petzold": "פצולד", "monti": "מונטי", "leontovych": "לאונטוביץ'",
    "massenet": "מסנה", "elgar": "אלגר", "grieg": "גריג", "vivaldi": "ויוואלדי", "schumann": "שומאן",
    "mendelssohn": "מנדלסון", "clementi": "קלמנטי", "burgmuller": "בורגמילר", "czerny": "צ'רני",
}

# English words in titles -> Hebrew words she might type.
TITLE_HE = [
    (r"elise", "לאליזה פיר אליזה"), (r"moonlight", "אור ירח סונטת אור הירח"), (r"clair[e]? de lune", "אור ירח קלר דה לון"),
    (r"canon", "קאנון"), (r"turca|turkish|turque", "מארש טורקי רונדו אלה טורקה"), (r"nocturne", "נוקטורן"),
    (r"pr[eé]?lude|prlude", "פרלוד"), (r"fug(ue|a)", "פוגה"), (r"waltz|valse", "ואלס"), (r"sonat[ae]", "סונטה"),
    (r"minuet|menuet", "מינואט"), (r"\brag\b|rag$|ragtime", "רגטיים רג"), (r"entertainer", "האנטרטיינר"),
    (r"happy birthday", "יום הולדת שמח"), (r"ode to joy", "אודה לשמחה"), (r"swan lake", "אגם הברבורים"),
    (r"ave maria", "אווה מריה"), (r"gymnop", "ג'ימנופדי"), (r"gnossienne", "גנוסיין"), (r"bumblebee", "טיסת הדבורה"),
    (r"sugar plum", "פיית הסוכר מפצח האגוזים"), (r"carol of the bells", "קרול הפעמונים"), (r"greensleeves", "גרינסליבס"),
    (r"bella ciao", "בלה צ'או"), (r"hungarian", "ריקוד הונגרי"), (r"liebestraum", "חלום אהבה"), (r"lacrimosa", "לקרימוזה רקוויאם"),
    (r"campanella", "לה קמפנלה"), (r"flowers", "ואלס הפרחים"), (r"toccata", "טוקטה"), (r"\bair\b", "אריה"),
    (r"serenade|standchen", "סרנדה"), (r"symphony", "סימפוניה"), (r"variation", "וריאציות"), (r"twinkle", "כוכב קטן נצנץ"),
    (r"arabesque", "ערבסק"), (r"ballade", "בלדה"), (r"path[eé]tique", "פתטיק"), (r"march|marche|marcia", "מארש"),
    (r"spring", "אביב"), (r"mazurka", "מזורקה"), (r"passacaglia", "פסקליה"), (r"czardas|csardas", "צ'רדש"),
    (r"maple leaf", "מייפל ליף"), (r"allegro", "אלגרו"), (r"andante", "אנדנטה"), (r"adagio", "אדג'ו"), (r"rondo", "רונדו"),
    (r"mariage", "נישואי אהבה"), (r"swan", "ברבור"), (r"danse|dance", "ריקוד"),
]

ROMAN = ["", "I", "II", "III", "IV", "V", "VI"]

# MuseTrainer files that are modern pieces still under copyright, wrongly marked public domain there
# ("Mariage d'Amour"/"Spring Waltz" by Paul de Senneville, "Hungarian Sonata" by Clayderman, Luo Ni's "G minor Bach").
EXCLUDE = re.compile(r"mariage|spring_waltz|hungarian_sonata|g_minor_bach", re.I)
# A "composer" that is really an arranger or empty.
NOT_COMPOSER = re.compile(r"arr\.|arranged|unknown|_", re.I)
EASY = re.compile(r"easy|beginner|einfach|simple|happy birthday", re.I)

# Composer for MuseTrainer files that don't say (by words in the title).
GUESS = [
    (r"elise|moonlight|path[eé]tique|ode to joy|danse villageoise", "Ludwig van Beethoven"),
    (r"turca|k\. ?545|k\. ?331|lacrimosa|sonata no\. 16", "Wolfgang Amadeus Mozart"),
    (r"nocturne|waltz opus 64|chopin", "Frédéric Chopin"),
    (r"bwv", "Johann Sebastian Bach"),
    (r"bumblebee", "Nikolai Rimsky-Korsakov"),
    (r"carol of the bells", "Mykola Leontovych"),
    (r"passacaglia", "George Frideric Handel"),
    (r"happy birthday|bella ciao|greensleeves", "Traditional"),
]


def he_words(*texts):
    t = " ".join(x or "" for x in texts).lower()
    out = []
    for key, he in COMPOSERS_HE.items():
        if key in t:
            out.append(he)
    for pat, he in TITLE_HE:
        if re.search(pat, t):
            out.append(he)
    return " ".join(dict.fromkeys(out))


def composer_he(name):
    n = (name or "").lower()
    return next((he for key, he in COMPOSERS_HE.items() if key in n), None)


def pretty_composer(name):
    """'Mozart, Wolfgang Amadeus' -> 'Wolfgang Amadeus Mozart'."""
    if name and "," in name:
        last, first = [x.strip() for x in name.split(",", 1)]
        return f"{first} {last}"
    return (name or "").strip() or None


def kern_entries():
    out = []
    for d, repo, branch in KERN:
        folder = os.path.join(ROOT, d, "kern")
        for f in sorted(os.listdir(folder)):
            if not f.endswith(".krn"):
                continue
            text = open(os.path.join(folder, f), encoding="utf-8", errors="replace").read()
            ref = {}
            for m in re.finditer(r"^!!!([A-Z]{3})[^:]*:\s*(.+)$", text, re.M):
                ref.setdefault(m.group(1), html.unescape(m.group(2).strip()))
            title = ref.get("OTL") or f[:-4]
            mv = ref.get("OMV")
            md = ref.get("OMD")
            movement = None
            if mv and mv.isdigit() and int(mv) < len(ROMAN):
                movement = f"{ROMAN[int(mv)]}. {md}" if md else f"{ROMAN[int(mv)]}."
            elif md and d != "joplin":
                movement = md
            nick = ref.get("OTP")
            # One composer per collection (some movements name an editor or completer in COM instead).
            composer = {
                "mozart-piano-sonatas": "Wolfgang Amadeus Mozart", "haydn-piano-sonatas": "Franz Joseph Haydn",
                "scarlatti-keyboard-sonatas": "Domenico Scarlatti", "joplin": "Scott Joplin"}[d]
            out.append({
                "id": f"{d.split('-')[0]}-{f[:-4]}",
                "title": title + (f" ({nick})" if nick else ""),
                "movement": re.sub(r"\s*\(\[[^)]*\)\s*", " ", movement).strip() if movement else None,
                "composer": composer,
                "composerHe": composer_he(composer),
                "url": f"https://raw.githubusercontent.com/{repo}/{branch}/kern/{f}",
                "file": f,
                "source": "kern",
                "license": KERN_LICENSE,
                "easy": False,
                "he": he_words(title, nick, movement, composer),
            })
    return out


def musetrainer_entries():
    folder = os.path.join(ROOT, "library", "scores")
    readme = open(os.path.join(ROOT, "library", "README.md"), encoding="utf-8").read()
    names = {}
    for m in re.finditer(r"^- (.+?) &middot; \[Play\].*?/scores/([^)]+\.mxl)\)", readme, re.M):
        names[m.group(2).replace("%20", " ")] = html.unescape(m.group(1)).strip()
    out = []
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".mxl") or EXCLUDE.search(f):
            continue
        composer = None
        try:
            with zipfile.ZipFile(os.path.join(folder, f)) as z:
                xmlname = next(n for n in z.namelist() if n.endswith((".xml", ".musicxml")) and not n.startswith("META-INF"))
                x = z.read(xmlname).decode("utf-8", "replace")
                c = re.search(r'<creator[^>]*type="composer"[^>]*>([\s\S]*?)</creator>', x)
                if c:
                    composer = re.sub(r"\s+", " ", html.unescape(c.group(1))).strip()[:80] or None
        except Exception as e:  # unreadable file: skip it
            print("skip", f, e)
            continue
        title = names.get(f) or f[:-4].replace("_", " ")
        if composer and NOT_COMPOSER.search(composer):
            composer = None
        if composer:
            composer = re.sub(r"\s*\(?\d{4}\s*[-–]\s*\d{4}\)?", "", composer).strip() or None
        if not composer:
            # Many uploads leave the composer empty; take it from the title when it is there.
            composer = next((k.title() for k in COMPOSERS_HE if k in (title + " " + f).lower()), None)
        if not composer:
            low = (title + " " + f).lower()
            composer = next((c for pat, c in GUESS if re.search(pat, low)), None)
        if composer == "Traditional":
            composer = "עממי"
        out.append({
            "id": "mt-" + re.sub(r"[^a-z0-9]+", "-", f[:-4].lower()).strip("-"),
            "title": title,
            "movement": None,
            "composer": composer,
            "composerHe": composer_he(composer) or composer_he(title + " " + f),
            "url": f"https://raw.githubusercontent.com/musetrainer/library/master/scores/{f}",
            "file": f,
            "source": "musetrainer",
            "license": MT_LICENSE,
            "easy": bool(EASY.search(title + " " + f)),
            "he": he_words(title, f, composer),
        })
    return out


entries = musetrainer_entries() + kern_entries()
ids = [e["id"] for e in entries]
assert len(ids) == len(set(ids)), "duplicate ids"
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(entries, fh, ensure_ascii=False, separators=(",", ":"))
print(len(entries), "entries ->", os.path.relpath(OUT))
from collections import Counter
print(Counter(e["source"] for e in entries), "easy:", sum(e["easy"] for e in entries), "no composer:", sum(not e["composer"] for e in entries))

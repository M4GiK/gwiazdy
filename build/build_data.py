#!/usr/bin/env python3
"""Generator pliku skydata.js dla aplikacji Gwiazdozbiory.
Kompaktuje dane z d3-celestial do jednego pliku JS dzialajacego offline."""
import json, math

def norm(ra): return ra + 360 if ra < 0 else ra

stars_src = json.load(open('stars.6.json'))['features']
lines_src = json.load(open('constellations.lines.json'))['features']
names_src = json.load(open('starnames.json'))

# --- metadata gwiazdozbiorow: polska nazwa, poziom, opis ---
META = {
  'Ori': dict(pl='Orion', tier=1, desc='Najbardziej rozpoznawalny gwiazdozbiór zimowego nieba. Trzy gwiazdy w linii tworzą Pas Oriona; nad pasem czerwonawy olbrzym Betelgeza, pod pasem niebieskawy Rigel.'),
  'Cas': dict(pl='Kasjopeja', tier=1, desc='Charakterystyczny układ gwiazd w kształcie litery „W" na północnym niebie. Gwiazdozbiór okołobiegunowy — w Polsce widać go przez cały rok.'),
  'UMa': dict(pl='Wielka Niedźwiedzica', tier=3, desc='Pełna figura niedźwiedzicy — znacznie więcej niż sam Wielki Wóz: z łapami i głową zwierzęcia. Wyzwanie dla zaawansowanych.'),
  'Gem': dict(pl='Bliźnięta', tier=1, desc='Dwa równoległe szeregi gwiazd z jasnym Kastorem i Polluksem u ich szczytu — mitologiczni bracia zaciśnięci w uścisku.'),
  'CMi': dict(pl='Mały Pies', tier=1, desc='Tylko dwie jasne gwiazdy: Procyon i Gomeisa. Procyon to jedna z najjaśniejszych gwiazd nocnego nieba.'),
  'Tau': dict(pl='Byk', tier=2, desc='Rozpoznasz go po czerwonawym Aldebaranie — oku Byka — oraz gromadzie Hjady układającej się w literę „V". W pobliżu błyszczą Plejady.'),
  'Aur': dict(pl='Woźnica', tier=2, desc='Pięciokąt jasnych gwiazd z żółtą Kapellą — jedną z najjaśniejszych gwiazd naszego nieba — w jednym z narożników.'),
  'Per': dict(pl='Perseusz', tier=2, desc='Gwiazdozbiór położony między Kasjopeją a Woźnicą. Znajduje się w nim słynna zmienna gwiazda Algol — „oko diabła".'),
  'And': dict(pl='Andromeda', tier=2, desc='Łańcuch gwiazd ciągnący się od Wielkiego Kwadratu Pegaza. W jej obrębie znajduje się galaktyka Andromedy — najdalszy obiekt widoczny gołym okiem.'),
  'Peg': dict(pl='Pegaz', tier=2, desc='Rozpoznasz go po Wielkim Kwadracie, który tworzą trzy gwiazdy Pegaza i jedna gwiazda Andromedy (Alpheratz).'),
  'Cyg': dict(pl='Łabędź', tier=2, desc='Gwiazdy układają się w krzyż z jasnym Denebem na jednym końcu. W grudniu widoczny wieczorem nisko nad zachodnim horyzontem.'),
  'UMi': dict(pl='Mała Niedźwiedzica', tier=3, desc='Asteryzm Małego Wozu z Gwiazdą Polarną na końcu ogonka. Gwiazda Polarna wskazuje północ i zawsze stoi nieruchomo nad północnym horyzontem.'),
  'CMa': dict(pl='Wielki Pies', tier=3, desc='Gwiazdozbiór z Syriuszem — najjaśniejszą gwiazdą nocnego nieba. W grudniu wschodzi dopiero późnym wieczorem, nisko nad południowo-wschodnim horyzontem.'),
  'Leo': dict(pl='Lew', tier=3, desc='Rozpoznasz go po gwiazdach tworzących „sierp" — odwrócony znak zapytania. W grudniu wschodzi dopiero przed północą.'),
  'Tri': dict(pl='Trójkąt', tier=3, desc='Mały, smukły trójkąt gwiazd między Andromedą a Baranem. W jego obrębie znajduje się galaktyka M33.'),
  'Ari': dict(pl='Baran', tier=3, desc='Niewielki gwiazdozbiór zodiakalny między Bykiem a Rybami. Najjaśniejsza gwiazda to Hamal.'),
  'Cep': dict(pl='Cefeusz', tier=3, desc='Gwiazdozbiór okołobiegunowy w kształcie domku z dachem, sąsiadujący z Kasjopeją. W grudniu widoczny wysoko na północy.'),
  'Cnc': dict(pl='Rak', tier=3, desc='Gwiazdozbiór zodiakalny złożony ze słabych gwiazd między Bliźniętami a Lwem. W centrum znajduje się gromada otwarta M44. W grudniu wschodzi późnym wieczorem.'),
  'Lep': dict(pl='Zając', tier=3, desc='Mały gwiazdozbiór u stóp Oriona, nisko nad południowym horyzontem — często pomijany, choć łatwy do znalezienia.'),
  'Lyr': dict(pl='Lutnia', tier=3, desc='Mały gwiazdozbiór z Wegą — jedną z najjaśniejszych gwiazd nieba. W grudniu widoczny wieczorem nisko nad północnym zachodem.'),
  'Aql': dict(pl='Orzeł', tier=3, desc='Rozpoznasz go po jasnym Altairze. W grudniu zachodzi wczesnym wieczorem — szukaj go nisko na zachodzie zaraz po zmroku.'),
  'WozW': dict(pl='Wielki Wóz', tier=1, asteryzm=True, parent='UMa', desc='Najsłynniejszy asteryzm nocnego nieba — siedem jasnych gwiazd z gwiazdozbioru Wielkiej Niedźwiedzicy. Przedłużenie linii Merak–Dubhe (tylnej ściany wozu) wskazuje Gwiazdę Polarną.'),
  'WozM': dict(pl='Mały Wóz', tier=2, asteryzm=True, parent='UMi', desc='Asteryzm z Gwiazdą Polarną na końcu ogonka — pokrywa się z gwiazdozbiorem Małej Niedźwiedzicy. Gwiazda Polarna stoi nieruchomo nad północnym horyzontem.'),
}
ORDER = ['WozW','Ori','Cas','UMa','Gem','CMi','WozM','Tau','Aur','Per','And','Peg','Cyg','UMi','CMa','Leo','Tri','Ari','Cep','Cnc','Lep','Lyr','Aql']

# --- gwiazdy: indeksujemy zrodlowe ---
star_list = []
for f in stars_src:
    ra = norm(f['geometry']['coordinates'][0])
    dec = f['geometry']['coordinates'][1]
    sid = str(f.get('id'))
    nm = names_src.get(sid, {}).get('name', '')
    star_list.append(dict(ra=ra, dec=dec, mag=f['properties']['mag'],
                          bv=float(f['properties'].get('bv') or 0.6), name=nm))

def ang_dist(ra1, dec1, ra2, dec2):
    dra = (ra1-ra2) * math.cos(math.radians((dec1+dec2)/2))
    return math.hypot(dra, dec1-dec2)

def snap(ra, dec):
    best_i, best_d = -1, 1e9
    for i, s in enumerate(star_list):
        d = ang_dist(ra, dec, s['ra'], s['dec'])
        if d < best_d: best_d, best_i = d, i
    return best_i

# --- figury gwiazdozbiorow ---
cons_out = {}
figure_stars = set()
for cid in ORDER:
    if cid in ('WozW', 'WozM'): continue
    f = [x for x in lines_src if x['id'] == cid][0]
    edges = set()
    for seg in f['geometry']['coordinates']:
        idxs = [snap(norm(v[0]), v[1]) for v in seg]
        for a, b in zip(idxs, idxs[1:]):
            if a != b:
                edges.add((min(a, b), max(a, b)))
    edges = sorted(edges)
    for a, b in edges:
        figure_stars.add(a); figure_stars.add(b)
    cons_out[cid] = edges

# --- asteryzmy: Wielki Woz (podzbior UMa) i Maly Woz (= geometria UMi) ---
def find_star_by_name(nm):
    for i, s in enumerate(star_list):
        if s['name'] == nm: return i
    raise KeyError(nm)

WOZW_PAIRS = [('Dubhe', 'Merak'), ('Merak', 'Phecda'), ('Phecda', 'Megrez'), ('Megrez', 'Dubhe'),
              ('Megrez', 'Alioth'), ('Alioth', 'Mizar'), ('Mizar', 'Alkaid')]
wozw_edges = set()
for n1, n2 in WOZW_PAIRS:
    a, b = find_star_by_name(n1), find_star_by_name(n2)
    wozw_edges.add((min(a, b), max(a, b)))
cons_out['WozW'] = sorted(wozw_edges)
cons_out['WozM'] = cons_out['UMi']  # Maly Woz pokrywa sie z figura UMi
for a, b in cons_out['WozW'] + list(cons_out['WozM']):
    figure_stars.add(a); figure_stars.add(b)

# --- wybierz gwiazdy do renderingu: mag<=5.2 + wszystkie gwiazdy figur ---
keep = set()
for i, s in enumerate(star_list):
    if s['mag'] <= 5.2: keep.add(i)
keep |= figure_stars
remap = {}
out_stars = []
for i in sorted(keep):
    remap[i] = len(out_stars)
    s = star_list[i]
    row = [round(s['ra'], 4), round(s['dec'], 4), round(s['mag'], 2), round(s['bv'], 2)]
    if s['name']: row.append(s['name'])
    out_stars.append(row)

out_cons = []
for cid in ORDER:
    edges = [[remap[a], remap[b]] for a, b in cons_out[cid]]
    fstars = sorted(set(remap[i] for i in figure_stars if i in remap and any(cid2 == cid for cid2 in [cid])))
    # figure stars of THIS constellation:
    fs = sorted(set(x for e in cons_out[cid] for x in e))
    fs = [remap[i] for i in fs]
    m = META[cid]
    entry = dict(id=cid, pl=m['pl'], tier=m['tier'], desc=m['desc'], edges=edges, stars=fs)
    if m.get('asteryzm'):
        entry['asterism'] = True
        entry['parent'] = m['parent']
    out_cons.append(entry)

data = dict(lat=50.0614, lon=19.9366, stars=out_stars, constellations=out_cons)

js = '// Wygenerowano automatycznie przez build/build_data.py — NIE EDYTUJ RECZNIE\n'
js += '// Dane: katalog gwiazd J2000 (d3-celestial / Hipparcos), linie gwiazdozbiorow IAU\n'
js += 'const SKYDATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
with open('../skydata.js', 'w', encoding='utf-8') as fh:
    fh.write(js)

print('gwiazd:', len(out_stars), 'gwiazdozbiorow:', len(out_cons), 'rozmiar pliku:', len(js)//1024, 'KB')
for c in out_cons:
    print(f"  {c['id']}: {len(c['stars'])} gwiazd, {len(c['edges'])} krawedzi")

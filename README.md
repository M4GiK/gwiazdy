# ✦ Gwiazdozbiory — zawody skautowe

Interaktywna aplikacja przeglądarkowa do nauki i sprawdzania znajomości gwiazdozbiorów.
Niebo wyświetlane jest tak, jak widać je z **Krakowa (50,06°N, 19,94°E) w dniu 19.12.2026**,
z pozycjami planet obliczanymi na wybraną godzinę wieczorną.

## Uruchomienie

Aplikacja nie wymaga instalacji ani internetu — wystarczy otworzyć plik `index.html`
w przeglądarce. Można też uruchomić prosty serwer:

```
python3 -m http.server 8000
# → http://localhost:8000
```

## Tryby zawodów

| # | Tryb | Opis |
|---|------|------|
| 1 | **Rysowanie** (najtrudniejszy) | Klikaj gwiazdy i połącz je w gwiazdozbiór, następnie wpisz jego nazwę (15 pkt) |
| 2 | **Nazywanie** | Gwiazdozbiory mają zaznaczone linie — kliknij i wpisz nazwę (5 pkt) |
| 3 | **Przeciąganie** | Przeciągnij nazwy z panelu na właściwe gwiazdozbiory (3 pkt) |
| 4 | **Nauka** | Wszystkie gwiazdozbiory z nazwami, ciekawostkami i suwakiem czasu |

## Funkcje

- 21 gwiazdozbiorów zimowego nieba (3 poziomy trudności)
- Pozycje planet (Merkury–Saturn) liczone na żywo — zaznaczone z nazwami jako punkty orientacyjne
- Realistyczne niebo: ~2000 gwiazd z katalogu Hipparcosa, jasności i kolory gwiazd
- Suwak czasu 17:00–23:00 w trybie nauki
- Konfigurowalna trudność: liczba gwiazd tła, poziomy, godzina symulacji
- Punktacja z karaniem błędów, stoper, dźwięki
- Działa offline (wszystkie dane osadzone), obsługa dotyku

## Wersja drukowana (na wszelki wypadek)

Plik `druk.html` generuje papierowe karty zawodów — otwórz i kliknij **„Drukuj / PDF"**
(lub wydrukuj gotowy `gwiazdozbiory-karty.pdf`):

1. **Zadanie 1 — narysuj i nazwij** — czysta mapa nieba z gwiazdami i planetami, miejsce na nazwy
2. **Zadanie 2 — nazwij zaznaczone** — linie gwiazdozbiorów z numerami + tabela odpowiedzi
3. **Zadanie 3 — dopasuj nazwy** — ta sama numeracja + lista nazw do przypisania
4. **Klucz odpowiedzi** — wszystko podpisane, tylko dla organizatora

Godzina, poziomy trudności i liczba gwiazd konfigurowane jak w aplikacji — karty generują się
ponownie. Numeracja jest losowa (za każdym razem inna) i wspólna dla kart 2, 3 oraz klucza.

## Dane i algorytmy

- Katalog gwiazd J2000 i linie gwiazdozbiorów IAU — na podstawie danych projektu d3-celestial (MIT)
- Konwersja RA/Dec → azymut/wysokość: standardowe wzory z czasem gwiazdowym (GMST)
- Pozycje planet: uproszczona teoria keplerowska wg P. Schlytera z perturbacjami Jowisza i Saturna
- Projekcja azymutalna równoodległościowa centrowana na zenit (północ u góry, wschód po lewej —
  jak na mapach nieba oglądanego znad głowy)

## Struktura

```
index.html   — szkielet aplikacji
style.css    — style
app.js       — logika, renderer, tryby gry
planets.js   — pozycje planet
skydata.js   — wygenerowany katalog gwiazd + figury (nie edytować ręcznie)
druk.html/js/css — wersja drukowana (karty zawodów + klucz)
astro.js     — matematyka astronomiczna (współdzielona)
build/       — generator danych i testy (nie jest potrzebny do działania)
```

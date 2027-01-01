# Akademia pod Krzywą Wieżą

Jednoosobowa gra przeglądarkowa o karierze w szkole magii. Rzucasz zaklęcia z drabinki o rosnącej trudności, toczysz pojedynki, odnawiasz manę eliksirami w karczmie, kupujesz sprzęt i chowańce, a co 20 dni semestr się kończy i zaczynasz od nowa z pieczęciami dziekana, które na stałe przyspieszają grę.

Gra jest zrobiona najpierw pod telefon, a na szerokim ekranie dziedziniec staje obok wybranego miejsca.

## Uruchomienie

Potrzebny jest Node.js 20 lub nowszy.

```bash
npm install
npm run dev        # serwer deweloperski
npm test           # testy logiki, zapisu i tempa gry
npm run build      # wersja produkcyjna w katalogu dist/
npm run preview    # podgląd zbudowanej wersji
```

Zbudowana gra to same pliki statyczne (`dist/`), więc można ją wystawić na dowolnym hostingu statycznym. Ścieżki są względne, więc działa też z podkatalogu.

## Zapis gry

Stan zapisuje się sam w pamięci przeglądarki (`localStorage`, klucz `akademia.save`) w chwili każdej akcji, jeszcze przed odświeżeniem ekranu. Zamknięcie karty albo przeładowanie strony tuż po wpadce niczego nie cofa.

W Kronice jest panel „Zapis gry":

- **Skopiuj kod zapisu** daje tekst zaczynający się od `AKD1.`, który jest kopią całej gry.
- **Wklej kod zapisu** wczytuje taką kopię na innym urządzeniu. Kod jest najpierw sprawdzany, a wczytanie wymaga drugiego potwierdzenia.
- **Zacznij grę od nowa** kasuje wszystko, łącznie z pieczęciami i rekordem.

Zapis jest lokalny. Wyczyszczenie danych przeglądarki kasuje grę, a jedyną kopią jest wtedy kod zapisu. Jeśli przeglądarka w ogóle nie pozwala zapisywać (na przykład w trybie prywatnym), gra pokazuje o tym ostrzeżenie.

Każdy wczytywany zapis przechodzi przez `sanitize` w `src/game/save.ts`: brakujące pola są uzupełniane, a wartości spoza zakresu przycinane. Plik zapisu ma numer wersji (`SAVE_VERSION`); przy zmianie formatu stare zapisy przekształca funkcja `migrate` w tym samym pliku.

## Układ kodu

```
src/game/    logika gry bez interfejsu
  data.ts    wszystkie liczby: zaklęcia, przeciwnicy, sprzęt, chowańce, eliksiry
  engine.ts  wzory i akcje; każda akcja to czysta funkcja (stan) -> nowy stan
  view.ts    to, co ekran wylicza ze stanu (wiersze list, pasek akcji, podpowiedzi)
  save.ts    zapis, wczytywanie, kod do przenoszenia gry
src/ui/      interfejs w Preact
tests/       testy w Vitest
```

Losowość jest wstrzykiwana do akcji jako parametr, więc testy używają generatora z ziarnem i są powtarzalne.

## Strojenie balansu

Liczby są w `src/game/data.ts`, wzory w `src/game/engine.ts`. Test `tests/balance.test.ts` rozgrywa pięć semestrów dwoma stylami gry (same zaklęcia oraz zaklęcia z pojedynkami) i pilnuje tempa: pierwszy semestr ma się kończyć w okolicach 12-13 zaklęcia z 16, a ostatnie ma wchodzić w zasięg dopiero po kilku semestrach. Po każdej zmianie liczb warto go uruchomić.

Najważniejsze wzory:

- moc = (Wiedza + Wola + Hart / 2) / 3 + sprzęt
- szansa zaklęcia rośnie liniowo od 0% przy 80% trudności do 100% przy 115%
- w pojedynku moc gracza jest mnożona przez los z przedziału 0,75-1,25 i porównywana z mocą przeciwnika
- pieczęcie za semestr = część całkowita z pierwiastka (renoma / 40), każda daje +5% dukatów i nauki

## Co dalej

- prawdziwy zegar z bankiem iskier zamiast przycisku „Zakończ dzień"
- instalacja na telefonie i tryb offline (PWA)
- automatyczne wdrożenie na hosting statyczny
- synchronizacja zapisu między urządzeniami, jeśli kod zapisu przestanie wystarczać

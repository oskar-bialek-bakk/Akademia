# Akademia pod Krzywą Wieżą

Jednoosobowa gra przeglądarkowa o karierze w szkole magii. Na początku semestru wybierasz dom, potem rzucasz zaklęcia z drabinki o rosnącej trudności, toczysz pojedynki, odnawiasz manę eliksirem w karczmie, kupujesz sprzęt, korepetycje i chowańce. Co 20 dni semestr się kończy i zaczynasz od nowa z pieczęciami dziekana, które na stałe przyspieszają grę.

Gra jest zrobiona najpierw pod telefon, a na szerokim ekranie dziedziniec staje obok wybranego miejsca.

**Zagraj:** https://oskar-bialek-bakk.github.io/Akademia/

## Instalacja na telefonie

Gra działa jak aplikacja i nie potrzebuje sieci po pierwszym otwarciu.

- **Android (Chrome):** menu przeglądarki, potem „Dodaj do ekranu głównego" albo „Zainstaluj aplikację".
- **iPhone (Safari):** przycisk udostępniania, potem „Do ekranu początkowego".

Nowa wersja gry dociera sama przy następnym otwarciu z dostępem do sieci.

## Uruchomienie

Potrzebny jest Node.js 20 lub nowszy.

```bash
npm install
npm run dev        # serwer deweloperski
npm test           # testy logiki, zapisu i tempa gry
npm run build      # wersja produkcyjna w katalogu dist/ razem z service workerem
npm run preview    # podgląd zbudowanej wersji
```

Zbudowana gra to same pliki statyczne (`dist/`), więc można ją wystawić na dowolnym hostingu statycznym. Ścieżki są względne, więc działa też z podkatalogu.

## Wdrożenie

Każda zmiana na gałęzi `main` uruchamia `.github/workflows/deploy.yml`: testy, budowanie i publikację na GitHub Pages. W pull requestach ten sam plik uruchamia tylko testy i budowanie.

Tryb offline zapewnia `dist/sw.js`, generowany po budowaniu przez `scripts/build-sw.mjs`. Trzyma on w pamięci podręcznej pliki gry i łacińskie podzbiory fontów. Stronę pobiera najpierw z sieci, a dopiero przy braku zasięgu z pamięci, więc aktualizacje nie czekają na ręczne czyszczenie danych. Ikony w `public/` są wyrenderowane z `public/icon.svg`.

## Zapis gry

Stan zapisuje się sam w pamięci przeglądarki (`localStorage`, klucz `akademia.save`) w chwili każdej akcji, jeszcze przed odświeżeniem ekranu. Zamknięcie karty albo przeładowanie strony tuż po wpadce niczego nie cofa.

W Kronice jest panel „Zapis gry":

- **Skopiuj kod zapisu** daje tekst zaczynający się od `AKD1.`, który jest kopią całej gry.
- **Wklej kod zapisu** wczytuje taką kopię na innym urządzeniu. Kod jest najpierw sprawdzany, a wczytanie wymaga drugiego potwierdzenia.
- **Zacznij grę od nowa** kasuje wszystko, łącznie z pieczęciami i rekordem.

Zapis jest lokalny. Wyczyszczenie danych przeglądarki kasuje grę, a jedyną kopią jest wtedy kod zapisu. Jeśli przeglądarka w ogóle nie pozwala zapisywać (na przykład w trybie prywatnym), gra pokazuje o tym ostrzeżenie.

Gdy przy starcie trafi się zapis, którego nie da się odczytać (uszkodzony wpis albo zapis z nowszej wersji gry otwarty w starszej), gra zaczyna od nowa, ale najpierw odkłada stary zapis pod kluczem `akademia.save.bak` i pokazuje ostrzeżenie. Kopię, którą bieżąca wersja potrafi odczytać, można przywrócić w panelu „Zapis gry".

Każdy wczytywany zapis przechodzi przez `sanitize` w `src/game/save.ts`: brakujące pola są uzupełniane, a wartości spoza zakresu przycinane. Plik zapisu ma numer wersji (`SAVE_VERSION`, obecnie 3); stare zapisy przekształca funkcja `migrate` w tym samym pliku. Przejście z wersji 1 na 2 przenosi zapamiętany wybór zaklęcia i przeciwnika na nową numerację drabinek. Przejście z 2 na 3 przelicza pieczęcie na nowy wzór i zeruje rekord oraz przebieg semestru, bo pochodzą ze starych zasad.

## Układ kodu

```
src/game/    logika gry bez interfejsu
  data.ts    wszystkie liczby: zaklęcia, przeciwnicy, sprzęt, chowańce, eliksiry
  engine.ts  wzory i akcje; każda akcja to czysta funkcja (stan) -> nowy stan
  view.ts    to, co ekran wylicza ze stanu (wiersze list, pasek akcji, podpowiedzi)
  save.ts    zapis, wczytywanie, kopia nieczytelnego zapisu, kod do przenoszenia gry
src/ui/      interfejs w Preact
public/      manifest aplikacji i ikony
scripts/     generator service workera
tests/       testy w Vitest
```

Losowość jest wstrzykiwana do akcji jako parametr, więc testy używają generatora z ziarnem i są powtarzalne.

## Strojenie balansu

Liczby są w `src/game/data.ts`, wzory w `src/game/engine.ts`. Test `tests/balance.test.ts` rozgrywa sześć semestrów każdym domem i dwoma stylami gry (same zaklęcia oraz zaklęcia z pojedynkami) i pilnuje tempa: pierwszy semestr ma się kończyć w okolicach 13. zaklęcia z 20, a ostatnie ma wchodzić w zasięg dopiero po kilku semestrach. Po każdej zmianie liczb warto go uruchomić.

### Domy

Dom wybiera się na początku każdego semestru i nie da się go zmienić do jego końca. Definicje są w `HOUSES` w `src/game/data.ts`.

| Dom | Statystyki | Premia |
|---|---|---|
| Dom Puchacza | Wiedza rośnie o połowę szybciej | mana wraca o 55 dziennie zamiast 40 |
| Dom Salamandry | Wola rośnie o połowę szybciej | pojedynek kosztuje 20 many zamiast 25 |
| Dom Jeża | Hart rośnie o połowę szybciej | +1 iskra dziennie, zapas do 9, przesycenie spada o 9 zamiast 6 |
| Dom Wydry | wszystkie rosną o 15% szybciej | +20% dukatów z zaklęć i chowańców |

Test „domy są wyrównane" w `tests/balance.test.ts` pilnuje, żeby po pierwszym semestrze żaden dom nie odstawał mocą bardziej niż o połowę.

### Korepetycje

W Pracowni można za dukaty podnieść wybraną statystykę. Lekcja daje 5% jej wysokości (co najmniej 1, z premią domu) i kosztuje trzykrotność tej statystyki w dukatach. Każda kolejna lekcja w semestrze jest droższa o 8%, niezależnie od statystyki. To ujście dla nadwyżki dukatów pod koniec semestru: sprzęt daje moc taniej, dopóki jest co kupować.

### Drabinki

Od trudności 52 w górę kolejne zaklęcia i przeciwnicy są mocniejsi o około 40%. Drabinki nie mają końca: za ostatnią nazwaną pozycją są kolejne kręgi (II, III...) z nazwami z ostatnich pięciu pozycji, wyliczane w `spellAt` i `duelAt`. Lista pokazuje całą nazwaną część, a ponad nią wszystko w zasięgu i dwie następne pozycje. Zaklęcie lub przeciwnik poniżej 40% mocy gracza niczego już nie uczy. Razem daje to zawsze co najmniej dwa pewne zaklęcia i dwóch pewnych przeciwników, którzy podnoszą statystyki (test „gęstość drabinek").

### Pieczęcie i tempo gry

Tempo wzrostu mocy w semestrze zależy od mnożnika nauki wykładniczo, dlatego pieczęcie są dobrane tak, żeby każdy kolejny semestr był szybszy o stały czynnik, a nie o rosnący.

- Pieczęci przybywa około 10 na semestr: wzór z pierwiastkiem czwartego stopnia daje 7 przy renomie 1500, 10 przy 5000 i 21 przy 100 000.
- Pieczęć daje +3% dukatów (`SEAL_BONUS`) i +2% nauki (`SEAL_LEARN_BONUS`).
- W symulacji moc na koniec semestru rośnie o 20-50% z semestru na semestr. Testy w `tests/balance.test.ts` pilnują, żeby szósty semestr kończył się mocą kilka razy większą niż pierwszy, a nie kilkadziesiąt, i żeby każde kolejne 40 pieczęci dawało podobny czynnik.

### Rywale

Rywale gonią gracza. Najlepszy z nich celuje w renomę, którą gracz miał na koniec poprzedniego semestru, powiększoną o 10% (`RIVAL_MARGIN`), ale nie mniej niż stała podstawa (`RIVAL_BASE`, rosnąca o 25% na semestr). Pozostali dochodzą do 60% i 30% tego celu. Żeby być pierwszym, trzeba więc zagrać lepiej niż semestr wcześniej.

### Renoma za majątek

Renoma, która liczy się w rankingu, do rekordu i do pieczęci, to suma dwóch części: renomy za czyny (zaklęcia, pojedynki, zaczepki) i renomy za majątek. Majątek to sakiewka, skrytka, nieodebrane zbiory i wartość odsprzedaży chowańców; 1 punkt kosztuje 20 dukatów (`WEALTH_PER_RENOMA`) razy premia do dukatów z pieczęci, żeby pieczęcie nie pompowały renomy przez majątek. Dzięki temu dukaty mają sens do ostatniego dnia semestru.

- Chowańce liczą się same po wartości odsprzedaży (połowa ceny), więc przed końcem semestru nie trzeba ich wyprzedawać. Kupno obniża majątek tylko o połowę ceny, dlatego wskaźnik zwrotu podaje też wersję z odsprzedażą.
- Sprzęt i korepetycje obniżają majątek o całą cenę: zamieniają renomę za dukaty na moc.
- Ceny zależne od renomy (łapówka dla woźnego, ziółka) i ochrona pierwszorocznych patrzą tylko na renomę za czyny.

### Karczma i skrytka

- **Eliksir:** jest jeden, „Płynna błyskawica". Odnawia całą manę za 1 iskrę i dukaty, a każdy podnosi przesycenie o 15%. Przesycony mag płaci więcej za słabszy efekt.
- **Ziółka:** zbijają przesycenie do zera za dukaty, bez zużywania iskry. Cena to przesycenie razy (0,75 + renoma / 400).
- **Skrytka:** dukaty w skrytce są bezpieczne przed zaczepką, która zabiera 20% sakiewki, ale trzeba je wypłacić, żeby coś kupić. Wpłata kosztuje 5% prowizji (`VAULT_FEE`), najmniejsza to 20 dukatów, wypłata jest darmowa. Dukaty w skrytce rosną o 3% dziennie (`VAULT_INTEREST`), więc po dwóch dniach odsetki pokrywają prowizję. Prowizja sprawia, że wpłata opłaca się dopiero przy wyższym ryzyku zaczepki. Na koniec semestru skrytka liczy się do renomy jak reszta majątku.

### Trudność semestrów, sesja i wydarzenia

- **Rosnąca trudność:** w każdym kolejnym semestrze zaklęcia i przeciwnicy wymagają o 8% więcej mocy niż w pierwszym (`SEMESTER_DIFFICULTY`). Nagrody liczą się nadal od trudności bazowej, więc ta zmiana częściowo równoważy premię z pieczęci.
- **Sesja egzaminacyjna:** w ostatnich trzech dniach semestru zaklęcia dają +50% dukatów i renomy.
- **Wydarzenie dnia:** od drugiego dnia semestru losuje się jedno z czterech. Zaklęcie dnia daje podwójne dukaty i naukę, przeciwnik dnia podwójne statystyki (oba wybierane spośród tych, które są w zasięgu i jeszcze uczą). Pozostałe to wolne woźnego (wpadka bez szlabanu) i dzień otwarty (korepetycje o 30% taniej). Losowanie jest w `rollEvent` w `src/game/engine.ts`.
- **Zbiory z procentem składanym:** dochód z chowańców czeka na odbiór w Pracowni. Nieodebrany rośnie co dzień o 5% (`HARVEST_INTEREST`) i nie grozi mu zaczepka w karczmie. Na koniec semestru liczy się do renomy także bez odbioru.
- **Porównanie z poprzednim semestrem:** koniec każdego dnia zapisuje moc i renomę. W kolejnym semestrze Kronika i ekran końca semestru pokazują, jak stoisz względem tego samego dnia poprzednio.

Najważniejsze wzory:

- moc = (Wiedza + Wola + Hart / 2) / 3 + sprzęt
- szansa zaklęcia rośnie liniowo od 0% przy 80% trudności do 100% przy 115%
- w pojedynku moc gracza jest mnożona przez los z przedziału 0,75-1,25 i porównywana z mocą przeciwnika
- pieczęcie za semestr = część całkowita z 1,2 × pierwiastek czwartego stopnia z renomy; każda daje +3% dukatów i +2% nauki

## Co dalej

- prawdziwy zegar z bankiem iskier zamiast przycisku „Zakończ dzień"
- synchronizacja zapisu między urządzeniami, jeśli kod zapisu przestanie wystarczać
- zadania dzienne, rynek składników ze zmiennymi cenami, skrytka na dukaty

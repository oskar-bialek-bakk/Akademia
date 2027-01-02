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

Każdy wczytywany zapis przechodzi przez `sanitize` w `src/game/save.ts`: brakujące pola są uzupełniane, a wartości spoza zakresu przycinane. Plik zapisu ma numer wersji (`SAVE_VERSION`, obecnie 4); stare zapisy przekształca funkcja `migrate` w tym samym pliku. Przejście z wersji 1 na 2 przenosi zapamiętany wybór zaklęcia i przeciwnika na nową numerację drabinek. Przejście z 2 na 3 przelicza pieczęcie na nowy wzór i zeruje rekord oraz przebieg semestru, bo pochodzą ze starych zasad. Przejście z 3 na 4 (nowy wzór na naukę i nowa karczma) zostawia pieczęcie, zeruje rekord i punkt odniesienia rywali, a w semestrze w toku ustawia rywalom tempo według nowych zasad.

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

Liczby są w `src/game/data.ts`, wzory w `src/game/engine.ts`. Test `tests/balance.test.ts` rozgrywa sześć semestrów każdym domem i dwoma wzorcami gracza z `tests/helpers.ts`: starannym (`expert`) i zwykłym (`casual`). Po każdej zmianie liczb warto go uruchomić.

Wzorzec staranny gra tak, jak gra się naprawdę, gdy zna się zasady: statystyki buduje pojedynkami z najmocniejszym pewnym przeciwnikiem, zaklęcia rzuca w sesji i wtedy, gdy brakuje dukatów. Jest skalibrowany na prawdziwym wyniku: przy zasadach sprzed tej przebudowy kończył piąty semestr z mocą 26 tysięcy i renomą za czyny 98 tysięcy, czyli tak jak gracz. Wcześniejsze wzorce grały dużo słabiej i prognozy na nich oparte myliły się kilkukrotnie.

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

Nauka rośnie wolniej niż moc pokonanego przeciwnika lub trudność zaklęcia: z potęgą 2/3 (`GAIN_EXP`). Wygrany pojedynek daje każdej statystyce 0,14 × moc przeciwnika^(2/3), udane zaklęcie jednej losowej 0,37 × trudność^(2/3), wszystko razy premia do nauki.

Wcześniej przyrost był proporcjonalny do mocy przeciwnika. Każdy pojedynek dodawał więc stały procent mocy (około 2%), a przy kilkunastu dziennie moc rosła wykładniczo. Skutek: ten sam gracz kończył semestr z mocą 8 albo 26 tysięcy zależnie od tego, w które dni wypadł „przeciwnik dnia", a każda premia do nauki trafiała do wykładnika. Teraz moc rośnie mniej więcej jak sześcian liczby akcji: 10% więcej akcji to około 33% więcej mocy.

- Pieczęci przybywa 12-20 na semestr: wzór z pierwiastkiem czwartego stopnia daje 7 przy renomie 1500, 10 przy 5000 i 21 przy 100 000.
- Pieczęć daje +3% dukatów (`SEAL_BONUS`) i +3% nauki (`SEAL_LEARN_BONUS`).
- Wygrany pojedynek daje renomę równą mocy przeciwnika podzielonej przez 25 (`DUEL_RENOMA`), zaklęcie trudności podzielonej przez 4. Statystyki buduje się więc walką, a wynik zaklęciami; wcześniej pojedynki dawały i więcej statystyk, i więcej renomy, więc zaklęcia były zbędne.
- W symulacji gracz staranny kończy pierwszy semestr z mocą 1500-1900, a szósty z 12-18 tysiącami; moc rośnie o 30-80% z semestru na semestr. Rozrzut między rozgrywkami tego samego gracza mieści się w dwukrotności.

### Rywale

Rywale gonią gracza. Najlepszy z nich celuje w renomę, którą gracz miał na koniec poprzedniego semestru, powiększoną o 10% (`RIVAL_MARGIN`), ale nie mniej niż podstawa, która rośnie z pieczęciami gracza: 10 000 × (1 + 0,03 × pieczęcie)^1,4 (`RIVAL_BASE`, `RIVAL_SEAL_EXP`). Podstawa odpowiada około 60% wyniku gracza starannego, więc rywale są w grze także wtedy, gdy nie ma wyniku z poprzedniego semestru. Pozostali dochodzą do 60% i 30% celu. Żeby być pierwszym, trzeba zagrać lepiej niż semestr wcześniej.

### Renoma za majątek

Renoma, która liczy się w rankingu, do rekordu i do pieczęci, to suma dwóch części: renomy za czyny (zaklęcia, pojedynki, zaczepki) i renomy za majątek. Majątek to sakiewka, skrytka, nieodebrane zbiory i wartość odsprzedaży chowańców; 1 punkt kosztuje 20 dukatów (`WEALTH_PER_RENOMA`) razy premia do dukatów z pieczęci, żeby pieczęcie nie pompowały renomy przez majątek. Dzięki temu dukaty mają sens do ostatniego dnia semestru.

- Chowańce liczą się same po wartości odsprzedaży (połowa ceny), więc przed końcem semestru nie trzeba ich wyprzedawać. Kupno obniża majątek tylko o połowę ceny, dlatego wskaźnik zwrotu podaje też wersję z odsprzedażą.
- Sprzęt i korepetycje obniżają majątek o całą cenę: zamieniają renomę za dukaty na moc.
- Ceny zależne od renomy (łapówka dla woźnego, ziółka) i ochrona pierwszorocznych patrzą tylko na renomę za czyny.

### Karczma i skrytka

- **Eliksir:** jest jeden, „Płynna błyskawica". Zawsze odnawia całą manę, kosztuje 1 iskrę i dukaty i podnosi przesycenie o 5%. Przesycenie go nie osłabia, tylko podraża: każdy wypity eliksir zwiększa cenę następnego o 35% (`ELIXIR_STEP`), więc przy 50% przesycenia kosztuje 20 razy więcej. Cena przy zerowym przesyceniu to 5 + 0,075 × moc (`ELIXIR_BASE`, `ELIXIR_PER_POWER`), żeby karczma liczyła się także późno w semestrze.
- **Kuracja:** zbija przesycenie do zera, nie zużywa iskry i kosztuje zawsze tyle, co 40 eliksirów przy zerowym przesyceniu (`CURE_ELIXIRS`). Opłaca się więc dopiero przy wyższym przesyceniu; gracz staranny bierze ją co kilka dni.
- **Przesycenie** samo spada o 6 dziennie (w Domu Jeża o 9). Na ekranie eliksir, pasek przesycenia i kuracja są na jednej karcie.
- **Skrytka:** dukaty w skrytce są bezpieczne przed zaczepką, która zabiera 20% sakiewki, ale trzeba je wypłacić, żeby coś kupić. Wpłata kosztuje 5% prowizji (`VAULT_FEE`), najmniejsza to 20 dukatów, wypłata jest darmowa. Dukaty w skrytce rosną o 3% dziennie (`VAULT_INTEREST`), więc po dwóch dniach odsetki pokrywają prowizję. Prowizja sprawia, że wpłata opłaca się dopiero przy wyższym ryzyku zaczepki. Na koniec semestru skrytka liczy się do renomy jak reszta majątku.

### Trudność semestrów, sesja i wydarzenia

- **Rosnąca trudność:** w każdym kolejnym semestrze zaklęcia i przeciwnicy wymagają o 8% więcej mocy niż w pierwszym (`SEMESTER_DIFFICULTY`), najwyżej dwa razy więcej (`DIFFICULTY_MAX`); bez tej granicy w bardzo późnym semestrze nie dałoby się rzucić pierwszego zaklęcia. Nagrody liczą się nadal od trudności bazowej, więc ta zmiana częściowo równoważy premię z pieczęci.
- **Sesja egzaminacyjna:** w ostatnich trzech dniach semestru zaklęcia dają +50% dukatów i renomy.
- **Wydarzenie dnia:** od drugiego dnia semestru losuje się jedno z czterech. Zaklęcie dnia daje podwójne dukaty i naukę, przeciwnik dnia podwójne statystyki (oba wybierane spośród tych, które są w zasięgu i jeszcze uczą). Pozostałe to wolne woźnego (wpadka bez szlabanu) i dzień otwarty (korepetycje o 30% taniej). Losowanie jest w `rollEvent` w `src/game/engine.ts`.
- **Zbiory z procentem składanym:** dochód z chowańców czeka na odbiór w Pracowni. Nieodebrany rośnie co dzień o 5% (`HARVEST_INTEREST`) i nie grozi mu zaczepka w karczmie. Na koniec semestru liczy się do renomy także bez odbioru.
- **Porównanie z poprzednim semestrem:** koniec każdego dnia zapisuje moc i renomę. W kolejnym semestrze Kronika i ekran końca semestru pokazują, jak stoisz względem tego samego dnia poprzednio.

Najważniejsze wzory:

- moc = (Wiedza + Wola + Hart / 2) / 3 + sprzęt
- szansa zaklęcia rośnie liniowo od 0% przy 80% trudności do 100% przy 115%
- w pojedynku moc gracza jest mnożona przez los z przedziału 0,75-1,25 i porównywana z mocą przeciwnika
- nauka za pojedynek = 0,14 × moc przeciwnika^(2/3) na każdą statystykę, za zaklęcie = 0,37 × trudność^(2/3) na jedną
- pieczęcie za semestr = część całkowita z 1,2 × pierwiastek czwartego stopnia z renomy; każda daje +3% dukatów i nauki

## Co dalej

- prawdziwy zegar z bankiem iskier zamiast przycisku „Zakończ dzień"
- synchronizacja zapisu między urządzeniami, jeśli kod zapisu przestanie wystarczać
- zadania dzienne, rynek składników ze zmiennymi cenami, skrytka na dukaty

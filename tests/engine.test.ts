import { describe, expect, it } from 'vitest';
import { DUELS, DUEL_COST, ELIXIRS, HOUSES, SPELLS } from '../src/game/data';
import * as G from '../src/game/engine';
import type { GameState } from '../src/game/types';
import {
  actionBar,
  assetRows,
  compact,
  sealsText,
  renomaBreakdown,
  comparison,
  difficultyText,
  duelRows,
  goal,
  tavern,
  harvest,
  lessonRows,
  slots,
  spellRows,
  today,
  vault,
} from '../src/game/view';
import { botStep, seeded } from './helpers';

const always = (x: number) => () => x;

describe('wzory', () => {
  it('moc na starcie wynosi 6', () => {
    expect(G.power(G.fresh())).toBe(6);
  });

  it('szansa zaklęcia: zero poniżej 80% trudności, pewność od 115%', () => {
    expect(G.spellChance(79, 100)).toBe(0);
    expect(G.spellChance(100, 100)).toBe(57);
    expect(G.spellChance(115, 100)).toBe(100);
  });

  it('szansa pojedynku: 50% przy równej mocy, los 0,75-1,25', () => {
    expect(G.duelChance(100, 100)).toBe(50);
    expect(G.duelChance(100, 75)).toBe(100);
    expect(G.duelChance(100, 125)).toBe(0);
  });
});

describe('zaklęcia', () => {
  it('udane zaklęcie daje dukaty i renomę, nieudane szlaban', () => {
    const s = G.selectSpell(G.fresh(), 1); // 57% szans
    const ok = G.cast(s, always(0));
    expect(ok.coins).toBeGreaterThan(s.coins);
    expect(ok.renoma).toBeGreaterThan(0);
    expect(ok.detention).toBe(false);
    const bad = G.cast(s, always(0.99));
    expect(bad.detention).toBe(true);
    expect(bad.coins).toBe(s.coins);
    expect(bad.mana).toBe(s.mana - SPELLS[1].cost);
  });

  it('szlaban blokuje zaklęcia i pojedynki, a koniec dnia go zdejmuje', () => {
    const s: GameState = { ...G.fresh(), detention: true };
    expect(G.cast(s, always(0))).toBe(s);
    expect(G.fight(s, always(0.99))).toBe(s);
    expect(G.endDay(s, always(0.5)).detention).toBe(false);
  });

  it('zaklęcia poza zasięgiem nie da się rzucić', () => {
    const s = G.selectSpell(G.fresh(), 5);
    expect(G.cast(s, always(0))).toBe(s);
  });
});

describe('wybór nie zmienia się sam', () => {
  it('setki szybkich akcji nie przestawiają wybranego zaklęcia ani przeciwnika', () => {
    const rng = seeded(7);
    let s = G.selectDuel(G.selectSpell(G.fresh(), 1), 1);
    for (let i = 0; i < 400; i++) {
      s = s.detention || s.mana < DUEL_COST ? G.endDay(s, rng) : i % 2 ? G.cast(s, rng) : G.fight(s, rng);
      if (s.over) s = G.newSemester(s);
      else {
        expect(s.sel).toBe(1);
        expect(s.selD).toBe(1);
      }
      if (s.sel !== 1) s = G.selectDuel(G.selectSpell(s, 1), 1);
    }
  });
});

describe('pojedynki i rewanż', () => {
  it('wygrana podnosi trzy statystyki i nie daje dukatów, przegrana kosztuje iskrę', () => {
    const s = G.selectDuel(G.fresh(), 0);
    const win = G.fight(s, always(0.99));
    expect([win.w, win.wo, win.h]).toEqual([s.w + 1, s.wo + 1, s.h + 1]);
    expect(win.coins).toBe(s.coins);
    const stronger = G.selectDuel({ ...s, w: 14 }, 1); // moc 8 przeciw 9: 25% szans
    const lose = G.fight(stronger, always(0));
    expect(lose.sparks).toBe(stronger.sparks - 1);
    expect(lose.w).toBe(stronger.w);
  });

  it('bez iskry w zapasie nie da się walczyć, więc porażka zawsze kosztuje', () => {
    const s = G.selectDuel({ ...G.fresh(), sparks: 0 }, 0);
    expect(G.canFight(s)).toBe(false);
    expect(G.fight(s, always(0.99))).toBe(s);
    expect(actionBar(s, 'duel').disabled).toBe(true);
    expect(actionBar(s, 'duel').echo).toContain('iskry');
    expect(actionBar({ ...s, sparks: 1 }, 'duel').disabled).toBe(false);
  });

  it('pasek akcji podaje powód wyłączenia także wtedy, gdy wisi stary komunikat', () => {
    const last = { ok: false, title: 'Przegrana', text: 'Lizanie ran kosztuje cię 1 iskrę.' };
    const noSparks = G.selectDuel({ ...G.fresh(), sparks: 0, last }, 0);
    expect(actionBar(noSparks, 'duel').echo).toBe('Przegrana. Pojedynek wymaga 1 iskry w zapasie.');
    const noMana = G.selectSpell({ ...G.fresh(), mana: 0, last: { ok: true, title: 'Udało się', text: '+6 dukatów.' } }, 0);
    expect(actionBar(noMana, 'spell').echo).toBe('Udało się. Za mało many. Karczma albo nowy dzień.');
    expect(actionBar({ ...noMana, mana: 100 }, 'spell').echo).toBe('Udało się: +6 dukatów.');
  });

  it('wygrany rewanż wypłaca stawkę i znika, a wybór się czyści', () => {
    const s = G.selectDuel({ ...G.fresh(), grudge: { name: 'Gerwazy Kieł', power: 5, stake: 40, won: false } }, -1);
    const after = G.fight(s, always(0.99));
    expect(after.coins).toBe(s.coins + 40);
    expect(after.grudge).toBeNull();
    expect(after.selD).toBeNull();
    expect(G.fight(after, always(0.99))).toBe(after);
  });

  it('zaczepka w karczmie zostawia rewanż', () => {
    const s: GameState = { ...G.fresh(), renoma: 100, risk: 100, mana: 10, coins: 200 };
    const after = G.drink(s, 0, always(0.99)); // przeciwnik mocniejszy, przegrana
    expect(after.grudge?.won).toBe(false);
    expect(after.coins).toBeLessThan(s.coins - 4);
    expect(after.grudge!.stake).toBeGreaterThan(0);
  });

  it('nie ma rewanżu do wybrania, gdy nikt nie zaczepił', () => {
    const s = G.fresh();
    expect(G.selectDuel(s, -1)).toBe(s);
    expect(G.selectDuel(s, DUELS.length)).toBe(s);
  });
});

describe('pracownia', () => {
  it('sprzedaż zwraca połowę ceny ostatniej sztuki i zwalnia miejsce', () => {
    const rich: GameState = { ...G.fresh(), coins: 1000 };
    const one = G.buyAsset(rich, 0);
    const two = G.buyAsset(one, 0);
    expect(rich.coins - one.coins).toBe(50);
    expect(one.coins - two.coins).toBe(57);
    const sold = G.sellAsset(two, 0);
    expect(sold.coins - two.coins).toBe(29);
    expect(sold.own.sowa).toBe(1);
    expect(G.sellAsset(rich, 0)).toBe(rich);
  });

  it('zwrot to cena kolejnej sztuki podzielona przez jej dzienny dochód', () => {
    const s = G.fresh();
    const rows = assetRows(s);
    expect(rows.map((r) => r.payback)).toEqual([50 / 10, 160 / 30, 520 / 90, 1700 / 260]);
    expect(rows[0].paybackText).toBe('Zwrot po 5,0 dnia, z odsprzedażą po 2,5 · do końca 19 dni');
    expect(rows.map((r) => r.best)).toEqual([true, false, false, false]);
    expect(rows.every((r) => !r.late)).toBe(true);
  });

  it('po zakupie cena rośnie, więc najlepszy zwrot przechodzi na inną sztukę', () => {
    const one = G.buyAsset({ ...G.fresh(), coins: 1000 }, 0); // sowa drożeje do 57, zwrot 5,7 dnia
    const rows = assetRows(one);
    expect(rows[0].payback).toBeCloseTo(5.7);
    expect(rows.map((r) => r.best)).toEqual([false, true, false, false]);
  });

  it('pieczęcie skracają zwrot, a pod koniec semestru zakup przestaje się zwracać', () => {
    const sealed = assetRows({ ...G.fresh(), seals: 10 }); // dochód x1,3
    expect(sealed[0].payback).toBeCloseTo(50 / 13);
    // Połowa ceny zostaje w majątku jako wartość odsprzedaży, więc zakup przestaje się opłacać
    // dopiero wtedy, gdy do końca zostaje mniej dni niż połowa zwrotu.
    const fourLeft = assetRows({ ...G.fresh(), day: 16 });
    expect(fourLeft[0].paybackText).toBe('Zwrot po 5,0 dnia, z odsprzedażą po 2,5 · do końca 4 dni');
    expect(fourLeft.every((r) => !r.late)).toBe(true);
    const twoLeft = assetRows({ ...G.fresh(), day: 18 });
    expect(twoLeft.every((r) => r.late)).toBe(true);
    expect(assetRows({ ...G.fresh(), day: 19 })[0].paybackText).toContain('1 dzień');
    expect(G.payoutsLeft({ ...G.fresh(), day: 20, over: true })).toBe(0);
  });

  it('limit miejsc rośnie z Wiedzą i Hartem', () => {
    expect(G.assetLimit(G.fresh())).toBe(5);
    expect(G.assetLimit({ ...G.fresh(), w: 60, h: 40 })).toBe(12);
  });

  it('do kolejnego miejsca brakuje tylu punktów, ile dzieli sumę Wiedzy i Hartu od następnego kwadratu', () => {
    const s = G.fresh(); // Wiedza 8 + Hart 6 = 14, limit 5, następny próg 16
    expect(G.nextSlot(s)).toEqual({ missing: 2, pct: 71 });
    expect(slots(s)).toMatchObject({ used: 0, limit: 5, free: 5, usedText: '0 z 5', freeText: 'wolne: 5', pct: 0 });
    expect(slots(s).nextText).toBe('Do kolejnego miejsca brakuje 2 pkt Wiedzy lub Hartu');

    const grown = { ...s, h: 8 }; // suma 16: nowe miejsce, do progu 25 brakuje 9
    expect(G.assetLimit(grown)).toBe(6);
    expect(G.nextSlot(grown)).toEqual({ missing: 9, pct: 0 });
    expect(G.assetLimit({ ...grown, w: 8 + G.nextSlot(grown).missing })).toBe(7);
  });

  it('plakietka miejsc pokazuje brak wolnych, gdy limit jest wyczerpany', () => {
    const full = { ...G.fresh(), own: { sowa: 3, grzadka: 2, kociol: 0, szklarnia: 0 } };
    expect(slots(full)).toMatchObject({ used: 5, limit: 5, free: 0, freeText: 'brak wolnych', pct: 100 });
    expect(assetRows({ ...full, coins: 1e6 }).every((r) => r.buyDisabled)).toBe(true);
  });

  it('najwyższe stopnie sprzętu czekają na kolejne semestry', () => {
    const s: GameState = { ...G.fresh(), coins: 1e6, gear: { wand: 4, robe: 0, amulet: 0, hat: 0 } };
    expect(G.canBuyGear(s, 0)).toBe(false);
    expect(G.canBuyGear({ ...s, sem: 2 }, 0)).toBe(true);
  });
});

describe('zbiory z procentem składanym', () => {
  const owner = (patch: Partial<GameState> = {}): GameState => ({
    ...G.fresh(),
    own: { sowa: 2, grzadka: 1, kociol: 0, szklarnia: 0 }, // 50 dukatów dziennie
    ...patch,
  });

  it('nieodebrane zbiory rosną co dzień o 5% i dochodzi do nich nowy dochód', () => {
    let s = owner();
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      s = G.endDay(s, always(0.5));
      seen.push(s.pending);
    }
    // 50, potem 50*1,05+50 = 103 (po zaokrągleniu odsetek), 158, 216, 277
    expect(seen).toEqual([50, 103, 158, 216, 277]);
    expect(seen[4]).toBeGreaterThan(5 * 50);
  });

  it('odbiór co dzień nie daje odsetek', () => {
    let s = owner();
    for (let i = 0; i < 5; i++) s = G.collect(G.endDay(s, always(0.5)));
    expect(s.coins).toBe(30 + 5 * 50);
    expect(s.pending).toBe(0);
  });

  it('odsetki rosną też bez chowańców i są widoczne w komunikacie dnia', () => {
    const s = G.endDay({ ...G.fresh(), pending: 1000 }, always(0.5));
    expect(s.pending).toBe(1050);
    expect(s.last?.text).toContain('nieodebrane zbiory urosły o 50');
    expect(G.endDay(G.fresh(), always(0.5)).last?.text).toBe('+3 iskry, mana odpoczęła.');
  });

  it('karta zbiorów pokazuje kwotę, jutrzejszy stan i ostrzega w ostatnim dniu', () => {
    const s = owner({ pending: 200 });
    expect(harvest(s)).toMatchObject({ show: true, amountText: '200 duk.', disabled: false, last: false });
    expect(harvest(s).info).toBe('Nieodebrane rosną o 5% dziennie. Jutro będzie tu 260 duk.');
    expect(G.harvestTomorrow(s)).toBe(G.endDay(s, always(0.5)).pending);
    expect(harvest(owner({ pending: 200, day: 20 })).info).toContain('liczą się do renomy');
    expect(harvest(owner())).toMatchObject({ show: true, disabled: true });
    expect(harvest(G.fresh()).show).toBe(false);
  });

  it('zaczepka w karczmie nie rusza nieodebranych zbiorów, a nowy semestr je kasuje', () => {
    const s: GameState = { ...G.fresh(), renoma: 100, risk: 100, mana: 10, coins: 200, pending: 500 };
    expect(G.drink(s, 0, always(0.99)).pending).toBe(500);
    let end = owner({ pending: 500, day: 20 });
    end = G.endDay(end, always(0.5));
    expect(end.over).toBe(true);
    expect(G.newSemester(end).pending).toBe(0);
  });
});

describe('pieczęcie', () => {
  it('liczba za semestr rośnie z renomą, ale coraz wolniej', () => {
    expect([0, 100, 1500, 5000, 33000, 116000, 1e6].map(G.sealsFor)).toEqual([0, 3, 7, 10, 16, 22, 37]);
  });

  it('pieczęć daje +3% dukatów i +3% nauki', () => {
    const s: GameState = { ...G.fresh(), seals: 50, house: 'puchacz' };
    expect(G.mult(s)).toBeCloseTo(2.5);
    expect(G.coinMult(s)).toBeCloseTo(2.5);
    expect(G.sealLearn(s)).toBeCloseTo(2.5);
    expect(G.learnMult(s, 'w')).toBeCloseTo(3.75); // z premią domu do Wiedzy
    expect(G.learnMult(s, 'wo')).toBeCloseTo(2.5);
    expect(sealsText(s)).toBe('Pieczęcie dziekana: 50 (+150% dukatów i nauki)');
  });

  it('więcej pieczęci nie zawyża renomy za ten sam majątek w przeliczeniu na zarobki', () => {
    const plain: GameState = { ...G.fresh(), coins: 20000 };
    const sealed: GameState = { ...plain, seals: 50, coins: 50000 }; // zarabia 2,5 raza więcej
    expect(G.ducatsPerRenoma(plain)).toBe(20);
    expect(G.ducatsPerRenoma(sealed)).toBe(50);
    expect(G.wealthRenoma(sealed)).toBe(G.wealthRenoma(plain));
  });
});

describe('nauka rośnie wolniej niż moc przeciwnika', () => {
  it('dziesięć razy mocniejszy przeciwnik uczy niecałe pięć razy więcej', () => {
    expect([10, 100, 1000, 10000, 100000].map((opp) => G.duelGain(opp, 1))).toEqual([1, 3, 14, 65, 302]);
    expect([10, 100, 1000, 10000, 100000].map((diff) => G.spellGain(diff, 1))).toEqual([2, 8, 37, 172, 797]);
    expect(G.duelGain(10000, 1) / G.duelGain(1000, 1)).toBeCloseTo(4.64, 1);
    // premia do nauki mnoży przyrost wprost
    expect(G.duelGain(1000, 3)).toBe(42);
  });

  it('pojedynek daje mało renomy, zaklęcie dużo: statystyki buduje się walką, a wynik zaklęciami', () => {
    const s: GameState = { ...G.fresh(), w: 3000, wo: 3000, h: 3000, mana: 100 };
    const afterDuel = G.fight(G.selectDuel(s, 15), always(0.99)); // moc 1120
    expect(afterDuel.renoma).toBe(45); // 1120 / 25
    const afterSpell = G.cast(G.selectSpell(s, 15), always(0)); // trudność 1250
    expect(afterSpell.renoma).toBe(313); // 1250 / 4
  });
});

describe('rywale gonią gracza', () => {
  it('bez wyniku z poprzedniego semestru celują w podstawę, która rośnie z pieczęciami gracza', () => {
    expect(G.rivalTarget(0, null)).toBe(10000);
    expect(G.rivalTarget(0, { p: [], r: [] })).toBe(10000); // pusty przebieg to brak punktu odniesienia
    expect(G.rivalTarget(20, null)).toBe(19309); // 10000 * 1,6^1,4
    expect(G.rivalTarget(85, null)).toBe(58928);
  });

  it('w kolejnych celują w wynik gracza z poprzedniego semestru z zapasem 10%', () => {
    expect(G.rivalTarget(0, { p: [10, 500], r: [100, 20000] })).toBe(22000);
    expect(G.rivalTarget(0, { p: [5], r: [50] })).toBe(10000); // słaby semestr: zostaje podstawa
    expect(G.rivalTarget(85, { p: [5], r: [100000] })).toBe(110000);
  });

  it('najlepszy rywal kończy semestr w okolicach celu, pozostali proporcjonalnie niżej', () => {
    let s = G.fresh(2, 0, 0, { p: [1], r: [20000] });
    for (let i = 0; i < 20; i++) s = G.endDay(s, always(0.5)); // los dokładnie średni
    const rivals = s.rivals.map((r) => r.renoma).sort((a, b) => b - a);
    expect(rivals[0]).toBeGreaterThan(21000);
    expect(rivals[0]).toBeLessThan(23000);
    expect(rivals[1] / rivals[0]).toBeCloseTo(0.6, 1);
    expect(rivals[2] / rivals[0]).toBeCloseTo(0.3, 1);
  });
});

describe('majątek liczy się do renomy', () => {
  it('sakiewka, skrytka, zbiory i wartość odsprzedaży chowańców dają 1 punkt za 20 dukatów', () => {
    const s: GameState = {
      ...G.fresh(),
      renoma: 100,
      coins: 400,
      vault: 300,
      pending: 200,
      own: { sowa: 2, grzadka: 1, kociol: 0, szklarnia: 0 },
    };
    // sowy: 25 + 29 (połowa z 50 i z 57,5), grządka: 80
    expect(G.assetsValue(s)).toBe(134);
    expect(G.wealth(s)).toBe(1034);
    expect(G.wealthRenoma(s)).toBe(51);
    expect(G.renomaTotal(s)).toBe(151);
    expect(renomaBreakdown(s)).toMatchObject({ total: 151, deeds: 100, fromWealth: 51, wealth: 1034 });
  });

  it('wartość chowańców równa się temu, co dałaby ich sprzedaż sztuka po sztuce', () => {
    let s: GameState = { ...G.fresh(), w: 400, h: 400, coins: 1e6 };
    for (let i = 0; i < 12; i++) s = G.buyAsset(s, i % 4);
    const value = G.assetsValue(s);
    let sold = s;
    let got = 0;
    for (let i = 0; i < 4; i++) {
      while (sold.own[(['sowa', 'grzadka', 'kociol', 'szklarnia'] as const)[i]] > 0) {
        const before = sold.coins;
        sold = G.sellAsset(sold, i);
        got += sold.coins - before;
      }
    }
    expect(got).toBe(value);
    // sprzedaż niczego nie zmienia w majątku ani w renomie, więc nie trzeba wyprzedawać przed końcem semestru
    expect(G.wealth(sold)).toBe(G.wealth(s));
    expect(G.renomaTotal(sold)).toBe(G.renomaTotal(s));
  });

  it('kupno chowańca obniża majątek o połowę ceny, a sprzętu i korepetycji o całą', () => {
    const s: GameState = { ...G.fresh(), coins: 2000 };
    expect(G.wealth(s) - G.wealth(G.buyAsset(s, 1))).toBe(80); // grządka za 160
    expect(G.wealth(s) - G.wealth(G.buyGear(s, 0))).toBe(60); // różdżka za 60
    expect(G.wealth(s) - G.wealth(G.train(s, 'w'))).toBe(24);
  });

  it('ranking, rekord i pieczęcie liczą się od sumy, a ceny zależne od renomy tylko od czynów', () => {
    const rich: GameState = { ...G.fresh(), renoma: 1000, coins: 40000, sat: 40 };
    const poor: GameState = { ...rich, coins: 0 };
    expect(G.renomaTotal(rich)).toBe(3000);
    expect(G.ranking(rich).find((r) => r.me)!.renoma).toBe(3000);
    expect(G.bribeCost(rich)).toBe(G.bribeCost(poor));
    expect(G.cleanseCost(rich)).toBe(G.cleanseCost(poor));
    let end: GameState = { ...rich, day: 20 };
    end = G.endDay(end, always(0.5));
    expect(end.earned).toBe(G.sealsFor(3000));
    expect(end.best).toBe(3000);
    expect(end.track.r[19]).toBe(3000);
  });

  it('nieodebrane zbiory i skrytka liczą się na koniec semestru bez odbierania', () => {
    const a = G.endDay({ ...G.fresh(), day: 20, renoma: 500, pending: 2000, vault: 1000 }, always(0.5));
    const b = G.endDay({ ...G.fresh(), day: 20, renoma: 500, coins: 3030 }, always(0.5));
    expect(a.best).toBe(b.best);
    expect(a.best).toBe(651);
  });
});

describe('karczma', () => {
  it('podaje jeden eliksir, który zawsze odnawia całą manę i podnosi przesycenie o 5%', () => {
    expect(ELIXIRS).toHaveLength(1);
    const s = { ...G.fresh(), mana: 5, coins: 100 };
    expect(G.elixirPrice(s)).toBe(5); // 5 + 0,075 * moc 6
    const after = G.drink(s, 0, always(0.99));
    expect(after).toMatchObject({ mana: 100, sparks: s.sparks - 1, coins: 95, sat: 5 });
    // przesycenie nie osłabia eliksiru: nawet przy 95% wraca cała mana
    const soaked = { ...s, sat: 95, coins: 100000 };
    expect(G.drink(soaked, 0, always(0.99))).toMatchObject({ mana: 100, sat: 100 });
    expect(G.canDrink({ ...soaked, sat: 100 }, 0)).toBe(false);
  });

  it('każdy wypity eliksir podraża następny o 35%, więc przy 50% przesycenia kosztuje 20 razy więcej', () => {
    const s = { ...G.fresh(), w: 2000, wo: 2000, h: 2000, coins: 1e6, mana: 0 };
    expect(G.power(s)).toBe(1667);
    expect(G.elixirPrice(s)).toBe(130); // 5 + 0,075 * 1667
    expect(G.elixirPrice({ ...s, sat: 5 })).toBe(176);
    expect(G.elixirPrice({ ...s, sat: 25 })).toBe(583);
    expect(G.elixirPrice({ ...s, sat: 50 })).toBe(2614);
    expect(G.elixirPrice({ ...s, sat: 75 })).toBe(11723);
    expect(G.elixirPrice({ ...s, sat: 50 }) / G.elixirPrice(s)).toBeCloseTo(20.1, 1);
    // cena idzie w górę razem z mocą, żeby karczma liczyła się także późno w semestrze
    expect(G.elixirPrice({ ...s, w: 20000, wo: 20000, h: 20000 })).toBe(1255);
  });

  it('kuracja zbija przesycenie do zera, nie zużywa iskry i kosztuje zawsze tyle, co 40 czystych eliksirów', () => {
    const s = { ...G.fresh(), w: 2000, wo: 2000, h: 2000, coins: 10000, sat: 30 };
    expect(G.cleanseCost(s)).toBe(5201); // 40 * 130,025
    expect(G.cleanseCost({ ...s, sat: 90 })).toBe(5201);
    expect(G.cleanse(s)).toMatchObject({ sat: 0, coins: 4799, sparks: s.sparks });
    // opłaca się dopiero przy wyższym przesyceniu: przy 30% eliksir kosztuje 6 razy mniej niż kuracja
    expect(G.cleanseCost(s) / G.elixirPrice(s)).toBeGreaterThan(6);
    expect(G.cleanseCost(s) / G.elixirPrice({ ...s, sat: 60 })).toBeLessThan(1.2);
  });

  it('nie ma czego zbijać przy zerze ani za co bez dukatów', () => {
    const clean = { ...G.fresh(), sat: 0 };
    expect(G.cleanse(clean)).toBe(clean);
    expect(tavern(clean)).toMatchObject({ cureText: 'Przesycenie na zerze', cureDisabled: true, cureNote: '' });
    const poor = { ...G.fresh(), sat: 60, coins: 10 };
    expect(G.cleanse(poor)).toBe(poor);
    expect(tavern(poor)).toMatchObject({ cureDisabled: true, cureNote: 'Na kurację brakuje 208 duk.' });
  });

  it('karta karczmy pokazuje cenę, przesycenie i kurację razem oraz mówi, czemu nie da się pić', () => {
    const s = { ...G.fresh(), house: 'jez' as const, w: 2000, wo: 2000, h: 2000, coins: 10000, mana: 0, sat: 25 };
    expect(tavern(s)).toEqual({
      name: 'Płynna błyskawica',
      effect: 'Mana do pełna za 1 iskrę, +5% przesycenia',
      price: '583 duk.',
      drinkDisabled: false,
      note: '',
      sat: 25,
      satText: 'Przesycenie, samo spada o 9 dziennie',
      priceText: 'Eliksir kosztuje teraz 583 duk., po kuracji 130 duk.',
      cureText: 'Kuracja do zera: 5201 duk.',
      cureDisabled: false,
      cureNote: '',
    });
    expect(tavern({ ...s, sat: 0 }).priceText).toBe('Każdy eliksir podraża następny o 35%.');
    expect(tavern({ ...s, mana: 100 })).toMatchObject({ drinkDisabled: true, note: 'Mana jest pełna' });
    expect(tavern({ ...s, sparks: 0 })).toMatchObject({ drinkDisabled: true, note: 'Brak iskier' });
    expect(tavern({ ...s, coins: 500 })).toMatchObject({ drinkDisabled: true, note: 'Brakuje 83 duk.' });
    expect(tavern({ ...s, sat: 100 }).note).toBe('Przesycenie na granicy, potrzebna kuracja');
  });
});

describe('skrytka', () => {
  it('wpłata kosztuje 5% prowizji, wypłata jest darmowa', () => {
    const s = { ...G.fresh(), coins: 1000 };
    const inVault = G.deposit(s, 1000);
    expect(inVault).toMatchObject({ coins: 0, vault: 950 });
    expect(G.withdraw(inVault)).toMatchObject({ coins: 950, vault: 0 });
    expect(G.deposit(G.deposit(s, 500), 500).vault).toBe(950);
  });

  it('dukaty w skrytce rosną co dzień o 3% z procentem składanym', () => {
    let s: GameState = { ...G.fresh(), vault: 1000 };
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      s = G.endDay(s, always(0.5));
      seen.push(s.vault);
    }
    expect(seen).toEqual([1030, 1061, 1093, 1126]);
    expect(s.last?.text).toContain('skrytka urosła o 33');
    expect(G.endDay(G.fresh(), always(0.5)).last?.text).toBe('+3 iskry, mana odpoczęła.');
  });

  it('po dwóch dniach odsetki pokrywają prowizję od wpłaty', () => {
    let s = G.deposit({ ...G.fresh(), coins: 1000 }, 1000);
    expect(s.vault).toBe(950);
    s = G.endDay(G.endDay(s, always(0.5)), always(0.5));
    expect(s.vault).toBe(1008); // 950 -> 979 -> 1008, czyli więcej niż wpłacone 1000
    expect(vault(s).growthText).toBe('Rośnie o 3% dziennie. Jutro będzie tu 1038 duk.');
    expect(vault(G.fresh()).growthText).toBe('Rośnie o 3% dziennie.');
  });

  it('najmniejsza wpłata to 20 dukatów i nie da się wpłacić więcej, niż się ma', () => {
    const s = { ...G.fresh(), coins: 100 };
    expect(G.deposit(s, 19)).toBe(s);
    expect(G.deposit(s, 101)).toBe(s);
    expect(G.deposit(s, 20.5)).toBe(s);
    expect(G.deposit(s, 20)).toMatchObject({ coins: 80, vault: 19 });
    expect(G.withdraw(s)).toBe(s);
  });

  it('zaczepka w karczmie zabiera tylko z sakiewki', () => {
    const base: GameState = { ...G.fresh(), renoma: 100, risk: 100, mana: 10, coins: 1005 };
    const exposed = G.drink(base, 0, always(0.99));
    expect(exposed.coins).toBe(800); // 1000 po eliksirze za 5, minus 20%
    const safe = G.drink(G.deposit(base, 1000), 0, always(0.99));
    expect(safe.vault).toBe(950);
    expect(safe.coins).toBe(0);
    expect(safe.coins + safe.vault).toBeGreaterThan(exposed.coins);
  });

  it('za dukaty w skrytce nic się nie kupi, dopóki się ich nie wypłaci', () => {
    const s = G.deposit({ ...G.fresh(), coins: 500 }, 500);
    expect(G.canBuyGear(s, 0)).toBe(false);
    expect(G.canBuyGear(G.withdraw(s), 0)).toBe(true);
  });

  it('karta skrytki podaje gotowe kwoty i prowizję', () => {
    const v = vault({ ...G.fresh(), coins: 301, vault: 40 });
    expect(v).toMatchObject({
      amountText: '40 duk.',
      all: 301,
      half: 150,
      allText: 'Wpłać wszystko (301)',
      halfText: 'Wpłać połowę (150)',
      allDisabled: false,
      halfDisabled: false,
      feeText: 'Prowizja od całości: 15 duk.',
      withdrawText: 'Wypłać 40',
      withdrawDisabled: false,
    });
    expect(vault(G.fresh())).toMatchObject({ allDisabled: false, halfDisabled: true, withdrawDisabled: true });
    expect(vault({ ...G.fresh(), coins: 5 }).feeText).toContain('20 dukatów');
  });

  it('skrytka przepada z końcem semestru jak reszta dukatów', () => {
    let s = G.deposit({ ...G.fresh(), coins: 500 }, 500);
    for (let i = 0; i < 20; i++) s = G.endDay(s, always(0.5));
    expect(s.over).toBe(true);
    expect(G.withdraw(s)).toBe(s);
    expect(G.newSemester(s).vault).toBe(0);
  });
});

describe('domy', () => {
  it('dom wybiera się raz na semestr', () => {
    const s = G.chooseHouse(G.fresh(), 'jez');
    expect(s.house).toBe('jez');
    expect(G.chooseHouse(s, 'wydra')).toBe(s);
    expect(G.chooseHouse(G.fresh(), 'nieznany' as never).house).toBeNull();
  });

  it('bez domu obowiązują liczby bazowe', () => {
    const s = G.fresh();
    expect(G.perks(s)).toMatchObject({ sparksPerDay: 3, sparksCap: 8, manaPerDay: 40, satDecay: 6, duelCost: 25, coins: 1 });
    expect(G.learnMult(s, 'w')).toBe(1);
  });

  it('każdy dom daje swoją premię', () => {
    const spent = { ...G.fresh(), mana: 0, sparks: 0, sat: 50 };
    const day = (house: 'puchacz' | 'salamandra' | 'jez' | 'wydra') => G.endDay({ ...spent, house }, always(0.5));
    expect(day('puchacz')).toMatchObject({ mana: 55, sparks: 3, sat: 44 });
    expect(day('jez')).toMatchObject({ mana: 40, sparks: 4, sat: 41 });
    expect(day('salamandra')).toMatchObject({ mana: 40, sparks: 3, sat: 44 });
    expect(G.duelCost({ ...G.fresh(), house: 'salamandra' })).toBe(20);
    expect(G.coinMult({ ...G.fresh(), house: 'wydra' })).toBeCloseTo(1.2);
    expect(G.assetIncome({ ...G.fresh(), house: 'wydra' }, { key: 'sowa', name: '', income: 10, price: 50 })).toBe(12);
  });

  it('Dom Jeża mieści w zapasie 9 iskier, pozostałe 8', () => {
    expect(G.endDay({ ...G.fresh(), house: 'jez', sparks: 8 }, always(0.5)).sparks).toBe(9);
    expect(G.endDay({ ...G.fresh(), house: 'puchacz', sparks: 8 }, always(0.5)).sparks).toBe(8);
  });

  it('ulubiona statystyka domu rośnie szybciej w pojedynkach i na korepetycjach', () => {
    const strong = { ...G.fresh(), w: 300, wo: 300, h: 300 };
    expect(G.duelGains({ ...strong, house: 'salamandra' }, 200)).toEqual({ w: 5, wo: 7, h: 5 }); // 0,14 * 200^(2/3) = 4,8
    expect(G.duelGainText({ w: 2, wo: 4, h: 2 })).toBe('Wiedza +2, Wola +4, Hart +2');
    expect(G.duelGainText({ w: 3, wo: 3, h: 3 })).toBe('Wiedza, Wola i Hart +3');
    expect(G.lessonGain({ ...strong, house: 'puchacz' }, 'w')).toBe(23);
    expect(G.lessonGain({ ...strong, house: 'puchacz' }, 'wo')).toBe(15);
    expect(G.lessonGain({ ...strong, house: 'wydra' }, 'h')).toBe(17);
  });

  it('Salamandra płaci za pojedynek 20 many także na liście i w pasku akcji', () => {
    const s = G.selectDuel({ ...G.fresh(), house: 'salamandra', mana: 20 }, 0);
    expect(duelRows(s)[0].meta).toContain('20 many');
    expect(actionBar(s, 'duel').disabled).toBe(false);
    expect(G.fight(s, always(0.99)).mana).toBe(0);
    expect(actionBar({ ...s, house: 'puchacz' }, 'duel').disabled).toBe(true);
  });

  it('opisy domów są kompletne', () => {
    expect(HOUSES).toHaveLength(4);
    for (const h of HOUSES) expect(h.name && h.motto && h.statsText && h.perkText).toBeTruthy();
  });
});

describe('korepetycje', () => {
  it('lekcja podnosi statystykę o 5%, a każda kolejna jest droższa o 8%', () => {
    const s = { ...G.fresh(), w: 100, coins: 10000 };
    expect(G.lessonGain(s, 'w')).toBe(5);
    expect(G.lessonCost(s, 'w')).toBe(300);
    const one = G.train(s, 'w');
    expect(one).toMatchObject({ w: 105, coins: 9700, lessons: 1 });
    expect(G.lessonCost(one, 'w')).toBe(Math.round(105 * 3 * 1.08));
    expect(G.lessonCost(one, 'wo')).toBe(Math.round(7 * 3 * 1.08)); // licznik jest wspólny dla statystyk
  });

  it('niskie statystyki rosną co najmniej o 1', () => {
    const s = G.fresh();
    expect(G.lessonGain(s, 'h')).toBe(1);
    expect(lessonRows(s).map((r) => r.info)).toEqual(['8 → 9 (+1)', '7 → 8 (+1)', '6 → 7 (+1)']);
  });

  it('bez dukatów lekcji nie ma, a nowy semestr zeruje licznik', () => {
    const poor = { ...G.fresh(), coins: 5 };
    expect(G.train(poor, 'w')).toBe(poor);
    expect(lessonRows(poor).every((r) => r.disabled)).toBe(true);
    let s: GameState = { ...G.fresh(), coins: 500, lessons: 0 };
    s = G.train(G.train(s, 'w'), 'w');
    expect(s.lessons).toBe(2);
    for (let i = 0; i < 20; i++) s = G.endDay(s, always(0.5));
    expect(G.newSemester(s).lessons).toBe(0);
  });
});

describe('drabinki bez końca', () => {
  it('za nazwaną listą są kolejne kręgi, każdy szczebel o 40% trudniejszy', () => {
    expect(G.spellAt(19).name).toBe('Wyprostowanie Krzywej Wieży');
    expect(G.spellAt(20)).toEqual({ name: 'Zatrzymanie zegara na wieży II', diff: 6600, cost: 100 });
    expect(G.spellAt(24).name).toBe('Wyprostowanie Krzywej Wieży II');
    expect(G.spellAt(25).name).toBe('Zatrzymanie zegara na wieży III');
    expect(G.duelAt(18).name).toBe('Smok z herbu akademii');
    expect(G.duelAt(19)).toEqual({ name: 'Gargulec z dachu wieży II', power: 4300 });
    expect(G.duelAt(23).name).toBe('Smok z herbu akademii II');
    for (let i = 19; i < 80; i++) {
      const step = G.spellAt(i + 1).diff / G.spellAt(i).diff;
      expect(step, `zaklęcie ${i + 1}`).toBeGreaterThan(1.3);
      expect(step, `zaklęcie ${i + 1}`).toBeLessThan(1.5);
      const duelStep = G.duelAt(i + 1).power / G.duelAt(i).power;
      expect(duelStep, `przeciwnik ${i + 1}`).toBeGreaterThan(1.3);
      expect(duelStep, `przeciwnik ${i + 1}`).toBeLessThan(1.5);
    }
  });

  it('lista pokazuje całą nazwaną część, a przy większej mocy także wszystko w zasięgu i dwie następne pozycje', () => {
    expect(G.spellCount(G.fresh())).toBe(SPELLS.length);
    expect(G.duelCount(G.fresh())).toBe(DUELS.length);
    // stan ze zgłoszenia: semestr 4, moc 9830, cała nazwana drabinka dawno przerośnięta
    const strong: GameState = { ...G.fresh(4), house: 'jez', w: 10227, wo: 10500, h: 13418 };
    expect(G.power(strong)).toBe(9145);
    const spells = spellRows(strong);
    const duels = duelRows(strong);
    expect(spells.length).toBeGreaterThan(SPELLS.length);
    expect(duels.length).toBeGreaterThan(DUELS.length);
    expect(spells.slice(-2).every((r) => r.chance === 0)).toBe(true);
    expect(duels.slice(-2).every((r) => r.chance === 0)).toBe(true);
    expect(spells[spells.length - 3].chance).toBeGreaterThan(0);
    // są przeciwnicy i zaklęcia, które uczą
    expect(duels.some((r) => r.chance >= 60 && r.note.startsWith('Wiedza'))).toBe(true);
    expect(spells.some((r) => r.chance >= 60 && !r.note.includes('już nie uczy'))).toBe(true);
    expect(goal(strong).note).toContain('Brakuje');
  });

  it('da się wybrać i rzucić zaklęcie spoza nazwanej listy, a nagroda rośnie z jego trudnością', () => {
    const strong: GameState = { ...G.fresh(), w: 60000, wo: 7, h: 6 };
    const s = G.selectSpell(strong, 22);
    expect(s.sel).toBe(22);
    expect(G.selectSpell(strong, G.spellCount(strong))).toBe(strong);
    const after = G.cast(s, always(0));
    expect(after.coins - 30).toBe(Math.round(G.spellAt(22).diff * 1.5));
    expect(actionBar(s, 'spell').name).toBe(G.spellAt(22).name);
    const d = G.selectDuel(strong, 21);
    expect(G.fight(d, always(0.99)).w).toBeGreaterThan(d.w);
  });

  it('wydarzenie dnia nie wskazuje kukły, gdy gracz przerósł nazwaną listę', () => {
    const strong: GameState = { ...G.fresh(4), house: 'jez', w: 10227, wo: 10500, h: 13418 };
    const p = G.power(strong);
    const rng = seeded(3);
    for (let i = 0; i < 300; i++) {
      const e = G.rollEvent(strong, rng);
      if (e.kind === 'duel') {
        expect(G.teaches(p, G.duelPower(strong, e.index)), `przeciwnik ${e.index}`).toBe(true);
        expect(G.duelChance(p, G.duelPower(strong, e.index))).toBeGreaterThan(0);
      }
      if (e.kind === 'spell') expect(G.teaches(p, G.spellDiff(strong, e.index)), `zaklęcie ${e.index}`).toBe(true);
    }
  });
});

describe('zapis dużych liczb', () => {
  it('pasek statystyk skraca liczby od 10 tysięcy w górę', () => {
    expect([0, 9999, 10000, 10227, 14233, 99949, 123456, 999499, 999500, 1500000].map(compact)).toEqual([
      '0',
      '9999',
      '10k',
      '10,2k',
      '14,2k',
      '99,9k',
      '123k',
      '999k',
      '1M',
      '1,5M',
    ]);
    // żadna skrócona liczba nie ma spacji, więc nie złamie się w pasku na dwie linie
    for (const n of [10000, 14233, 250000, 3e6]) expect(compact(n)).not.toContain(' ');
  });
});

describe('gęstość drabinek', () => {
  it('przy każdej mocy jest co uczy, a następny szczebel nie jest za daleko', () => {
    for (let p = 40; p <= 3000000; p = Math.ceil(p * 1.013)) {
      const s = { ...G.fresh(), w: p * 3 - 10, wo: 7, h: 6 };
      const power = G.power(s);
      const teachingSpells = spellRows(s).filter((r, i) => r.chance >= 60 && G.teaches(power, G.spellDiff(s, i)));
      const teachingDuels = duelRows(s).filter((r, i) => r.chance >= 60 && G.teaches(power, G.duelPower(s, i)));
      expect(teachingSpells.length, `zaklęcia przy mocy ${power}`).toBeGreaterThanOrEqual(2);
      expect(teachingDuels.length, `pojedynki przy mocy ${power}`).toBeGreaterThanOrEqual(2);
      const nextSpell = spellRows(s).findIndex((r) => r.chance === 0);
      expect(nextSpell, `jest następne zaklęcie przy mocy ${power}`).toBeGreaterThanOrEqual(0);
      expect(G.spellReach(G.spellDiff(s, nextSpell)) / power, `następne zaklęcie przy mocy ${power}`).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('rosnąca trudność semestrów', () => {
  it('każdy kolejny semestr wymaga o 8% więcej mocy, a pierwszy jest bez zmian', () => {
    const first = G.fresh();
    const third = G.fresh(3);
    expect(G.difficulty(first)).toBe(1);
    expect(G.spellDiff(first, 9)).toBe(160);
    expect(G.difficulty(third)).toBeCloseTo(1.16);
    expect(G.spellDiff(third, 9)).toBe(186);
    expect(G.duelPower(third, 10)).toBe(244);
    expect(difficultyText(first)).toBe('');
    expect(difficultyText(third)).toContain('16%');
  });

  it('ta sama moc daje w późniejszym semestrze mniejszą szansę', () => {
    const mk = (sem: number) => G.selectSpell({ ...G.fresh(sem), house: 'puchacz' as const, w: 470, wo: 7, h: 6 }, 9);
    expect(G.power(mk(1))).toBe(160);
    expect(spellRows(mk(1))[9].chance).toBe(57);
    expect(spellRows(mk(3))[9].chance).toBe(17);
    expect(spellRows(mk(3))[9].meta).toContain('trudność 186');
    // przy mocy 185 „Pojedynek z prefektem" jest w zasięgu w pierwszym semestrze, a w czwartym już nie
    const at185 = (sem: number) => ({ ...G.fresh(sem), w: 545, wo: 7, h: 6 });
    expect(goal(at185(1)).name).toBe('Rytuał na dachu wieży');
    expect(goal(at185(4)).name).toBe('Pojedynek z prefektem');
  });

  it('nagrody liczą się od trudności bazowej, więc nie rosną razem z wymaganiami', () => {
    const mk = (sem: number) => G.selectSpell({ ...G.fresh(sem), w: 3000, wo: 3000, h: 3000 }, 9);
    const a = G.cast(mk(1), always(0));
    const b = G.cast(mk(5), always(0));
    expect(b.coins - mk(5).coins).toBe(a.coins - mk(1).coins);
    expect(b.renoma).toBe(a.renoma);
  });
});

describe('sesja egzaminacyjna', () => {
  it('ostatnie trzy dni dają +50% dukatów i renomy z zaklęć', () => {
    const mk = (day: number) => G.selectSpell({ ...G.fresh(), day, w: 600, wo: 7, h: 6 }, 9);
    expect([17, 18, 19, 20].map((d) => G.inSession(mk(d)))).toEqual([false, true, true, true]);
    const normal = G.cast(mk(17), always(0));
    const session = G.cast(mk(18), always(0));
    expect(normal.coins - 30).toBe(240);
    expect(session.coins - 30).toBe(360);
    expect(normal.renoma).toBe(40);
    expect(session.renoma).toBe(60);
    expect(today(mk(18)).join(' ')).toContain('Sesja egzaminacyjna');
    expect(today(mk(20)).join(' ')).toContain('ostatni dzień');
    expect(today(mk(17))).toEqual([]);
  });
});

describe('wydarzenia dnia', () => {
  const ready = (patch: Partial<GameState>): GameState => ({ ...G.fresh(), w: 600, wo: 7, h: 6, ...patch });

  it('zaklęcie dnia daje podwójne dukaty i naukę tylko dla wskazanego zaklęcia', () => {
    const s = G.selectSpell(ready({ event: { kind: 'spell', index: 9 } }), 9);
    const plain = G.cast({ ...s, event: null }, always(0));
    const daily = G.cast(s, always(0));
    expect(daily.coins - 30).toBe((plain.coins - 30) * 2);
    expect(plain.w - s.w).toBe(11); // 0,37 * 160^(2/3) = 10,9
    expect(daily.w - s.w).toBe(22); // 21,8 po podwojeniu
    const other = G.cast(G.selectSpell(s, 8), always(0));
    expect(other.coins - 30).toBe(165);
    expect(spellRows(s).filter((r) => r.daily).map((r) => r.id)).toEqual([9]);
    expect(today(s)[0]).toContain('Przywołanie chochlika');
  });

  it('przeciwnik dnia daje podwójne statystyki', () => {
    const s = G.selectDuel(ready({ event: { kind: 'duel', index: 8 } }), 8);
    const plain = G.fight({ ...s, event: null }, always(0.99));
    const daily = G.fight(s, always(0.99));
    expect(plain.w - s.w).toBe(3); // 0,14 * 106^(2/3) = 3,1
    expect(daily.w - s.w).toBe(6); // 6,3 po podwojeniu
    expect(duelRows(s)[8].daily).toBe(true);
    expect(duelRows(s)[7].daily).toBe(false);
  });

  it('dzień otwarty obniża cenę korepetycji, a żadne wydarzenie nie rusza cen eliksirów', () => {
    const price = G.elixirPrice(ready({}));
    for (const kind of ['spell', 'duel', 'janitor', 'tutor'] as const) {
      expect(G.elixirPrice(ready({ event: { kind, index: 0 } }))).toBe(price);
    }
    expect(G.lessonCost(ready({}), 'w')).toBe(1800);
    expect(G.lessonCost(ready({ event: { kind: 'tutor', index: 0 } }), 'w')).toBe(1260);
  });

  it('gdy woźny ma wolne, wpadka kosztuje manę, ale nie kończy się szlabanem', () => {
    const s = G.selectSpell({ ...G.fresh(), event: { kind: 'janitor', index: 0 } }, 1);
    const bad = G.cast(s, always(0.99));
    expect(bad.detention).toBe(false);
    expect(bad.mana).toBe(s.mana - SPELLS[1].cost);
    expect(bad.last?.ok).toBe(false);
  });

  it('ekrany pokazują tylko to, co ich dotyczy', () => {
    const s = ready({ event: { kind: 'tutor', index: 0 } });
    expect(today(s, 'home')).toHaveLength(1);
    expect(today(s, 'workshop')).toHaveLength(1);
    expect(today(s, 'spells')).toEqual([]);
    expect(today(G.fresh())).toEqual([]);
  });

  it('losowanie wybiera zaklęcie i przeciwnika, których gracz może użyć i które uczą', () => {
    const rng = seeded(11);
    const s = ready({});
    const p = G.power(s);
    const kinds = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const e = G.rollEvent(s, rng);
      kinds.add(e.kind);
      if (e.kind === 'spell') {
        expect(G.spellChance(p, G.spellDiff(s, e.index))).toBeGreaterThan(0);
        expect(G.teaches(p, G.spellDiff(s, e.index))).toBe(true);
      }
      if (e.kind === 'duel') expect(G.duelChance(p, G.duelPower(s, e.index))).toBeGreaterThan(0);
    }
    expect([...kinds].sort()).toEqual(['duel', 'janitor', 'spell', 'tutor']);
  });

  it('nowy dzień losuje wydarzenie, a pierwszy dzień semestru go nie ma', () => {
    expect(G.fresh().event).toBeNull();
    expect(G.endDay(G.fresh(), seeded(5)).event).not.toBeNull();
  });
});

describe('porównanie z poprzednim semestrem', () => {
  it('koniec dnia zapisuje moc i renomę, a nowy semestr przenosi je jako punkt odniesienia', () => {
    let s: GameState = { ...G.fresh(), renoma: 50, coins: 0 };
    s = G.endDay(s, always(0.5));
    expect(s.track).toEqual({ p: [6], r: [50] });
    expect(comparison(s)).toBeNull(); // w pierwszym semestrze nie ma z czym porównać
    s = { ...s, renoma: 900, w: 300 };
    for (let i = 0; i < 19; i++) s = G.endDay(s, always(0.5));
    expect(s.over).toBe(true);
    expect(s.track.r).toHaveLength(20);
    const next = G.newSemester(s);
    expect(next.prev).toEqual(s.track);
    expect(next.track).toEqual({ p: [], r: [] });
    const c = comparison(next)!;
    expect(c.text).toContain('Semestr temu na koniec dnia 1: moc 6, renoma 50.');
    // nowy semestr zaczyna z 30 dukatami, czyli z 1 punktem renomy za majątek
    expect(c.text).toContain('Teraz: moc 6 (+0), renoma 1 (-49).');
    expect(c.ahead).toBe(false);
    expect(comparison({ ...next, renoma: 80 })!.ahead).toBe(true);
  });
});

describe('semestr', () => {
  it('kończy się po 20 dniach, a nowy zachowuje tylko pieczęcie i rekord', () => {
    let s: GameState = { ...G.fresh(), renoma: 4000, coins: 999, w: 500 };
    for (let i = 0; i < 20; i++) s = G.endDay(s, always(0.5));
    expect(s.over).toBe(true);
    expect(s.earned).toBe(9); // 1,2 * 4049^0,25 = 9,57
    const next = G.newSemester(s);
    // rekord to renoma za czyny (4000) plus za majątek (999 dukatów to 49 punktów)
    expect(next).toMatchObject({ sem: 2, seals: 9, best: 4049, day: 1, coins: 30, w: 8, renoma: 0 });
    expect(G.mult(next)).toBeCloseTo(1.27); // dukaty: +3% za pieczęć
    expect(G.sealLearn(next)).toBeCloseTo(1.27); // nauka: +3% za pieczęć
    expect(next.house).toBeNull(); // dom wybiera się od nowa
    expect(next.lessons).toBe(0);
  });

  it('losowa rozgrywka nigdy nie psuje liczb', () => {
    const rng = seeded(42);
    let s = G.fresh();
    for (let i = 0; i < 6000; i++) {
      s = s.over ? G.newSemester(s) : botStep(s, rng, i % 3 ? 'expert' : 'casual');
      for (const k of ['mana', 'sparks', 'sat', 'coins', 'pending', 'w', 'wo', 'h', 'renoma'] as const) {
        expect(Number.isInteger(s[k]) && s[k] >= 0, `${k}=${s[k]} w kroku ${i}`).toBe(true);
      }
      expect(s.mana).toBeLessThanOrEqual(100);
      expect(s.sat).toBeLessThanOrEqual(100);
    }
  });
});

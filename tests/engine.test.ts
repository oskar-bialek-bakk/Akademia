import { describe, expect, it } from 'vitest';
import { DUELS, DUEL_COST, HOUSES, SPELLS } from '../src/game/data';
import * as G from '../src/game/engine';
import type { GameState } from '../src/game/types';
import { actionBar, assetRows, duelRows, lessonRows, slots, spellRows } from '../src/game/view';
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
    expect(rows[0].paybackText).toBe('Zwrot po 5,0 dnia · do końca semestru 19 dni');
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
    const lateGame = assetRows({ ...G.fresh(), day: 16 }); // zostały 4 wypłaty
    expect(lateGame[0].paybackText).toBe('Zwrot po 5,0 dnia · do końca semestru 4 dni');
    expect(lateGame.every((r) => r.late)).toBe(true);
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
    expect(G.duelGains({ ...strong, house: 'salamandra' }, 200)).toEqual({ w: 3, wo: 5, h: 3 });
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

describe('gęstość drabinek', () => {
  it('przy każdej mocy jest co uczy, a następny szczebel nie jest za daleko', () => {
    for (let p = 40; p <= 3000; p += 7) {
      const s = { ...G.fresh(), w: p * 3 - 10, wo: 7, h: 6 };
      const power = G.power(s);
      const teachingSpells = spellRows(s).filter((r, i) => r.chance >= 60 && G.teaches(power, SPELLS[i].diff));
      const teachingDuels = duelRows(s).filter((r, i) => r.chance >= 60 && G.teaches(power, DUELS[i].power));
      expect(teachingSpells.length, `zaklęcia przy mocy ${power}`).toBeGreaterThanOrEqual(2);
      expect(teachingDuels.length, `pojedynki przy mocy ${power}`).toBeGreaterThanOrEqual(2);
      const nextSpell = SPELLS.find((d) => G.spellChance(power, d.diff) === 0)!;
      expect(G.spellReach(nextSpell.diff) / power, `następne zaklęcie przy mocy ${power}`).toBeLessThanOrEqual(1.5);
    }
  });
});

describe('semestr', () => {
  it('kończy się po 20 dniach, a nowy zachowuje tylko pieczęcie i rekord', () => {
    let s: GameState = { ...G.fresh(), renoma: 4000, coins: 999, w: 500 };
    for (let i = 0; i < 20; i++) s = G.endDay(s, always(0.5));
    expect(s.over).toBe(true);
    expect(s.earned).toBe(10);
    const next = G.newSemester(s);
    expect(next).toMatchObject({ sem: 2, seals: 10, best: 4000, day: 1, coins: 30, w: 8, renoma: 0 });
    expect(G.mult(next)).toBeCloseTo(1.3);
    expect(next.house).toBeNull(); // dom wybiera się od nowa
    expect(next.lessons).toBe(0);
  });

  it('losowa rozgrywka nigdy nie psuje liczb', () => {
    const rng = seeded(42);
    let s = G.fresh();
    for (let i = 0; i < 6000; i++) {
      s = s.over ? G.newSemester(s) : botStep(s, rng, i % 3 ? 'mixed' : 'spells');
      for (const k of ['mana', 'sparks', 'sat', 'coins', 'pending', 'w', 'wo', 'h', 'renoma'] as const) {
        expect(Number.isInteger(s[k]) && s[k] >= 0, `${k}=${s[k]} w kroku ${i}`).toBe(true);
      }
      expect(s.mana).toBeLessThanOrEqual(100);
      expect(s.sat).toBeLessThanOrEqual(100);
    }
  });
});

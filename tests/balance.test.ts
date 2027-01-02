import { describe, expect, it } from 'vitest';
import { HOUSES, SPELLS } from '../src/game/data';
import * as G from '../src/game/engine';
import type { GameState, HouseKey } from '../src/game/types';
import { botStep, playSemester, reach, seeded, type Style } from './helpers';

/**
 * Pilnuje tempa gry na dwóch wzorcach gracza z helpers.ts: starannym (`expert`)
 * i zwykłym (`casual`). Wzorzec staranny odtwarza prawdziwy wynik gracza, na którym
 * gra była strojona, więc jeśli te testy przechodzą, prognozy z README trzymają się gry.
 * Gdy zmieniasz liczby w data.ts albo wzory w engine.ts, zakresy mówią, czy gra nie
 * zrobiła się za szybka albo za wolna, czy domy są wyrównane i czy rywale są w grze.
 */
function career(style: Style, house: HouseKey, seed: number, semesters: number) {
  const rng = seeded(seed);
  let s = G.fresh();
  const out: { reach: number; power: number; renoma: number; place: number; seals: number; top: number }[] = [];
  for (let i = 0; i < semesters; i++) {
    s = playSemester(s, rng, style, house);
    out.push({
      reach: reach(s),
      power: G.power(s),
      renoma: G.renomaTotal(s),
      place: G.place(s),
      seals: s.earned,
      top: Math.max(...s.rivals.map((r) => r.renoma)),
    });
    s = G.newSemester(s);
  }
  return out;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const SEEDS = [1, 2, 3];
const STYLES: Style[] = ['expert', 'casual'];

describe('tempo gry', () => {
  for (const house of HOUSES) {
    for (const style of STYLES) {
      it(`${house.name}, ${style}`, () => {
        const runs = SEEDS.map((seed) => career(style, house.key, seed, 6));
        for (const c of runs) {
          // pierwszy semestr kończy się w górnej części nazwanej drabinki, ale jej nie wyczerpuje
          expect(c[0].reach, 'pierwszy semestr, dolna granica').toBeGreaterThanOrEqual(13);
          expect(c[0].reach, 'pierwszy semestr, górna granica').toBeLessThanOrEqual(19);
          expect(c[0].seals).toBeGreaterThanOrEqual(9);
          expect(c[0].seals).toBeLessThanOrEqual(15);
          // rywale są w grze, ale nikt rozsądny nie kończy ostatni
          for (const sem of c) expect(sem.place).toBeLessThanOrEqual(3);
        }
        // kolejne semestry są wyraźnie szybsze, ale bez lawiny: każdy następny kończy się mocą
        // większą najwyżej 2,5 raza, a szósty kilka razy większą niż pierwszy, nie kilkadziesiąt
        const power = (i: number) => avg(runs.map((c) => c[i].power));
        for (let i = 1; i < 6; i++) {
          expect(power(i) / power(i - 1), `semestr ${i + 1} do ${i}`).toBeGreaterThan(1.05);
          expect(power(i) / power(i - 1), `semestr ${i + 1} do ${i}`).toBeLessThan(2.5);
        }
        expect(power(5) / power(0)).toBeGreaterThan(3);
        expect(power(5) / power(0)).toBeLessThan(16);
      });
    }
  }
});

describe('wynik nie zależy od drobiazgów', () => {
  // Przy nauce proporcjonalnej do mocy przeciwnika ten sam gracz kończył semestr z mocą
  // 8 albo 26 tysięcy zależnie od tego, w które dni wypadł „przeciwnik dnia".
  it('ten sam gracz z inną kolejnością wydarzeń kończy semestr z mocą różną najwyżej dwukrotnie', () => {
    for (const seals of [0, 85]) {
      const power = [1, 2, 3, 4, 5, 6].map((seed) => G.power(playSemester(G.fresh(1, 0, seals), seeded(seed), 'expert', 'jez')));
      expect(Math.max(...power) / Math.min(...power), `${seals} pieczęci`).toBeLessThan(2);
    }
  });

  it('gracz staranny jest lepszy od zwykłego, ale nie o rząd wielkości', () => {
    for (const seals of [0, 85]) {
      const end = (style: Style) =>
        avg(SEEDS.map((seed) => G.renomaTotal(playSemester(G.fresh(1, 0, seals), seeded(seed), style, 'jez'))));
      const ratio = end('expert') / end('casual');
      expect(ratio, `${seals} pieczęci`).toBeGreaterThan(0.9);
      expect(ratio, `${seals} pieczęci`).toBeLessThan(3);
    }
  });
});

describe('pieczęcie przyspieszają grę coraz łagodniej', () => {
  // Przy wzroście wykładniczym każde kolejne 40 pieczęci mnożyło moc przez coraz większy czynnik.
  // Teraz pierwsze 40 daje najwięcej, a każde następne mniej.
  it('każde kolejne 40 pieczęci mnoży końcową moc przez mniejszy czynnik niż poprzednie', () => {
    for (const style of STYLES) {
      const end = (seals: number) =>
        avg([7, 8, 9].map((seed) => G.power(playSemester(G.fresh(1, 0, seals), seeded(seed), style, 'jez'))));
      const steps = [0, 40, 80, 120].map(end);
      for (let i = 1; i < steps.length; i++) {
        const ratio = steps[i] / steps[i - 1];
        expect(ratio, `${style}, ${i * 40} pieczęci`).toBeGreaterThan(1.2);
        expect(ratio, `${style}, ${i * 40} pieczęci`).toBeLessThan(9);
      }
      expect(steps[3] / steps[2], `${style}, trzeci krok wobec pierwszego`).toBeLessThan(steps[1] / steps[0]);
      expect(steps[3] / steps[2], `${style}, trzeci krok`).toBeLessThan(2.5);
    }
  });
});

describe('rywale', () => {
  it('najlepszy rywal kończy blisko gracza starannego, a nie rząd wielkości niżej', () => {
    for (const house of HOUSES) {
      const runs = SEEDS.map((seed) => career('expert', house.key, seed, 6));
      for (let i = 0; i < 6; i++) {
        const ratio = avg(runs.map((c) => c[i].top)) / avg(runs.map((c) => c[i].renoma));
        expect(ratio, `${house.name}, semestr ${i + 1}`).toBeGreaterThan(0.45);
        expect(ratio, `${house.name}, semestr ${i + 1}`).toBeLessThan(1.3);
      }
    }
  });

  it('także po wczytaniu gry z dużą liczbą pieczęci i bez wyniku z poprzedniego semestru', () => {
    // tak wygląda zapis przeniesiony ze starych zasad: 85 pieczęci, punkt odniesienia wyzerowany
    const ratios = SEEDS.map((seed) => {
      const s = playSemester(G.fresh(6, 0, 85), seeded(seed), 'expert', 'jez');
      return Math.max(...s.rivals.map((r) => r.renoma)) / G.renomaTotal(s);
    });
    expect(avg(ratios)).toBeGreaterThan(0.45);
    expect(avg(ratios)).toBeLessThan(1.1);
  });
});

describe('karczma jest wydatkiem, ale nie blokadą', () => {
  it('gracz staranny zużywa prawie wszystkie iskry i co kilka dni bierze kurację', () => {
    for (const seals of [0, 85]) {
      let s: GameState = G.fresh(1, 0, seals);
      const rng = seeded(4);
      let drinks = 0;
      let cures = 0;
      let peak = 0;
      for (let i = 0; i < 200000 && !s.over; i++) {
        const before = s;
        s = botStep(s, rng, 'expert', 'jez');
        if (s.sat > before.sat) drinks++;
        if (s.sat < before.sat && s.day === before.day) cures++;
        peak = Math.max(peak, s.sat);
      }
      expect(drinks, `${seals} pieczęci, eliksiry`).toBeGreaterThanOrEqual(60);
      expect(cures, `${seals} pieczęci, kuracje`).toBeGreaterThanOrEqual(2);
      expect(cures, `${seals} pieczęci, kuracje`).toBeLessThanOrEqual(10);
      expect(peak, `${seals} pieczęci, szczyt przesycenia`).toBeLessThan(100);
    }
  });
});

describe('domy są wyrównane', () => {
  it('po pierwszym semestrze żaden dom nie odstaje mocą bardziej niż o połowę', () => {
    const power = HOUSES.map((h) => avg(STYLES.flatMap((style) => SEEDS.map((seed) => career(style, h.key, seed, 1)[0].power))));
    expect(Math.max(...power) / Math.min(...power)).toBeLessThan(1.5);
  });
});

describe('późne semestry', () => {
  it('trudność przestaje rosnąć, więc nawet setny semestr da się zacząć i rozegrać', () => {
    const late = G.fresh(100, 0, 0);
    expect(G.difficulty(late)).toBe(2);
    expect(G.spellChance(G.power(late), G.spellDiff(late, 0))).toBeGreaterThan(50);
    const end = playSemester(late, seeded(1), 'casual', 'jez');
    expect(G.power(end)).toBeGreaterThan(200);
    expect(SPELLS.length).toBe(20);
  });
});

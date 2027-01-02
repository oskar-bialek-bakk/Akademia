import { describe, expect, it } from 'vitest';
import { HOUSES, SPELLS } from '../src/game/data';
import * as G from '../src/game/engine';
import type { HouseKey } from '../src/game/types';
import { playSemester, reach, seeded, type Style } from './helpers';

/**
 * Pilnuje tempa gry: rozsądny gracz ma kończyć pierwszy semestr w okolicach
 * 13. zaklęcia z 20, a szczyt drabinki ma być celem na kilka semestrów.
 * Gdy zmieniasz liczby w data.ts albo wzory w engine.ts, te zakresy mówią,
 * czy gra nie zrobiła się za szybka albo za wolna i czy domy są wyrównane.
 * Zakresy uwzględniają już rosnącą trudność semestrów (8% na semestr).
 */
function career(style: Style, house: HouseKey, seed: number, semesters: number) {
  const rng = seeded(seed);
  let s = G.fresh();
  const out: { reach: number; power: number; place: number; seals: number }[] = [];
  for (let i = 0; i < semesters; i++) {
    s = playSemester(s, rng, style, house);
    out.push({ reach: reach(s), power: G.power(s), place: G.place(s), seals: s.earned });
    s = G.newSemester(s);
  }
  return out;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const SEEDS = [1, 2, 3];

describe('tempo gry', () => {
  for (const house of HOUSES) {
    for (const style of ['mixed', 'spells'] as const) {
      it(`${house.name}, ${style}`, () => {
        for (const seed of SEEDS) {
          const c = career(style, house.key, seed, 6);
          expect(c[0].reach, 'pierwszy semestr, dolna granica').toBeGreaterThanOrEqual(11);
          expect(c[0].reach, 'pierwszy semestr, górna granica').toBeLessThanOrEqual(15);
          expect(c[0].seals).toBeGreaterThanOrEqual(5);
          expect(c[2].reach, 'trzeci semestr nie kończy jeszcze drabinki').toBeLessThan(SPELLS.length);
          expect(c[2].reach).toBeGreaterThanOrEqual(14);
          expect(c[5].reach, 'szósty semestr jest blisko szczytu').toBeGreaterThanOrEqual(16);
          // kolejne semestry mają być wyraźnie szybsze, ale bez lawiny: szósty kończy się mocą
          // kilka razy większą niż pierwszy, a nie kilkadziesiąt
          expect(c[5].power).toBeGreaterThan(c[0].power * 1.8);
          expect(c[5].power).toBeLessThan(c[0].power * 12);
          // rywale mają być w grze, ale rozsądny gracz nie kończy ostatni
          for (const sem of c) expect(sem.place).toBeLessThanOrEqual(3);
        }
      });
    }
  }
});

describe('pieczęcie przyspieszają grę równym tempem', () => {
  // Pieczęci przybywa ok. 10 na semestr. Każde kolejne 40 ma mnożyć moc na koniec semestru
  // przez podobny czynnik; gdyby ten czynnik rósł, późne semestry znowu uciekałyby w kosmos.
  it('każde kolejne 40 pieczęci mnoży końcową moc kilka razy, a nie kilkadziesiąt', () => {
    for (const style of ['mixed', 'spells'] as const) {
      const end = (seals: number) =>
        avg([7, 8, 9].map((seed) => G.power(playSemester(G.fresh(1, 0, seals), seeded(seed), style, 'jez'))));
      const steps = [0, 40, 80, 120].map(end);
      for (let i = 1; i < steps.length; i++) {
        const ratio = steps[i] / steps[i - 1];
        expect(ratio, `${style}, ${i * 40} pieczęci`).toBeGreaterThan(1.3);
        expect(ratio, `${style}, ${i * 40} pieczęci`).toBeLessThan(9);
      }
    }
  });
});

describe('domy są wyrównane', () => {
  it('po pierwszym semestrze żaden dom nie odstaje mocą bardziej niż o połowę', () => {
    const power = HOUSES.map((h) =>
      avg((['mixed', 'spells'] as const).flatMap((style) => SEEDS.map((seed) => career(style, h.key, seed, 1)[0].power))),
    );
    expect(Math.max(...power) / Math.min(...power)).toBeLessThan(1.5);
  });
});

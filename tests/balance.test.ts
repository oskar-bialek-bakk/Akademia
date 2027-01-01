import { describe, expect, it } from 'vitest';
import { SPELLS } from '../src/game/data';
import * as G from '../src/game/engine';
import { playSemester, reach, seeded, type Style } from './helpers';

/**
 * Pilnuje tempa gry: rozsądny gracz ma kończyć pierwszy semestr w okolicach
 * 12-13 zaklęcia, a szczyt drabinki ma być celem na kilka semestrów.
 * Gdy zmieniasz liczby w data.ts albo wzory w engine.ts, te zakresy mówią,
 * czy gra nie zrobiła się za szybka albo za wolna.
 */
function career(style: Style, seed: number, semesters: number) {
  const rng = seeded(seed);
  let s = G.fresh();
  const out: { reach: number; power: number; place: number; seals: number }[] = [];
  for (let i = 0; i < semesters; i++) {
    s = playSemester(s, rng, style);
    out.push({ reach: reach(s), power: G.power(s), place: G.place(s), seals: s.earned });
    s = G.newSemester(s);
  }
  return out;
}

describe('tempo gry', () => {
  for (const style of ['mixed', 'spells'] as const) {
    for (const seed of [1, 2, 3, 4]) {
      it(`${style}, ziarno ${seed}`, () => {
        const c = career(style, seed, 5);
        expect(c[0].reach).toBeGreaterThanOrEqual(11);
        expect(c[0].reach).toBeLessThanOrEqual(14);
        expect(c[0].seals).toBeGreaterThanOrEqual(5);
        expect(c[1].reach).toBeLessThan(SPELLS.length);
        expect(c[2].reach).toBeGreaterThanOrEqual(14);
        expect(c[4].reach).toBeGreaterThanOrEqual(15);
        expect(c[4].power).toBeGreaterThan(c[0].power * 3);
        // rywale mają być w grze: gracz nie spada poniżej drugiego miejsca, ale i nie deklasuje ich od razu
        for (const sem of c) expect(sem.place).toBeLessThanOrEqual(2);
      });
    }
  }
});

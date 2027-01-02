import { ASSETS, GEAR } from '../src/game/data';
import * as G from '../src/game/engine';
import type { GameState, HouseKey, Rng, StatKey } from '../src/game/types';

/** Deterministyczny generator liczb losowych do testów. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Style = 'mixed' | 'spells';

/**
 * Jeden krok rozsądnego gracza: odbiera zbiory, kupuje sprzęt i chowańce,
 * wybiera najtrudniejsze w miarę pewne zaklęcie (albo pojedynek), a gdy
 * zabraknie many, idzie do karczmy lub kończy dzień.
 */
export function botStep(s: GameState, rng: Rng, style: Style, house: HouseKey = 'puchacz'): GameState {
  if (!s.house) return G.chooseHouse(s, house);
  if (s.pending) return G.collect(s);
  if (s.detention) {
    if (s.coins >= G.bribeCost(s)) return G.bribe(s);
    if (s.sparks >= 2) return G.serve(s);
    return G.endDay(s, rng);
  }
  const gi = GEAR.findIndex((_, i) => G.canBuyGear(s, i));
  if (gi >= 0) return G.buyGear(s, gi);
  if (s.day < 14) {
    for (let i = ASSETS.length - 1; i >= 0; i--) if (G.canBuyAsset(s, i)) return G.buyAsset(s, i);
  }
  // Nadwyżka dukatów idzie na korepetycje: lekcja, która daje najwięcej mocy za dukata.
  const weight: Record<StatKey, number> = { w: 1, wo: 1, h: 0.5 };
  const lesson = (['w', 'wo', 'h'] as StatKey[])
    .map((key) => ({ key, value: (G.lessonGain(s, key) * weight[key]) / G.lessonCost(s, key) }))
    .sort((a, b) => b.value - a.value)[0].key;
  if (s.coins >= G.lessonCost(s, lesson) + 80) return G.train(s, lesson);
  const p = G.power(s);
  if (style === 'mixed' && G.canFight(s) && s.coins > 60) {
    let best = -2;
    if (s.grudge && G.duelChance(p, s.grudge.power) >= 70) best = -1;
    else for (let i = 0; i < G.duelCount(s); i++) if (G.duelChance(p, G.duelPower(s, i)) >= 80) best = i;
    if (best !== -2) return G.fight(s.selD === best ? s : G.selectDuel(s, best), rng);
  }
  let spell = -1;
  for (let i = 0; i < G.spellCount(s); i++) if (G.spellChance(p, G.spellDiff(s, i)) >= 60) spell = i;
  if (spell >= 0 && s.mana >= G.spellAt(spell).cost) return G.cast(s.sel === spell ? s : G.selectSpell(s, spell), rng);
  if (s.sat < 60 && G.canDrink(s, 0)) return G.drink(s, 0, rng);
  if (s.sat >= 40 && G.canCleanse(s)) return G.cleanse(s);
  return G.endDay(s, rng);
}

/** Rozgrywa semestr do końca i zwraca stan z ekranu „Koniec semestru". */
export function playSemester(start: GameState, rng: Rng, style: Style, house: HouseKey = 'puchacz'): GameState {
  let s = start;
  for (let i = 0; i < 50000 && !s.over; i++) s = botStep(s, rng, style, house);
  return s;
}

export const reach = (s: GameState) => {
  let n = 0;
  for (let i = 0; i < G.spellCount(s); i++) if (G.spellChance(G.power(s), G.spellDiff(s, i)) > 0) n++;
  return n;
};

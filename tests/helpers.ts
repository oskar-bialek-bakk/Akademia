import { ASSETS, DAYS, GEAR } from '../src/game/data';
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

export type Style = 'expert' | 'casual';

/**
 * Dwa wzorce gracza do testów tempa gry.
 * `expert` gra tak, jak gra się naprawdę, gdy zna się zasady: statystyki buduje pojedynkami
 * z najmocniejszym pewnym przeciwnikiem, zaklęcia rzuca w sesji i wtedy, gdy brakuje dukatów,
 * nie ryzykuje wpadek, trzyma zapas na eliksiry i dokupuje korepetycje. Ten wzorzec odtwarza
 * prawdziwy wynik gracza, na którym gra była strojona.
 * `casual` robi to samo mniej starannie: ryzykuje przy 80% i 70% szans, kupuje sprzęt,
 * gdy tylko go stać, nie bierze korepetycji i leczy przesycenie dopiero, gdy jest wysokie.
 */
const STYLES = {
  expert: { duelAt: 100, spellAt: 100, reserve: true, lessons: 0.1, cureAt: 4, eventSlack: 2 },
  casual: { duelAt: 80, spellAt: 70, reserve: false, lessons: 0, cureAt: 8, eventSlack: 0 },
} as const;

export function botStep(s: GameState, rng: Rng, style: Style, house: HouseKey = 'puchacz'): GameState {
  const o = STYLES[style];
  if (!s.house) return G.chooseHouse(s, house);
  if (s.pending) return G.collect(s);
  if (s.detention) {
    if (s.coins >= G.bribeCost(s)) return G.bribe(s);
    if (s.sparks >= 2) return G.serve(s);
    return G.endDay(s, rng);
  }
  // Zapas na eliksiry za wszystkie iskry; dopiero z reszty sprzęt, chowańce i lekcje.
  let reserve = 0;
  for (let k = 0, sat = s.sat; k < s.sparks && sat < 100; k++, sat += 5) reserve += G.elixirPrice({ ...s, sat });
  const spare = o.reserve ? s.coins - reserve : s.coins;
  const gi = GEAR.findIndex((g, i) => G.canBuyGear(s, i) && g.tiers[s.gear[g.key] + 1].price <= spare);
  if (gi >= 0) return G.buyGear(s, gi);
  if (s.day < 12) {
    for (let i = ASSETS.length - 1; i >= 0; i--) {
      if (G.canBuyAsset(s, i) && G.assetPrice(s, ASSETS[i]) <= spare) return G.buyAsset(s, i);
    }
  }
  const p = G.power(s);
  let duel = -2;
  for (let i = 0; i < G.duelCount(s); i++) if (G.duelChance(p, G.duelPower(s, i)) >= o.duelAt) duel = i;
  let spell = -1;
  for (let i = 0; i < G.spellCount(s); i++) if (G.spellChance(p, G.spellDiff(s, i)) >= o.spellAt) spell = i;
  // start późnego semestru: nic nie jest jeszcze pewne, więc zostaje pierwsze zaklęcie
  if (spell < 0 && G.spellChance(p, G.spellDiff(s, 0)) >= 50) spell = 0;
  const e = s.event;
  if (e?.kind === 'duel' && G.duelChance(p, G.duelPower(s, e.index)) >= o.duelAt && e.index >= duel - o.eventSlack) duel = e.index;
  if (e?.kind === 'spell' && G.spellChance(p, G.spellDiff(s, e.index)) >= o.spellAt && e.index >= spell - 1) spell = e.index;
  // Sprzęt daje moc od ręki, więc dopóki następny stopień kosztuje tyle, co jeden rzut, liczą się dukaty.
  const perCast = spell >= 0 ? G.spellAt(spell).diff * 2 * G.coinMult(s) : 0;
  const gearLeft = GEAR.some((g) => {
    const i = s.gear[g.key] + 1;
    return !!g.tiers[i] && s.sem >= G.tierSem(i) && g.tiers[i].price <= perCast;
  });
  if (o.lessons && !gearLeft) {
    const weight: Record<StatKey, number> = { w: 1, wo: 1, h: 0.5 };
    const best = (['w', 'wo', 'h'] as StatKey[])
      .map((key) => ({ key, value: (G.lessonGain(s, key) * weight[key]) / G.lessonCost(s, key) }))
      .sort((a, b) => b.value - a.value)[0].key;
    if (G.lessonCost(s, best) <= spare * o.lessons) return G.train(s, best);
  }
  const canCast = spell >= 0 && s.mana >= G.spellAt(spell).cost;
  const doCast = () => G.cast(s.sel === spell ? s : G.selectSpell(s, spell), rng);
  const doFight = () => G.fight(s.selD === duel ? s : G.selectDuel(s, duel), rng);
  // Sesja to czas zaklęć; wcześniej mana idzie w pojedynki, chyba że brakuje dukatów na karczmę.
  const wantSpell = G.inSession(s) || s.coins < reserve + 20 || duel === -2 || gearLeft;
  if (wantSpell && canCast) return doCast();
  if (!wantSpell && duel !== -2 && G.canFight(s)) return doFight();
  // Kuracja, gdy eliksir kosztuje już sporą część tego, co ona sama.
  if (s.sparks >= 1 && s.day < DAYS && G.canCleanse(s) && G.elixirPrice(s) * o.cureAt >= G.cleanseCost(s)) return G.cleanse(s);
  if (G.canDrink(s, 0)) return G.drink(s, 0, rng);
  if (canCast) return doCast();
  if (duel !== -2 && G.canFight(s)) return doFight();
  return G.endDay(s, rng);
}

/** Rozgrywa semestr do końca i zwraca stan z ekranu „Koniec semestru". */
export function playSemester(start: GameState, rng: Rng, style: Style, house: HouseKey = 'puchacz'): GameState {
  let s = start;
  for (let i = 0; i < 200000 && !s.over; i++) s = botStep(s, rng, style, house);
  return s;
}

export const reach = (s: GameState) => {
  let n = 0;
  for (let i = 0; i < G.spellCount(s); i++) if (G.spellChance(G.power(s), G.spellDiff(s, i)) > 0) n++;
  return n;
};

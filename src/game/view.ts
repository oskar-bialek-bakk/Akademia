import { ASSETS, DUELS, ELIXIRS, GEAR, HOUSES, PROTECTED_BELOW, SPELLS, STAT_NAMES } from './data';
import {
  assetIncome,
  assetLimit,
  assetPayback,
  assetPrice,
  assetRefund,
  bribeCost,
  canBuyAsset,
  canBuyGear,
  canDrink,
  canTrain,
  coinMult,
  duelChance,
  duelCost,
  duelGainText,
  duelGains,
  duelReach,
  houseOf,
  lessonCost,
  lessonGain,
  elixirMana,
  elixirPrice,
  fullCost,
  herbsCost,
  nextSlot,
  owned,
  payoutsLeft,
  place,
  power,
  spellChance,
  spellReach,
  teaches,
  tierSem,
} from './engine';
import type { GameState, StatKey } from './types';

/** Wszystko, co interfejs wylicza ze stanu gry. Czyste funkcje, bez DOM. */

export type Tone = 'safe' | 'risky' | 'wild' | 'locked';

export const toneOf = (ch: number): Tone => (ch >= 90 ? 'safe' : ch >= 40 ? 'risky' : ch > 0 ? 'wild' : 'locked');

const SPELL_WORD: Record<Tone, string> = { safe: 'pewne', risky: 'ryzykowne', wild: 'loteria', locked: 'za trudne' };
const DUEL_WORD: Record<Tone, string> = { safe: 'faworyt', risky: 'wyrównany', wild: 'pod górkę', locked: 'bez szans' };

export interface PickRow {
  id: number;
  label: string;
  name: string;
  chance: number;
  tone: Tone;
  meta: string;
  note: string;
  selected: boolean;
}

export function spellRows(s: GameState): PickRow[] {
  const p = power(s);
  const m = coinMult(s);
  return SPELLS.map((d, i) => {
    const chance = spellChance(p, d.diff);
    const tone = toneOf(chance);
    const coins = `ok. ${Math.round(d.diff * 2 * m)} dukatów`;
    return {
      id: i,
      label: `${i + 1}.`,
      name: d.name,
      chance,
      tone,
      meta: `${SPELL_WORD[tone]} · trudność ${d.diff} · ${d.cost} many`,
      note:
        chance === 0
          ? `Brakuje ${Math.max(1, spellReach(d.diff) - p)} mocy`
          : teaches(p, d.diff)
            ? coins
            : `${coins}, już nie uczy`,
      selected: s.sel === i,
    };
  });
}

function duelRow(s: GameState, id: number, name: string, opp: number, extra?: string): PickRow {
  const p = power(s);
  const chance = duelChance(p, opp);
  const tone = toneOf(chance);
  return {
    id,
    label: id < 0 ? 'Rewanż:' : `${id + 1}.`,
    name,
    chance,
    tone,
    meta: `${DUEL_WORD[tone]} · moc ${opp} · ${duelCost(s)} many`,
    note:
      extra ??
      (chance === 0
        ? `Brakuje ${Math.max(1, duelReach(opp) - p)} mocy`
        : teaches(p, opp)
          ? duelGainText(duelGains(s, opp))
          : 'Za słaby, niczego nie uczy'),
    selected: s.selD === id,
  };
}

export const duelRows = (s: GameState): PickRow[] => DUELS.map((d, i) => duelRow(s, i, d.name, d.power));

export function grudgeRow(s: GameState): PickRow | null {
  const g = s.grudge;
  if (!g) return null;
  return duelRow(s, -1, g.name, g.power, `${g.won ? 'Idź za ciosem' : 'Odzyskaj swoje'}: stawka ${g.stake} dukatów`);
}

export interface ActionBar {
  kind: 'spell' | 'duel';
  name: string;
  meta: string;
  tone: Tone;
  echo: string;
  echoTone: 'bad' | 'good' | 'muted';
  label: string;
  risky: boolean;
  disabled: boolean;
}

/** Stały pasek akcji na ekranie zaklęć i pojedynków. */
export function actionBar(s: GameState, kind: 'spell' | 'duel'): ActionBar {
  const p = power(s);
  const isDuel = kind === 'duel';
  const spell = SPELLS[s.sel];
  const opp =
    s.selD === -1 ? (s.grudge ? { name: s.grudge.name, power: s.grudge.power } : null) : s.selD === null ? null : DUELS[s.selD];
  const noPick = isDuel && !opp;
  const chance = isDuel ? (opp ? duelChance(p, opp.power) : 0) : spellChance(p, spell.diff);
  const cost = isDuel ? duelCost(s) : spell.cost;
  const bad = !!s.last && !s.last.ok;
  // Powód, dla którego przycisk jest wyłączony, ma pierwszeństwo przed wynikiem
  // poprzedniej akcji: inaczej gracz widzi stary komunikat i martwy przycisk.
  const reason = noPick
    ? 'Dotknij karty przeciwnika.'
    : isDuel && s.sparks < 1
      ? 'Pojedynek wymaga 1 iskry w zapasie.'
      : s.mana < cost
        ? 'Za mało many. Karczma albo nowy dzień.'
        : chance === 0
          ? isDuel
            ? 'Ten przeciwnik jest jeszcze poza zasięgiem.'
            : 'To zaklęcie jest jeszcze za trudne.'
          : null;
  const echo = s.detention
    ? 'Masz szlaban. Załatw go albo przeczekaj do jutra.'
    : reason
      ? s.last
        ? `${s.last.title}. ${reason}`
        : reason
      : s.last
        ? `${s.last.title}: ${s.last.text}`
        : isDuel
          ? 'Wybierz przeciwnika i walcz tutaj.'
          : 'Wybierz zaklęcie i rzucaj tutaj.';
  const risky = chance > 0 && chance < 25;
  return {
    kind,
    name: noPick ? 'Wybierz przeciwnika' : isDuel ? opp!.name : spell.name,
    meta: noPick ? 'Rewanż rozstrzygnięty' : `${chance}% szans · ${cost} many`,
    tone: noPick ? 'locked' : toneOf(chance),
    echo,
    echoTone: s.detention || bad ? 'bad' : s.last ? 'good' : 'muted',
    label: risky ? `Ryzykuj ${chance}%` : isDuel ? 'Walcz' : 'Rzuć',
    risky,
    disabled: s.detention || s.over || noPick || chance === 0 || s.mana < cost || (isDuel && s.sparks < 1),
  };
}

export interface Goal {
  name: string;
  note: string;
  pct: number;
}

/** Najbliższe zaklęcie poza zasięgiem i postęp mocy w jego stronę. */
export function goal(s: GameState): Goal {
  const p = power(s);
  const next = SPELLS.find((d) => spellChance(p, d.diff) === 0);
  if (!next) return { name: 'Cała drabinka w zasięgu', note: 'Teraz liczy się już tylko renoma', pct: 100 };
  const need = spellReach(next.diff);
  return { name: next.name, note: `Brakuje ${Math.max(1, need - p)} mocy`, pct: Math.min(100, Math.round((p / need) * 100)) };
}

export function hints(s: GameState) {
  const p = power(s);
  const castable = SPELLS.filter((d) => spellChance(p, d.diff) > 0).length;
  const beatable = DUELS.filter((d) => duelChance(p, d.power) > 0).length;
  return {
    spells: `${castable}/${SPELLS.length} w zasięgu`,
    duels: s.grudge ? 'rewanż czeka' : `${beatable}/${DUELS.length} w zasięgu`,
    tavern: s.renoma < PROTECTED_BELOW ? 'pod ochroną' : `ryzyko ${s.risk}%`,
    workshop: s.pending > 0 ? `do odbioru ${s.pending}` : 'moc i dochód',
    chronicle: `${place(s)}. miejsce · ${s.seals} pieczęci`,
  };
}

export const riskText = (s: GameState) =>
  s.renoma < PROTECTED_BELOW
    ? `Pierwszoroczni są pod ochroną opiekuna. Zaczepki zaczną się od ${PROTECTED_BELOW} renomy.`
    : `Dziś przy kominku siedzi starszy rocznik. Ryzyko zaczepki przy każdym zamówieniu: ${s.risk}%.`;

export const elixirRows = (s: GameState) =>
  ELIXIRS.map((e, i) => ({
    name: e.name,
    effect: `+${elixirMana(s, i)} many, +${e.sat}% przesycenia`,
    price: `${elixirPrice(s, i)} duk.`,
    disabled: !canDrink(s, i),
  }));

export const cureRow = (s: GameState) => {
  const hc = herbsCost(s);
  const fc = fullCost(s);
  return {
    herbsText: `Ziółka: ${hc} duk.`,
    herbsDisabled: s.over || s.sat === 0 || s.coins < hc,
    fullText: `Do zera: ${fc} duk. + 1 iskra`,
    fullDisabled: s.over || s.sat === 0 || s.coins < fc || s.sparks < 1,
  };
};

export const gearRows = (s: GameState) =>
  GEAR.map((g, gi) => {
    const i = s.gear[g.key];
    const next = g.tiers[i + 1];
    const locked = !!next && s.sem < tierSem(i + 1);
    return {
      slot: g.slot,
      name: g.tiers[i].name,
      next: next ? `Następne: ${next.name}, +${next.bonus - g.tiers[i].bonus} mocy` : 'Najlepsze, co da się kupić',
      hasNext: !!next,
      price: !next ? '' : locked ? `od ${tierSem(i + 1)}. sem.` : `${next.price} duk.`,
      disabled: !canBuyGear(s, gi),
    };
  });

const days = (n: number) => (n === 1 ? '1 dzień' : `${n} dni`);
const decimal = (x: number) => x.toFixed(1).replace('.', ',');

/**
 * Wiersze chowańców z opłacalnością. Zwrot to cena kolejnej sztuki podzielona
 * przez jej dzienny dochód, czyli liczba dni, po których zakup zarobi na siebie.
 * Najniższy zwrot jest oznaczany jako najlepszy zakup przy obecnych cenach.
 */
export const assetRows = (s: GameState) => {
  const paybacks = ASSETS.map((a) => assetPayback(s, a));
  const bestPayback = Math.min(...paybacks);
  const left = payoutsLeft(s);
  return ASSETS.map((a, i) => {
    const has = s.own[a.key];
    const payback = paybacks[i];
    return {
      name: a.name,
      info: `+${assetIncome(s, a)} duk. dziennie · masz ${has}`,
      payback,
      paybackText: `Zwrot po ${decimal(payback)} dnia · do końca semestru ${days(left)}`,
      /** Sam dochód nie zdąży pokryć ceny przed końcem semestru. */
      late: payback > left,
      best: payback === bestPayback && paybacks.indexOf(bestPayback) === i,
      buyText: `Kup za ${assetPrice(s, a)}`,
      buyDisabled: !canBuyAsset(s, i),
      sellText: has ? `Sprzedaj za ${assetRefund(s, a)}` : 'Sprzedaj',
      sellDisabled: s.over || !has,
    };
  });
};

/** Miejsca na chowańce: ile zajętych, ile wolnych i ile brakuje do kolejnego. */
export function slots(s: GameState) {
  const used = owned(s);
  const limit = assetLimit(s);
  const free = Math.max(0, limit - used);
  const next = nextSlot(s);
  return {
    used,
    limit,
    free,
    usedText: `${used} z ${limit}`,
    freeText: free ? `wolne: ${free}` : 'brak wolnych',
    pct: Math.min(100, Math.round((used / limit) * 100)),
    nextText: `Do kolejnego miejsca brakuje ${next.missing} pkt Wiedzy lub Hartu`,
    nextPct: next.pct,
  };
}

export const bribeText = (s: GameState) => `Przekup woźnego (${bribeCost(s)} duk.)`;

/** Korepetycje: po jednej pozycji na statystykę. */
export const lessonRows = (s: GameState) =>
  (['w', 'wo', 'h'] as StatKey[]).map((key) => ({
    key,
    name: STAT_NAMES[key],
    info: `${s[key]} → ${s[key] + lessonGain(s, key)} (+${lessonGain(s, key)})`,
    price: `${lessonCost(s, key)} duk.`,
    disabled: !canTrain(s, key),
  }));

export const houseCards = () =>
  HOUSES.map((h) => ({ key: h.key, name: h.name, motto: h.motto, stats: h.statsText, perk: h.perkText }));

export const houseName = (s: GameState) => houseOf(s)?.name ?? '';

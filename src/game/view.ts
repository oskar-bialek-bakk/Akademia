import {
  ASSETS,
  DAYS,
  ELIXIRS,
  ELIXIR_STEP,
  EVENT_BONUS,
  GEAR,
  HARVEST_INTEREST,
  VAULT_INTEREST,
  HOUSES,
  PROTECTED_BELOW,
  STAT_NAMES,
} from './data';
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
  difficulty,
  duelAt,
  duelChance,
  duelCost,
  duelCount,
  spellAt,
  spellCount,
  duelGainText,
  duelGains,
  duelPower,
  duelReach,
  inSession,
  isDaily,
  sessionMult,
  spellDiff,
  houseOf,
  lessonCost,
  lessonGain,
  mult,
  elixirPrice,
  canCleanse,
  perks,
  canDeposit,
  cleanseCost,
  harvestTomorrow,
  ducatsPerRenoma,
  renomaTotal,
  sealLearn,
  vaultFee,
  vaultInterest,
  wealth,
  wealthRenoma,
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
  /** Zaklęcie albo przeciwnik dnia. */
  daily: boolean;
}

export function spellRows(s: GameState): PickRow[] {
  const p = power(s);
  const m = coinMult(s);
  return Array.from({ length: spellCount(s) }, (_, i) => {
    const d = spellAt(i);
    const diff = spellDiff(s, i);
    const chance = spellChance(p, diff);
    const tone = toneOf(chance);
    const daily = isDaily(s, 'spell', i);
    const coins = `ok. ${Math.round(d.diff * 2 * m * sessionMult(s) * (daily ? EVENT_BONUS : 1))} dukatów`;
    return {
      id: i,
      label: `${i + 1}.`,
      name: d.name,
      chance,
      tone,
      meta: `${SPELL_WORD[tone]} · trudność ${diff} · ${d.cost} many`,
      note:
        chance === 0
          ? `Brakuje ${Math.max(1, spellReach(diff) - p)} mocy`
          : teaches(p, diff)
            ? coins
            : `${coins}, już nie uczy`,
      selected: s.sel === i,
      daily,
    };
  });
}

/** `opp` to moc do pokonania w tym semestrze, `base` to moc bazowa, od której liczą się nagrody. */
function duelRow(s: GameState, id: number, name: string, opp: number, base: number, extra?: string): PickRow {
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
          ? duelGainText(duelGains(s, base, id >= 0 && isDaily(s, 'duel', id) ? EVENT_BONUS : 1))
          : 'Za słaby, niczego nie uczy'),
    selected: s.selD === id,
    daily: id >= 0 && isDaily(s, 'duel', id),
  };
}

export const duelRows = (s: GameState): PickRow[] =>
  Array.from({ length: duelCount(s) }, (_, i) => duelRow(s, i, duelAt(i).name, duelPower(s, i), duelAt(i).power));

export function grudgeRow(s: GameState): PickRow | null {
  const g = s.grudge;
  if (!g) return null;
  const stake = `${g.won ? 'Idź za ciosem' : 'Odzyskaj swoje'}: stawka ${g.stake} dukatów`;
  return duelRow(s, -1, g.name, g.power, g.power, stake);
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
  const spell = spellAt(s.sel);
  const opp =
    s.selD === -1
      ? s.grudge
        ? { name: s.grudge.name, power: s.grudge.power }
        : null
      : s.selD === null
        ? null
        : { name: duelAt(s.selD).name, power: duelPower(s, s.selD) };
  const noPick = isDuel && !opp;
  const chance = isDuel ? (opp ? duelChance(p, opp.power) : 0) : spellChance(p, spellDiff(s, s.sel));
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
  // Drabinka nie ma końca, więc zawsze jest jakieś następne zaklęcie poza zasięgiem.
  let at = 0;
  while (at < spellCount(s) - 1 && spellChance(p, spellDiff(s, at)) > 0) at++;
  const next = spellAt(at);
  const need = spellReach(spellDiff(s, at));
  return { name: next.name, note: `Brakuje ${Math.max(1, need - p)} mocy`, pct: Math.min(100, Math.round((p / need) * 100)) };
}

export function hints(s: GameState) {
  const p = power(s);
  const count = (n: number, ok: (i: number) => boolean) => Array.from({ length: n }, (_, i) => i).filter(ok).length;
  const castable = count(spellCount(s), (i) => spellChance(p, spellDiff(s, i)) > 0);
  const beatable = count(duelCount(s), (i) => duelChance(p, duelPower(s, i)) > 0);
  return {
    spells: `${castable} w zasięgu`,
    duels: s.grudge ? 'rewanż czeka' : `${beatable} w zasięgu`,
    tavern: s.renoma < PROTECTED_BELOW ? 'pod ochroną' : `ryzyko ${s.risk}%`,
    workshop: s.pending > 0 ? `do odbioru ${s.pending}` : 'moc i dochód',
    chronicle: `${place(s)}. miejsce · ${s.seals} pieczęci`,
  };
}

export const riskText = (s: GameState) =>
  s.renoma < PROTECTED_BELOW
    ? `Pierwszoroczni są pod ochroną opiekuna. Zaczepki zaczną się od ${PROTECTED_BELOW} renomy.`
    : `Dziś przy kominku siedzi starszy rocznik. Ryzyko zaczepki przy każdym zamówieniu: ${s.risk}%.`;

/** Dlaczego nie da się teraz wypić eliksiru; pusty tekst, gdy się da. */
function drinkBlock(s: GameState): string {
  if (s.over) return 'Semestr zakończony';
  if (s.detention) return 'Najpierw szlaban';
  if (s.mana >= 100) return 'Mana jest pełna';
  if (s.sat >= 100) return 'Przesycenie na granicy, potrzebna kuracja';
  if (s.sparks < 1) return 'Brak iskier';
  if (s.coins < elixirPrice(s)) return `Brakuje ${elixirPrice(s) - s.coins} duk.`;
  return '';
}

/** Karczma na jednej karcie: eliksir, przesycenie i kuracja obok siebie, żeby kuracji nie dało się przeoczyć. */
export function tavern(s: GameState) {
  const e = ELIXIRS[0];
  const price = elixirPrice(s);
  const clean = elixirPrice({ ...s, sat: 0 });
  const cure = cleanseCost(s);
  const block = drinkBlock(s);
  return {
    name: e.name,
    effect: `Mana do pełna za 1 iskrę, +${e.sat}% przesycenia`,
    price: `${price} duk.`,
    drinkDisabled: !canDrink(s, 0),
    note: block,
    sat: s.sat,
    satText: `Przesycenie, samo spada o ${perks(s).satDecay} dziennie`,
    // ile przesycenie dokłada do ceny: bez tego gracz nie widzi, co daje kuracja
    priceText:
      s.sat > 0
        ? `Eliksir kosztuje teraz ${price} duk., po kuracji ${clean} duk.`
        : `Każdy eliksir podraża następny o ${Math.round((ELIXIR_STEP - 1) * 100)}%.`,
    cureText: s.sat > 0 ? `Kuracja do zera: ${cure} duk.` : 'Przesycenie na zerze',
    cureDisabled: !canCleanse(s),
    cureNote: s.sat > 0 && !s.over && s.coins < cure ? `Na kurację brakuje ${cure - s.coins} duk.` : '',
  };
}

export function vault(s: GameState) {
  const all = s.coins;
  const half = Math.floor(s.coins / 2);
  return {
    amountText: `${s.vault} duk.`,
    growthText:
      s.vault > 0 && !s.over && payoutsLeft(s) > 0
        ? `Rośnie o ${Math.round(VAULT_INTEREST * 100)}% dziennie. Jutro będzie tu ${s.vault + vaultInterest(s)} duk.`
        : `Rośnie o ${Math.round(VAULT_INTEREST * 100)}% dziennie.`,
    all,
    half,
    allText: `Wpłać wszystko (${all})`,
    halfText: `Wpłać połowę (${half})`,
    allDisabled: !canDeposit(s, all),
    halfDisabled: !canDeposit(s, half),
    feeText: canDeposit(s, all) ? `Prowizja od całości: ${vaultFee(all)} duk.` : 'Najmniejsza wpłata to 20 dukatów.',
    withdrawText: s.vault > 0 ? `Wypłać ${s.vault}` : 'Wypłać',
    withdrawDisabled: s.over || s.vault <= 0,
  };
}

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
      // Połowa ceny zostaje w majątku jako wartość odsprzedaży, więc dla renomy zakup zwraca się dwa razy szybciej.
      paybackText: `Zwrot po ${decimal(payback)} dnia, z odsprzedażą po ${decimal(payback / 2)} · do końca ${days(left)}`,
      /** Nawet z wartością odsprzedaży zakup nie zdąży się zwrócić przed końcem semestru. */
      late: payback / 2 > left,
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

/* ---------- wydarzenia, sesja, porównanie z poprzednim semestrem ---------- */

export type Place = 'home' | 'spells' | 'duels' | 'workshop';

/**
 * To, co dziś jest inaczej niż zwykle. Dziedziniec pokazuje wszystko, a pozostałe
 * ekrany tylko to, co ich dotyczy.
 */
export function today(s: GameState, place: Place = 'home'): string[] {
  const lines: string[] = [];
  const e = s.over ? null : s.event;
  const show = (where: Place) => place === 'home' || place === where;
  if (e?.kind === 'spell' && show('spells')) {
    lines.push(`Zaklęcie dnia: ${spellAt(e.index).name}. Dziś daje podwójne dukaty i naukę.`);
  }
  if (e?.kind === 'duel' && show('duels')) {
    lines.push(`Przeciwnik dnia: ${duelAt(e.index).name}. Wygrana daje dziś podwójne statystyki.`);
  }
  if (e?.kind === 'janitor' && show('spells')) lines.push('Woźny ma wolne: dziś wpadka nie kończy się szlabanem.');
  if (e?.kind === 'tutor' && show('workshop')) lines.push('Dzień otwarty: korepetycje dziś o 30% tańsze.');
  if (inSession(s) && show('spells')) {
    const left = DAYS - s.day + 1;
    lines.push(
      `Sesja egzaminacyjna: zaklęcia dają +50% dukatów i renomy. ${left === 1 ? 'To ostatni dzień.' : `Zostały ${left} dni.`}`,
    );
  }
  return lines;
}

/** O ile trudniejszy jest ten semestr od pierwszego; pusty tekst w pierwszym. */
export const difficultyText = (s: GameState) =>
  s.sem > 1
    ? `W semestrze ${s.sem} zaklęcia i przeciwnicy wymagają o ${Math.round((difficulty(s) - 1) * 100)}% więcej mocy niż w pierwszym.`
    : '';

export interface Comparison {
  text: string;
  ahead: boolean;
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Jak stoisz względem poprzedniego semestru na koniec tego samego dnia. */
export function comparison(s: GameState): Comparison | null {
  const day = s.over ? DAYS : s.day;
  const prevPower = s.prev?.p[day - 1];
  const prevRenoma = s.prev?.r[day - 1];
  if (prevPower === undefined || prevRenoma === undefined) return null;
  const p = power(s);
  return {
    text:
      `Semestr temu na koniec dnia ${day}: moc ${prevPower}, renoma ${prevRenoma}. ` +
      `Teraz: moc ${p} (${signed(p - prevPower)}), renoma ${renomaTotal(s)} (${signed(renomaTotal(s) - prevRenoma)}).`,
    ahead: renomaTotal(s) >= prevRenoma,
  };
}

/**
 * Zbiory z chowańców czekające na odbiór. Nieodebrane rosną co dzień o 5%
 * (procent składany) i są bezpieczne przed zaczepką w karczmie, więc odbiór
 * jest decyzją: gotówka teraz albo więcej później. Koniec semestru je kasuje.
 */
export function harvest(s: GameState) {
  const pct = Math.round(HARVEST_INTEREST * 100);
  const last = !s.over && payoutsLeft(s) === 0;
  return {
    show: s.pending > 0 || owned(s) > 0,
    pending: s.pending,
    amountText: `${s.pending} duk.`,
    info: last
      ? 'Ostatni dzień semestru: zbiory liczą się do renomy także bez odbioru.'
      : `Nieodebrane rosną o ${pct}% dziennie. Jutro będzie tu ${harvestTomorrow(s)} duk.`,
    last,
    disabled: s.pending <= 0,
  };
}

/** Z czego składa się renoma: czyny i majątek, z rozbiciem majątku na części. */
export function renomaBreakdown(s: GameState) {
  return {
    total: renomaTotal(s),
    deeds: s.renoma,
    fromWealth: wealthRenoma(s),
    wealth: wealth(s),
    text:
      `${s.renoma} za czyny + ${wealthRenoma(s)} za majątek ` +
      `(${wealth(s)} duk.: sakiewka, skrytka, zbiory i wartość odsprzedaży chowańców; 1 punkt za ${ducatsPerRenoma(s)} duk.)`,
  };
}

/** Krótki zapis dużych liczb na wąski pasek statystyk: 9966, 10,2k, 1,5M. */
export function compact(n: number): string {
  const one = (x: number) => x.toFixed(1).replace('.', ',').replace(',0', '');
  if (n < 10000) return String(n);
  if (n < 999500) return `${n < 99950 ? one(n / 1000) : Math.round(n / 1000)}k`;
  return `${one(n / 1e6)}M`;
}

/** Opis premii z pieczęci: dukaty i nauka rosną w różnym tempie. */
export function sealsText(s: GameState): string {
  const coins = Math.round((mult(s) - 1) * 100);
  const learn = Math.round((sealLearn(s) - 1) * 100);
  const bonus = coins === learn ? `+${coins}% dukatów i nauki` : `+${coins}% dukatów, +${learn}% nauki`;
  return `Pieczęcie dziekana: ${s.seals} (${bonus})`;
}

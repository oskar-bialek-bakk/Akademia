import {
  ASSETS,
  DAYS,
  DUELS,
  DUEL_COST,
  CURE_ELIXIRS,
  DUEL_GAIN,
  DUEL_RENOMA,
  ELIXIRS,
  ELIXIR_BASE,
  ELIXIR_PER_POWER,
  ELIXIR_STEP,
  GAIN_EXP,
  SPELL_GAIN,
  EVENT_BONUS,
  GEAR,
  HARVEST_INTEREST,
  HOUSES,
  LADDER_CYCLE,
  LADDER_MAX,
  LADDER_STEP,
  LESSON_GAIN,
  LESSON_GROWTH,
  LESSON_PRICE,
  MANA_PER_DAY,
  OLDER_STUDENTS,
  PROTECTED_BELOW,
  RIVALS,
  RIVAL_BASE,
  RIVAL_MARGIN,
  RIVAL_SEAL_EXP,
  SAT_DECAY,
  SEAL_BONUS,
  SEAL_LEARN_BONUS,
  SEMESTER_DIFFICULTY,
  DIFFICULTY_MAX,
  SESSION_BONUS,
  SESSION_DAYS,
  SPARKS_CAP,
  SPARKS_PER_DAY,
  SPELLS,
  STAT_NAMES,
  TUTOR_SALE,
  VAULT_FEE,
  VAULT_INTEREST,
  VAULT_MIN,
  WEALTH_PER_RENOMA,
  type AssetDef,
  type DuelDef,
  type HouseDef,
  type SpellDef,
} from './data';
import type { DayEvent, EventKind, GameState, HouseKey, Notice, Rng, StatKey, Tab, Track } from './types';

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/* ---------- stan początkowy ---------- */

/**
 * Dzienny przyrost rywala to `rate * (1 + dzień * 0,45)` razy los ze średnią 1.
 * Suma tego czynnika po 20 dniach wynosi 114,5, więc rywal z `rate = cel / 114,5`
 * kończy semestr w okolicach celu.
 */
const RIVAL_CURVE = 114.5;

/**
 * Renoma, do której dochodzi najlepszy rywal. Rywale gonią gracza: celują w jego wynik
 * z końca poprzedniego semestru z zapasem, ale nigdy poniżej podstawy, która rośnie
 * z liczbą pieczęci gracza (rywale też mają za sobą tyle samo semestrów).
 */
export function rivalTarget(seals: number, prev: Track | null): number {
  const base = RIVAL_BASE * Math.pow(1 + SEAL_LEARN_BONUS * seals, RIVAL_SEAL_EXP);
  const last = prev && prev.r.length ? prev.r[prev.r.length - 1] : 0;
  return Math.round(Math.max(base, last * RIVAL_MARGIN));
}

/** Dzienne tempa rywali dla danego celu; używane na starcie semestru i przy przeliczaniu starych zapisów. */
export const rivalRates = (target: number) => RIVALS.map((r) => (target * r.share) / RIVAL_CURVE);

export function fresh(sem = 1, best = 0, seals = 0, prev: Track | null = null): GameState {
  const rates = rivalRates(rivalTarget(seals, prev));
  return {
    house: null,
    lessons: 0,
    vault: 0,
    event: null,
    track: { p: [], r: [] },
    prev,
    sem,
    best,
    seals,
    earned: 0,
    sel: 0,
    selD: 0,
    grudge: null,
    day: 1,
    mana: 100,
    sparks: 4,
    sat: 0,
    coins: 30,
    pending: 0,
    w: 8,
    wo: 7,
    h: 6,
    gear: { wand: 0, robe: 0, amulet: 0, hat: 0 },
    own: { sowa: 0, grzadka: 0, kociol: 0, szklarnia: 0 },
    renoma: 0,
    detention: false,
    tab: 'home',
    risk: 12,
    over: false,
    last: null,
    rivals: RIVALS.map((r, i) => ({ name: r.name, renoma: r.start, rate: rates[i] })),
    log: [
      {
        d: 1,
        t:
          sem > 1
            ? 'Nowy semestr. Pieczęcie dziekana zostają, reszta od zera.'
            : 'Przyjęto na pierwszy rok. Opiekun prosi nie ruszać zbroi w holu.',
      },
    ],
  };
}

/* ---------- wzory ---------- */

/** Trwały mnożnik dukatów z pieczęci dziekana: +3% za każdą. */
export const mult = (s: GameState) => 1 + SEAL_BONUS * s.seals;
/** Trwały mnożnik nauki z pieczęci dziekana: +3% za każdą. */
export const sealLearn = (s: GameState) => 1 + SEAL_LEARN_BONUS * s.seals;

/** Zasady obowiązujące studenta bez domu: te same liczby co dotąd, bez żadnych premii. */
const NO_HOUSE: Omit<HouseDef, 'key' | 'name' | 'motto' | 'statsText' | 'perkText'> = {
  stats: { w: 1, wo: 1, h: 1 },
  sparksPerDay: SPARKS_PER_DAY,
  sparksCap: SPARKS_CAP,
  manaPerDay: MANA_PER_DAY,
  satDecay: SAT_DECAY,
  duelCost: DUEL_COST,
  coins: 1,
};

export const houseOf = (s: GameState): HouseDef | null => HOUSES.find((h) => h.key === s.house) ?? null;
/** Liczby zależne od domu: tempo statystyk, iskry, mana, koszt pojedynku, dukaty. */
export const perks = (s: GameState) => houseOf(s) ?? NO_HOUSE;
/** Mnożnik dukatów z zaklęć i chowańców: pieczęcie razy premia domu. */
export const coinMult = (s: GameState) => mult(s) * perks(s).coins;
/** Mnożnik przyrostu danej statystyki z zaklęć i pojedynków: pieczęcie razy premia domu. */
export const learnMult = (s: GameState, key: StatKey) => sealLearn(s) * perks(s).stats[key];
export const duelCost = (s: GameState) => perks(s).duelCost;

/** Mnożnik wymaganej mocy w tym semestrze: z każdym kolejnym zaklęcia i przeciwnicy są o 8% trudniejsi. */
export const difficulty = (s: GameState) => Math.min(DIFFICULTY_MAX, 1 + SEMESTER_DIFFICULTY * (s.sem - 1));
/* ---------- drabinki bez końca ---------- */

function roman(n: number): string {
  const parts: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [value, sign] of parts) {
    while (n >= value) {
      out += sign;
      n -= value;
    }
  }
  return out;
}

/** Zaokrągla do dwóch cyfr znaczących, żeby wyliczone trudności wyglądały jak ręcznie wpisane. */
function nice(x: number): number {
  const unit = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1));
  return Math.round(x / unit) * unit;
}

/** Numer kręgu i nazwa źródłowa dla pozycji leżącej `n` szczebli za końcem nazwanej listy. */
function beyond<T extends { name: string }>(list: T[], n: number): { src: T; name: string } {
  const src = list[list.length - LADDER_CYCLE + ((n - 1) % LADDER_CYCLE)];
  return { src, name: `${src.name} ${roman(Math.floor((n - 1) / LADDER_CYCLE) + 2)}` };
}

/** Zaklęcie o danym numerze: nazwane z listy albo wyliczone, gdy gracz wyszedł poza listę. */
export function spellAt(i: number): SpellDef {
  if (i < SPELLS.length) return SPELLS[i];
  const n = i - SPELLS.length + 1;
  const last = SPELLS[SPELLS.length - 1];
  return { name: beyond(SPELLS, n).name, diff: nice(last.diff * Math.pow(LADDER_STEP, n)), cost: last.cost };
}

export function duelAt(i: number): DuelDef {
  if (i < DUELS.length) return DUELS[i];
  const n = i - DUELS.length + 1;
  return { name: beyond(DUELS, n).name, power: nice(DUELS[DUELS.length - 1].power * Math.pow(LADDER_STEP, n)) };
}

/** Trudność zaklęcia w tym semestrze. Nagrody liczą się nadal od trudności bazowej. */
export const spellDiff = (s: GameState, i: number) => Math.round(spellAt(i).diff * difficulty(s));
export const duelPower = (s: GameState, i: number) => Math.round(duelAt(i).power * difficulty(s));

/** Ile pozycji pokazać: całą nazwaną listę, a ponad nią wszystko w zasięgu i dwie następne. */
function ladderCount(named: number, reachable: (i: number) => boolean): number {
  let i = 0;
  while (i < LADDER_MAX && reachable(i)) i++;
  return Math.min(LADDER_MAX, Math.max(named, i + 2));
}

export function spellCount(s: GameState): number {
  const p = power(s);
  return ladderCount(SPELLS.length, (i) => spellChance(p, spellDiff(s, i)) > 0);
}

export function duelCount(s: GameState): number {
  const p = power(s);
  return ladderCount(DUELS.length, (i) => duelChance(p, duelPower(s, i)) > 0);
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Sesja egzaminacyjna: ostatnie dni semestru z premią do dukatów i renomy z zaklęć. */
export const inSession = (s: GameState) => !s.over && s.day > DAYS - SESSION_DAYS;
export const sessionMult = (s: GameState) => (inSession(s) ? SESSION_BONUS : 1);

export const eventOn = (s: GameState, kind: EventKind) => s.event?.kind === kind;
/** Czy to zaklęcie (albo ten przeciwnik) jest dziś wyróżnione. */
export const isDaily = (s: GameState, kind: 'spell' | 'duel', index: number) =>
  s.event?.kind === kind && s.event.index === index;

/**
 * Losuje wydarzenie na nowy dzień. Zaklęcie i przeciwnik dnia są wybierani
 * spośród tych, które gracz ma w zasięgu i które jeszcze uczą, żeby
 * wyróżnienie zawsze dało się wykorzystać.
 */
export function rollEvent(s: GameState, rng: Rng): DayEvent {
  const p = power(s);
  const r = rng();
  const pick = (candidates: number[]) => (candidates.length ? candidates[Math.floor(rng() * candidates.length)] : 0);
  if (r < 0.4) {
    const inReach = range(spellCount(s)).filter((i) => spellChance(p, spellDiff(s, i)) > 0);
    const ok = inReach.filter((i) => teaches(p, spellDiff(s, i)));
    // Gdyby nic w zasięgu już nie uczyło, wyróżniamy najtrudniejsze, a nie pierwsze z listy.
    return { kind: 'spell', index: ok.length ? pick(ok) : (inReach[inReach.length - 1] ?? 0) };
  }
  if (r < 0.7) {
    const inReach = range(duelCount(s)).filter((i) => duelChance(p, duelPower(s, i)) > 0);
    const ok = inReach.filter((i) => teaches(p, duelPower(s, i)));
    return { kind: 'duel', index: ok.length ? pick(ok) : (inReach[inReach.length - 1] ?? 0) };
  }
  return { kind: r < 0.85 ? 'janitor' : 'tutor', index: 0 };
}

export function power(s: GameState): number {
  const gear = GEAR.reduce((n, g) => n + g.tiers[s.gear[g.key]].bonus, 0);
  return Math.round((s.w + s.wo + s.h / 2) / 3 + gear);
}

/** Szansa zaklęcia w procentach: 0 poniżej 80% trudności, 100 od 115%. */
export const spellChance = (p: number, diff: number) =>
  clamp(Math.round(((p / diff - 0.8) / 0.35) * 100), 0, 100);

/** Moc potrzebna, żeby zaklęcie w ogóle weszło w zasięg. */
export const spellReach = (diff: number) => Math.ceil(diff * 0.802);

/** Szansa pojedynku: moc gracza jest mnożona przez los z przedziału 0,75-1,25. */
export const duelChance = (p: number, opp: number) =>
  clamp(Math.round(((1.25 - opp / p) / 0.5) * 100), 0, 100);

export const duelReach = (opp: number) => Math.ceil(opp / 1.24);

/** Przyrost każdej z trzech statystyk za wygrany pojedynek. */
export const duelGain = (opp: number, m: number) => Math.max(1, Math.round(DUEL_GAIN * Math.pow(opp, GAIN_EXP) * m));

/** Przyrost jednej losowej statystyki za udane zaklęcie. */
export const spellGain = (diff: number, m: number) => Math.max(1, Math.round(SPELL_GAIN * Math.pow(diff, GAIN_EXP) * m));

/**
 * Zaklęcie lub przeciwnik poniżej 40% mocy gracza niczego już nie uczy.
 * Przy szczeblach co ok. 40% daje to zawsze co najmniej dwa pewne zaklęcia
 * i dwóch pewnych przeciwników, którzy jeszcze podnoszą statystyki.
 */
export const teaches = (p: number, level: number) => level >= p * 0.4;

export const assetLimit = (s: GameState) => 2 + Math.floor(Math.sqrt(s.w + s.h));

/**
 * Droga do kolejnego miejsca na chowańca. Limit rośnie o jeden za każdym razem,
 * gdy suma Wiedzy i Hartu przekroczy kolejny kwadrat (16, 25, 36...).
 */
export function nextSlot(s: GameState): { missing: number; pct: number } {
  const sum = s.w + s.h;
  const k = Math.floor(Math.sqrt(sum));
  const from = k * k;
  const to = (k + 1) * (k + 1);
  return { missing: to - sum, pct: Math.round(((sum - from) / (to - from)) * 100) };
}
export const owned = (s: GameState) => ASSETS.reduce((n, a) => n + s.own[a.key], 0);
export const assetPrice = (s: GameState, a: AssetDef) =>
  Math.round(a.price * Math.pow(1.15, s.own[a.key]));
/** Sprzedaż zwraca połowę ceny ostatnio kupionej sztuki. */
export const assetRefund = (s: GameState, a: AssetDef) =>
  s.own[a.key] ? Math.round(a.price * Math.pow(1.15, s.own[a.key] - 1) * 0.5) : 0;
/** Dzienny dochód z jednej sztuki, już z mnożnikiem pieczęci. */
export const assetIncome = (s: GameState, a: AssetDef) => Math.round(a.income * coinMult(s));
/** Po ilu dniach kolejna sztuka zarobi na siebie: jej cena podzielona przez dzienny dochód. */
export const assetPayback = (s: GameState, a: AssetDef) => assetPrice(s, a) / assetIncome(s, a);
/** Ile wypłat z chowańców zostało w tym semestrze. Koniec ostatniego dnia już nie płaci. */
export const payoutsLeft = (s: GameState) => (s.over ? 0 : DAYS - s.day);
/** O ile urosną przez noc zbiory, których gracz nie odebrał. */
export const harvestInterest = (s: GameState) => Math.round(s.pending * HARVEST_INTEREST);
/** O ile urosną przez noc dukaty w skrytce. */
export const vaultInterest = (s: GameState) => Math.round(s.vault * VAULT_INTEREST);
/** Ile zbiorów będzie czekać jutro, jeśli dziś nic nie zostanie odebrane. */
export const harvestTomorrow = (s: GameState) => s.pending + harvestInterest(s) + dailyIncome(s);
export const dailyIncome = (s: GameState) =>
  Math.round(ASSETS.reduce((sum, a) => sum + s.own[a.key] * a.income, 0) * coinMult(s));

/** Od którego semestru dany stopień sprzętu jest w sklepie. */
export const tierSem = (tier: number) => (tier >= 6 ? 3 : tier >= 5 ? 2 : 1);

export const bribeCost = (s: GameState) => 10 + Math.round(s.renoma * 0.6);
/** Ile dukatów dałaby sprzedaż wszystkich chowańców i upraw, sztuka po sztuce. */
export function assetsValue(s: GameState): number {
  let total = 0;
  for (const a of ASSETS) {
    for (let k = 0; k < s.own[a.key]; k++) total += Math.round(a.price * Math.pow(1.15, k) * 0.5);
  }
  return total;
}

/**
 * Majątek: sakiewka, skrytka, nieodebrane zbiory i wartość odsprzedaży chowańców.
 * Chowańce liczą się same, więc ostatniego dnia nie trzeba ich wyprzedawać.
 */
export const wealth = (s: GameState) => s.coins + s.vault + s.pending + assetsValue(s);
/**
 * Ile dukatów majątku daje 1 punkt renomy: 20, pomnożone przez premię do dukatów
 * z pieczęci. Bez tej poprawki pieczęcie same pompowałyby renomę przez majątek.
 */
export const ducatsPerRenoma = (s: GameState) => Math.round(WEALTH_PER_RENOMA * mult(s));
export const wealthRenoma = (s: GameState) => Math.floor(wealth(s) / ducatsPerRenoma(s));
/**
 * Renoma, która liczy się w rankingu i do pieczęci: za czyny (`s.renoma`) plus za majątek.
 * Ceny zależne od renomy (łapówka, ziółka) i ochrona pierwszorocznych patrzą tylko na czyny.
 */
export const renomaTotal = (s: GameState) => s.renoma + wealthRenoma(s);

/** Cena eliksiru przy zerowym przesyceniu; rośnie z mocą, żeby karczma liczyła się także późno w semestrze. */
export const elixirBase = (s: GameState) => ELIXIR_BASE + ELIXIR_PER_POWER * power(s);
/** Każdy wypity eliksir (5% przesycenia) podraża następny o 35%. Efekt jest zawsze ten sam: pełna mana. */
export const elixirPrice = (s: GameState, i = 0) =>
  Math.round(elixirBase(s) * Math.pow(ELIXIR_STEP, s.sat / ELIXIRS[i].sat));
/** Kuracja do zera kosztuje zawsze tyle samo, bez względu na to, ile przesycenia zdejmuje. */
export const cleanseCost = (s: GameState) => Math.round(elixirBase(s) * CURE_ELIXIRS);
/**
 * Pieczęcie za semestr: 1,2 razy pierwiastek czwartego stopnia z renomy.
 * Renoma 1500 daje 7 pieczęci, 5000 daje 10, 100 000 daje 21, więc lepszy
 * semestr zawsze daje więcej, ale liczba nie rośnie razem z rzędem wielkości renomy.
 */
export const sealsFor = (renoma: number) => Math.floor(1.2 * Math.pow(Math.max(0, renoma), 0.25));

export function ranking(s: GameState): { name: string; renoma: number; me: boolean }[] {
  return s.rivals
    .map((r) => ({ name: r.name, renoma: r.renoma, me: false }))
    .concat([{ name: 'Ty', renoma: renomaTotal(s), me: true }])
    .sort((a, b) => b.renoma - a.renoma);
}

export const place = (s: GameState) => ranking(s).findIndex((r) => r.me) + 1;

/* ---------- akcje: każda zwraca nowy stan, niczego nie mutuje ---------- */

function put(s: GameState, patch: Partial<GameState>, entry: string | null, last: Notice | null): GameState {
  const n: GameState = { ...s, ...patch, last };
  if (entry) n.log = [{ d: n.day, t: entry }, ...s.log].slice(0, 10);
  return n;
}

export const go = (s: GameState, tab: Tab): GameState => ({ ...s, tab, last: null });
export const selectSpell = (s: GameState, i: number): GameState =>
  Number.isInteger(i) && i >= 0 && i < spellCount(s) ? { ...s, sel: i } : s;
export const selectDuel = (s: GameState, i: number): GameState =>
  (i === -1 && s.grudge) || (Number.isInteger(i) && i >= 0 && i < duelCount(s)) ? { ...s, selD: i } : s;

export function cast(s: GameState, rng: Rng): GameState {
  const d = spellAt(s.sel);
  const diff = spellDiff(s, s.sel);
  const p = power(s);
  const ch = spellChance(p, diff);
  if (s.detention || s.over || s.mana < d.cost || ch === 0) return s;
  const mana = s.mana - d.cost;
  if (rng() * 100 >= ch) {
    if (eventOn(s, 'janitor')) {
      return put(s, { mana }, `${d.name}: nie wyszło, ale woźny ma wolne.`, {
        ok: false,
        title: 'Nie wyszło',
        text: 'Woźny ma dziś wolne, więc obyło się bez szlabanu.',
      });
    }
    return put(s, { mana, detention: true }, `${d.name}: wpadka i szlaban.`, {
      ok: false,
      title: 'Wpadka',
      text: 'Woźny Krzywonos złapał cię na gorącym uczynku.',
    });
  }
  // Nagrody liczą się od trudności bazowej, więc rosnąca trudność semestrów ich nie zawyża.
  const daily = isDaily(s, 'spell', s.sel) ? EVENT_BONUS : 1;
  const coins = Math.round((d.diff * 1.5 + rng() * d.diff) * coinMult(s) * sessionMult(s) * daily);
  const ren = Math.max(1, Math.round((d.diff / 4) * sessionMult(s)));
  const key = (['w', 'wo', 'h'] as StatKey[])[Math.floor(rng() * 3)];
  const gain = teaches(p, diff) ? spellGain(d.diff, learnMult(s, key) * daily) : 0;
  const patch: Partial<GameState> = { mana, coins: s.coins + coins, renoma: s.renoma + ren };
  if (gain) patch[key] = s[key] + gain;
  return put(s, patch, `${d.name}: udane, +${coins} dukatów.`, {
    ok: true,
    title: 'Udało się',
    text:
      `+${coins} dukatów, +${ren} renomy` +
      (gain ? `, ${STAT_NAMES[key]} +${gain}.` : '. Za łatwe, niczego nie uczy.'),
  });
}

/** Porażka kosztuje iskrę, więc bez iskry w zapasie nie da się stanąć do walki. */
export const canFight = (s: GameState) => !s.detention && !s.over && s.mana >= duelCost(s) && s.sparks >= 1;

/** Przyrosty trzech statystyk za wygraną z danym przeciwnikiem; dom może je różnicować. */
export const duelGains = (s: GameState, opp: number, bonus = 1): Record<StatKey, number> => ({
  w: duelGain(opp, learnMult(s, 'w') * bonus),
  wo: duelGain(opp, learnMult(s, 'wo') * bonus),
  h: duelGain(opp, learnMult(s, 'h') * bonus),
});

export function duelGainText(g: Record<StatKey, number>): string {
  return g.w === g.wo && g.wo === g.h
    ? `Wiedza, Wola i Hart +${g.w}`
    : `Wiedza +${g.w}, Wola +${g.wo}, Hart +${g.h}`;
}

export function fight(s: GameState, rng: Rng): GameState {
  const g = s.selD === -1 ? s.grudge : null;
  if (!canFight(s) || s.selD === null || (s.selD === -1 && !g)) return s;
  // `power` to moc do pokonania w tym semestrze, `base` to moc bazowa, od której liczą się nagrody.
  const def = g
    ? { name: g.name, power: g.power, base: g.power }
    : { name: duelAt(s.selD).name, power: duelPower(s, s.selD), base: duelAt(s.selD).power };
  const daily = !g && isDaily(s, 'duel', s.selD) ? EVENT_BONUS : 1;
  const p = power(s);
  if (duelChance(p, def.power) === 0) return s;
  const patch: Partial<GameState> = { mana: s.mana - duelCost(s) };
  // Rewanż jest jednorazowy: po walce znika, a wybór się czyści, żeby kolejne
  // szybkie dotknięcie przycisku nie trafiło w innego przeciwnika.
  if (g) {
    patch.grudge = null;
    patch.selD = null;
  }
  if (p * (0.75 + rng() * 0.5) < def.power) {
    patch.sparks = s.sparks - 1;
    return put(s, patch, `Pojedynek przegrany: ${def.name}.`, {
      ok: false,
      title: 'Przegrana',
      text: 'Lizanie ran kosztuje cię 1 iskrę.' + (g ? ' Rewanż przepadł.' : ''),
    });
  }
  const gain = teaches(p, def.power) ? duelGains(s, def.base, daily) : null;
  const ren = Math.max(1, Math.round(def.base / DUEL_RENOMA));
  if (gain) {
    patch.w = s.w + gain.w;
    patch.wo = s.wo + gain.wo;
    patch.h = s.h + gain.h;
  }
  patch.renoma = s.renoma + ren;
  if (g) patch.coins = s.coins + g.stake;
  return put(s, patch, `Pojedynek wygrany: ${def.name}.`, {
    ok: true,
    title: g ? 'Rewanż udany' : 'Wygrana',
    text:
      (g ? `+${g.stake} dukatów, ` : '') +
      (gain ? duelGainText(gain) : 'za słaby przeciwnik, niczego nie uczy') +
      `, +${ren} renomy.`,
  });
}

export function serve(s: GameState): GameState {
  if (!s.detention || s.sparks < 2) return s;
  return put(s, { sparks: s.sparks - 2, detention: false }, 'Szlaban odsiedziany przy szorowaniu kociołków.', {
    ok: true,
    title: 'Szlaban odsiedziany',
    text: 'Dwie iskry poszły na szorowanie kociołków.',
  });
}

export function bribe(s: GameState): GameState {
  const c = bribeCost(s);
  if (!s.detention || s.coins < c) return s;
  return put(s, { coins: s.coins - c, detention: false }, `Woźny przyjął ${c} dukatów i nic nie widział.`, {
    ok: true,
    title: 'Woźny nic nie widział',
    text: `Kosztowało to ${c} dukatów.`,
  });
}

export function canDrink(s: GameState, i: number): boolean {
  return !(
    s.detention ||
    s.over ||
    s.sparks < 1 ||
    s.coins < elixirPrice(s, i) ||
    s.mana >= 100 ||
    s.sat >= 100
  );
}

export function drink(s: GameState, i: number, rng: Rng): GameState {
  const e = ELIXIRS[i];
  if (!e || !canDrink(s, i)) return s;
  const p = power(s);
  const patch: Partial<GameState> = {
    sparks: s.sparks - 1,
    coins: s.coins - elixirPrice(s, i),
    mana: 100,
    sat: Math.min(100, s.sat + e.sat),
  };
  let entry = `${e.name}: mana wraca, przesycenie rośnie.`;
  let last: Notice = { ok: true, title: e.name, text: `Mana pełna, przesycenie ${patch.sat}%.` };
  if (s.renoma >= PROTECTED_BELOW && rng() * 100 < s.risk) {
    const foe = Math.round(p * (0.6 + rng() * 0.9));
    const nm = OLDER_STUDENTS[Math.floor(rng() * OLDER_STUDENTS.length)];
    if (p >= foe) {
      const r = Math.max(2, Math.round(p / 6));
      patch.renoma = s.renoma + r;
      patch.grudge = { name: nm, power: foe, stake: 20 + p * 3, won: true };
      entry = `Zaczepka w karczmie wygrana: ${nm}.`;
      last = {
        ok: true,
        title: 'Zaczepka wygrana',
        text: `${nm} odchodzi z kwitkiem, +${r} renomy. W Pojedynkach możesz pójść za ciosem.`,
      };
    } else {
      const loss = Math.round((patch.coins ?? 0) * 0.2);
      patch.coins = (patch.coins ?? 0) - loss;
      patch.grudge = { name: nm, power: foe, stake: 10 + Math.round(loss * 1.5), won: false };
      entry = `Zaczepka w karczmie przegrana: ${nm}, -${loss} dukatów.`;
      last = {
        ok: false,
        title: 'Zaczepka przegrana',
        text: `${nm} zabiera ci ${loss} dukatów. Rewanż czeka w Pojedynkach.`,
      };
    }
    if (s.selD === -1) patch.selD = null;
  }
  return put(s, patch, entry, last);
}


export const canCleanse = (s: GameState) => !s.over && s.sat > 0 && s.coins >= cleanseCost(s);

/** Kuracja siostry Melisy: przesycenie do zera za dukaty, bez zużywania iskry. */
export function cleanse(s: GameState): GameState {
  if (!canCleanse(s)) return s;
  const c = cleanseCost(s);
  return put(s, { coins: s.coins - c, sat: 0 }, `Kuracja siostry Melisy: przesycenie do zera za ${c} dukatów.`, {
    ok: true,
    title: 'Czysto jak łza',
    text: 'Przesycenie wróciło do zera.',
  });
}

/* ---------- skrytka ---------- */

/** Prowizja od wpłaty danej kwoty; co najmniej 1 dukat. */
export const vaultFee = (amount: number) => Math.max(1, Math.round(amount * VAULT_FEE));
export const canDeposit = (s: GameState, amount: number) =>
  !s.over && Number.isInteger(amount) && amount >= VAULT_MIN && amount <= s.coins;

/**
 * Wpłata do skrytki. Dukaty w skrytce są bezpieczne przed zaczepką w karczmie,
 * ale wpłata kosztuje prowizję, więc opłaca się dopiero przy wyższym ryzyku.
 */
export function deposit(s: GameState, amount: number): GameState {
  if (!canDeposit(s, amount)) return s;
  const fee = vaultFee(amount);
  return put(s, { coins: s.coins - amount, vault: s.vault + amount - fee }, `Wpłata do skrytki: ${amount - fee} dukatów.`, {
    ok: true,
    title: 'Wpłacono do skrytki',
    text: `${amount - fee} dukatów jest bezpiecznych, prowizja ${fee}.`,
  });
}

/** Wypłata jest darmowa i zawsze zabiera wszystko. */
export function withdraw(s: GameState): GameState {
  if (s.over || s.vault <= 0) return s;
  return put(s, { coins: s.coins + s.vault, vault: 0 }, `Wypłata ze skrytki: ${s.vault} dukatów.`, {
    ok: true,
    title: 'Wypłacono ze skrytki',
    text: `+${s.vault} dukatów w sakiewce.`,
  });
}

export function canBuyGear(s: GameState, gi: number): boolean {
  const g = GEAR[gi];
  const i = s.gear[g.key] + 1;
  const next = g.tiers[i];
  return !!next && !s.over && s.coins >= next.price && s.sem >= tierSem(i);
}

export function buyGear(s: GameState, gi: number): GameState {
  if (!GEAR[gi] || !canBuyGear(s, gi)) return s;
  const g = GEAR[gi];
  const i = s.gear[g.key] + 1;
  const next = g.tiers[i];
  return put(s, { coins: s.coins - next.price, gear: { ...s.gear, [g.key]: i } }, `Kupiono: ${next.name}.`, {
    ok: true,
    title: next.name,
    text: `Moc rośnie o ${next.bonus - g.tiers[i - 1].bonus}.`,
  });
}

export function canBuyAsset(s: GameState, i: number): boolean {
  return !s.over && s.coins >= assetPrice(s, ASSETS[i]) && owned(s) < assetLimit(s);
}

export function buyAsset(s: GameState, i: number): GameState {
  const a = ASSETS[i];
  if (!a || !canBuyAsset(s, i)) return s;
  return put(
    s,
    { coins: s.coins - assetPrice(s, a), own: { ...s.own, [a.key]: s.own[a.key] + 1 } },
    `Nowy nabytek: ${a.name}.`,
    { ok: true, title: a.name, text: `Od jutra przynosi ${assetIncome(s, a)} dukatów dziennie.` },
  );
}

export function sellAsset(s: GameState, i: number): GameState {
  const a = ASSETS[i];
  if (!a || s.over || !s.own[a.key]) return s;
  const r = assetRefund(s, a);
  return put(
    s,
    { coins: s.coins + r, own: { ...s.own, [a.key]: s.own[a.key] - 1 } },
    `Sprzedano: ${a.name} za ${r} dukatów.`,
    { ok: true, title: 'Sprzedano', text: `${a.name}: +${r} dukatów, miejsce zwolnione.` },
  );
}

export function collect(s: GameState): GameState {
  if (!s.pending) return s;
  return put(s, { coins: s.coins + s.pending, pending: 0 }, `Odebrano ${s.pending} dukatów z chowańców i upraw.`, {
    ok: true,
    title: 'Zbiory odebrane',
    text: `+${s.pending} dukatów.`,
  });
}

export function endDay(s: GameState, rng: Rng): GameState {
  if (s.over) return s;
  const track: Track = { p: [...s.track.p], r: [...s.track.r] };
  track.p[s.day - 1] = power(s);
  track.r[s.day - 1] = renomaTotal(s);
  const rivals = s.rivals.map((r) => ({
    ...r,
    renoma: Math.round(r.renoma + r.rate * (1 + s.day * 0.45) * (0.6 + rng() * 0.8)),
  }));
  if (s.day >= DAYS) {
    // Wynik semestru to renoma za czyny plus za majątek; od niego zależą rekord i pieczęcie.
    const total = renomaTotal(s);
    return put(
      s,
      { over: true, detention: false, rivals, track, event: null, best: Math.max(s.best, total), earned: sealsFor(total) },
      `Koniec semestru. Wynik: ${total} renomy.`,
      null,
    );
  }
  const income = dailyIncome(s);
  const interest = harvestInterest(s);
  const vaultGain = vaultInterest(s);
  const pk = perks(s);
  return put(
    s,
    {
      day: s.day + 1,
      sparks: Math.min(Math.max(pk.sparksCap, s.sparks), s.sparks + pk.sparksPerDay),
      mana: Math.min(100, s.mana + pk.manaPerDay),
      sat: Math.max(0, s.sat - pk.satDecay),
      pending: s.pending + interest + income,
      vault: s.vault + vaultGain,
      detention: false,
      risk: 5 + Math.floor(rng() * 26),
      rivals,
      track,
      event: rollEvent(s, rng),
    },
    null,
    {
      ok: true,
      title: `Dzień ${s.day + 1}`,
      text:
        `+${pk.sparksPerDay} iskry, mana odpoczęła` +
        (income ? `, chowańce zarobiły ${income} dukatów` : '') +
        (interest ? `, nieodebrane zbiory urosły o ${interest}` : '') +
        (vaultGain ? `, skrytka urosła o ${vaultGain}` : '') +
        '.',
    },
  );
}

/* ---------- dom i korepetycje ---------- */

/** Dom wybiera się raz na semestr; później wybór jest zamknięty. */
export function chooseHouse(s: GameState, key: HouseKey): GameState {
  const h = HOUSES.find((x) => x.key === key);
  if (!h || s.house || s.over) return s;
  return put(s, { house: key }, `Wybrano dom na ten semestr: ${h.name}.`, {
    ok: true,
    title: h.name,
    text: `${h.statsText}. ${h.perkText}.`,
  });
}

/** O ile lekcja podniesie statystykę: 5% jej wysokości (z premią domu), co najmniej o 1. */
export const lessonGain = (s: GameState, key: StatKey) =>
  Math.max(1, Math.round(s[key] * LESSON_GAIN * perks(s).stats[key]));
/** Cena lekcji rośnie ze statystyką i o 8% z każdą lekcją kupioną w tym semestrze. */
export const lessonCost = (s: GameState, key: StatKey) =>
  Math.round(s[key] * LESSON_PRICE * Math.pow(LESSON_GROWTH, s.lessons) * (eventOn(s, 'tutor') ? TUTOR_SALE : 1));
export const canTrain = (s: GameState, key: StatKey) => !s.over && s.coins >= lessonCost(s, key);

export function train(s: GameState, key: StatKey): GameState {
  if (!canTrain(s, key)) return s;
  const gain = lessonGain(s, key);
  const cost = lessonCost(s, key);
  return put(
    s,
    { coins: s.coins - cost, [key]: s[key] + gain, lessons: s.lessons + 1 },
    `Korepetycje: ${STAT_NAMES[key]} +${gain} za ${cost} dukatów.`,
    { ok: true, title: 'Korepetycje', text: `${STAT_NAMES[key]} +${gain}. Następna lekcja będzie droższa.` },
  );
}

/** Nowy semestr: zostają pieczęcie i rekord, reszta wraca do stanu początkowego. */
export function newSemester(s: GameState): GameState {
  if (!s.over) return s;
  return fresh(s.sem + 1, s.best, s.seals + s.earned, s.track);
}

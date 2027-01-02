import { ASSETS, DAYS, DUELS, GEAR, HOUSES, LADDER_MAX, SPELLS } from './data';
import { fresh, renomaTotal, rivalRates, rivalTarget, sealsFor } from './engine';
import type { DayEvent, GameState, Grudge, HouseKey, LogEntry, Notice, Rival, Tab, Track } from './types';

/**
 * Zapis gry. Stan trzymamy w localStorage jako JSON z numerem wersji; ten sam
 * format, zakodowany w base64, służy jako kod do przenoszenia gry między
 * urządzeniami. Każdy wczytywany zapis przechodzi przez `sanitize`, więc
 * uszkodzony albo ręcznie przerobiony kod nie wywróci gry.
 */

export const SAVE_KEY = 'akademia.save';
/** Tu odkładamy zapis, którego nie udało się odczytać, zanim nadpisze go nowa gra. */
export const BACKUP_KEY = 'akademia.save.bak';
export const SAVE_VERSION = 4;
const CODE_PREFIX = 'AKD1.';

interface SaveFile {
  v: number;
  savedAt: string;
  state: unknown;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const TABS: Tab[] = ['home', 'spells', 'duels', 'tavern', 'workshop', 'chronicle'];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function int(x: unknown, fallback: number, lo: number, hi: number): number {
  return typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : fallback;
}

const BIG = 1e12;

function notice(x: unknown): Notice | null {
  if (!isObj(x) || typeof x.title !== 'string' || typeof x.text !== 'string') return null;
  return { ok: x.ok !== false, title: x.title.slice(0, 200), text: x.text.slice(0, 500) };
}

function grudge(x: unknown): Grudge | null {
  if (!isObj(x) || typeof x.name !== 'string') return null;
  return { name: x.name.slice(0, 60), power: int(x.power, 1, 1, BIG), stake: int(x.stake, 0, 0, BIG), won: x.won === true };
}

function dayEvent(x: unknown): DayEvent | null {
  if (!isObj(x)) return null;
  if (x.kind === 'spell') return { kind: 'spell', index: int(x.index, 0, 0, LADDER_MAX - 1) };
  if (x.kind === 'duel') return { kind: 'duel', index: int(x.index, 0, 0, LADDER_MAX - 1) };
  // Nieznane rodzaje, w tym usunięta promocja w karczmie ze starszych zapisów, stają się dniem bez wydarzenia.
  if (x.kind === 'janitor' || x.kind === 'tutor') return { kind: x.kind, index: 0 };
  return null;
}

/** Przebieg semestru: najwyżej tyle pozycji, ile semestr ma dni; dziury po dniach bez wpisu stają się zerami. */
function track(x: unknown): Track | null {
  if (!isObj(x) || !Array.isArray(x.p) || !Array.isArray(x.r)) return null;
  const clean = (xs: unknown[]) => Array.from(xs.slice(0, DAYS), (v) => int(v, 0, 0, BIG));
  return { p: clean(x.p), r: clean(x.r) };
}

/** Sprowadza dowolne dane do poprawnego stanu gry albo zwraca null, gdy to w ogóle nie jest zapis. */
export function sanitize(raw: unknown): GameState | null {
  if (!isObj(raw) || typeof raw.day !== 'number') return null;
  const sem = int(raw.sem, 1, 1, 9999);
  const base = fresh(sem, int(raw.best, 0, 0, BIG), int(raw.seals, 0, 0, 100000));
  const s: GameState = { ...base };

  s.house = HOUSES.some((h) => h.key === raw.house) ? (raw.house as HouseKey) : null;
  s.lessons = int(raw.lessons, 0, 0, 100000);
  s.vault = int(raw.vault, 0, 0, BIG);
  s.event = dayEvent(raw.event);
  s.track = track(raw.track) ?? { p: [], r: [] };
  s.prev = track(raw.prev);
  s.earned = int(raw.earned, 0, 0, 100000);
  s.day = int(raw.day, 1, 1, 100000);
  s.mana = int(raw.mana, 100, 0, 100);
  s.sparks = int(raw.sparks, base.sparks, 0, 1000);
  s.sat = int(raw.sat, 0, 0, 100);
  s.coins = int(raw.coins, base.coins, 0, BIG);
  s.pending = int(raw.pending, 0, 0, BIG);
  s.w = int(raw.w, base.w, 0, BIG);
  s.wo = int(raw.wo, base.wo, 0, BIG);
  s.h = int(raw.h, base.h, 0, BIG);
  s.renoma = int(raw.renoma, 0, 0, BIG);
  s.risk = int(raw.risk, base.risk, 0, 100);
  s.detention = raw.detention === true;
  s.over = raw.over === true;
  s.tab = TABS.includes(raw.tab as Tab) ? (raw.tab as Tab) : 'home';
  // Drabinki nie mają końca, więc wybór może wskazywać pozycję daleko za nazwaną listą.
  s.sel = int(raw.sel, 0, 0, LADDER_MAX - 1);
  s.grudge = grudge(raw.grudge);
  s.selD = raw.selD === null ? null : int(raw.selD, 0, -1, LADDER_MAX - 1);
  if (s.selD === -1 && !s.grudge) s.selD = null;
  s.last = notice(raw.last);

  const gear = isObj(raw.gear) ? raw.gear : {};
  s.gear = { ...base.gear };
  for (const g of GEAR) s.gear[g.key] = int(gear[g.key], 0, 0, g.tiers.length - 1);

  const own = isObj(raw.own) ? raw.own : {};
  s.own = { ...base.own };
  for (const a of ASSETS) s.own[a.key] = int(own[a.key], 0, 0, 10000);

  if (Array.isArray(raw.rivals) && raw.rivals.length === base.rivals.length) {
    const rivals: Rival[] = [];
    raw.rivals.forEach((r, i) => {
      if (isObj(r) && typeof r.name === 'string') {
        const rate = typeof r.rate === 'number' && Number.isFinite(r.rate) && r.rate > 0 ? r.rate : base.rivals[i].rate;
        rivals.push({ name: r.name.slice(0, 60), renoma: int(r.renoma, 0, 0, BIG), rate });
      }
    });
    if (rivals.length === base.rivals.length) s.rivals = rivals;
  }

  if (Array.isArray(raw.log)) {
    const log: LogEntry[] = [];
    for (const l of raw.log.slice(0, 10)) {
      if (isObj(l) && typeof l.t === 'string') log.push({ d: int(l.d, 1, 1, 100000), t: l.t.slice(0, 300) });
    }
    if (log.length) s.log = log;
  }
  return s;
}

/** Drabinki z wersji 1 zapisu. Potrzebne tylko po to, żeby przenieść wybór na nową numerację. */
const V1_SPELLS = [
  'Iskierka na knot', 'Podgrzanie herbaty', 'Niewidzialna ściąga', 'Otwarcie spiżarni', 'Lewitacja kota woźnego',
  'Mgła na korytarzu', 'Podmiana eliksiru', 'Wypad do Ksiąg Zakazanych', 'Ożywienie zbroi w holu',
  'Przywołanie chochlika', 'Pojedynek z prefektem', 'Rytuał na dachu wieży', 'Zamiana rektora w ropuchę',
  'Kradzież księżycowego blasku', 'Rozmowa z duchem założyciela', 'Przestawienie Krzywej Wieży',
];
const V1_DUELS = [
  'Kukła treningowa', 'Pierwszak z ławki obok', 'Kujon z biblioteki', 'Pałkarz drużyny mioteł',
  'Drugoroczny zawadiaka', 'Prymuska z trzeciego roku', 'Asystent alchemika', 'Prefekt nocnej warty',
  'Mistrz klubu pojedynków', 'Czeladnik zaklinacza', 'Opiekun roku', 'Widmo dawnego rektora',
  'Dziekan we własnej osobie',
];

function remap(index: unknown, oldNames: string[], current: { name: string }[]): unknown {
  if (typeof index !== 'number' || index < 0) return index;
  const at = current.findIndex((x) => x.name === oldNames[index]);
  return at >= 0 ? at : 0;
}

/**
 * Przekształca starsze wersje zapisu do bieżącej.
 * 1 -> 2: drabinki zaklęć i pojedynków dostały nowe szczeble, więc zapamiętany
 * wybór (numer pozycji) trzeba przenieść na tę samą pozycję po nazwie. Dom
 * i licznik korepetycji uzupełnia sanitize.
 */
function migrate(file: SaveFile): unknown {
  let state = file.state;
  if (file.v === 1 && isObj(state)) {
    state = { ...state, sel: remap(state.sel, V1_SPELLS, SPELLS), selD: remap(state.selD, V1_DUELS, DUELS) };
  }
  if (file.v <= 2 && isObj(state)) {
    state = { ...state, seals: convertSeals(state.seals, state.sem), best: 0, prev: null, track: { p: [], r: [] } };
  }
  if (file.v <= 3 && isObj(state)) {
    // 3 -> 4: nauka rośnie wolniej niż moc przeciwnika, a karczma ma nowe ceny. Wyniki ze starych
    // zasad nie są już miarą, więc rekord i punkt odniesienia rywali zaczynają się od nowa.
    // Przebieg ukończonego semestru też znika, bo stałby się celem rywali w następnym.
    state = { ...state, best: 0, prev: null, ...(state.over === true ? { track: { p: [], r: [] } } : {}) };
  }
  return state;
}

/**
 * 2 -> 3: pieczęcie przyznawane są według nowego wzoru (pierwiastek czwartego stopnia
 * zamiast kwadratowego), więc stary dorobek trzeba przeliczyć. Znamy tylko sumę
 * i liczbę ukończonych semestrów, zakładamy więc równe semestry: stary wzór dawał
 * sqrt(R/40) na semestr, nowy 1,2 * R^0,25, czyli ok. 3,02 * sqrt(starej liczby).
 * Rekord oraz przebieg bieżącego i poprzedniego semestru pochodzą ze starych zasad
 * i są zerowane, żeby rywale nie gonili wyniku, którego nie da się już powtórzyć.
 */
function convertSeals(seals: unknown, sem: unknown): number {
  const old = typeof seals === 'number' && Number.isFinite(seals) ? Math.max(0, seals) : 0;
  const finished = typeof sem === 'number' && Number.isFinite(sem) ? Math.max(0, Math.round(sem) - 1) : 0;
  return finished ? Math.min(Math.round(old), Math.round(3.02 * Math.sqrt(old * finished))) : 0;
}

export function serialize(state: GameState, now = new Date()): string {
  const file: SaveFile = { v: SAVE_VERSION, savedAt: now.toISOString(), state };
  return JSON.stringify(file);
}

export function parse(text: string): GameState | null {
  try {
    const file: unknown = JSON.parse(text);
    if (!isObj(file) || typeof file.v !== 'number' || file.v < 1 || file.v > SAVE_VERSION) return null;
    const state = sanitize(migrate(file as unknown as SaveFile));
    // Stary zapis zatrzymany na ekranie końca semestru: pieczęcie za ten semestr liczymy już nowym wzorem.
    if (state && file.v <= 2 && state.over) state.earned = sealsFor(renomaTotal(state));
    // Semestr w toku: rywale dostają tempo według nowych zasad, a nie pogoń za wynikiem ze starych.
    if (state && file.v <= 3 && !state.over) {
      const rates = rivalRates(rivalTarget(state.seals, null));
      state.rivals = state.rivals.map((r, i) => ({ ...r, rate: rates[i] }));
    }
    return state;
  } catch {
    return null;
  }
}

function defaultStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function load(store: Store | null = defaultStore()): GameState | null {
  return open(store).state;
}

/**
 * Wczytuje zapis przy starcie gry. Jeśli pod kluczem coś jest, ale nie da się
 * tego odczytać (uszkodzony wpis albo zapis z nowszej wersji gry otwarty w
 * starszej), surowy tekst trafia do kopii, żeby nowa gra go nie skasowała.
 */
export function open(store: Store | null = defaultStore()): { state: GameState | null; unreadable: boolean } {
  try {
    const text = store?.getItem(SAVE_KEY);
    if (!text) return { state: null, unreadable: false };
    const state = parse(text);
    if (state) return { state, unreadable: false };
    store?.setItem(BACKUP_KEY, text);
    return { state: null, unreadable: true };
  } catch {
    return { state: null, unreadable: false };
  }
}

/** Odłożony zapis, o ile ta wersja gry potrafi go odczytać. */
export function readBackup(store: Store | null = defaultStore()): GameState | null {
  try {
    const text = store?.getItem(BACKUP_KEY);
    return text ? parse(text) : null;
  } catch {
    return null;
  }
}

export function clearBackup(store: Store | null = defaultStore()): void {
  try {
    store?.removeItem(BACKUP_KEY);
  } catch {
    /* nic do skasowania */
  }
}

/** Zwraca false, gdy przeglądarka nie pozwoliła zapisać (tryb prywatny, pełna pamięć). */
export function save(state: GameState, store: Store | null = defaultStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(SAVE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}

export function clear(store: Store | null = defaultStore()): void {
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    /* brak pamięci przeglądarki: nie ma czego kasować */
  }
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Kod zapisu do skopiowania na inne urządzenie. */
export function exportCode(state: GameState): string {
  return CODE_PREFIX + toBase64(serialize(state));
}

export function importCode(code: string): GameState | null {
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed.startsWith(CODE_PREFIX)) return null;
  try {
    return parse(fromBase64(trimmed.slice(CODE_PREFIX.length)));
  } catch {
    return null;
  }
}

export type Tab = 'home' | 'spells' | 'duels' | 'tavern' | 'workshop' | 'chronicle';
export type StatKey = 'w' | 'wo' | 'h';
export type GearKey = 'wand' | 'robe' | 'amulet' | 'hat';
export type AssetKey = 'sowa' | 'grzadka' | 'kociol' | 'szklarnia';
export type HouseKey = 'puchacz' | 'salamandra' | 'jez' | 'wydra';

/** Starszy rocznik z karczmy, z którym można się jeszcze policzyć w Pojedynkach. */
export interface Grudge {
  name: string;
  power: number;
  stake: number;
  won: boolean;
}

export interface Notice {
  ok: boolean;
  title: string;
  text: string;
}

export interface LogEntry {
  d: number;
  t: string;
}

export interface Rival {
  name: string;
  renoma: number;
  rate: number;
}

export interface GameState {
  /** Dom wybrany na ten semestr; null, dopóki gracz nie wybierze. */
  house: HouseKey | null;
  /** Ile korepetycji kupiono w tym semestrze (każda kolejna jest droższa). */
  lessons: number;
  /** Numer semestru, liczony od 1. */
  sem: number;
  /** Najlepsza renoma z zakończonych semestrów. */
  best: number;
  /** Pieczęcie dziekana: trwały mnożnik dukatów i nauki. */
  seals: number;
  /** Pieczęcie przyznane za właśnie zakończony semestr. */
  earned: number;
  /** Wybrane zaklęcie (indeks w SPELLS). */
  sel: number;
  /** Wybrany przeciwnik: indeks w DUELS, -1 dla rewanżu, null gdy nic nie wybrano. */
  selD: number | null;
  grudge: Grudge | null;
  day: number;
  mana: number;
  sparks: number;
  /** Przesycenie w procentach, 0-100. */
  sat: number;
  coins: number;
  /** Dochód z chowańców czekający na odbiór. */
  pending: number;
  w: number;
  wo: number;
  h: number;
  gear: Record<GearKey, number>;
  own: Record<AssetKey, number>;
  renoma: number;
  detention: boolean;
  tab: Tab;
  /** Dzisiejsze ryzyko zaczepki w karczmie, w procentach. */
  risk: number;
  over: boolean;
  last: Notice | null;
  rivals: Rival[];
  log: LogEntry[];
}

/** Źródło losowości: zwraca liczbę z przedziału [0, 1). */
export type Rng = () => number;

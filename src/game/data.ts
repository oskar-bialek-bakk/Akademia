import type { AssetKey, GearKey, HouseKey, StatKey } from './types';

export const DAYS = 20;
export const DUEL_COST = 25;
export const SPARKS_PER_DAY = 3;
export const SPARKS_CAP = 8;
export const MANA_PER_DAY = 40;
export const SAT_DECAY = 6;
/**
 * Pieczęć dziekana daje na stałe +3% dukatów i +3% nauki. Odkąd nauka rośnie wolniej niż moc
 * przeciwnika (`GAIN_EXP`), premia do nauki podnosi końcową moc mniej więcej do sześcianu,
 * a nie wykładniczo, więc kolejne pieczęcie przyspieszają grę coraz łagodniej.
 */
export const SEAL_BONUS = 0.03;
export const SEAL_LEARN_BONUS = 0.03;
/**
 * Drabinki nie mają końca. Po ostatniej nazwanej pozycji każda kolejna jest o 40%
 * trudniejsza i bierze nazwę z ostatnich pięciu, z kolejnym numerem kręgu (II, III...).
 */
export const LADDER_STEP = 1.4;
export const LADDER_CYCLE = 5;
/** Bezpiecznik: tyle pozycji drabinka może mieć najwyżej. */
export const LADDER_MAX = 400;
/** O tyle rośnie wymagana moc zaklęć i przeciwników z każdym kolejnym semestrem. Nagrody zostają bez zmian. */
export const SEMESTER_DIFFICULTY = 0.08;
/** Trudność nie rośnie ponad dwukrotność: inaczej w bardzo późnym semestrze nie dałoby się zacząć gry. */
export const DIFFICULTY_MAX = 2;
/** Sesja egzaminacyjna: tyle ostatnich dni semestru ma premię do dukatów i renomy z zaklęć. */
export const SESSION_DAYS = 3;
export const SESSION_BONUS = 1.5;
/** Zaklęcie dnia i przeciwnik dnia dają tyle razy więcej. */
export const EVENT_BONUS = 2;
/** Mnożnik ceny korepetycji w dniu otwartym. */
export const TUTOR_SALE = 0.7;
/** Tyle dukatów majątku daje 1 punkt renomy. */
export const WEALTH_PER_RENOMA = 20;
/** Nieodebrane zbiory z chowańców rosną co dzień o tyle (procent składany). */
export const HARVEST_INTEREST = 0.05;
/** Poniżej tej renomy opiekun roku chroni przed zaczepkami w karczmie. */
export const PROTECTED_BELOW = 40;

export interface SpellDef {
  name: string;
  diff: number;
  cost: number;
}

/** Od 52 w górę trudność rośnie o ok. 40% na szczebel, żeby zawsze było co najmniej jedno zaklęcie, które jeszcze uczy. */
export const SPELLS: SpellDef[] = [
  { name: 'Iskierka na knot', diff: 3, cost: 5 },
  { name: 'Podgrzanie herbaty', diff: 6, cost: 8 },
  { name: 'Niewidzialna ściąga', diff: 10, cost: 10 },
  { name: 'Otwarcie spiżarni', diff: 16, cost: 10 },
  { name: 'Lewitacja kota woźnego', diff: 24, cost: 12 },
  { name: 'Mgła na korytarzu', diff: 36, cost: 15 },
  { name: 'Podmiana eliksiru', diff: 52, cost: 18 },
  { name: 'Wypad do Ksiąg Zakazanych', diff: 75, cost: 22 },
  { name: 'Ożywienie zbroi w holu', diff: 110, cost: 28 },
  { name: 'Przywołanie chochlika', diff: 160, cost: 35 },
  { name: 'Pojedynek z prefektem', diff: 230, cost: 45 },
  { name: 'Rytuał na dachu wieży', diff: 330, cost: 60 },
  { name: 'Zamiana rektora w ropuchę', diff: 460, cost: 66 },
  { name: 'Deszcz żab nad dziedzińcem', diff: 640, cost: 72 },
  { name: 'Kradzież księżycowego blasku', diff: 900, cost: 78 },
  { name: 'Zatrzymanie zegara na wieży', diff: 1250, cost: 84 },
  { name: 'Rozmowa z duchem założyciela', diff: 1750, cost: 90 },
  { name: 'Otwarcie siódmej piwnicy', diff: 2450, cost: 94 },
  { name: 'Przestawienie Krzywej Wieży', diff: 3400, cost: 98 },
  { name: 'Wyprostowanie Krzywej Wieży', diff: 4700, cost: 100 },
];

export interface DuelDef {
  name: string;
  power: number;
}

export const DUELS: DuelDef[] = [
  { name: 'Kukła treningowa', power: 5 },
  { name: 'Pierwszak z ławki obok', power: 8 },
  { name: 'Kujon z biblioteki', power: 12 },
  { name: 'Pałkarz drużyny mioteł', power: 18 },
  { name: 'Drugoroczny zawadiaka', power: 26 },
  { name: 'Prymuska z trzeciego roku', power: 38 },
  { name: 'Kapitan drużyny mioteł', power: 54 },
  { name: 'Asystent alchemika', power: 76 },
  { name: 'Bibliotekarka z uciszaczem', power: 106 },
  { name: 'Prefekt nocnej warty', power: 150 },
  { name: 'Mistrz klubu pojedynków', power: 210 },
  { name: 'Woźny Krzywonos', power: 295 },
  { name: 'Czeladnik zaklinacza', power: 410 },
  { name: 'Opiekun roku', power: 575 },
  { name: 'Gargulec z dachu wieży', power: 800 },
  { name: 'Widmo dawnego rektora', power: 1120 },
  { name: 'Dziekan we własnej osobie', power: 1570 },
  { name: 'Rektor w złym humorze', power: 2200 },
  { name: 'Smok z herbu akademii', power: 3100 },
];

export interface GearTier {
  name: string;
  bonus: number;
  price: number;
}

export interface GearDef {
  key: GearKey;
  slot: string;
  tiers: GearTier[];
}

const tiers = (rows: [string, number, number][]): GearTier[] =>
  rows.map(([name, bonus, price]) => ({ name, bonus, price }));

/** Stopień 5 pojawia się w sklepie od 2. semestru, stopień 6 od 3. (patrz tierSem). */
export const GEAR: GearDef[] = [
  {
    key: 'wand',
    slot: 'Różdżka',
    tiers: tiers([
      ['Leszczynowa witka', 0, 0],
      ['Różdżka jesionowa', 4, 60],
      ['Cis z bursztynem', 12, 220],
      ['Heban z runami', 30, 700],
      ['Różdżka gwiezdna', 70, 2200],
      ['Berło z meteorytu', 130, 6500],
      ['Kostur pierwszego rektora', 240, 18000],
    ]),
  },
  {
    key: 'robe',
    slot: 'Szata',
    tiers: tiers([
      ['Szata pierwszaka', 0, 0],
      ['Peleryna z łatami', 3, 45],
      ['Szata adepta', 9, 180],
      ['Płaszcz tkany runami', 22, 600],
      ['Szata arcymaga', 55, 1900],
      ['Płaszcz z nocnego nieba', 100, 5600],
      ['Szata z utkanej burzy', 185, 15000],
    ]),
  },
  {
    key: 'amulet',
    slot: 'Amulet',
    tiers: tiers([
      ['Brak amuletu', 0, 0],
      ['Muszelka na sznurku', 2, 30],
      ['Amulet z agatu', 6, 130],
      ['Oko salamandry', 16, 450],
      ['Medalion z obsydianu', 40, 1500],
      ['Łza komety', 75, 4600],
      ['Serce starej wieży', 140, 12000],
    ]),
  },
  {
    key: 'hat',
    slot: 'Kapelusz',
    tiers: tiers([
      ['Goła głowa', 0, 0],
      ['Kapelusz po bracie', 2, 35],
      ['Spiczasty filc', 5, 110],
      ['Kapelusz z piórem gryfa', 13, 380],
      ['Tiara z mgły', 34, 1300],
      ['Korona z lodu', 65, 4000],
      ['Kaptur niewidzialnych', 120, 11000],
    ]),
  },
];

export interface AssetDef {
  key: AssetKey;
  name: string;
  income: number;
  price: number;
}

export const ASSETS: AssetDef[] = [
  { key: 'sowa', name: 'Sowa kurierska', income: 10, price: 50 },
  { key: 'grzadka', name: 'Grządka mandragory', income: 30, price: 160 },
  { key: 'kociol', name: 'Kociołek na wynajem', income: 90, price: 520 },
  { key: 'szklarnia', name: 'Księżycowa szklarnia', income: 260, price: 1700 },
];

export interface ElixirDef {
  name: string;
  sat: number;
}

/**
 * Karczma podaje jeden eliksir: zawsze przywraca całą manę i podnosi przesycenie o 5%.
 * Przesycenie nie osłabia eliksiru, tylko go podraża.
 */
export const ELIXIRS: ElixirDef[] = [{ name: 'Płynna błyskawica', sat: 5 }];
/** Cena eliksiru przy zerowym przesyceniu: stała część plus część rosnąca z mocą gracza. */
export const ELIXIR_BASE = 5;
export const ELIXIR_PER_POWER = 0.075;
/** O tyle drożeje eliksir z każdym wypitym (czyli z każdymi 5% przesycenia): przy 50% kosztuje 20 razy więcej. */
export const ELIXIR_STEP = 1.35;
/** Kuracja zbija przesycenie do zera i kosztuje zawsze tyle, co tyle eliksirów przy zerowym przesyceniu. */
export const CURE_ELIXIRS = 40;

/**
 * Nauka rośnie wolniej niż moc pokonanego przeciwnika lub trudność zaklęcia: z potęgą 2/3.
 * Przy przyroście proporcjonalnym do mocy każda akcja dodawała stały procent, więc moc rosła
 * wykładniczo i drobna przewaga (jeden dzień z premią, kilka pieczęci) mnożyła wynik kilka razy.
 * Teraz moc rośnie mniej więcej jak sześcian liczby akcji.
 */
export const GAIN_EXP = 2 / 3;
export const DUEL_GAIN = 0.14;
export const SPELL_GAIN = 0.37;
/** Wygrany pojedynek daje renomę równą mocy przeciwnika podzielonej przez tę liczbę. */
export const DUEL_RENOMA = 25;

/** Skrytka: prowizja od wpłaty i najmniejsza kwota, jaką da się wpłacić. */
export const VAULT_FEE = 0.05;
/** Dukaty w skrytce rosną co dzień o tyle (procent składany). */
export const VAULT_INTEREST = 0.03;
export const VAULT_MIN = 20;

export const OLDER_STUDENTS = ['Gerwazy Kieł', 'Amelia Cierń', 'Protazy Żuk', 'Kordula Mgła'];

/** Rywale. `share` to część wyniku najlepszego z nich, do której dany rywal dochodzi na koniec semestru. */
export const RIVALS: { name: string; start: number; share: number }[] = [
  { name: 'Bazyli Mruk', start: 4, share: 0.6 },
  { name: 'Hortensja Wężyk', start: 2, share: 1 },
  { name: 'Teofil Sadza', start: 6, share: 0.3 },
];
/**
 * Renoma najlepszego rywala na koniec semestru u gracza bez pieczęci. Rośnie z pieczęciami gracza
 * (premia do nauki podniesiona do potęgi `RIVAL_SEAL_EXP`), bo to one wyznaczają, ile da się ugrać.
 * Liczby dobrane w symulacji: najlepszy rywal ma ok. 60% wyniku gracza, który gra bardzo dobrze.
 */
export const RIVAL_BASE = 10000;
export const RIVAL_SEAL_EXP = 1.4;
/** Najlepszy rywal celuje w tyle razy więcej renomy, niż gracz miał na koniec poprzedniego semestru. */
export const RIVAL_MARGIN = 1.1;

export const STAT_NAMES = { w: 'Wiedza', wo: 'Wola', h: 'Hart' } as const;

/**
 * Domy akademii. Dom wybiera się na początku każdego semestru i obowiązuje do
 * jego końca. Każdy zmienia tempo wzrostu statystyk i daje jedną stałą premię.
 */
export interface HouseDef {
  key: HouseKey;
  name: string;
  motto: string;
  /** Mnożniki przyrostu statystyk z zaklęć, pojedynków i korepetycji. */
  stats: Record<StatKey, number>;
  statsText: string;
  perkText: string;
  sparksPerDay: number;
  sparksCap: number;
  manaPerDay: number;
  satDecay: number;
  duelCost: number;
  /** Mnożnik dukatów z zaklęć i chowańców. */
  coins: number;
}

const BASE_HOUSE = {
  sparksPerDay: SPARKS_PER_DAY,
  sparksCap: SPARKS_CAP,
  manaPerDay: MANA_PER_DAY,
  satDecay: SAT_DECAY,
  duelCost: DUEL_COST,
  coins: 1,
};

export const HOUSES: HouseDef[] = [
  {
    ...BASE_HOUSE,
    key: 'puchacz',
    name: 'Dom Puchacza',
    motto: 'Nocne czytanie i świeca do rana.',
    stats: { w: 1.5, wo: 1, h: 1 },
    statsText: 'Wiedza rośnie o połowę szybciej',
    perkText: 'Mana wraca o 55 dziennie zamiast 40',
    manaPerDay: 55,
  },
  {
    ...BASE_HOUSE,
    key: 'salamandra',
    name: 'Dom Salamandry',
    motto: 'Najpierw pojedynek, potem pytania.',
    stats: { w: 1, wo: 1.5, h: 1 },
    statsText: 'Wola rośnie o połowę szybciej',
    perkText: 'Pojedynek kosztuje 20 many zamiast 25',
    duelCost: 20,
  },
  {
    ...BASE_HOUSE,
    key: 'jez',
    name: 'Dom Jeża',
    motto: 'Co nas nie przesyci, to nas wzmocni.',
    stats: { w: 1, wo: 1, h: 1.5 },
    statsText: 'Hart rośnie o połowę szybciej',
    perkText: '+1 iskra dziennie (4 zamiast 3), zapas do 9, a przesycenie spada o 9 dziennie zamiast 6',
    sparksPerDay: SPARKS_PER_DAY + 1,
    sparksCap: SPARKS_CAP + 1,
    satDecay: 9,
  },
  {
    ...BASE_HOUSE,
    key: 'wydra',
    name: 'Dom Wydry',
    motto: 'Każdy dukat lubi towarzystwo.',
    stats: { w: 1.15, wo: 1.15, h: 1.15 },
    statsText: 'Wszystkie statystyki rosną o 15% szybciej',
    perkText: '+20% dukatów z zaklęć i chowańców',
    coins: 1.2,
  },
];

/** Korepetycje: lekcja podnosi statystykę o 5% (co najmniej o 1), a każda kolejna w semestrze jest droższa o 8%. */
export const LESSON_GAIN = 0.05;
/** Cena lekcji to wysokość statystyki razy ten mnożnik. */
export const LESSON_PRICE = 3;
export const LESSON_GROWTH = 1.08;

import type { AssetKey, GearKey } from './types';

export const DAYS = 20;
export const DUEL_COST = 25;
export const SPARKS_PER_DAY = 3;
export const SPARKS_CAP = 8;
export const MANA_PER_DAY = 40;
export const SAT_DECAY = 6;
export const SEAL_BONUS = 0.05;
/** Poniżej tej renomy opiekun roku chroni przed zaczepkami w karczmie. */
export const PROTECTED_BELOW = 40;

export interface SpellDef {
  name: string;
  diff: number;
  cost: number;
}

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
  { name: 'Zamiana rektora w ropuchę', diff: 520, cost: 70 },
  { name: 'Kradzież księżycowego blasku', diff: 900, cost: 80 },
  { name: 'Rozmowa z duchem założyciela', diff: 1600, cost: 90 },
  { name: 'Przestawienie Krzywej Wieży', diff: 2800, cost: 100 },
];

export interface DuelDef {
  name: string;
  power: number;
}

export const DUELS: DuelDef[] = [
  { name: 'Kukła treningowa', power: 5 },
  { name: 'Pierwszak z ławki obok', power: 9 },
  { name: 'Kujon z biblioteki', power: 15 },
  { name: 'Pałkarz drużyny mioteł', power: 24 },
  { name: 'Drugoroczny zawadiaka', power: 38 },
  { name: 'Prymuska z trzeciego roku', power: 58 },
  { name: 'Asystent alchemika', power: 88 },
  { name: 'Prefekt nocnej warty', power: 135 },
  { name: 'Mistrz klubu pojedynków', power: 200 },
  { name: 'Czeladnik zaklinacza', power: 300 },
  { name: 'Opiekun roku', power: 450 },
  { name: 'Widmo dawnego rektora', power: 900 },
  { name: 'Dziekan we własnej osobie', power: 1800 },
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
  mana: number;
  sat: number;
  price: number;
}

export const ELIXIRS: ElixirDef[] = [
  { name: 'Napar z pokrzywy', mana: 25, sat: 3, price: 4 },
  { name: 'Eliksir skupienia', mana: 60, sat: 8, price: 12 },
  { name: 'Płynna błyskawica', mana: 100, sat: 15, price: 25 },
];

export const OLDER_STUDENTS = ['Gerwazy Kieł', 'Amelia Cierń', 'Protazy Żuk', 'Kordula Mgła'];

export const RIVALS: { name: string; start: number; rate: number }[] = [
  { name: 'Bazyli Mruk', start: 4, rate: 14 },
  { name: 'Hortensja Wężyk', start: 2, rate: 24 },
  { name: 'Teofil Sadza', start: 6, rate: 7 },
];

export const STAT_NAMES = { w: 'Wiedza', wo: 'Wola', h: 'Hart' } as const;

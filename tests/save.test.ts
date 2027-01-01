import { describe, expect, it } from 'vitest';
import * as G from '../src/game/engine';
import {
  BACKUP_KEY,
  SAVE_KEY,
  SAVE_VERSION,
  clear,
  clearBackup,
  exportCode,
  importCode,
  load,
  open,
  parse,
  readBackup,
  sanitize,
  save,
  serialize,
} from '../src/game/save';
import type { GameState } from '../src/game/types';
import { botStep, seeded } from './helpers';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

function midGame(): GameState {
  const rng = seeded(3);
  let s = G.fresh();
  for (let i = 0; i < 300; i++) s = botStep(s, rng, 'mixed');
  return s;
}

describe('zapis w pamięci przeglądarki', () => {
  it('stan po zapisie i wczytaniu jest identyczny', () => {
    const store = memoryStore();
    const s = midGame();
    expect(save(s, store)).toBe(true);
    expect(load(store)).toEqual(s);
  });

  it('brak zapisu albo śmieci dają null zamiast błędu', () => {
    const store = memoryStore();
    expect(load(store)).toBeNull();
    store.data.set(SAVE_KEY, '{to nie json');
    expect(load(store)).toBeNull();
    store.data.set(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION + 1, state: G.fresh() }));
    expect(load(store)).toBeNull();
  });

  it('pełna albo zablokowana pamięć zgłasza niepowodzenie', () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(save(G.fresh(), broken)).toBe(false);
    expect(save(G.fresh(), null)).toBe(false);
  });

  it('kasowanie usuwa zapis', () => {
    const store = memoryStore();
    save(G.fresh(), store);
    clear(store);
    expect(load(store)).toBeNull();
  });
});

describe('zapis nie do odczytania', () => {
  it('zapis z nowszej wersji gry trafia do kopii, zanim nadpisze go nowa gra', () => {
    const store = memoryStore();
    const s = midGame();
    const newer = serialize(s).replace(`"v":${SAVE_VERSION}`, `"v":${SAVE_VERSION + 1}`);
    store.data.set(SAVE_KEY, newer);

    const opened = open(store);
    expect(opened).toEqual({ state: null, unreadable: true });
    expect(store.data.get(BACKUP_KEY)).toBe(newer);

    // stara wersja gry zaczyna od nowa i zapisuje, ale kopia zostaje nietknięta
    save(G.fresh(), store);
    expect(store.data.get(BACKUP_KEY)).toBe(newer);
    expect(readBackup(store)).toBeNull(); // ta wersja gry jej nie rozumie
  });

  it('uszkodzony wpis też jest odkładany, a czytelną kopię da się przywrócić', () => {
    const store = memoryStore();
    store.data.set(SAVE_KEY, '{ucięty zapis');
    expect(open(store).unreadable).toBe(true);
    expect(store.data.get(BACKUP_KEY)).toBe('{ucięty zapis');
    expect(readBackup(store)).toBeNull();

    const s = midGame();
    store.data.set(BACKUP_KEY, serialize(s));
    expect(readBackup(store)).toEqual(s);
    clearBackup(store);
    expect(readBackup(store)).toBeNull();
  });

  it('poprawny zapis i brak zapisu nie tworzą kopii', () => {
    const store = memoryStore();
    expect(open(store)).toEqual({ state: null, unreadable: false });
    save(G.fresh(), store);
    expect(open(store).unreadable).toBe(false);
    expect(store.data.has(BACKUP_KEY)).toBe(false);
  });
});

describe('kod zapisu', () => {
  it('przenosi grę bez strat, także z polskimi znakami', () => {
    const s = midGame();
    const code = exportCode(s);
    expect(code.startsWith('AKD1.')).toBe(true);
    expect(importCode(code)).toEqual(s);
    expect(importCode(`  ${code.slice(0, 40)}\n${code.slice(40)}  `)).toEqual(s);
  });

  it('odrzuca cudzy tekst i uszkodzony kod', () => {
    expect(importCode('')).toBeNull();
    expect(importCode('witaj świecie')).toBeNull();
    expect(importCode('AKD1.@@@@')).toBeNull();
    expect(importCode(exportCode(G.fresh()).slice(0, 60))).toBeNull();
  });
});

describe('sanitize', () => {
  it('uzupełnia brakujące pola i przycina wartości spoza zakresu', () => {
    const s = sanitize({ day: 3, mana: 9999, coins: -50, sat: 'dużo', tab: 'piwnica', sel: 99, selD: -1, gear: { wand: 42 } })!;
    expect(s.day).toBe(3);
    expect(s.mana).toBe(100);
    expect(s.coins).toBe(0);
    expect(s.sat).toBe(0);
    expect(s.tab).toBe('home');
    expect(s.sel).toBe(15);
    expect(s.selD).toBeNull(); // rewanż bez przeciwnika
    expect(s.gear).toEqual({ wand: 6, robe: 0, amulet: 0, hat: 0 });
    expect(s.rivals).toHaveLength(3);
    expect(() => G.power(s)).not.toThrow();
  });

  it('odrzuca dane, które nie są stanem gry', () => {
    expect(sanitize(null)).toBeNull();
    expect(sanitize([1, 2, 3])).toBeNull();
    expect(sanitize({ foo: 'bar' })).toBeNull();
    expect(parse(serialize(G.fresh()).replace('"v":1', '"v":0'))).toBeNull();
  });

  it('oczyszczony stan da się dalej rozgrywać', () => {
    const rng = seeded(9);
    let s = sanitize({ day: 19, renoma: 1e30, w: 1e30, own: { sowa: 3.7 }, rivals: 'brak', log: [{ t: 'x' }] })!;
    for (let i = 0; i < 200; i++) s = s.over ? G.newSemester(s) : botStep(s, rng, 'mixed');
    expect(Number.isFinite(G.power(s))).toBe(true);
  });
});

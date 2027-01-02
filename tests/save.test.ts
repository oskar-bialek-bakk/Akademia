import { describe, expect, it } from 'vitest';
import { DUELS, SPELLS } from '../src/game/data';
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

describe('zapis z wersji 1', () => {
  // W wersji 1 drabinki były krótsze; wybór zapisany jako numer pozycji musi trafić w to samo zaklęcie.
  const v1 = (patch: Record<string, unknown>) => {
    const { house: _house, lessons: _lessons, event: _event, track: _track, prev: _prev, vault: _vault, ...old } = G.fresh();
    return JSON.stringify({ v: 1, savedAt: '2027-01-01T00:00:00.000Z', state: { ...old, ...patch } });
  };

  it('przenosi wybrane zaklęcie i przeciwnika na nową numerację', () => {
    const s = parse(v1({ sel: 13, selD: 11, day: 7, seals: 10, coins: 432 }))!;
    expect(SPELLS[s.sel].name).toBe('Kradzież księżycowego blasku');
    expect(DUELS[s.selD!].name).toBe('Widmo dawnego rektora');
    expect(s).toMatchObject({ day: 7, seals: 10, coins: 432, house: null, lessons: 0 });
  });

  it('zostawia pierwsze pozycje, brak wyboru i rewanż bez zmian', () => {
    expect(parse(v1({ sel: 0, selD: 0 }))).toMatchObject({ sel: 0, selD: 0 });
    expect(parse(v1({ selD: null }))!.selD).toBeNull();
    const grudge = { name: 'Gerwazy Kieł', power: 5, stake: 30, won: false };
    expect(parse(v1({ selD: -1, grudge }))!.selD).toBe(-1);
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
    expect(s.sel).toBe(99); // drabinka nie ma końca, więc wysoki numer jest poprawny
    expect(s.selD).toBeNull(); // rewanż bez przeciwnika
    expect(s.gear).toEqual({ wand: 6, robe: 0, amulet: 0, hat: 0 });
    expect(s.rivals).toHaveLength(3);
    expect(s.house).toBeNull();
    expect(sanitize({ day: 1, house: 'wydra', lessons: 4 })).toMatchObject({ house: 'wydra', lessons: 4 });
    expect(sanitize({ day: 1, house: 'smok' })!.house).toBeNull();
    expect(sanitize({ day: 1, vault: 250.4 })!.vault).toBe(250);
    expect(sanitize({ day: 1, vault: -5 })!.vault).toBe(0);
    expect(sanitize({ day: 1 })!.vault).toBe(0);
    expect(sanitize({ day: 1, event: { kind: 'spell', index: 99999 } })!.event).toEqual({ kind: 'spell', index: 399 });
    expect(sanitize({ day: 1, sel: 99999 })!.sel).toBe(399);
    expect(sanitize({ day: 1, event: { kind: 'burza' } })!.event).toBeNull();
    // promocja w karczmie została usunięta: zapis z takim wydarzeniem wczytuje się jako zwykły dzień
    expect(sanitize({ day: 1, event: { kind: 'tavern', index: 0 } })!.event).toBeNull();
    expect(sanitize({ day: 1, track: { p: [5, 'x', 9], r: [1, 2, 3] }, prev: 'brak' })).toMatchObject({
      track: { p: [5, 0, 9], r: [1, 2, 3] },
      prev: null,
    });
    expect(sanitize({ day: 1, prev: { p: new Array(500).fill(1), r: [] } })!.prev!.p).toHaveLength(20);
    expect(() => G.power(s)).not.toThrow();
  });

  it('odrzuca dane, które nie są stanem gry', () => {
    expect(sanitize(null)).toBeNull();
    expect(sanitize([1, 2, 3])).toBeNull();
    expect(sanitize({ foo: 'bar' })).toBeNull();
    expect(parse(serialize(G.fresh()).replace(`"v":${SAVE_VERSION}`, '"v":0'))).toBeNull();
  });

  it('oczyszczony stan da się dalej rozgrywać', () => {
    const rng = seeded(9);
    let s = sanitize({ day: 19, renoma: 1e30, w: 1e30, own: { sowa: 3.7 }, rivals: 'brak', log: [{ t: 'x' }] })!;
    for (let i = 0; i < 200; i++) s = s.over ? G.newSemester(s) : botStep(s, rng, 'mixed');
    expect(Number.isFinite(G.power(s))).toBe(true);
  });
});

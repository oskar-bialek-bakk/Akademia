import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { fresh } from '../game/engine';
import { SAVE_KEY, clear, load, parse, save } from '../game/save';
import type { GameState } from '../game/types';

/**
 * Stan gry z automatycznym zapisem. Zapis dzieje się synchronicznie w chwili
 * akcji, jeszcze przed odświeżeniem ekranu, więc zamknięcie karty albo
 * przeładowanie strony tuż po wpadce niczego nie cofa.
 */
export function useGame() {
  const [state, setState] = useState<GameState>(() => load() ?? fresh());
  const [saved, setSaved] = useState(true);
  const current = useRef(state);

  const commit = useCallback((next: GameState) => {
    current.current = next;
    setSaved(save(next));
    setState(next);
  }, []);

  // Nowa gra też od razu trafia do pamięci, a przy okazji sprawdzamy, czy zapis w ogóle działa.
  useEffect(() => {
    setSaved(save(current.current));
  }, []);

  // Gra otwarta w drugiej karcie: przejmujemy jej stan zamiast go nadpisywać.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SAVE_KEY || !e.newValue) return;
      const other = parse(e.newValue);
      if (other) {
        current.current = other;
        setState(other);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const act = useCallback(
    (fn: (s: GameState) => GameState) => {
      const next = fn(current.current);
      if (next !== current.current) commit(next);
    },
    [commit],
  );

  const reset = useCallback(() => {
    clear();
    commit(fresh());
  }, [commit]);

  return { state, act, replace: commit, reset, saved };
}

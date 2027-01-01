import { render } from 'preact';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);

// Tryb offline i instalacja na ekranie głównym. Tylko w wersji produkcyjnej,
// żeby serwer deweloperski nie podawał plików z pamięci podręcznej.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* bez service workera gra działa normalnie, tylko nie offline */
    });
  });
}

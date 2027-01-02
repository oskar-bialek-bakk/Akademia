import { useEffect, useRef } from 'preact/hooks';
import { DAYS } from '../game/data';
import * as G from '../game/engine';
import type { GameState, Tab } from '../game/types';
import * as V from '../game/view';
import { Icon, type IconName } from './icons';
import { Chronicle, Duels, HousePicker, Spells, Tavern, TodayCard, Workshop } from './screens';
import { useGame } from './useGame';

const rng = Math.random;

export function App() {
  const { state: s, act, replace, reset, saved, lostSave, dismissLostSave } = useGame();
  const mainRef = useRef<HTMLElement>(null);
  const home = s.tab === 'home';
  // Na szerokim ekranie dziedziniec stoi obok, więc zamiast niego pokazujemy zaklęcia.
  const loc: Exclude<Tab, 'home'> = s.tab === 'home' ? 'spells' : s.tab;
  // Dom wybiera się na początku semestru, zanim cokolwiek da się zrobić.
  const picking = !s.house && !s.over;
  const bar = picking ? null : loc === 'spells' ? V.actionBar(s, 'spell') : loc === 'duels' ? V.actionBar(s, 'duel') : null;
  const go = (tab: Tab) => act((x) => G.go(x, tab));

  // Po wejściu na ekran przewijamy na górę, a na drabinkach od razu do wybranej pozycji:
  // przy wysokiej mocy leży ona daleko w dół listy.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const picked = s.tab === 'spells' || s.tab === 'duels' ? main.querySelector<HTMLElement>('.pick.is-on') : null;
    if (picked) picked.scrollIntoView({ block: 'center' });
    else main.scrollTo({ top: 0 });
  }, [s.tab]);

  return (
    <div class="shell">
      <Header s={s} locked={picking} onEndDay={() => act((x) => G.endDay(x, rng))} />
      <main class="scroll" ref={mainRef}>
        <div class="wrap columns">
          {/* Baner z wynikiem akcji jest tam, gdzie nie ma paska akcji. Na Dziedzińcu wynik pokazuje karta „Dziś". */}
          <Notices
            s={s}
            banner={!picking && !bar ? 'always' : 'never'}
            act={act}
            saved={saved}
            lostSave={lostSave}
            onDismissLostSave={dismissLostSave}
          />
          {picking ? (
            <div class="place">
              <HousePicker s={s} act={act} />
            </div>
          ) : (
            <>
              <div class={`hub ${home ? '' : 'hide-narrow'}`}>
                <Hub s={s} go={go} />
              </div>
              <div class={`place ${home ? 'hide-narrow' : ''}`}>
                {loc === 'spells' && <Spells s={s} act={act} />}
                {loc === 'duels' && <Duels s={s} act={act} />}
                {loc === 'tavern' && <Tavern s={s} act={act} />}
                {loc === 'workshop' && <Workshop s={s} act={act} />}
                {loc === 'chronicle' && <Chronicle s={s} replace={replace} reset={reset} saved={saved} />}
              </div>
            </>
          )}
        </div>
      </main>
      {bar && (
        <div class={`actionbar ${home ? 'hide-narrow' : ''}`}>
          <div class="wrap actionbar-row">
            <div class="actionbar-text">
              <span class="actionbar-name">{bar.name}</span>
              <span class={`actionbar-meta tone-${bar.tone}`}>{bar.meta}</span>
              <span class={`actionbar-echo echo-${bar.echoTone}`} role="status">
                {bar.echo}
              </span>
            </div>
            <button
              class={`btn-act ${bar.risky ? 'is-risky' : ''}`}
              disabled={bar.disabled}
              onClick={() => act((x) => (bar.kind === 'duel' ? G.fight(x, rng) : G.cast(x, rng)))}
            >
              {bar.label}
            </button>
          </div>
        </div>
      )}
      <StatsStrip s={s} />
      <nav class={`tabs hide-wide ${picking ? 'is-locked' : ''}`} aria-label="Szybkie przejścia" inert={picking}>
        <div class="tabs-row">
          <TabButton tab="home" icon="home" label="Dziedziniec" current={s.tab} go={go} />
          <TabButton tab="spells" icon="spells" label="Zaklęcia" current={s.tab} go={go} />
          <TabButton tab="duels" icon="duels" label="Pojedynki" current={s.tab} go={go} />
          <TabButton tab="tavern" icon="tavern" label="Karczma" current={s.tab} go={go} />
          <TabButton tab="workshop" icon="workshop" label="Pracownia" current={s.tab} go={go} />
        </div>
      </nav>
    </div>
  );
}

function Header({ s, locked, onEndDay }: { s: GameState; locked: boolean; onEndDay: () => void }) {
  const house = V.houseName(s);
  return (
    <header class="top">
      {/* Stały pasek z nazwą gry. W zainstalowanej aplikacji odsuwa przyciski od paska systemowego. */}
      <div class="brand">
        <div class="wrap brand-row">
          <h1 class="brand-title">Akademia pod Krzywą Wieżą</h1>
          {house && <span class="brand-house">{house}</span>}
        </div>
      </div>
      <div class="top-inner">
        <div class="wrap top-inner-rows">
          <div class="top-row">
            <span class="overline">
              Dzień {s.day} z {DAYS} · semestr {s.sem}
            </span>
            <button class="btn-outline" disabled={s.over || locked} onClick={onEndDay}>
              Zakończ dzień
            </button>
          </div>
          <div class="mana">
            <div class="mana-row">
              <span class="muted small">Mana</span>
              <span class="mana-value">{s.mana} / 100</span>
            </div>
            <div class="bar" role="progressbar" aria-label="Mana" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.mana}>
              <div class="bar-fill bar-mana" style={{ width: `${s.mana}%` }} />
            </div>
          </div>
          <div class="chips">
            <Chip label="Dukaty" value={s.coins} tone="gold" />
            <Chip label="Przesycenie" value={`${s.sat}%`} tone="rose" />
            <Chip label="Renoma" value={G.renomaTotal(s)} />
          </div>
        </div>
      </div>
    </header>
  );
}

function Chip({ label, value, tone }: { label: string; value: number | string; tone?: 'gold' | 'rose' }) {
  return (
    <div class="chip">
      <span class="muted xsmall">{label}</span>
      <span class={`chip-value ${tone ? `is-${tone}` : ''}`}>{value}</span>
    </div>
  );
}

function Notices({
  s,
  banner,
  act,
  saved,
  lostSave,
  onDismissLostSave,
}: {
  s: GameState;
  banner: 'always' | 'never';
  act: (fn: (s: GameState) => GameState) => void;
  saved: boolean;
  lostSave: boolean;
  onDismissLostSave: () => void;
}) {
  const pl = G.place(s);
  const cmp = s.over ? V.comparison(s) : null;
  return (
    <div class="notices">
      {!saved && (
        <div class="notice is-bad" role="alert">
          <strong class="notice-title">Zapis nie działa</strong>
          <span>Ta przeglądarka nie pozwala zapisać gry. Skopiuj kod zapisu w Kronice, zanim zamkniesz kartę.</span>
        </div>
      )}
      {lostSave && (
        <div class="notice is-bad" role="alert">
          <strong class="notice-title">Nie udało się odczytać zapisu</strong>
          <span>
            Gra zaczęła się od nowa, a stary zapis został odłożony jako kopia. Jeśli pochodzi z nowszej wersji gry,
            odśwież stronę, a potem przywróć go w Kronice.
          </span>
          <button class="btn-ghost" onClick={onDismissLostSave}>
            Rozumiem
          </button>
        </div>
      )}
      {s.over && (
        <section class="panel is-gold">
          <h2 class="panel-title gold">Koniec semestru</h2>
          <p>
            Kończysz semestr z renomą {G.renomaTotal(s)} na {pl}. miejscu w roczniku, w tym {G.wealthRenoma(s)} za
            majątek.
          </p>
          <p class="soft">
            Dziekan przybija {s.earned} pieczęci (razem {s.seals + s.earned}). Każda daje na stałe +3% dukatów i +2% nauki.
            Statystyki, sprzęt i dukaty przepadają.
          </p>
          {cmp && <p class="soft">{cmp.text}</p>}
          <button class="btn-gold btn-tall" onClick={() => act(G.newSemester)}>
            Zacznij nowy semestr
          </button>
        </section>
      )}
      {s.detention && (
        <section class="panel is-bad">
          <h2 class="panel-title">Masz szlaban</h2>
          <p class="soft">
            Dopóki trwa, nie rzucisz zaklęcia, nie staniesz do pojedynku i nie wejdziesz do karczmy. Odsiedź go, zapłać
            woźnemu albo przeczekaj do jutra.
          </p>
          <div class="btn-pair">
            <button class="btn-ghost" disabled={s.sparks < 2} onClick={() => act(G.serve)}>
              Odsiedź (2 iskry)
            </button>
            <button class="btn-gold" disabled={s.coins < G.bribeCost(s)} onClick={() => act(G.bribe)}>
              {V.bribeText(s)}
            </button>
          </div>
        </section>
      )}
      {banner === 'always' && s.last && (
        <div class={`notice ${s.last.ok ? 'is-good' : 'is-bad'}`} role="status">
          <strong class="notice-title">{s.last.title}</strong>
          <span>{s.last.text}</span>
        </div>
      )}
    </div>
  );
}

function Hub({ s, go }: { s: GameState; go: (t: Tab) => void }) {
  const goal = V.goal(s);
  const h = V.hints(s);
  return (
    <>
      <TodayCard s={s} />
      <section class="goal">
        <span class="overline gold">Następny cel</span>
        <div class="goal-row">
          <span class="goal-name">{goal.name}</span>
          <span class="soft small">{goal.note}</span>
        </div>
        <div class="bar bar-thin">
          <div class="bar-fill bar-gold" style={{ width: `${goal.pct}%` }} />
        </div>
      </section>
      <nav class="tiles" aria-label="Miejsca w akademii">
        <Tile icon="spells" tone="gold" name="Zaklęcia" hint={h.spells} onClick={() => go('spells')} />
        <Tile icon="duels" tone="rose" name="Pojedynki" hint={h.duels} onClick={() => go('duels')} />
        <Tile icon="tavern" tone="cyan" name="Karczma" hint={h.tavern} onClick={() => go('tavern')} />
        <Tile icon="workshop" tone="violet" name="Pracownia" hint={h.workshop} onClick={() => go('workshop')} />
        <button class="tile tile-wide" onClick={() => go('chronicle')}>
          <span class="tile-name">Kronika</span>
          <span class="muted small">{h.chronicle}</span>
        </button>
      </nav>
    </>
  );
}

function Tile(p: { icon: IconName; tone: string; name: string; hint: string; onClick: () => void }) {
  return (
    <button class="tile" onClick={p.onClick}>
      <span class={`tile-icon is-${p.tone}`}>
        <Icon name={p.icon} size={26} />
      </span>
      <span class="tile-text">
        <span class="tile-name">{p.name}</span>
        <span class="muted small">{p.hint}</span>
      </span>
    </button>
  );
}

function StatsStrip({ s }: { s: GameState }) {
  const items: { icon: IconName; value: number; label: string; tone?: string }[] = [
    { icon: 'power', value: G.power(s), label: 'Moc', tone: 'gold' },
    { icon: 'w', value: s.w, label: 'Wiedza' },
    { icon: 'wo', value: s.wo, label: 'Wola' },
    { icon: 'h', value: s.h, label: 'Hart' },
    { icon: 'sparks', value: s.sparks, label: 'Iskry', tone: 'cyan' },
  ];
  return (
    <div class="stats">
      <div class="stats-row">
        {items.map((it) => (
          <div class="stat">
            <span class={`stat-top ${it.tone ? `is-${it.tone}` : ''}`}>
              <Icon name={it.icon} size={16} />
              <span class="stat-value">{V.compact(it.value)}</span>
            </span>
            <span class="muted tiny">{it.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabButton(p: { tab: Tab; icon: IconName; label: string; current: Tab; go: (t: Tab) => void }) {
  const on = p.current === p.tab;
  return (
    <button class={`tab ${on ? 'is-on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => p.go(p.tab)}>
      <Icon name={p.icon} size={21} />
      {p.label}
    </button>
  );
}

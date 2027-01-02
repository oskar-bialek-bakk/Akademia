import { useState } from 'preact/hooks';
import * as G from '../game/engine';
import { clearBackup, exportCode, importCode, readBackup } from '../game/save';
import type { GameState } from '../game/types';
import * as V from '../game/view';

type Act = (fn: (s: GameState) => GameState) => void;
const rng = Math.random;

function PickCard({ row, onPick }: { row: V.PickRow; onPick: () => void }) {
  return (
    <button class={`pick ${row.selected ? 'is-on' : ''}`} aria-pressed={row.selected} onClick={onPick}>
      <span class={`badge tone-${row.tone}`}>{row.chance}%</span>
      <span class="pick-text">
        <span class="name-row">
          <span class="card-name">
            {row.label} {row.name}
          </span>
          {row.daily && <span class="pill">dziś ×2</span>}
        </span>
        <span class={`small tone-${row.tone}`}>{row.meta}</span>
        <span class="muted small">{row.note}</span>
      </span>
    </button>
  );
}

/** Ekran wyboru domu na początku semestru. Wybór jest zamknięty do końca semestru. */
export function HousePicker({ s, act }: { s: GameState; act: Act }) {
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Wybierz dom na semestr {s.sem}</h2>
        <p class="muted">
          Dom zmienia tempo wzrostu statystyk i daje jedną stałą premię. Wybór obowiązuje do końca semestru, a w
          kolejnym możesz spróbować innego.
        </p>
      </div>
      <div class="grid">
        {V.houseCards().map((h) => (
          <div class="card stack house">
            <div class="row-text">
              <span class="card-name">{h.name}</span>
              <span class="muted small">{h.motto}</span>
            </div>
            <ul class="house-perks">
              <li>{h.stats}</li>
              <li>{h.perk}</li>
            </ul>
            <button class="btn-gold" onClick={() => act((x) => G.chooseHouse(x, h.key))}>
              Wybieram {h.name}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Dzisiejsze wydarzenia dotyczące danego ekranu; nic nie rysuje, gdy dzień jest zwyczajny. */
function Today({ s, place }: { s: GameState; place: V.Place }) {
  const lines = V.today(s, place);
  // Na telefonie dziedziniec nie ma paska akcji, więc wynik ostatniej akcji (np. końca dnia) trafia tutaj
  // jako pierwsza linijka zamiast osobnego banera, który spychałby kafle poza ekran.
  const note = place === 'home' ? s.last : null;
  if (!lines.length && !note) return null;
  // Na szerokim ekranie dziedziniec stoi obok i pokazuje wszystko, więc kopia na ekranie miejsca byłaby powtórzeniem.
  const hide = place !== 'home' || !lines.length ? 'hide-wide' : '';
  return (
    <div class={`today ${hide}`}>
      <span class="pill">Dziś</span>
      <div class="today-lines">
        {note && (
          <span class={`hide-wide ${note.ok ? 'mint' : 'rose'}`} role="status">
            {note.title}: {note.text}
          </span>
        )}
        {lines.map((l) => (
          <span>{l}</span>
        ))}
      </div>
    </div>
  );
}

export function TodayCard({ s }: { s: GameState }) {
  return <Today s={s} place="home" />;
}

export function Spells({ s, act }: { s: GameState; act: Act }) {
  const harder = V.difficultyText(s);
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Zaklęcia</h2>
        <p class="muted">
          Wybierz zaklęcie, a rzucaj przyciskiem na dole. Dają dukaty i trochę nauki, wpadka kończy się szlabanem. Szczyt
          drabinki jest na kolejne semestry. {harder}
        </p>
      </div>
      <Today s={s} place="spells" />
      <div class="grid">
        {V.spellRows(s).map((row) => (
          <PickCard row={row} onPick={() => act((x) => G.selectSpell(x, row.id))} />
        ))}
      </div>
    </section>
  );
}

export function Duels({ s, act }: { s: GameState; act: Act }) {
  const grudge = V.grudgeRow(s);
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Pojedynki</h2>
        <p class="muted">
          Pojedynek kosztuje {G.duelCost(s)} many i nie daje dukatów, ale wygrana podnosi naraz Wiedzę, Wolę i Hart. Twoja moc jest
          mnożona przez los od 0,75 do 1,25, więc faworyt też czasem przegrywa. Porażka kosztuje 1 iskrę, dlatego bez
          iskry w zapasie nie staniesz do walki.
        </p>
      </div>
      <Today s={s} place="duels" />
      <div class="grid">
        {grudge && <PickCard row={grudge} onPick={() => act((x) => G.selectDuel(x, -1))} />}
        {V.duelRows(s).map((row) => (
          <PickCard row={row} onPick={() => act((x) => G.selectDuel(x, row.id))} />
        ))}
      </div>
    </section>
  );
}

export function Tavern({ s, act }: { s: GameState; act: Act }) {
  const cure = V.cureRow(s);
  const vault = V.vault(s);
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Karczma Pod Kociołkiem</h2>
        <p class="muted">
          Eliksir przywraca całą manę od ręki. Kosztuje 1 iskrę i podnosi przesycenie, a przesycony mag płaci więcej za
          słabszy efekt.
        </p>
      </div>
      <div class="grid">
        {V.elixirRows(s).map((e, i) => (
          <div class="card row">
            <div class="row-text">
              <span class="card-name">{e.name}</span>
              <span class="muted small">{e.effect}</span>
            </div>
            <button class="btn-gold btn-price" disabled={e.disabled} onClick={() => act((x) => G.drink(x, i, rng))}>
              {e.price}
            </button>
          </div>
        ))}
      </div>
      <p class="card">{V.riskText(s)}</p>
      <div class="card stack">
        <div class="meter">
          <div class="meter-row">
            <span>Przesycenie, samo spada o {G.perks(s).satDecay} dziennie</span>
            <span class="rose strong">{s.sat}%</span>
          </div>
          <div class="bar bar-thin">
            <div class="bar-fill bar-rose" style={{ width: `${s.sat}%` }} />
          </div>
        </div>
        <button class="btn-gold" disabled={cure.disabled} onClick={() => act(G.cleanse)}>
          {cure.text}
        </button>
        <span class="muted small">Ziółka siostry Melisy zbijają przesycenie do zera bez zużywania iskry.</span>
      </div>
      <div class="card stack">
        <div class="name-row">
          <div class="row-text">
            <span class="overline">Skrytka</span>
            <span class="card-name gold">{vault.amountText}</span>
            <span class="muted small">{vault.growthText}</span>
          </div>
          <button class="btn-ghost btn-price" disabled={vault.withdrawDisabled} onClick={() => act(G.withdraw)}>
            {vault.withdrawText}
          </button>
        </div>
        <span class="muted small">
          Dukaty w skrytce są bezpieczne przed zaczepką i liczą się do renomy, ale nic za nie nie kupisz, dopóki ich
          nie wypłacisz. Wpłata kosztuje 5% prowizji, wypłata jest darmowa. {vault.feeText}
        </span>
        <div class="btn-pair is-even">
          <button class="btn-ghost" disabled={vault.halfDisabled} onClick={() => act((x) => G.deposit(x, vault.half))}>
            {vault.halfText}
          </button>
          <button class="btn-gold" disabled={vault.allDisabled} onClick={() => act((x) => G.deposit(x, vault.all))}>
            {vault.allText}
          </button>
        </div>
      </div>
    </section>
  );
}

export function Workshop({ s, act }: { s: GameState; act: Act }) {
  const hv = V.harvest(s);
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Pracownia</h2>
        <p class="muted">
          Sprzęt daje moc od razu, a najlepsze sztuki pojawiają się w sklepie dopiero w kolejnych semestrach.
        </p>
      </div>
      {hv.show && (
        <div class="card row harvest">
          <div class="row-text">
            <span class="overline">Zbiory z chowańców</span>
            <span class="card-name gold">{hv.amountText}</span>
            <span class={`small ${hv.last ? 'rose' : 'muted'}`}>{hv.info}</span>
          </div>
          <button class="btn-gold btn-price" disabled={hv.disabled} onClick={() => act(G.collect)}>
            Odbierz
          </button>
        </div>
      )}
      <div class="grid">
        {V.gearRows(s).map((g, gi) => (
          <div class="card row">
            <div class="row-text">
              <span class="overline">{g.slot}</span>
              <span class="card-name">{g.name}</span>
              <span class="muted small">{g.next}</span>
            </div>
            {g.hasNext && (
              <button class="btn-gold btn-price" disabled={g.disabled} onClick={() => act((x) => G.buyGear(x, gi))}>
                {g.price}
              </button>
            )}
          </div>
        ))}
      </div>
      <h3 class="h3">Korepetycje</h3>
      <p class="muted small">Lekcja za dukaty podnosi statystykę o 5%. Każda kolejna w semestrze jest droższa o 8%.</p>
      <Today s={s} place="workshop" />
      <div class="grid">
        {V.lessonRows(s).map((l) => (
          <div class="card row">
            <div class="row-text">
              <span class="card-name">{l.name}</span>
              <span class="muted small">{l.info}</span>
            </div>
            <button class="btn-gold btn-price" disabled={l.disabled} onClick={() => act((x) => G.train(x, l.key))}>
              {l.price}
            </button>
          </div>
        ))}
      </div>
      <h3 class="h3">Chowańce i uprawy</h3>
      <p class="muted small">
        Zarabiają co dzień. Każda kolejna sztuka drożeje, a sprzedaż zwraca połowę ceny. Ta połowa liczy się do renomy
        jako majątek także bez sprzedawania.
      </p>
      <SlotsCard s={s} />
      <div class="grid">
        {V.assetRows(s).map((a, i) => (
          <div class="card stack">
            <div class="row-text">
              <span class="name-row">
                <span class="card-name">{a.name}</span>
                {a.best && <span class="pill">najlepszy zwrot</span>}
              </span>
              <span class="muted small">{a.info}</span>
              <span class={`small ${a.late ? 'rose' : 'mint'}`}>{a.paybackText}</span>
            </div>
            <div class="btn-pair is-even">
              <button class="btn-ghost" disabled={a.sellDisabled} onClick={() => act((x) => G.sellAsset(x, i))}>
                {a.sellText}
              </button>
              <button class="btn-gold" disabled={a.buyDisabled} onClick={() => act((x) => G.buyAsset(x, i))}>
                {a.buyText}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SlotsCard({ s }: { s: GameState }) {
  const sl = V.slots(s);
  return (
    <div class="card stack slots">
      <div class="meter">
        <div class="meter-row">
          <span class="strong">Miejsca: {sl.usedText}</span>
          <span class={`pill ${sl.free ? '' : 'is-full'}`}>{sl.freeText}</span>
        </div>
        <div class="bar" role="progressbar" aria-label="Zajęte miejsca" aria-valuemin={0} aria-valuemax={sl.limit} aria-valuenow={sl.used}>
          <div class={`bar-fill ${sl.free ? 'bar-gold' : 'bar-rose'}`} style={{ width: `${sl.pct}%` }} />
        </div>
      </div>
      <div class="meter">
        <span class="muted small">{sl.nextText}</span>
        <div class="bar bar-thin">
          <div class="bar-fill bar-mana" style={{ width: `${sl.nextPct}%` }} />
        </div>
      </div>
    </div>
  );
}

export function Chronicle(p: { s: GameState; replace: (s: GameState) => void; reset: () => void; saved: boolean }) {
  const { s } = p;
  const pct = Math.round((G.mult(s) - 1) * 100);
  const house = G.houseOf(s);
  const cmp = V.comparison(s);
  const harder = V.difficultyText(s);
  const rb = V.renomaBreakdown(s);
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="h2">Kronika</h2>
        <p class="muted">
          Semestr {s.sem} · {G.place(s)}. miejsce w roczniku · rekord: {s.best} renomy
        </p>
      </div>
      {house && (
        <div class="card stack">
          <div class="row-text">
            <span class="card-name">{house.name}</span>
            <span class="muted small">
              {house.statsText}. {house.perkText}.
            </span>
          </div>
        </div>
      )}
      <p class="card is-gold">
        Pieczęcie dziekana: {s.seals} (+{pct}% dukatów i nauki)
      </p>
      <div class="card stack">
        <div class="name-row">
          <span class="strong">Renoma: {rb.total}</span>
          <span class="pill">majątek +{rb.fromWealth}</span>
        </div>
        <span class="muted small">{rb.text}</span>
      </div>
      {harder && <p class="card">{harder}</p>}
      {cmp && (
        <div class="card stack">
          <div class="name-row">
            <span class="strong">Porównanie z poprzednim semestrem</span>
            <span class={`pill ${cmp.ahead ? '' : 'is-full'}`}>{cmp.ahead ? 'do przodu' : 'w tyle'}</span>
          </div>
          <span class="muted small">{cmp.text}</span>
        </div>
      )}
      <div class="card list">
        {G.ranking(s).map((r, i) => (
          <div class={`rank ${r.me ? 'is-me' : ''}`}>
            <span class="rank-pos">{i + 1}.</span>
            <span class="rank-name">{r.name}</span>
            <span>{r.renoma}</span>
          </div>
        ))}
      </div>
      <div class="log">
        {s.log.map((l) => (
          <div class="log-item">
            <span class="muted xsmall">Dzień {l.d}</span>
            <span>{l.t}</span>
          </div>
        ))}
      </div>
      <SavePanel {...p} />
    </section>
  );
}

function SavePanel(p: { s: GameState; replace: (s: GameState) => void; reset: () => void; saved: boolean }) {
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [armReset, setArmReset] = useState(false);
  const [armLoad, setArmLoad] = useState(false);
  const [backup, setBackup] = useState(() => readBackup());
  const [armBackup, setArmBackup] = useState(false);

  const doExport = async () => {
    const c = exportCode(p.s);
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setMsg({ ok: true, text: 'Kod zapisu skopiowany do schowka.' });
    } catch {
      setMsg({ ok: true, text: 'Zaznacz kod poniżej i skopiuj go ręcznie.' });
    }
  };

  const doImport = () => {
    const next = importCode(input);
    if (!next) {
      setArmLoad(false);
      setMsg({ ok: false, text: 'To nie jest poprawny kod zapisu. Obecna gra została bez zmian.' });
      return;
    }
    if (!armLoad) {
      setArmLoad(true);
      setMsg({ ok: true, text: `Kod jest poprawny: semestr ${next.sem}, dzień ${next.day}. Wczytanie zastąpi obecną grę.` });
      return;
    }
    p.replace(next);
    setArmLoad(false);
    setInput('');
    setMsg({ ok: true, text: 'Gra wczytana z kodu.' });
  };

  return (
    <div class="card stack save">
      <h3 class="h3">Zapis gry</h3>
      <p class="muted small">
        {p.saved
          ? 'Gra zapisuje się sama w tej przeglądarce po każdej akcji. Kod zapisu służy jako kopia i do przeniesienia gry na inne urządzenie.'
          : 'Ta przeglądarka nie pozwala zapisać gry. Jedyną kopią jest kod zapisu.'}
      </p>
      <button class="btn-gold" onClick={doExport}>
        Skopiuj kod zapisu
      </button>
      {code && <textarea class="code" readOnly rows={3} value={code} aria-label="Kod zapisu" onFocus={(e) => e.currentTarget.select()} />}
      <label class="field">
        <span class="small">Wklej kod zapisu z innego urządzenia</span>
        <textarea
          class="code"
          rows={3}
          value={input}
          onInput={(e) => {
            setInput(e.currentTarget.value);
            setArmLoad(false);
          }}
        />
      </label>
      <button class="btn-ghost" disabled={!input.trim()} onClick={doImport}>
        {armLoad ? 'Wczytaj i zastąp obecną grę' : 'Sprawdź kod'}
      </button>
      {msg && (
        <p class={`small ${msg.ok ? 'mint' : 'rose'}`} role="status">
          {msg.text}
        </p>
      )}
      {backup && (
        <div class="stack">
          <p class="small">
            Jest odłożona kopia zapisu, którego wcześniej nie dało się odczytać: semestr {backup.sem}, dzień {backup.day},
            pieczęcie {backup.seals}.
          </p>
          <button
            class="btn-ghost"
            onClick={() => {
              if (!armBackup) return setArmBackup(true);
              p.replace(backup);
              clearBackup();
              setBackup(null);
              setArmBackup(false);
              setMsg({ ok: true, text: 'Przywrócono grę z odłożonej kopii.' });
            }}
          >
            {armBackup ? 'Przywróć i zastąp obecną grę' : 'Przywróć odłożony zapis'}
          </button>
        </div>
      )}
      <button
        class={armReset ? 'btn-danger' : 'btn-ghost'}
        onClick={() => {
          if (!armReset) return setArmReset(true);
          p.reset();
          setArmReset(false);
          setCode('');
          setMsg({ ok: true, text: 'Zaczęto nową grę od pierwszego semestru.' });
        }}
        onBlur={() => setArmReset(false)}
      >
        {armReset ? 'Na pewno? Kasuje pieczęcie i rekord' : 'Zacznij grę od nowa'}
      </button>
    </div>
  );
}

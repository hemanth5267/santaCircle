import { Suspense, lazy, useState, type FormEvent } from 'react';
import { AlertIcon, GiftIcon, SparkleIcon, UsersIcon } from './Icons';
import { OrnamentDivider } from './OrnamentDivider';

const SantaFlyover = lazy(() => import('./santa/SantaFlyover'));

type HomeViewProps = {
  currencies: string[];
  busy: boolean;
  hostName: string;
  setHostName: (value: string) => void;
  hostBudget: string;
  setHostBudget: (value: string) => void;
  hostCurrency: string;
  setHostCurrency: (value: string) => void;
  hostDate: string;
  setHostDate: (value: string) => void;
  joinCode: string;
  setJoinCode: (value: string) => void;
  joinName: string;
  setJoinName: (value: string) => void;
  joinCity: string;
  setJoinCity: (value: string) => void;
  onStartGame: () => void;
  onJoinGame: () => void;
};

const HOW_IT_WORKS_STEPS = [
  { num: '1', title: 'Join', desc: 'Start a game or enter the six-character invite code.' },
  { num: '2', title: 'Wish', desc: 'Add gift ideas and mark anyone you must not draw.' },
  { num: '3', title: 'Draw', desc: 'The host runs one fair, secret draw on the server.' },
  { num: '4', title: 'Gift', desc: 'Unwrap your match and keep the surprise until gift day.' },
];

export function HomeView({
  currencies,
  busy,
  hostName,
  setHostName,
  hostBudget,
  setHostBudget,
  hostCurrency,
  setHostCurrency,
  hostDate,
  setHostDate,
  joinCode,
  setJoinCode,
  joinName,
  setJoinName,
  joinCity,
  setJoinCity,
  onStartGame,
  onJoinGame,
}: HomeViewProps) {
  const [startSubmitted, setStartSubmitted] = useState(false);
  const [startTouched, setStartTouched] = useState<Record<string, boolean>>({});
  const [joinSubmitted, setJoinSubmitted] = useState(false);
  const [joinTouched, setJoinTouched] = useState<Record<string, boolean>>({});

  const budgetNumber = Number(hostBudget);
  const hostNameError =
    (startSubmitted || startTouched.name) && !hostName.trim() ? 'Give your exchange a name.' : '';
  const hostBudgetError =
    (startSubmitted || startTouched.budget) && (!Number.isFinite(budgetNumber) || budgetNumber <= 0)
      ? 'Enter a gift budget above zero.'
      : '';

  const normalizedCode = joinCode.trim().toUpperCase();
  const joinCodeError =
    (joinSubmitted || joinTouched.code) && normalizedCode.length !== 6
      ? 'Enter the 6-character code from your host.'
      : '';
  const joinNameError =
    (joinSubmitted || joinTouched.name) && !joinName.trim() ? 'Enter your name so friends recognize you.' : '';

  function handleStartSubmit(e: FormEvent) {
    e.preventDefault();
    setStartSubmitted(true);
    if (!hostName.trim() || !Number.isFinite(budgetNumber) || budgetNumber <= 0) {
      return;
    }
    onStartGame();
  }

  function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    setJoinSubmitted(true);
    if (normalizedCode.length !== 6 || !joinName.trim()) {
      return;
    }
    onJoinGame();
  }

  return (
    <section className="page-section page-section--home" aria-labelledby="home-title">
      <Suspense fallback={null}>
        <SantaFlyover />
      </Suspense>

      <div className="page-heading-block">
        <span className="page-eyebrow">One Christmas Exchange</span>
        <h1 id="home-title" className="page-title">
          Gather your circle, zero spoilers
        </h1>
        <OrnamentDivider />
        <p className="page-subtitle">
          Host a fresh exchange with a shareable ticket code, or step right into a friend&apos;s game.
        </p>
      </div>

      <div className="card-grid card-grid--two stagger-grid">
        {/* Start a Game Card */}
        <article className="card card--gold-accent" aria-labelledby="start-card-title">
          <div className="card-header-with-icon">
            <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
              <SparkleIcon size={20} />
            </span>
            <div>
              <h2 id="start-card-title" className="card-title">
                Start a new game
              </h2>
              <p className="card-description">
                Become the host and get a six-character invite code to share.
              </p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleStartSubmit} noValidate>
            <div className="field">
              <label htmlFor="host-game-name" className="field-label">
                Game name
              </label>
              <input
                id="host-game-name"
                name="hostName"
                className="field-input"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                onBlur={() => setStartTouched((t) => ({ ...t, name: true }))}
                placeholder="Melbourne & London Crew"
                required
                aria-invalid={hostNameError ? 'true' : 'false'}
                aria-describedby={hostNameError ? 'host-name-error' : undefined}
              />
              {hostNameError && (
                <span id="host-name-error" className="field-error">
                  <AlertIcon size={15} />
                  <span>{hostNameError}</span>
                </span>
              )}
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="host-budget" className="field-label">
                  Gift budget
                </label>
                <input
                  id="host-budget"
                  name="hostBudget"
                  className="field-input"
                  value={hostBudget}
                  onChange={(e) => setHostBudget(e.target.value)}
                  onBlur={() => setStartTouched((t) => ({ ...t, budget: true }))}
                  inputMode="numeric"
                  placeholder="50"
                  required
                  aria-invalid={hostBudgetError ? 'true' : 'false'}
                  aria-describedby={hostBudgetError ? 'host-budget-error' : undefined}
                />
                {hostBudgetError && (
                  <span id="host-budget-error" className="field-error">
                    <AlertIcon size={15} />
                    <span>{hostBudgetError}</span>
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="host-currency" className="field-label">
                  Currency
                </label>
                <select
                  id="host-currency"
                  name="hostCurrency"
                  className="field-select"
                  value={hostCurrency}
                  onChange={(e) => setHostCurrency(e.target.value)}
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="host-date" className="field-label">
                <span>Gift day</span>
                <span className="field-optional">Optional</span>
              </label>
              <input
                id="host-date"
                name="hostDate"
                type="date"
                className="field-input"
                value={hostDate}
                onChange={(e) => setHostDate(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <GiftIcon size={18} />
              <span>{busy ? 'Creating…' : 'Create the game'}</span>
            </button>
          </form>
        </article>

        {/* Join a Game Card */}
        <article className="card" aria-labelledby="join-card-title">
          <div className="card-header-with-icon">
            <span className="card-icon-badge" aria-hidden="true">
              <UsersIcon size={20} />
            </span>
            <div>
              <h2 id="join-card-title" className="card-title">
                Join a game
              </h2>
              <p className="card-description">
                Have a six-character invite code from your host? Enter it below.
              </p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleJoinSubmit} noValidate>
            <div className="field">
              <label htmlFor="join-code" className="field-label">
                Invite code
              </label>
              <input
                id="join-code"
                name="joinCode"
                className="field-input field-input--code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().trim())}
                onBlur={() => setJoinTouched((t) => ({ ...t, code: true }))}
                placeholder="A1B2C3"
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                required
                aria-invalid={joinCodeError ? 'true' : 'false'}
                aria-describedby={joinCodeError ? 'join-code-error' : 'join-code-hint'}
              />
              {!joinCodeError && (
                <span id="join-code-hint" className="field-hint">
                  Six letters or numbers, automatically uppercased.
                </span>
              )}
              {joinCodeError && (
                <span id="join-code-error" className="field-error">
                  <AlertIcon size={15} />
                  <span>{joinCodeError}</span>
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="join-name" className="field-label">
                Your name
              </label>
              <input
                id="join-name"
                name="joinName"
                className="field-input"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                onBlur={() => setJoinTouched((t) => ({ ...t, name: true }))}
                placeholder="Alex"
                autoComplete="name"
                required
                aria-invalid={joinNameError ? 'true' : 'false'}
                aria-describedby={joinNameError ? 'join-name-error' : undefined}
              />
              {joinNameError && (
                <span id="join-name-error" className="field-error">
                  <AlertIcon size={15} />
                  <span>{joinNameError}</span>
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="join-city" className="field-label">
                <span>Your city</span>
                <span className="field-optional">Helpful for shipping</span>
              </label>
              <input
                id="join-city"
                name="joinCity"
                className="field-input"
                value={joinCity}
                onChange={(e) => setJoinCity(e.target.value)}
                placeholder="Sydney"
                autoComplete="address-level2"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <SparkleIcon size={18} />
              <span>{busy ? 'Joining…' : 'Join game'}</span>
            </button>
          </form>
        </article>
      </div>

      {/* How it works 4-step strip */}
      <section className="howto-strip" aria-labelledby="howto-title">
        <h2 id="howto-title" className="howto-heading">
          How it works
        </h2>
        <ol className="howto-steps">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <li key={step.num} className="howto-step">
              <span className="howto-step-num" aria-hidden="true">
                {step.num}
              </span>
              <div className="howto-step-body">
                <h3 className="howto-step-title">{step.title}</h3>
                <p className="howto-step-desc">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}

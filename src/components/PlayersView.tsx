import { PinIcon, ShieldCheckIcon, TrashIcon, UsersIcon } from './Icons';
import { OrnamentDivider } from './OrnamentDivider';

export type PlayerItem = {
  id: string;
  name: string;
  city?: string | null;
  email: string;
  owner: string;
};

type PlayersViewProps = {
  participants: PlayerItem[];
  hostOwner?: string | null;
  sub: string;
  meId?: string;
  isHost: boolean;
  drawn: boolean;
  ended?: boolean;
  dataDeleted?: boolean;
  excludedEmails: string[];
  busy: boolean;
  pendingEmails: string[];
  onToggleBan: (email: string) => void;
  onRequestRemove: (player: PlayerItem) => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PlayersView({
  participants,
  hostOwner,
  sub,
  meId,
  isHost,
  drawn,
  ended = false,
  dataDeleted = false,
  excludedEmails,
  busy,
  pendingEmails,
  onToggleBan,
  onRequestRemove,
}: PlayersViewProps) {
  const otherPlayers = participants.filter((p) => p.id !== meId);

  return (
    <section className="page-section" aria-labelledby="players-title">
      <div className="page-heading-block">
        <span className="page-eyebrow">Exchange Circle</span>
        <h1 id="players-title" className="page-title">
          Players
        </h1>
        <OrnamentDivider />
        <p className="page-subtitle">
          {participants.length === 0
            ? 'Share your invite code so friends can step into the circle.'
            : `${participants.length} ${participants.length === 1 ? 'person' : 'people'} in this exchange.`}
        </p>
      </div>

      {participants.length === 0 ? (
        <article className="card">
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">
              <UsersIcon size={22} />
            </span>
            <p className="empty-state-text">
              {ended && dataDeleted
                ? 'Player records have been removed with the ended game data.'
                : 'No players have joined yet. Share the six-character code from the Game tab.'}
            </p>
          </div>
        </article>
      ) : (
        <ul className="card-grid card-grid--players stagger-grid players-grid" role="list">
          {participants.map((p) => {
            const playerIsHost = Boolean(hostOwner && p.owner === hostOwner);
            const playerIsMe = p.owner === sub;
            const canRemove = isHost && !drawn && !ended && !playerIsMe;

            return (
              <li key={p.id} className="card player-card">
                <div className="player-card-top">
                  <div className="player-avatar" aria-hidden="true">
                    {getInitials(p.name)}
                  </div>
                  <div className="player-identity">
                    <h2 className="player-name">{p.name}</h2>
                    <div className="pill-row">
                      {playerIsHost && <span className="pill pill--gold">Host</span>}
                      {playerIsMe && <span className="pill pill--neutral">You</span>}
                      {p.city && (
                        <span className="pill pill--blush">
                          <PinIcon size={12} />
                          <span>{p.city}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {canRemove && (
                    <button
                      type="button"
                      className="btn-icon btn-icon--danger"
                      onClick={() => onRequestRemove(p)}
                      disabled={busy}
                      aria-label={`Remove ${p.name}`}
                      title={`Remove ${p.name}`}
                    >
                      <TrashIcon size={16} />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {ended && !dataDeleted && (
        <article className="card">
          <p className="helper-note">
            This game has ended — players and exclusions are locked.
          </p>
        </article>
      )}

      {meId && !drawn && !ended && (
        <article className="card" aria-labelledby="exclusions-title">
          <div className="card-header-with-icon">
            <span className="card-icon-badge" aria-hidden="true">
              <ShieldCheckIcon size={20} />
            </span>
            <div>
              <h2 id="exclusions-title" className="card-title">
                Do not pick me for
              </h2>
              <p className="card-description">
                Tick anyone you must not give a gift to (such as a partner or someone you gifted last year).
              </p>
            </div>
          </div>

          {otherPlayers.length === 0 ? (
            <p className="helper-note">
              Exclusions appear here once more friends join the game.
            </p>
          ) : (
            <div className="exclusion-grid" role="group" aria-labelledby="exclusions-title">
              {otherPlayers.map((p) => {
                const checked = excludedEmails.includes(p.email);
                const pending = pendingEmails.includes(p.email);
                const checkboxId = `ban-${p.id}`;
                return (
                  <label
                    key={p.id}
                    htmlFor={checkboxId}
                    className={`exclusion-tile ${checked ? 'is-checked' : ''} ${pending ? 'is-pending' : ''}`}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      className="exclusion-checkbox"
                      checked={checked}
                      disabled={pending}
                      aria-busy={pending}
                      onChange={() => onToggleBan(p.email)}
                    />
                    <span className="exclusion-name">{p.name}</span>
                    {p.city && <span className="exclusion-city">{p.city}</span>}
                    {pending && <span className="exclusion-pending" aria-hidden="true" />}
                  </label>
                );
              })}
            </div>
          )}
        </article>
      )}
    </section>
  );
}

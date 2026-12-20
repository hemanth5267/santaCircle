import { CheckIcon, SparkleIcon } from './Icons';

type ChecklistCardProps = {
  hasWishes: boolean;
  hasSavedBan: boolean;
  bansSkipped: boolean;
  drawn: boolean;
  viewedPerson: boolean;
  isParticipant: boolean;
  busy: boolean;
  fullSpan?: boolean;
  onOpenWishesTab: () => void;
  onOpenPlayersTab: () => void;
  onSkipBans: () => void;
  onOpenPersonTab: () => void;
};

/**
 * Compact Game-tab onboarding checklist derived solely from the signed-in
 * player's existing state (own wishes, own exclusions, draw flag, session skip).
 */
export function ChecklistCard({
  hasWishes,
  hasSavedBan,
  bansSkipped,
  drawn,
  viewedPerson,
  isParticipant,
  busy,
  fullSpan = false,
  onOpenWishesTab,
  onOpenPlayersTab,
  onSkipBans,
  onOpenPersonTab,
}: ChecklistCardProps) {
  const step1Done = hasWishes;
  const step2Done = hasSavedBan || bansSkipped;
  const step3Done = drawn;
  const step4Done = drawn && viewedPerson;

  const doneCount = [step1Done, step2Done, step3Done, step4Done].filter(Boolean).length;
  const allDone = doneCount === 4;
  const progressPct = Math.round((doneCount / 4) * 100);

  return (
    <article
      className={`card card--gold-accent checklist-card ${fullSpan ? 'checklist-card--full' : ''} ${allDone ? 'checklist-card--complete' : ''}`.trim()}
      aria-labelledby="checklist-heading"
    >
      <div className="checklist-header">
        <div className="checklist-title-group">
          <h2 id="checklist-heading" className="card-title checklist-title">
            Your Secret Santa checklist
          </h2>
          {allDone && (
            <span className="pill pill--gold checklist-complete-pill">
              <SparkleIcon size={13} />
              <span>All set!</span>
            </span>
          )}
        </div>
        <span className="checklist-progress-count">{doneCount} of 4 done</span>
      </div>

      <div
        className="checklist-progress-track"
        role="progressbar"
        aria-label="Checklist steps completed"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={doneCount}
      >
        <div className="checklist-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <ol className="checklist-list">
        {/* Step 1: Wishes */}
        <li className={`checklist-step ${step1Done ? 'is-done' : ''}`}>
          <span
            className={`checklist-checkbox ${step1Done ? 'is-checked' : ''}`}
            aria-hidden="true"
          >
            {step1Done && <CheckIcon size={12} />}
          </span>
          <div className="checklist-step-body">
            <span className="checklist-step-label">Add your wishes</span>
          </div>
          <button
            type="button"
            className="checklist-step-btn"
            onClick={onOpenWishesTab}
            disabled={busy}
          >
            Go to My wishes
          </button>
        </li>

        {/* Step 2: Optional exclusions */}
        <li className={`checklist-step ${step2Done ? 'is-done' : ''}`}>
          <span
            className={`checklist-checkbox ${step2Done ? 'is-checked' : ''}`}
            aria-hidden="true"
          >
            {step2Done && <CheckIcon size={12} />}
          </span>
          <div className="checklist-step-body">
            <span className="checklist-step-label">
              Choose who you must NOT draw (optional)
            </span>
            {!hasSavedBan && !bansSkipped && (
              <button
                type="button"
                className="checklist-skip-btn"
                onClick={onSkipBans}
                disabled={busy}
              >
                Skip, nobody to avoid
              </button>
            )}
            {!hasSavedBan && bansSkipped && (
              <span className="checklist-step-sub">Skipped — nobody to avoid</span>
            )}
          </div>
          <button
            type="button"
            className="checklist-step-btn"
            onClick={onOpenPlayersTab}
            disabled={busy}
          >
            Go to Players
          </button>
        </li>

        {/* Step 3: Wait for draw */}
        <li className={`checklist-step ${step3Done ? 'is-done' : ''}`}>
          <span
            className={`checklist-checkbox ${step3Done ? 'is-checked' : ''}`}
            aria-hidden="true"
          >
            {step3Done && <CheckIcon size={12} />}
          </span>
          <div className="checklist-step-body">
            <span className="checklist-step-label">Wait for the host to pick names</span>
            {!drawn && (
              <span className="checklist-step-sub">
                Hang tight, the host picks names when everyone is ready.
              </span>
            )}
          </div>
        </li>

        {/* Step 4: View match */}
        <li className={`checklist-step ${step4Done ? 'is-done' : ''}`}>
          <span
            className={`checklist-checkbox ${step4Done ? 'is-checked' : ''}`}
            aria-hidden="true"
          >
            {step4Done && <CheckIcon size={12} />}
          </span>
          <div className="checklist-step-body">
            <span className="checklist-step-label">See who you&apos;re buying for</span>
          </div>
          <button
            type="button"
            className={`checklist-step-btn ${drawn && isParticipant ? 'checklist-step-btn--highlight' : ''}`.trim()}
            onClick={onOpenPersonTab}
            disabled={!drawn || !isParticipant || busy}
          >
            Go to My person
          </button>
        </li>
      </ol>
    </article>
  );
}

import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  HeartWishIcon,
  PlusIcon,
  SparkleIcon,
  TrashIcon,
} from './Icons';
import { OrnamentDivider } from './OrnamentDivider';
import { useSantaPeek } from './santa/useSantaPeek';
import { safeExternalUrl } from '../utils/url';

const SantaPeek = lazy(() => import('./santa/SantaPeek'));

function countWords(value: string): number {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export type WishItem = {
  id: string;
  title: string;
  link?: string | null;
  note?: string | null;
  price?: number | null;
};

type WishUpdatePayload = {
  title: string;
  link?: string;
  note?: string;
  price?: number;
};

type WishesViewProps = {
  currency: string;
  wishes: WishItem[];
  busy: boolean;
  ended?: boolean;
  dataDeleted?: boolean;
  showJoinWelcome?: boolean;
  focusInputOnArrive?: boolean;
  onDismissJoinWelcome?: () => void;
  onConsumedArriveFocus?: () => void;
  wishTitle: string;
  setWishTitle: (value: string) => void;
  wishLink: string;
  setWishLink: (value: string) => void;
  wishNote: string;
  setWishNote: (value: string) => void;
  wishPrice: string;
  setWishPrice: (value: string) => void;
  onAddWish: () => void;
  onUpdateWish: (id: string, payload: WishUpdatePayload) => Promise<boolean>;
  onRemoveWish: (id: string) => void;
};

export function WishesView({
  currency,
  wishes,
  busy,
  ended = false,
  dataDeleted = false,
  showJoinWelcome = false,
  focusInputOnArrive = false,
  onDismissJoinWelcome,
  onConsumedArriveFocus,
  wishTitle,
  setWishTitle,
  wishLink,
  setWishLink,
  wishNote,
  setWishNote,
  wishPrice,
  setWishPrice,
  onAddWish,
  onUpdateWish,
  onRemoveWish,
}: WishesViewProps) {
  const [addSubmitted, setAddSubmitted] = useState(false);
  const [addTouched, setAddTouched] = useState<Record<string, boolean>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editError, setEditError] = useState('');

  const santaRigRef = useRef<HTMLDivElement | null>(null);
  const santaPeek = useSantaPeek(santaRigRef);
  const wishTitleInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAddSaveRef = useRef(false);
  const prevBusyRef = useRef(busy);

  useEffect(() => {
    if (!focusInputOnArrive || ended) return;
    const rafId = window.requestAnimationFrame(() => {
      const el = wishTitleInputRef.current;
      if (!el) return;
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
      onConsumedArriveFocus?.();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusInputOnArrive, ended, onConsumedArriveFocus]);

  useEffect(() => {
    const wasBusy = prevBusyRef.current;
    prevBusyRef.current = busy;

    if (wasBusy && !busy && pendingAddSaveRef.current) {
      pendingAddSaveRef.current = false;
      santaPeek.setSaving(false);
      if (!wishTitle.trim()) {
        santaPeek.notifyCelebrate();
      }
    }
  }, [busy, wishTitle, santaPeek]);

  const parsedAddPrice = wishPrice.trim() === '' ? undefined : Number(wishPrice);
  const addTitleError =
    (addSubmitted || addTouched.title) && !wishTitle.trim() ? 'Tell your Santa what you are wishing for.' : '';
  const addPriceError =
    (addSubmitted || addTouched.price) &&
    parsedAddPrice !== undefined &&
    (!Number.isFinite(parsedAddPrice) || parsedAddPrice < 0)
      ? 'Enter a valid price or leave it blank.'
      : '';

  function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    setAddSubmitted(true);
    if (!wishTitle.trim()) return;
    if (parsedAddPrice !== undefined && (!Number.isFinite(parsedAddPrice) || parsedAddPrice < 0)) return;
    setAddSubmitted(false);
    setAddTouched({});
    pendingAddSaveRef.current = true;
    santaPeek.setSaving(true);
    onAddWish();
  }

  function startEdit(wish: WishItem) {
    setEditingId(wish.id);
    setEditTitle(wish.title);
    setEditLink(wish.link ?? '');
    setEditNote(wish.note ?? '');
    setEditPrice(wish.price != null ? String(wish.price) : '');
    setEditError('');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError('');
  }

  async function saveEdit(e: FormEvent, id: string) {
    e.preventDefault();
    if (!editTitle.trim()) {
      setEditError('Wish title cannot be empty.');
      return;
    }
    const price = editPrice.trim() === '' ? undefined : Number(editPrice);
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
      setEditError('Price must be a positive number, or left empty.');
      return;
    }
    santaPeek.setSaving(true);
    const ok = await onUpdateWish(id, {
      title: editTitle.trim(),
      link: editLink.trim() || undefined,
      note: editNote.trim() || undefined,
      price,
    });
    santaPeek.setSaving(false);
    if (ok) {
      setEditingId(null);
      setEditError('');
      santaPeek.notifyCelebrate();
    }
  }

  return (
    <section className="page-section" aria-labelledby="wishes-title">
      <div className="page-heading-block">
        <span className="page-eyebrow">Private Hints</span>
        <h1 id="wishes-title" className="page-title">
          My wishes
        </h1>
        <OrnamentDivider />
        <p className="page-subtitle">
          Only the person who draws your name will ever see this list.
        </p>
      </div>

      {!ended && showJoinWelcome && wishes.length === 0 && (
        <div className="join-welcome-banner" role="status">
          <div className="join-welcome-content">
            <span className="join-welcome-icon" aria-hidden="true">
              <SparkleIcon size={17} />
            </span>
            <p className="join-welcome-text">
              You&apos;re in! Add a few things you&apos;d love to get, so your Santa knows what to buy.
            </p>
          </div>
          {onDismissJoinWelcome && (
            <button
              type="button"
              className="join-welcome-close"
              onClick={onDismissJoinWelcome}
              aria-label="Dismiss welcome message"
              title="Dismiss"
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
      )}

      <div className="card-grid card-grid--wishes stagger-grid">
        {/* Saved Wishes Card */}
        <article className="card" aria-labelledby="saved-wishes-heading">
          <div className="card-header-with-icon">
            <span className="card-icon-badge card-icon-badge--gold" aria-hidden="true">
              <HeartWishIcon size={20} />
            </span>
            <div>
              <h2 id="saved-wishes-heading" className="card-title">
                Your wishlist
              </h2>
              <p className="card-description">
                {wishes.length === 0
                  ? 'No ideas added yet.'
                  : `${wishes.length} ${wishes.length === 1 ? 'idea' : 'ideas'} saved for your Santa.`}
              </p>
            </div>
          </div>

          {wishes.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon" aria-hidden="true">
                <SparkleIcon size={22} />
              </span>
              <p className="empty-state-text">
                {dataDeleted
                  ? 'Wishlist data has been deleted.'
                  : ended
                    ? 'No wishes were saved before this game ended.'
                    : 'Add a few ideas so your Santa gets it right'}
              </p>
            </div>
          ) : (
            <ul className="wish-list" role="list">
              {wishes.map((w) => {
                const isEditing = editingId === w.id;
                const href = safeExternalUrl(w.link);

                return (
                  <li key={w.id} className="wish-card">
                    {isEditing ? (
                      <form className="form-stack" onSubmit={(e) => void saveEdit(e, w.id)} noValidate>
                        <div className="field">
                          <label htmlFor={`edit-title-${w.id}`} className="field-label">
                            Wish title
                          </label>
                          <input
                            id={`edit-title-${w.id}`}
                            className="field-input"
                            value={editTitle}
                            onFocus={() => santaPeek.notifyFocus()}
                            onChange={(e) => {
                              const next = e.target.value;
                              setEditTitle(next);
                              santaPeek.notifyTyping(next.length, countWords(next));
                            }}
                            onBlur={() => santaPeek.notifyBlur()}
                            required
                          />
                        </div>
                        <div className="form-row">
                          <div className="field">
                            <label htmlFor={`edit-note-${w.id}`} className="field-label">
                              Note
                            </label>
                            <input
                              id={`edit-note-${w.id}`}
                              className="field-input"
                              value={editNote}
                              onFocus={() => santaPeek.notifyFocus()}
                              onChange={(e) => {
                                const next = e.target.value;
                                setEditNote(next);
                                santaPeek.notifyTyping(next.length, countWords(next));
                              }}
                              onBlur={() => santaPeek.notifyBlur()}
                              placeholder="Size, color, or preference"
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`edit-price-${w.id}`} className="field-label">
                              Rough price ({currency})
                            </label>
                            <input
                              id={`edit-price-${w.id}`}
                              className="field-input"
                              value={editPrice}
                              onFocus={() => santaPeek.notifyFocus()}
                              onChange={(e) => {
                                const next = e.target.value;
                                setEditPrice(next);
                                santaPeek.notifyTyping(next.length, countWords(next));
                              }}
                              onBlur={() => santaPeek.notifyBlur()}
                              inputMode="decimal"
                              placeholder="25"
                            />
                          </div>
                        </div>
                        <div className="field">
                          <label htmlFor={`edit-link-${w.id}`} className="field-label">
                            Link
                          </label>
                          <input
                            id={`edit-link-${w.id}`}
                            className="field-input"
                            value={editLink}
                            onFocus={() => santaPeek.notifyFocus()}
                            onChange={(e) => {
                              const next = e.target.value;
                              setEditLink(next);
                              santaPeek.notifyTyping(next.length, countWords(next));
                            }}
                            onBlur={() => santaPeek.notifyBlur()}
                            placeholder="https://…"
                          />
                        </div>
                        {editError && (
                          <span className="field-error">
                            <AlertIcon size={15} />
                            <span>{editError}</span>
                          </span>
                        )}
                        <div className="wish-edit-actions">
                          <button type="button" className="btn btn-secondary" onClick={cancelEdit} disabled={busy}>
                            Cancel
                          </button>
                          <button type="submit" className="btn btn-primary" disabled={busy}>
                            <CheckIcon size={17} />
                            <span>{busy ? 'Saving…' : 'Save changes'}</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="wish-card-row">
                        <div className="wish-card-content">
                          <div className="wish-title-line">
                            <h3 className="wish-title">{w.title}</h3>
                            {w.price != null && (
                              <span className="pill pill--gold">
                                ~ {currency} {w.price}
                              </span>
                            )}
                          </div>
                          {w.note && <p className="wish-note">{w.note}</p>}
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wish-link"
                            >
                              <span>View gift link</span>
                              <ExternalLinkIcon size={14} />
                            </a>
                          )}
                        </div>
                        {!ended && (
                          <div className="wish-actions">
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => startEdit(w)}
                              disabled={busy}
                              aria-label={`Edit ${w.title}`}
                              title="Edit wish"
                            >
                              <EditIcon size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon btn-icon--danger"
                              onClick={() => onRemoveWish(w.id)}
                              disabled={busy}
                              aria-label={`Delete ${w.title}`}
                              title="Delete wish"
                            >
                              <TrashIcon size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        {ended ? (
          <article className="card card--locked" aria-labelledby="locked-wishes-heading">
            <h2 id="locked-wishes-heading" className="card-title">
              Wishlists are locked
            </h2>
            <p className="card-description">
              {dataDeleted
                ? 'This game has ended and private wishlist data has been deleted.'
                : 'This game has ended — wishlists can no longer be edited.'}
            </p>
          </article>
        ) : (
        /* Inline Add Wish Form Card */
        <article className="card card--gold-accent" aria-labelledby="add-wish-heading">
          <div className="card-header-with-icon">
            <span className="card-icon-badge" aria-hidden="true">
              <PlusIcon size={20} />
            </span>
            <div>
              <h2 id="add-wish-heading" className="card-title">
                Add a wish
              </h2>
              <p className="card-description">
                Give your Secret Santa a few thoughtful clues.
              </p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleAddSubmit} noValidate>
            <div className="field">
              <label htmlFor="wish-title" className="field-label">
                What do you wish for?
              </label>
              <input
                ref={wishTitleInputRef}
                id="wish-title"
                name="wishTitle"
                className="field-input"
                value={wishTitle}
                onFocus={() => santaPeek.notifyFocus()}
                onChange={(e) => {
                  const next = e.target.value;
                  setWishTitle(next);
                  santaPeek.notifyTyping(next.length, countWords(next));
                }}
                onBlur={() => {
                  setAddTouched((t) => ({ ...t, title: true }));
                  santaPeek.notifyBlur();
                }}
                placeholder="Merino wool socks or pour-over kettle"
                required
                aria-invalid={addTitleError ? 'true' : 'false'}
                aria-describedby={addTitleError ? 'wish-title-error' : undefined}
              />
              {addTitleError && (
                <span id="wish-title-error" className="field-error">
                  <AlertIcon size={15} />
                  <span>{addTitleError}</span>
                </span>
              )}
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="wish-note" className="field-label">
                  <span>Note</span>
                  <span className="field-optional">Optional</span>
                </label>
                <input
                  id="wish-note"
                  name="wishNote"
                  className="field-input"
                  value={wishNote}
                  onFocus={() => santaPeek.notifyFocus()}
                  onChange={(e) => {
                    const next = e.target.value;
                    setWishNote(next);
                    santaPeek.notifyTyping(next.length, countWords(next));
                  }}
                  onBlur={() => santaPeek.notifyBlur()}
                  placeholder="Size M, warm olive"
                />
              </div>

              <div className="field">
                <label htmlFor="wish-price" className="field-label">
                  <span>Price ({currency})</span>
                  <span className="field-optional">Optional</span>
                </label>
                <input
                  id="wish-price"
                  name="wishPrice"
                  className="field-input"
                  value={wishPrice}
                  onFocus={() => santaPeek.notifyFocus()}
                  onChange={(e) => {
                    const next = e.target.value;
                    setWishPrice(next);
                    santaPeek.notifyTyping(next.length, countWords(next));
                  }}
                  onBlur={() => {
                    setAddTouched((t) => ({ ...t, price: true }));
                    santaPeek.notifyBlur();
                  }}
                  inputMode="decimal"
                  placeholder="25"
                  aria-invalid={addPriceError ? 'true' : 'false'}
                  aria-describedby={addPriceError ? 'wish-price-error' : undefined}
                />
                {addPriceError && (
                  <span id="wish-price-error" className="field-error">
                    <AlertIcon size={15} />
                    <span>{addPriceError}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="wish-link" className="field-label">
                <span>Product link</span>
                <span className="field-optional">Optional</span>
              </label>
              <input
                id="wish-link"
                name="wishLink"
                type="url"
                className="field-input"
                value={wishLink}
                onFocus={() => santaPeek.notifyFocus()}
                onChange={(e) => {
                  const next = e.target.value;
                  setWishLink(next);
                  santaPeek.notifyTyping(next.length, countWords(next));
                }}
                onBlur={() => santaPeek.notifyBlur()}
                placeholder="https://…"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <PlusIcon size={18} />
              <span>{busy ? 'Adding…' : 'Add wish'}</span>
            </button>
          </form>
        </article>
        )}
      </div>

      {!ended && (
        <Suspense fallback={null}>
          <SantaPeek peek={santaPeek} rigRef={santaRigRef} />
        </Suspense>
      )}
    </section>
  );
}

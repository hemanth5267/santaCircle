import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthenticator } from '@aws-amplify/ui-react';
import { fetchAuthSession, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';
import './App.css';
import { Atmosphere } from './components/Atmosphere';
import { ConfirmDialog, type ConfirmKind } from './components/ConfirmDialog';
import { Footer } from './components/Footer';
import { GameLobbyView } from './components/GameLobbyView';
import { Header, type GameTab } from './components/Header';
import { HomeView } from './components/HomeView';
import { PersonView } from './components/PersonView';
import { PlayersView } from './components/PlayersView';
import { LobbySkeleton } from './components/Skeleton';
import { Toast, type ToastMessage } from './components/Toast';
import { WishesView } from './components/WishesView';

const client = generateClient<Schema>();
const CURRENCIES = ['AUD', 'USD', 'INR', 'EUR', 'GBP'];
const EXCHANGE_KEY = 'santa.exchangeId';

type Json = Record<string, unknown>;

type ExchangeRow = {
  id: string;
  name: string;
  budgetAmount: number;
  currency: string;
  exchangeDate?: string | null;
  joinCode?: string | null;
  status?: string | null;
  hostOwner?: string | null;
};

type ParticipantRow = {
  id: string;
  name: string;
  city?: string | null;
  email: string;
  owner: string;
  excludedEmails?: string[] | null;
};

type WishRow = {
  id: string;
  title: string;
  link?: string | null;
  note?: string | null;
  price?: number | null;
};

type WishJson = {
  title?: string;
  link?: string;
  note?: string;
  price?: number;
};

type AssignmentPayload = {
  receiver?: { name?: string; city?: string; email?: string };
  wishlist?: WishJson[];
  revision?: number;
};

function parseJsonResult(data: unknown): Json | null {
  if (data == null) return null;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as Json;
    } catch {
      return null;
    }
  }
  return data as Json;
}

function revisionKey(exchangeId: string) {
  return `santa.rev.${exchangeId}`;
}

function userExchangeKey(userSub: string) {
  return `${EXCHANGE_KEY}.${userSub}`;
}

export default function App() {
  const { signOut, user } = useAuthenticator();
  const [sub, setSub] = useState('');
  const [email, setEmail] = useState('');
  const [exchangeId, setExchangeId] = useState(() => localStorage.getItem(EXCHANGE_KEY) ?? '');
  const [exchange, setExchange] = useState<ExchangeRow | null>(null);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [wishes, setWishes] = useState<WishRow[]>([]);
  const [excludedEmails, setExcludedEmails] = useState<string[]>([]);
  const [assignment, setAssignment] = useState<AssignmentPayload | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [hostFlag, setHostFlag] = useState(false);
  const [bannerCode, setBannerCode] = useState<string | null>(null);
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [changedNotice, setChangedNotice] = useState(false);
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ParticipantRow | null>(null);
  const [tab, setTab] = useState<GameTab>('game');

  const [hostName, setHostName] = useState('');
  const [hostBudget, setHostBudget] = useState('50');
  const [hostCurrency, setHostCurrency] = useState('AUD');
  const [hostDate, setHostDate] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinCity, setJoinCity] = useState('');
  const [wishTitle, setWishTitle] = useState('');
  const [wishLink, setWishLink] = useState('');
  const [wishNote, setWishNote] = useState('');
  const [wishPrice, setWishPrice] = useState('');

  const me = useMemo(() => participants.find((p) => p.owner === sub) ?? null, [participants, sub]);
  const isHost = hostFlag || Boolean(exchange?.hostOwner && exchange.hostOwner === sub);
  const shareCode = bannerCode ?? (isHost ? exchange?.joinCode ?? null : null);
  const inGame = Boolean(exchangeId && exchange);

  useEffect(() => {
    void (async () => {
      const session = await fetchAuthSession();
      const nextSub = session.userSub ?? session.tokens?.idToken?.payload.sub ?? '';
      setSub(nextSub);
      if (nextSub) {
        const savedForUser = localStorage.getItem(userExchangeKey(nextSub));
        if (savedForUser) {
          localStorage.setItem(EXCHANGE_KEY, savedForUser);
          setExchangeId(savedForUser);
        }
      }
      const attrs = await fetchUserAttributes();
      setEmail(attrs.email ?? user?.signInDetails?.loginId ?? '');
      setJoinName((n) => n || (attrs.name ?? ''));
    })();
  }, [user]);

  const refresh = useCallback(async (opts?: { preserveMessage?: boolean }) => {
    if (!sub || !exchangeId) return;
    setBusy(true);
    if (!opts?.preserveMessage) setMessage(null);
    try {
      const exchangeResult = await client.models.Exchange.get({ id: exchangeId });
      const ex = exchangeResult.data;
      if (!ex) {
        localStorage.removeItem(EXCHANGE_KEY);
        localStorage.removeItem(userExchangeKey(sub));
        setExchangeId('');
        setExchange(null);
        setParticipants([]);
        setWishes([]);
        setAssignment(null);
        setDrawn(false);
        setBannerCode(null);
        return;
      }
      setExchange({
        id: ex.id,
        name: ex.name ?? '',
        budgetAmount: ex.budgetAmount ?? 0,
        currency: ex.currency ?? 'AUD',
        exchangeDate: ex.exchangeDate,
        joinCode: ex.joinCode,
        status: ex.status,
        hostOwner: ex.hostOwner,
      });
      const isExchangeDrawn = ex.status === 'drawn';
      const isExchangeHost = Boolean(ex.hostOwner && ex.hostOwner === sub);
      setDrawn(isExchangeDrawn);
      if (isExchangeHost) setHostFlag(true);

      const peopleResult = await client.models.Participant.listParticipantsByExchange({ exchangeId });
      const people = (peopleResult.data ?? []).filter(Boolean) as ParticipantRow[];
      setParticipants(people);
      const mine = people.find((p) => p.owner === sub);
      if (mine) {
        setExcludedEmails(mine.excludedEmails ?? []);
        const wishResult = await client.models.WishlistItem.listByParticipant({ participantId: mine.id });
        setWishes((wishResult.data ?? []).filter(Boolean) as WishRow[]);
      } else {
        setWishes([]);
      }

      if (!mine && isExchangeHost && isExchangeDrawn) {
        setAssignment(null);
        return;
      }

      const mineResult = await client.queries.myAssignment({ exchangeId });
      if (mineResult.errors) {
        setMessage({ kind: 'error', text: mineResult.errors.map((e) => e.message).join('; ') });
        return;
      }
      const payload = parseJsonResult(mineResult.data);
      if (payload && payload.ok === true) {
        setDrawn(payload.drawn === true || isExchangeDrawn);
        if (typeof payload.isHost === 'boolean') setHostFlag(payload.isHost);
        setAssignment((payload as unknown as AssignmentPayload) ?? null);
        const revision = typeof payload.revision === 'number' ? payload.revision : 0;
        const seen = Number(localStorage.getItem(revisionKey(exchangeId)) ?? '0');
        if (revision > seen) {
          if (seen > 0) setChangedNotice(true);
          localStorage.setItem(revisionKey(exchangeId), String(revision));
        }
      } else if (payload && typeof payload.error === 'string') {
        setAssignment(null);
        if (!isExchangeDrawn) setDrawn(false);
        setMessage({ kind: 'error', text: payload.error });
      }
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load the game.' });
    } finally {
      setBusy(false);
    }
  }, [exchangeId, sub]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function startGame() {
    setMessage(null);
    const budget = Number(hostBudget);
    if (!hostName.trim()) return setMessage({ kind: 'error', text: 'Type a game name.' });
    if (!Number.isFinite(budget) || budget <= 0) {
      return setMessage({ kind: 'error', text: 'Type a money limit above zero.' });
    }
    setBusy(true);
    try {
      const result = await client.mutations.startExchange({
        name: hostName.trim(),
        budgetAmount: Math.round(budget),
        currency: hostCurrency,
        exchangeDate: hostDate || undefined,
      });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({ kind: 'error', text: typeof payload?.error === 'string' ? payload.error : 'Could not start the game.' });
        return;
      }
      const ex = payload.exchange as { id?: string; joinCode?: string } | undefined;
      if (ex?.id) {
        localStorage.setItem(EXCHANGE_KEY, ex.id);
        if (sub) localStorage.setItem(userExchangeKey(sub), ex.id);
        setHostFlag(true);
        if (ex.joinCode) setBannerCode(ex.joinCode);
        setExchangeId(ex.id);
        setTab('game');
        setMessage({ kind: 'success', text: 'Game created. Share the code below with your friends.' });
      }
    } finally {
      setBusy(false);
    }
  }

  async function joinGame() {
    setMessage(null);
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) return setMessage({ kind: 'error', text: 'The code has six letters or numbers.' });
    if (!joinName.trim()) return setMessage({ kind: 'error', text: 'Type your name.' });
    setBusy(true);
    try {
      const result = await client.mutations.joinExchange({
        joinCode: code,
        name: joinName.trim(),
        city: joinCity.trim(),
        email,
      });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({ kind: 'error', text: typeof payload?.error === 'string' ? payload.error : 'Could not join.' });
        return;
      }
      const id = typeof payload.exchangeId === 'string' ? payload.exchangeId : '';
      if (id) {
        localStorage.setItem(EXCHANGE_KEY, id);
        if (sub) localStorage.setItem(userExchangeKey(sub), id);
        setExchangeId(id);
      } else {
        await refresh();
      }
      setTab('game');
      setMessage({ kind: 'success', text: 'You joined the game.' });
    } finally {
      setBusy(false);
    }
  }

  async function saveBans(next: string[]) {
    const result = await client.mutations.setExclusions({ exchangeId, excludedEmails: next });
    const payload = parseJsonResult(result.data);
    if (!payload || payload.ok !== true) {
      setMessage({ kind: 'error', text: typeof payload?.error === 'string' ? payload.error : 'Could not save your ticked names.' });
      return;
    }
    setExcludedEmails(next);
  }

  function toggleBan(participantEmail: string) {
    const next = excludedEmails.includes(participantEmail)
      ? excludedEmails.filter((e) => e !== participantEmail)
      : [...excludedEmails, participantEmail];
    void saveBans(next);
  }

  async function drawNow() {
    setConfirmKind(null);
    setBusy(true);
    try {
      const result = await client.mutations.drawAssignments({ exchangeId });
      const payload = parseJsonResult(result.data);
      if (!payload || payload.ok !== true) {
        setMessage({ kind: 'error', text: typeof payload?.error === 'string' ? payload.error : 'Could not pick names.' });
        return;
      }
      await refresh({ preserveMessage: true });
      setMessage({
        kind: 'success',
        text: me
          ? 'Names are picked. Open the "My person" tab.'
          : 'Names are picked. Players can now unwrap their matches.',
      });
      if (me) setTab('person');
    } finally {
      setBusy(false);
    }
  }

  async function leaveNow() {
    setConfirmKind(null);
    setBusy(true);
    try {
      const result = await client.mutations.leaveExchange({ exchangeId });
      const payload = parseJsonResult(result.data);
      if (!payload || payload.ok !== true) {
        await refresh({ preserveMessage: true });
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not leave the game.',
        });
        return;
      }
      localStorage.removeItem(EXCHANGE_KEY);
      if (sub) localStorage.removeItem(userExchangeKey(sub));
      localStorage.removeItem(revisionKey(exchangeId));
      setExchangeId('');
      setExchange(null);
      setParticipants([]);
      setWishes([]);
      setAssignment(null);
      setDrawn(false);
      setHostFlag(false);
      setBannerCode(null);
      setChangedNotice(false);
      setTab('game');
      setMessage({ kind: 'success', text: 'You left the game.' });
    } finally {
      setBusy(false);
    }
  }

  async function removePlayerNow() {
    const target = removeTarget;
    setConfirmKind(null);
    setRemoveTarget(null);
    if (!target) return;
    setBusy(true);
    try {
      const result = await client.mutations.removePlayer({ exchangeId, participantId: target.id });
      const payload = parseJsonResult(result.data);
      if (!payload || payload.ok !== true) {
        setMessage({ kind: 'error', text: typeof payload?.error === 'string' ? payload.error : 'Could not remove that player.' });
        return;
      }
      setMessage({ kind: 'success', text: `${target.name} was removed.` });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function addWish() {
    setMessage(null);
    if (!wishTitle.trim()) return setMessage({ kind: 'error', text: 'Type what you wish for.' });
    if (!me) return;
    const price = wishPrice.trim() === '' ? undefined : Number(wishPrice);
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
      return setMessage({ kind: 'error', text: 'Price must be a number, or empty.' });
    }
    setBusy(true);
    try {
      const result = await client.models.WishlistItem.create({
        exchangeId,
        participantId: me.id,
        title: wishTitle.trim(),
        link: wishLink.trim() || undefined,
        note: wishNote.trim() || undefined,
        price,
        owner: sub,
      });
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      setWishTitle('');
      setWishLink('');
      setWishNote('');
      setWishPrice('');
      await refresh();
      setMessage({ kind: 'success', text: 'Wish added.' });
    } finally {
      setBusy(false);
    }
  }

  async function updateWish(
    id: string,
    payload: { title: string; link?: string; note?: string; price?: number },
  ): Promise<boolean> {
    setMessage(null);
    setBusy(true);
    try {
      const result = await client.models.WishlistItem.update({
        id,
        title: payload.title,
        link: payload.link ?? null,
        note: payload.note ?? null,
        price: payload.price ?? null,
      });
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return false;
      }
      await refresh();
      setMessage({ kind: 'success', text: 'Wish updated.' });
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function removeWish(id: string) {
    await client.models.WishlistItem.delete({ id });
    await refresh();
  }

  async function copyCode(code: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(code);
      setMessage({ kind: 'success', text: 'Code copied.' });
      return true;
    } catch {
      setMessage({ kind: 'error', text: 'Copy failed. Select the code by hand.' });
      return false;
    }
  }

  function exitToHome() {
    localStorage.removeItem(EXCHANGE_KEY);
    if (sub) localStorage.removeItem(userExchangeKey(sub));
    setExchangeId('');
    setExchange(null);
    setParticipants([]);
    setWishes([]);
    setAssignment(null);
    setDrawn(false);
    setHostFlag(false);
    setBannerCode(null);
    setChangedNotice(false);
    setTab('game');
  }

  function handleSignOut() {
    localStorage.removeItem(EXCHANGE_KEY);
    signOut();
  }

  function confirmAction() {
    if (confirmKind === 'draw') void drawNow();
    if (confirmKind === 'leave') void leaveNow();
    if (confirmKind === 'remove') void removePlayerNow();
  }

  const tooFewPlayers = participants.length < 3;

  return (
    <div className="site">
      <Atmosphere scene={inGame ? tab : 'home'} />

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        inGame={inGame}
        activeTab={tab}
        onSelectTab={setTab}
        onSignOut={handleSignOut}
      />

      <Toast message={message} onDismiss={() => setMessage(null)} />

      <main id="main-content" className="main-content" tabIndex={-1}>
        {exchangeId && !exchange ? (
          <LobbySkeleton />
        ) : !inGame ? (
          <HomeView
            currencies={CURRENCIES}
            busy={busy}
            hostName={hostName}
            setHostName={setHostName}
            hostBudget={hostBudget}
            setHostBudget={setHostBudget}
            hostCurrency={hostCurrency}
            setHostCurrency={setHostCurrency}
            hostDate={hostDate}
            setHostDate={setHostDate}
            joinCode={joinCode}
            setJoinCode={setJoinCode}
            joinName={joinName}
            setJoinName={setJoinName}
            joinCity={joinCity}
            setJoinCity={setJoinCity}
            onStartGame={() => void startGame()}
            onJoinGame={() => void joinGame()}
          />
        ) : (
          <>
            {tab === 'game' && exchange && (
              <GameLobbyView
                exchange={exchange}
                participantCount={participants.length}
                drawn={drawn}
                isHost={isHost}
                isParticipant={Boolean(me)}
                shareCode={shareCode}
                receiverName={assignment?.receiver?.name}
                busy={busy}
                tooFewPlayers={tooFewPlayers}
                onRefresh={() => void refresh()}
                onCopyCode={copyCode}
                onOpenDrawConfirm={() => setConfirmKind('draw')}
                onOpenLeaveConfirm={() => setConfirmKind('leave')}
                onOpenPersonTab={() => setTab('person')}
                onExitToHome={exitToHome}
              />
            )}

            {tab === 'players' && exchange && (
              <PlayersView
                participants={participants}
                hostOwner={exchange.hostOwner}
                sub={sub}
                meId={me?.id}
                isHost={isHost}
                drawn={drawn}
                excludedEmails={excludedEmails}
                busy={busy}
                onToggleBan={toggleBan}
                onRequestRemove={(player) => {
                  setRemoveTarget(player);
                  setConfirmKind('remove');
                }}
              />
            )}

            {tab === 'wishes' && exchange && (
              me ? (
                <WishesView
                  currency={exchange.currency}
                  wishes={wishes}
                  busy={busy}
                  wishTitle={wishTitle}
                  setWishTitle={setWishTitle}
                  wishLink={wishLink}
                  setWishLink={setWishLink}
                  wishNote={wishNote}
                  setWishNote={setWishNote}
                  wishPrice={wishPrice}
                  setWishPrice={setWishPrice}
                  onAddWish={() => void addWish()}
                  onUpdateWish={updateWish}
                  onRemoveWish={(id) => void removeWish(id)}
                />
              ) : (
                <section className="page-section" aria-labelledby="wishes-unjoined-title">
                  <div className="page-heading-block">
                    <h1 id="wishes-unjoined-title" className="page-title">
                      My wishes
                    </h1>
                  </div>
                  <article className="card card--locked">
                    <p className="empty-state-text">
                      Join this exchange with the host&apos;s invite code to create a wishlist.
                    </p>
                  </article>
                </section>
              )
            )}

            {tab === 'person' && exchange && (
              <PersonView
                key={`${exchange.id}-${assignment?.revision ?? 0}-${drawn ? 'drawn' : 'open'}`}
                exchangeId={exchange.id}
                currency={exchange.currency}
                budgetAmount={exchange.budgetAmount}
                isParticipant={Boolean(me)}
                drawn={drawn}
                assignment={assignment}
                changedNotice={changedNotice}
              />
            )}
          </>
        )}
      </main>

      <Footer />

      <ConfirmDialog
        kind={confirmKind}
        targetName={removeTarget?.name}
        busy={busy}
        onConfirm={confirmAction}
        onCancel={() => {
          setConfirmKind(null);
          setRemoveTarget(null);
        }}
      />
    </div>
  );
}

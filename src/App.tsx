import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthenticator } from '@aws-amplify/ui-react';
import { fetchAuthSession, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';
import './App.css';
import { Atmosphere } from './components/Atmosphere';
import { ConfirmDialog, type ConfirmKind } from './components/ConfirmDialog';
import { GameLobbyView } from './components/GameLobbyView';
import { Header, type GameTab } from './components/Header';
import { HomeView } from './components/HomeView';
import { PersonView } from './components/PersonView';
import { PlayersView } from './components/PlayersView';
import { LobbySkeleton } from './components/Skeleton';
import { Toast, type ToastMessage } from './components/Toast';
import { WishesView } from './components/WishesView';

const SantaDragging = lazy(() => import('./components/santa/SantaDragging'));
const SnowmanBuilder = lazy(() => import('./components/snowman/SnowmanBuilder'));
const XmasTree = lazy(() => import('./components/tree/XmasTree'));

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
  revealSantas?: boolean | null;
  endedAt?: string | null;
  endedPlayerCount?: number | null;
  dataDeleted?: boolean | null;
};

type ParticipantRow = {
  id: string;
  name: string;
  city?: string | null;
  email: string;
  owner: string;
  excludedEmails?: string[] | null;
  completed?: boolean | null;
  completedAt?: string | null;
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
  receiver?: { name?: string; city?: string };
  santa?: { name?: string; city?: string };
  wishlist?: WishJson[];
  revision?: number;
  status?: string;
  revealSantas?: boolean;
  dataDeleted?: boolean;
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

function firstJoinDoneKey(userSub: string) {
  return `santa.firstJoinDone.${userSub || 'anon'}`;
}

function skipBansKey(userSub: string, exchangeId: string) {
  return `santa.skipBans.${userSub || 'anon'}.${exchangeId}`;
}

function viewedPersonKey(userSub: string, exchangeId: string) {
  return `santa.viewedPerson.${userSub || 'anon'}.${exchangeId}`;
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
  const [pendingBanEmails, setPendingBanEmails] = useState<string[]>([]);
  const [assignment, setAssignment] = useState<AssignmentPayload | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [hostFlag, setHostFlag] = useState(false);
  const [bannerCode, setBannerCode] = useState<string | null>(null);
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawingNames, setDrawingNames] = useState(false);
  const [changedNotice, setChangedNotice] = useState(false);
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ParticipantRow | null>(null);
  const [tab, setTab] = useState<GameTab>('game');
  const [showJoinWelcome, setShowJoinWelcome] = useState(false);
  const [focusWishOnArrive, setFocusWishOnArrive] = useState(false);
  const [skipBansSessionMap, setSkipBansSessionMap] = useState<Record<string, boolean>>({});
  const [viewedPersonSessionMap, setViewedPersonSessionMap] = useState<Record<string, boolean>>({});
  const [completionProgress, setCompletionProgress] = useState<{ completedCount: number; totalCount: number } | null>(null);
  const refreshInFlightRef = useRef(false);
  const previousGameStatusRef = useRef<'open' | 'drawn' | 'ended' | null>(null);
  const drawInFlightRef = useRef(false);
  const pendingBanEmailsRef = useRef<string[]>([]);
  const banPreviousStateRef = useRef<Record<string, boolean>>({});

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
  const gameStatus: 'open' | 'drawn' | 'ended' =
    exchange?.status === 'ended'
      ? 'ended'
      : exchange?.status === 'drawn' || drawn
        ? 'drawn'
        : 'open';
  const isEnded = gameStatus === 'ended';
  const shareCode = isEnded ? null : (bannerCode ?? (isHost ? exchange?.joinCode ?? null : null));
  const dataDeleted = Boolean(exchange?.dataDeleted || assignment?.dataDeleted);
  const inGame = Boolean(exchangeId && exchange);
  const currentSkipKey = exchangeId ? skipBansKey(sub, exchangeId) : '';
  const currentViewedKey = exchangeId ? viewedPersonKey(sub, exchangeId) : '';
  const bansSkipped = Boolean(
    currentSkipKey &&
      (skipBansSessionMap[currentSkipKey] ?? sessionStorage.getItem(currentSkipKey) === '1'),
  );
  const viewedPerson = Boolean(
    currentViewedKey &&
      drawn &&
      (viewedPersonSessionMap[currentViewedKey] ?? sessionStorage.getItem(currentViewedKey) === '1'),
  );

  const openTab = useCallback(
    (nextTab: GameTab) => {
      setTab(nextTab);
      if (nextTab === 'person' && drawn && me && currentViewedKey) {
        sessionStorage.setItem(currentViewedKey, '1');
        setViewedPersonSessionMap((prev) => ({ ...prev, [currentViewedKey]: true }));
      }
    },
    [currentViewedKey, drawn, me],
  );

  const skipBans = useCallback(() => {
    if (!currentSkipKey) return;
    sessionStorage.setItem(currentSkipKey, '1');
    setSkipBansSessionMap((prev) => ({ ...prev, [currentSkipKey]: true }));
  }, [currentSkipKey]);

  const dismissJoinWelcome = useCallback(() => setShowJoinWelcome(false), []);
  const consumeArriveFocus = useCallback(() => setFocusWishOnArrive(false), []);

  const resetGameState = useCallback(() => {
    setExchange(null);
    setParticipants([]);
    setWishes([]);
    setAssignment(null);
    setDrawn(false);
    setHostFlag(false);
    setBannerCode(null);
    setChangedNotice(false);
    setShowJoinWelcome(false);
    setFocusWishOnArrive(false);
    setCompletionProgress(null);
    setConfirmKind(null);
    setRemoveTarget(null);
    setTab('game');
    previousGameStatusRef.current = null;
    setDrawingNames(false);
    pendingBanEmailsRef.current = [];
    setPendingBanEmails([]);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (busy) {
      document.documentElement.dataset.cursorBusy = 'true';
    } else {
      delete document.documentElement.dataset.cursorBusy;
    }
    return () => {
      delete document.documentElement.dataset.cursorBusy;
    };
  }, [busy]);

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

  const preloadOwnAssignment = useCallback(async () => {
    if (!exchangeId) return;
    try {
      const mineResult = await client.queries.myAssignment({ exchangeId });
      if (mineResult.errors) return;
      const payload = parseJsonResult(mineResult.data);
      if (payload?.ok === true) {
        setDrawn(payload.drawn === true);
        if (typeof payload.isHost === 'boolean') setHostFlag(payload.isHost);
        setAssignment((payload as unknown as AssignmentPayload) ?? null);
        const revision = typeof payload.revision === 'number' ? payload.revision : 0;
        const seen = Number(localStorage.getItem(revisionKey(exchangeId)) ?? '0');
        if (revision > seen) {
          if (seen > 0) setChangedNotice(true);
          localStorage.setItem(revisionKey(exchangeId), String(revision));
        }
      }
    } catch {
      // Automatic assignment preloading is silent; the next refresh can retry.
    }
  }, [exchangeId]);

  const refresh = useCallback(async (opts?: { preserveMessage?: boolean; automatic?: boolean; skipAssignment?: boolean }) => {
    if (refreshInFlightRef.current) return;
    if (!sub || !exchangeId) return;
    refreshInFlightRef.current = true;
    if (!opts?.automatic) {
      setBusy(true);
      if (!opts?.preserveMessage) setMessage(null);
    }
    try {
      const [exchangeResult, peopleResult, mineResult] = await Promise.all([
        client.models.Exchange.get({ id: exchangeId }),
        client.models.Participant.listParticipantsByExchange({ exchangeId }),
        opts?.skipAssignment
          ? Promise.resolve(null)
          : client.queries.myAssignment({ exchangeId }),
      ]);
      const ex = exchangeResult.data;
      if (!ex) {
        if (!opts?.automatic) {
          localStorage.removeItem(EXCHANGE_KEY);
          localStorage.removeItem(userExchangeKey(sub));
          setExchangeId('');
          setExchange(null);
          setParticipants([]);
          setWishes([]);
          setAssignment(null);
          setDrawn(false);
          setBannerCode(null);
        }
        return;
      }
      const isExchangeEnded = ex.status === 'ended';
      const isExchangeDrawn = ex.status === 'drawn' || isExchangeEnded;
      const isExchangeHost = Boolean(ex.hostOwner && ex.hostOwner === sub);
      const nextGameStatus: 'open' | 'drawn' | 'ended' =
        isExchangeEnded ? 'ended' : isExchangeDrawn ? 'drawn' : 'open';
      const previousGameStatus = previousGameStatusRef.current;
      previousGameStatusRef.current = nextGameStatus;
      if (
        previousGameStatus !== null &&
        previousGameStatus !== 'drawn' &&
        previousGameStatus !== 'ended' &&
        nextGameStatus === 'drawn'
      ) {
        setMessage({ kind: 'success', text: 'Names have been picked!' });
      }

      const people = (peopleResult.data ?? []).filter(Boolean) as ParticipantRow[];
      const mine = people.find((p) => p.owner === sub);

      setExchange({
        id: ex.id,
        name: ex.name ?? '',
        budgetAmount: ex.budgetAmount ?? 0,
        currency: ex.currency ?? 'AUD',
        exchangeDate: ex.exchangeDate,
        joinCode: ex.joinCode,
        status: ex.status,
        hostOwner: ex.hostOwner,
        revealSantas: ex.revealSantas,
        endedAt: ex.endedAt,
        endedPlayerCount: ex.endedPlayerCount,
        dataDeleted: ex.dataDeleted,
      });
      setDrawn(isExchangeDrawn);
      if (isExchangeEnded) setBannerCode(null);
      if (isExchangeHost) setHostFlag(true);
      setParticipants(people);
      const serverExcluded = mine?.excludedEmails ?? [];
      setExcludedEmails((current) => {
        const pending = pendingBanEmailsRef.current;
        const nonPendingServer = serverExcluded.filter((email) => !pending.includes(email));
        const pendingCurrent = current.filter((email) => pending.includes(email));
        return Array.from(new Set([...nonPendingServer, ...pendingCurrent]));
      });

      const [wishResult, progressResult] = await Promise.all([
        mine
          ? client.models.WishlistItem.listByParticipant({ participantId: mine.id })
          : Promise.resolve({ data: [] as WishRow[], errors: null }),
        isExchangeHost && isExchangeDrawn
          ? client.queries.completionProgress({ exchangeId })
          : Promise.resolve(null),
      ]);
      const loadedWishes = (wishResult.data ?? []).filter(Boolean) as WishRow[];
      setWishes(loadedWishes);
      if (loadedWishes.length > 0) setShowJoinWelcome(false);

      if (progressResult) {
        const progress = parseJsonResult(progressResult.data);
        if (progressResult.errors?.length) {
          setCompletionProgress(null);
        } else if (progress?.ok === true) {
          setCompletionProgress({
            completedCount: typeof progress.completedCount === 'number' ? progress.completedCount : 0,
            totalCount: typeof progress.totalCount === 'number' ? progress.totalCount : people.length,
          });
        }
      } else {
        setCompletionProgress(null);
      }

      if (!mine && isExchangeHost && isExchangeDrawn) {
        setAssignment(null);
        return;
      }

      if (mineResult?.errors) {
        if (!opts?.automatic) {
          setMessage({ kind: 'error', text: mineResult.errors.map((e) => e.message).join('; ') });
        }
        return;
      }
      const payload = mineResult ? parseJsonResult(mineResult.data) : null;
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
        if (!opts?.automatic) setMessage({ kind: 'error', text: payload.error });
      }
    } catch (err) {
      if (!opts?.automatic) {
        setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load the game.' });
      }
    } finally {
      refreshInFlightRef.current = false;
      if (!opts?.automatic) setBusy(false);
    }
  }, [exchangeId, sub]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (tab !== 'game' || !exchangeId || !exchange || gameStatus === 'ended') return;

    let intervalId: number | null = null;

    const startPolling = () => {
      if (document.hidden || intervalId !== null) return;
      intervalId = window.setInterval(() => {
        if (!document.hidden && !refreshInFlightRef.current && !drawInFlightRef.current) {
          void refresh({ automatic: true, preserveMessage: true });
        }
      }, 8000);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const automaticRefresh = () => {
      if (!document.hidden && !refreshInFlightRef.current && !drawInFlightRef.current) {
        void refresh({ automatic: true, preserveMessage: true });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        automaticRefresh();
        startPolling();
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden) {
        automaticRefresh();
        startPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    startPolling();

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [tab, exchangeId, exchange, gameStatus, refresh]);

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
        resetGameState();
        localStorage.setItem(EXCHANGE_KEY, ex.id);
        if (sub) localStorage.setItem(userExchangeKey(sub), ex.id);
        setHostFlag(true);
        if (ex.joinCode) setBannerCode(ex.joinCode);
        setExchangeId(ex.id);
        setShowJoinWelcome(false);
        setFocusWishOnArrive(false);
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
      const alreadyJoined = payload.alreadyJoined === true;
      const joinKey = firstJoinDoneKey(sub);
      const shouldRedirectToWishes = !alreadyJoined && sessionStorage.getItem(joinKey) !== '1';
      if (shouldRedirectToWishes) {
        sessionStorage.setItem(joinKey, '1');
      }
      if (id) {
        resetGameState();
        localStorage.setItem(EXCHANGE_KEY, id);
        if (sub) localStorage.setItem(userExchangeKey(sub), id);
        setExchangeId(id);
      } else {
        await refresh();
      }
      if (shouldRedirectToWishes) {
        setShowJoinWelcome(true);
        setFocusWishOnArrive(true);
        setTab('wishes');
      } else {
        setShowJoinWelcome(false);
        setFocusWishOnArrive(false);
        setTab('game');
      }
      setMessage({
        kind: 'success',
        text: alreadyJoined ? 'Welcome back to the game.' : 'You joined the game.',
      });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not join.' });
    } finally {
      setBusy(false);
    }
  }

  async function saveBans(next: string[], participantEmail: string) {
    try {
      const result = await client.mutations.setExclusions({ exchangeId, excludedEmails: next });
      const payload = parseJsonResult(result.data);
      if (result.errors || !payload || payload.ok !== true) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Could not save.');
      }

      const returned = Array.isArray(payload.excludedEmails)
        ? payload.excludedEmails.filter((email): email is string => typeof email === 'string')
        : next;
      setExcludedEmails((current) => {
        const existsInReturned = returned.includes(participantEmail);
        if (existsInReturned) {
          return Array.from(new Set([...current, participantEmail]));
        }
        return current.filter((email) => email !== participantEmail);
      });
    } catch {
      const previousChecked = banPreviousStateRef.current[participantEmail] === true;
      setExcludedEmails((current) =>
        previousChecked
          ? Array.from(new Set([...current, participantEmail]))
          : current.filter((email) => email !== participantEmail),
      );
      setMessage({ kind: 'error', text: "Couldn't save, please try again." });
    } finally {
      delete banPreviousStateRef.current[participantEmail];
      pendingBanEmailsRef.current = pendingBanEmailsRef.current.filter((email) => email !== participantEmail);
      setPendingBanEmails(pendingBanEmailsRef.current);
    }
  }

  function toggleBan(participantEmail: string) {
    if (pendingBanEmailsRef.current.includes(participantEmail)) return;
    const previousChecked = excludedEmails.includes(participantEmail);
    const next = previousChecked
      ? excludedEmails.filter((email) => email !== participantEmail)
      : [...excludedEmails, participantEmail];

    banPreviousStateRef.current[participantEmail] = previousChecked;
    setExcludedEmails(next);
    pendingBanEmailsRef.current = [...pendingBanEmailsRef.current, participantEmail];
    setPendingBanEmails(pendingBanEmailsRef.current);
    void saveBans(next, participantEmail);
  }

  async function drawNow() {
    if (drawInFlightRef.current) return;
    drawInFlightRef.current = true;
    setDrawingNames(true);
    setBusy(true);
    try {
      const result = await client.mutations.drawAssignments({ exchangeId });
      const payload = parseJsonResult(result.data);
      if (!payload || payload.ok !== true) {
        setDrawingNames(false);
        setConfirmKind(null);
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string'
            ? `Couldn't draw names: ${payload.error}`
            : "Couldn't draw names. Please try again.",
        });
        return;
      }
      setExchange((current) => current ? { ...current, status: 'drawn' } : current);
      setDrawn(true);
      previousGameStatusRef.current = 'drawn';
      setDrawingNames(false);
      setConfirmKind(null);
      setMessage({ kind: 'success', text: 'Names have been picked!' });
      void Promise.all([
        preloadOwnAssignment(),
        refresh({ preserveMessage: true, automatic: true, skipAssignment: true }),
      ]);
      if (me) openTab('person');
    } catch {
      setDrawingNames(false);
      setConfirmKind(null);
      setMessage({ kind: 'error', text: "Couldn't draw names. Please try again." });
    } finally {
      drawInFlightRef.current = false;
      setBusy(false);
    }
  }

  async function completeNow() {
    setConfirmKind(null);
    setBusy(true);
    try {
      const result = await client.mutations.markCompleted({ exchangeId, participantId: me?.id });
      const payload = parseJsonResult(result.data);
      if (result.errors?.length) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not mark this game as completed.',
        });
        return;
      }

      localStorage.removeItem(EXCHANGE_KEY);
      if (sub) localStorage.removeItem(userExchangeKey(sub));
      localStorage.removeItem(revisionKey(exchangeId));
      setExchangeId('');
      resetGameState();
      setWishTitle('');
      setWishLink('');
      setWishNote('');
      setWishPrice('');
      setJoinCode('');
      setMessage({
        kind: 'success',
        text: 'Merry Christmas! Start a new game or join another one.',
      });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not mark this game as completed.',
      });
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
      setShowJoinWelcome(false);
      setFocusWishOnArrive(false);
      setTab('game');
      setMessage({ kind: 'success', text: 'You left the game.' });
      previousGameStatusRef.current = null;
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

  async function endGameNow(revealSantas: boolean) {
    setConfirmKind(null);
    setBusy(true);
    setMessage(null);
    try {
      const result = await client.mutations.endExchange({ exchangeId, revealSantas });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not end the game.',
        });
        return;
      }
      setBannerCode(null);
      await refresh({ preserveMessage: true });
      setMessage({
        kind: 'success',
        text: revealSantas
          ? 'Game ended. Each player can now see who their Secret Santa was.'
          : 'Game ended. Secret Santa identities remain secret.',
      });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not end the game.' });
    } finally {
      setBusy(false);
    }
  }

  async function deleteGameDataNow() {
    setConfirmKind(null);
    setBusy(true);
    setMessage(null);
    try {
      const result = await client.mutations.deleteExchangeData({ exchangeId });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not delete game data.',
        });
        return;
      }
      await refresh({ preserveMessage: true });
      setMessage({ kind: 'success', text: 'Private game data deleted.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not delete game data.' });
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
      const result = await client.mutations.saveWishItem({
        exchangeId,
        title: wishTitle.trim(),
        link: wishLink.trim() || undefined,
        note: wishNote.trim() || undefined,
        price,
      });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not add wish.',
        });
        return;
      }
      setWishTitle('');
      setWishLink('');
      setWishNote('');
      setWishPrice('');
      setShowJoinWelcome(false);
      await refresh({ preserveMessage: true });
      setMessage({ kind: 'success', text: 'Wish added.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not add wish.' });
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
      const result = await client.mutations.saveWishItem({
        exchangeId,
        id,
        title: payload.title,
        link: payload.link,
        note: payload.note,
        price: payload.price,
      });
      const body = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return false;
      }
      if (!body || body.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof body?.error === 'string' ? body.error : 'Could not update wish.',
        });
        return false;
      }
      await refresh({ preserveMessage: true });
      setMessage({ kind: 'success', text: 'Wish updated.' });
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update wish.' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function removeWish(id: string) {
    setMessage(null);
    setBusy(true);
    try {
      const result = await client.mutations.deleteWishItem({ exchangeId, id });
      const payload = parseJsonResult(result.data);
      if (result.errors) {
        setMessage({ kind: 'error', text: result.errors.map((e) => e.message).join('; ') });
        return;
      }
      if (!payload || payload.ok !== true) {
        setMessage({
          kind: 'error',
          text: typeof payload?.error === 'string' ? payload.error : 'Could not remove wish.',
        });
        return;
      }
      await refresh({ preserveMessage: true });
      setMessage({ kind: 'success', text: 'Wish removed.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not remove wish.' });
    } finally {
      setBusy(false);
    }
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
    resetGameState();
  }

  function handleSignOut() {
    localStorage.removeItem(EXCHANGE_KEY);
    setShowJoinWelcome(false);
    setFocusWishOnArrive(false);
    signOut();
  }

  function confirmAction() {
    if (confirmKind === 'draw') void drawNow();
    if (confirmKind === 'leave') void leaveNow();
    if (confirmKind === 'complete') void completeNow();
    if (confirmKind === 'remove') void removePlayerNow();
    if (confirmKind === 'deleteData') void deleteGameDataNow();
  }

  const activePlayerCount = participants.filter((participant) => participant.completed !== true).length;
  const tooFewPlayers = activePlayerCount < 3;
  const isStartPage = !inGame && !(exchangeId && !exchange);

  return (
    <div className={`${isStartPage ? 'site site--home' : 'site'}${!isStartPage && tab === 'person' ? ' site--person' : ''}`}>
      <Atmosphere scene={inGame ? tab : 'home'} />

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        inGame={inGame}
        activeTab={tab}
        onSelectTab={openTab}
        onSignOut={handleSignOut}
      />

      <Toast message={message} onDismiss={() => setMessage(null)} />

      <div
        className={`page-shell ${(inGame || Boolean(exchangeId)) && tab === 'game' ? 'page-shell--game' : ''} ${inGame && tab === 'players' ? 'page-shell--players' : ''}`.trim()}
      >
        <aside className="page-side page-side--left" aria-hidden="true" />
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
                gameStatus={gameStatus}
                isHost={isHost}
                isParticipant={Boolean(me)}
                shareCode={shareCode}
                receiverName={assignment?.receiver?.name}
                busy={busy}
                tooFewPlayers={tooFewPlayers}
                hasWishes={wishes.length > 0}
                hasSavedBan={excludedEmails.length > 0}
                bansSkipped={bansSkipped}
                viewedPerson={viewedPerson}
                completionProgress={completionProgress}
                drawingNames={drawingNames}
                onRefresh={() => void refresh()}
                onCopyCode={copyCode}
                onOpenDrawConfirm={() => setConfirmKind('draw')}
                onOpenEndGameConfirm={() => setConfirmKind('endGame')}
                onOpenDeleteDataConfirm={() => setConfirmKind('deleteData')}
                onOpenLeaveConfirm={() => setConfirmKind('leave')}
                onOpenWishesTab={() => openTab('wishes')}
                onOpenPlayersTab={() => openTab('players')}
                onSkipBans={skipBans}
                onOpenPersonTab={() => openTab('person')}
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
                ended={isEnded}
                dataDeleted={dataDeleted}
                excludedEmails={excludedEmails}
                busy={busy}
                pendingEmails={pendingBanEmails}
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
                  ended={isEnded}
                  dataDeleted={dataDeleted}
                  showJoinWelcome={showJoinWelcome}
                  focusInputOnArrive={focusWishOnArrive}
                  onDismissJoinWelcome={dismissJoinWelcome}
                  onConsumedArriveFocus={consumeArriveFocus}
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
                ended={isEnded}
                busy={busy}
                assignment={assignment}
                changedNotice={changedNotice}
                onOpenCompleteConfirm={() => setConfirmKind('complete')}
              />
            )}
          </>
        )}
        </main>
        <aside className="page-side page-side--right" aria-hidden="true" />
      </div>

      {(inGame || Boolean(exchangeId)) && tab === 'game' && (
        <Suspense fallback={null}>
          <SnowmanBuilder />
        </Suspense>
      )}

      {inGame && tab === 'players' && exchange && (
        <Suspense fallback={null}>
          <XmasTree />
        </Suspense>
      )}

      {inGame && tab === 'person' && exchange && (
        <Suspense fallback={<div className="santa-drag-strip-placeholder" aria-hidden="true" />}>
          <SantaDragging />
        </Suspense>
      )}

      <ConfirmDialog
        kind={confirmKind}
        targetName={removeTarget?.name}
        busy={busy}
        drawingNames={drawingNames}
        onConfirm={confirmAction}
        onEndGameChoice={(revealSantas) => void endGameNow(revealSantas)}
        onCancel={() => {
          setConfirmKind(null);
          setRemoveTarget(null);
        }}
      />
    </div>
  );
}

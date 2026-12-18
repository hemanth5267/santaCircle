import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthenticator } from '@aws-amplify/ui-react';
import { fetchAuthSession, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';
import './App.css';

const client = generateClient<Schema>();

type Json = Record<string, unknown>;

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

type ExchangeRow = {
  id: string;
  name: string;
  budgetAmount: number;
  currency: string;
  joinCode?: string | null;
  status?: string | null;
  hostOwner?: string | null;
};

type ParticipantRow = {
  id: string;
  exchangeId: string;
  name: string;
  city?: string | null;
  email: string;
  owner: string;
  excludedEmails?: string[] | null;
};

type WishlistRow = { id: string; content: string };

type Assignment = {
  receiver?: { name?: string; city?: string; email?: string };
  wishlist?: string[];
};

const EXCHANGE_KEY = 'santa.exchangeId';

export default function App() {
  const { signOut, user } = useAuthenticator();
  const [sub, setSub] = useState('');
  const [email, setEmail] = useState('');
  const [exchangeId, setExchangeId] = useState(() => localStorage.getItem(EXCHANGE_KEY) ?? '');
  const [exchange, setExchange] = useState<ExchangeRow | null>(null);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [wishlist, setWishlist] = useState<WishlistRow[]>([]);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [excludedEmails, setExcludedEmails] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  // Host creation form
  const [hostName, setHostName] = useState('');
  const [hostBudget, setHostBudget] = useState('50');
  const [hostCurrency, setHostCurrency] = useState('AUD');

  // Join form
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinCity, setJoinCity] = useState('');

  const [newWish, setNewWish] = useState('');

  const me = useMemo(() => participants.find((p) => p.owner === sub) ?? null, [participants, sub]);
  const isHost = Boolean(exchange?.hostOwner && exchange.hostOwner === sub);

  useEffect(() => {
    void (async () => {
      const session = await fetchAuthSession();
      setSub(session.userSub ?? session.tokens?.idToken?.payload.sub ?? '');
      const attrs = await fetchUserAttributes();
      setEmail(attrs.email ?? user?.signInDetails?.loginId ?? '');
      setJoinName((n) => n || (attrs.name ?? user?.username ?? ''));
    })();
  }, [user]);

  const refresh = useCallback(async () => {
    if (!sub || !exchangeId) return;
    setMessage('');
    try {
      const exchangeResult = await client.models.Exchange.get({ id: exchangeId });
      const ex = exchangeResult.data;
      if (!ex) {
        localStorage.removeItem(EXCHANGE_KEY);
        setExchangeId('');
        setExchange(null);
        setParticipants([]);
        setAssignment(null);
        setWishlist([]);
        return;
      }
      setExchange({
        id: ex.id,
        name: ex.name ?? '',
        budgetAmount: ex.budgetAmount ?? 0,
        currency: ex.currency ?? 'AUD',
        joinCode: ex.joinCode,
        status: ex.status,
        hostOwner: ex.hostOwner,
      });
      const peopleResult = await client.models.Participant.listParticipantsByExchange({ exchangeId });
      const people = (peopleResult.data ?? []).filter(Boolean) as ParticipantRow[];
      setParticipants(people);
      const mine = people.find((p) => p.owner === sub);
      if (mine) {
        setExcludedEmails(mine.excludedEmails ?? []);
        const wishResult = await client.models.WishlistItem.listByParticipant({ participantId: mine.id });
        setWishlist((wishResult.data ?? []).filter(Boolean) as WishlistRow[]);
      } else {
        setWishlist([]);
      }
      const mineResult = await client.queries.myAssignment({ exchangeId });
      if (mineResult.errors) {
        setMessage(mineResult.errors.map((e) => e.message).join('; '));
        setAssignment(null);
        setDrawn(false);
        return;
      }
      const payload = parseJsonResult(mineResult.data);
      if (payload && payload.ok === true) {
        setDrawn(payload.drawn === true);
        setAssignment((payload as unknown as Assignment) ?? null);
      } else if (payload && typeof payload.error === 'string') {
        setAssignment(null);
        setDrawn(false);
        setMessage(payload.error);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not load the exchange.');
    }
  }, [exchangeId, sub]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function createExchange() {
    const result = await client.mutations.startExchange({
      name: hostName,
      budgetAmount: Number(hostBudget) || 0,
      currency: hostCurrency,
    });
    const payload = parseJsonResult(result.data);
    if (result.errors) {
      setMessage(result.errors.map((e) => e.message).join('; '));
      return;
    }
    if (!payload || payload.ok !== true) {
      setMessage(typeof payload?.error === 'string' ? payload.error : 'Could not create the exchange.');
      return;
    }
    const ex = payload.exchange as { id?: string } | undefined;
    if (ex?.id) {
      localStorage.setItem(EXCHANGE_KEY, ex.id);
      setExchangeId(ex.id);
      setJoinCode('');
    }
  }

  async function joinExchange() {
    const result = await client.mutations.joinExchange({
      joinCode,
      name: joinName,
      city: joinCity,
      email,
    });
    const payload = parseJsonResult(result.data);
    if (result.errors) {
      setMessage(result.errors.map((e) => e.message).join('; '));
      return;
    }
    if (!payload || payload.ok !== true) {
      setMessage(typeof payload?.error === 'string' ? payload.error : 'Could not join.');
      return;
    }
    const id = typeof payload.exchangeId === 'string' ? payload.exchangeId : '';
    if (id) {
      localStorage.setItem(EXCHANGE_KEY, id);
      setExchangeId(id);
    } else {
      await refresh();
    }
  }

  async function saveExclusions(next: string[]) {
    const result = await client.mutations.setExclusions({ exchangeId, excludedEmails: next });
    const payload = parseJsonResult(result.data);
    if (!payload || payload.ok !== true) {
      setMessage(typeof payload?.error === 'string' ? payload.error : 'Could not save exclusions.');
      return;
    }
    setExcludedEmails(next);
  }

  async function drawNow() {
    const result = await client.mutations.drawAssignments({ exchangeId });
    const payload = parseJsonResult(result.data);
    if (!payload || payload.ok !== true) {
      setMessage(typeof payload?.error === 'string' ? payload.error : 'Could not draw.');
      return;
    }
    await refresh();
  }

  async function leaveNow() {
    const result = await client.mutations.leaveExchange({ exchangeId });
    const payload = parseJsonResult(result.data);
    if (!payload || payload.ok !== true) {
      setMessage(typeof payload?.error === 'string' ? payload.error : 'Could not leave.');
      return;
    }
    localStorage.removeItem(EXCHANGE_KEY);
    setExchangeId('');
    setExchange(null);
    setParticipants([]);
    setAssignment(null);
    setWishlist([]);
    setDrawn(false);
  }

  async function addWish() {
    const content = newWish.trim();
    if (!content || !me) return;
    const result = await client.models.WishlistItem.create({
      exchangeId,
      participantId: me.id,
      content,
      owner: sub,
    });
    if (result.errors) {
      setMessage(result.errors.map((e) => e.message).join('; '));
      return;
    }
    setNewWish('');
    await refresh();
  }

  async function removeWish(id: string) {
    await client.models.WishlistItem.delete({ id });
    await refresh();
  }

  function toggleExclusion(participantEmail: string) {
    const next = excludedEmails.includes(participantEmail)
      ? excludedEmails.filter((e) => e !== participantEmail)
      : [...excludedEmails, participantEmail];
    void saveExclusions(next);
  }

  return (
    <main className="santa">
      <header className="santa-header">
        <h1>🎁 Secret Santa, Sorted</h1>
        <button className="ghost" onClick={signOut}>
          Sign out
        </button>
      </header>

      {message && <p className="santa-message">{message}</p>}

      {!exchangeId && (
        <section className="cards">
          <div className="card">
            <h2>Start an exchange</h2>
            <p>You become the host. Share the code it gives you.</p>
            <label>
              Name
              <input value={hostName} onChange={(e) => setHostName(e.target.value)} placeholder="The Sydney Squad" />
            </label>
            <label>
              Budget
              <input value={hostBudget} onChange={(e) => setHostBudget(e.target.value)} inputMode="numeric" />
            </label>
            <label>
              Currency
              <input value={hostCurrency} onChange={(e) => setHostCurrency(e.target.value)} />
            </label>
            <button onClick={() => void createExchange()}>Create exchange</button>
          </div>

          <div className="card">
            <h2>Join an exchange</h2>
            <p>Ask the host for the code.</p>
            <label>
              Code
              <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="A1B2C3" />
            </label>
            <label>
              Your name
              <input value={joinName} onChange={(e) => setJoinName(e.target.value)} />
            </label>
            <label>
              Your city
              <input value={joinCity} onChange={(e) => setJoinCity(e.target.value)} placeholder="Sydney" />
            </label>
            <button onClick={() => void joinExchange()}>Join</button>
          </div>
        </section>
      )}

      {exchangeId && exchange && (
        <section className="cards">
          <div className="card">
            <h2>{exchange.name}</h2>
            <p>
              Budget: {exchange.currency} {exchange.budgetAmount}
            </p>
            {isHost && <p className="code">Join code: {exchange.joinCode}</p>}
            <p>Status: {drawn ? 'Drawn' : 'Open'}</p>
            {isHost && !drawn && (
              <button className="primary" onClick={() => void drawNow()}>
                Draw names now
              </button>
            )}
            <button className="ghost" onClick={() => void refresh()}>
              Refresh
            </button>
            {me && (
              <button className="danger" onClick={() => void leaveNow()}>
                Drop out of this exchange
              </button>
            )}
          </div>

          <div className="card">
            <h2>People</h2>
            <ul className="people">
              {participants.map((p) => (
                <li key={p.id}>
                  <strong>{p.name}</strong> {p.city ? `— ${p.city}` : ''}
                </li>
              ))}
            </ul>
            {me && !drawn && (
              <>
                <h3>Do not pair me with</h3>
                <ul className="exclusions">
                  {participants
                    .filter((p) => p.id !== me.id)
                    .map((p) => (
                      <li key={p.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={excludedEmails.includes(p.email)}
                            onChange={() => toggleExclusion(p.email)}
                          />
                          {p.name}
                        </label>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </div>

          {me && (
            <div className="card">
              <h2>My wishlist</h2>
              <p>Only the person who draws you sees this.</p>
              <ul className="wishlist">
                {wishlist.map((w) => (
                  <li key={w.id}>
                    {w.content}
                    <button className="linkish" onClick={() => void removeWish(w.id)}>
                      remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="row">
                <input
                  value={newWish}
                  onChange={(e) => setNewWish(e.target.value)}
                  placeholder="Warm socks, size M"
                />
                <button onClick={() => void addWish()}>Add</button>
              </div>
            </div>
          )}

          {me && drawn && assignment?.receiver && (
            <div className="card highlight">
              <h2>You are giving to</h2>
              <p className="receiver">
                {assignment.receiver.name}
                {assignment.receiver.city ? ` — ${assignment.receiver.city}` : ''}
              </p>
              <p>Contact: {assignment.receiver.email}</p>
              <h3>Their wishlist</h3>
              <ul className="wishlist">
                {(assignment.wishlist ?? []).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

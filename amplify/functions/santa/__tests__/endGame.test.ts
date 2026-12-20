import { describe, expect, it } from 'vitest';
import {
  createSantaHandler,
  resolveStatus,
  SEVEN_DAYS_SECONDS,
  type AssignmentRecord,
  type ExchangeRecord,
  type LambdaEvent,
  type ParticipantRecord,
  type SantaDataClient,
  type WishlistItemRecord,
} from '../operations';

type InMemoryDb = {
  exchanges: Map<string, ExchangeRecord>;
  participants: Map<string, ParticipantRecord>;
  wishlists: Map<string, WishlistItemRecord>;
  assignments: Map<string, AssignmentRecord>;
};

function createFakeStore(initialClock = 1_766_000_000) {
  let seq = 1;
  let now = initialClock;
  const db: InMemoryDb = {
    exchanges: new Map(),
    participants: new Map(),
    wishlists: new Map(),
    assignments: new Map(),
  };

  let writeCount = 0;

  const client: SantaDataClient = {
    models: {
      Exchange: {
        get: async ({ id }) => ({ data: db.exchanges.get(id) ?? null }),
        list: async ({ filter }) => {
          const code = filter?.joinCode?.eq;
          const all = Array.from(db.exchanges.values());
          return { data: code ? all.filter((e) => e.joinCode === code) : all };
        },
        create: async (input) => {
          writeCount += 1;
          const id = `ex-${seq++}`;
          const row = {
            id,
            createdAt: new Date(now * 1000).toISOString(),
            updatedAt: new Date(now * 1000).toISOString(),
            ...input,
          } as ExchangeRecord;
          db.exchanges.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = db.exchanges.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input, updatedAt: new Date(now * 1000).toISOString() } as ExchangeRecord;
          db.exchanges.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = db.exchanges.get(id) ?? null;
          db.exchanges.delete(id);
          return { data: cur };
        },
      },
      Participant: {
        listParticipantsByExchange: async ({ exchangeId }) => ({
          data: Array.from(db.participants.values()).filter((p) => p.exchangeId === exchangeId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `p-${seq++}`;
          const row = {
            id,
            createdAt: new Date(now * 1000).toISOString(),
            updatedAt: new Date(now * 1000).toISOString(),
            ...input,
          } as ParticipantRecord;
          db.participants.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = db.participants.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as ParticipantRecord;
          db.participants.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = db.participants.get(id) ?? null;
          db.participants.delete(id);
          return { data: cur };
        },
      },
      WishlistItem: {
        listByParticipant: async ({ participantId }) => ({
          data: Array.from(db.wishlists.values()).filter((w) => w.participantId === participantId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `w-${seq++}`;
          const row = {
            id,
            createdAt: new Date(now * 1000).toISOString(),
            updatedAt: new Date(now * 1000).toISOString(),
            ...input,
          } as WishlistItemRecord;
          db.wishlists.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = db.wishlists.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as WishlistItemRecord;
          db.wishlists.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = db.wishlists.get(id) ?? null;
          db.wishlists.delete(id);
          return { data: cur };
        },
      },
      Assignment: {
        listAssignmentsByExchange: async ({ exchangeId }) => ({
          data: Array.from(db.assignments.values()).filter((a) => a.exchangeId === exchangeId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `a-${seq++}`;
          const row = {
            id,
            createdAt: new Date(now * 1000).toISOString(),
            updatedAt: new Date(now * 1000).toISOString(),
            ...input,
          } as AssignmentRecord;
          db.assignments.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = db.assignments.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as AssignmentRecord;
          db.assignments.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = db.assignments.get(id) ?? null;
          db.assignments.delete(id);
          return { data: cur };
        },
      },
    },
  };

  const handler = createSantaHandler(client, () => now);
  return {
    db,
    handler,
    getWriteCount: () => writeCount,
    advanceSeconds: (secs: number) => {
      now += secs;
    },
    clock: () => now,
  };
}

function ev(fieldName: string, sub: string, args: Record<string, unknown>, email?: string): LambdaEvent {
  return {
    fieldName,
    arguments: args,
    identity: {
      sub,
      claims: email ? { email } : undefined,
    },
  };
}

async function setupFourPlayerDrawnGame() {
  const store = createFakeStore();
  const host = { sub: 'sub-host', email: 'alice@example.com', name: 'Alice', city: 'Melbourne' };
  const players = [
    host,
    { sub: 'sub-bob', email: 'bob@example.com', name: 'Bob', city: 'Sydney' },
    { sub: 'sub-clara', email: 'clara@example.com', name: 'Clara', city: 'Perth' },
    { sub: 'sub-dan', email: 'dan@example.com', name: 'Dan', city: 'Brisbane' },
  ];

  const startRes = (await store.handler(
    ev('startExchange', host.sub, { name: 'North Pole', budgetAmount: 50, currency: 'AUD' }, host.email),
  )) as { ok: boolean; exchange: { id: string; joinCode: string } };
  expect(startRes.ok).toBe(true);
  const exchangeId = startRes.exchange.id;
  const joinCode = startRes.exchange.joinCode;

  for (const p of players) {
    const joined = (await store.handler(
      ev('joinExchange', p.sub, { joinCode, name: p.name, city: p.city }, p.email),
    )) as { ok: boolean };
    expect(joined.ok).toBe(true);

    const wishRes = (await store.handler(
      ev('saveWishItem', p.sub, { exchangeId, title: `${p.name} Mug`, price: 25 }, p.email),
    )) as { ok: boolean; id: string };
    expect(wishRes.ok).toBe(true);
  }

  // Add a directional ban so ban records exist to receive TTL and deletion
  const banRes = (await store.handler(
    ev('setExclusions', host.sub, { exchangeId, excludedEmails: ['bob@example.com'] }, host.email),
  )) as { ok: boolean };
  expect(banRes.ok).toBe(true);

  const drawRes = (await store.handler(ev('drawAssignments', host.sub, { exchangeId }, host.email))) as {
    ok: boolean;
  };
  expect(drawRes.ok).toBe(true);

  return { store, exchangeId, joinCode, host, players };
}

describe('endExchange and end-game protections', () => {
  it('host succeeds with reveal, invalidates join code, sets ~7 day TTL, and returns only caller Santa', async () => {
    const { store, exchangeId, joinCode, host, players } = await setupFourPlayerDrawnGame();
    const expectedTtl = store.clock() + SEVEN_DAYS_SECONDS;

    const endRes = (await store.handler(
      ev('endExchange', host.sub, { exchangeId, revealSantas: true }, host.email),
    )) as { ok: boolean; status: string; revealSantas: boolean; ttl: number; endedPlayerCount: number };

    expect(endRes.ok).toBe(true);
    expect(endRes.status).toBe('ended');
    expect(endRes.revealSantas).toBe(true);
    expect(endRes.ttl).toBe(expectedTtl);
    expect(endRes.endedPlayerCount).toBe(4);

    const ex = store.db.exchanges.get(exchangeId)!;
    expect(ex.status).toBe('ended');
    expect(ex.revealSantas).toBe(true);
    expect(ex.joinCode).not.toBe(joinCode);
    expect(ex.joinCode).toBe(`ENDED:${joinCode}`);

    // All assignments, wishlists, and participants (membership + bans) have numeric TTL ~7 days ahead
    for (const row of store.db.assignments.values()) expect(row.ttl).toBe(expectedTtl);
    for (const row of store.db.wishlists.values()) expect(row.ttl).toBe(expectedTtl);
    for (const row of store.db.participants.values()) expect(row.ttl).toBe(expectedTtl);

    // Verify each player sees only their own Santa (not a full mapping)
    const santasSeen = new Map<string, string>();
    for (const p of players) {
      const res = (await store.handler(ev('myAssignment', p.sub, { exchangeId }, p.email))) as {
        ok: boolean;
        status: string;
        receiver?: { name: string };
        santa?: { name: string; city: string } | null;
        assignments?: unknown;
      };
      expect(res.ok).toBe(true);
      expect(res.status).toBe('ended');
      expect(res.assignments).toBeUndefined();
      expect(res.receiver?.name).toBeTruthy();
      expect(res.santa).toBeTruthy();
      expect(res.santa?.name).not.toBe(p.name);
      santasSeen.set(p.name, res.santa!.name);
    }
    expect(new Set(santasSeen.values()).size).toBe(4);

    // Outsider cannot read the reveal
    const outsiderRes = (await store.handler(
      ev('myAssignment', 'sub-stranger', { exchangeId }, 'stranger@example.com'),
    )) as { ok: boolean; error?: string; santa?: unknown };
    expect(outsiderRes.ok).toBe(false);
    expect(outsiderRes.santa).toBeUndefined();
    expect(outsiderRes.error).toBe('You are not in this game.');
  });

  it('rejects non-host members and non-members from ending or deleting data', async () => {
    const { store, exchangeId, players } = await setupFourPlayerDrawnGame();
    const nonHostMember = players[1];

    const memberEnd = (await store.handler(
      ev('endExchange', nonHostMember.sub, { exchangeId, revealSantas: true }, nonHostMember.email),
    )) as { ok: boolean; error?: string };
    expect(memberEnd.ok).toBe(false);
    expect(memberEnd.error).toBe('Only the host can end the game.');

    const strangerEnd = (await store.handler(
      ev('endExchange', 'sub-outsider', { exchangeId, revealSantas: true }, 'out@example.com'),
    )) as { ok: boolean; error?: string };
    expect(strangerEnd.ok).toBe(false);
    expect(strangerEnd.error).toBe('Only the host can end the game.');

    expect(store.db.exchanges.get(exchangeId)!.status).toBe('drawn');

    // Also test non-member host cannot read reveal once ended
    const store2 = createFakeStore();
    const start2 = (await store2.handler(
      ev('startExchange', 'host-only', { name: 'Host Watch', budgetAmount: 30, currency: 'USD' }, 'hw@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const ex2Id = start2.exchange.id;
    const code2 = start2.exchange.joinCode;
    for (const [idx, name] of ['P1', 'P2', 'P3'].entries()) {
      await store2.handler(ev('joinExchange', `u-${idx}`, { joinCode: code2, name, city: 'City' }, `u${idx}@example.com`));
    }
    await store2.handler(ev('drawAssignments', 'host-only', { exchangeId: ex2Id }, 'hw@example.com'));
    await store2.handler(ev('endExchange', 'host-only', { exchangeId: ex2Id, revealSantas: true }, 'hw@example.com'));

    const nonMemberHostView = (await store2.handler(
      ev('myAssignment', 'host-only', { exchangeId: ex2Id }, 'hw@example.com'),
    )) as { ok: boolean; error?: string; santa?: unknown };
    expect(nonMemberHostView.ok).toBe(false);
    expect(nonMemberHostView.santa).toBeUndefined();

    // Non-host and non-member cannot delete data even after end
    const memberDelete = (await store2.handler(
      ev('deleteExchangeData', 'u-0', { exchangeId: ex2Id }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(memberDelete.ok).toBe(false);
    expect(memberDelete.error).toBe('Only the host can delete game data.');

    const strangerDelete = (await store2.handler(
      ev('deleteExchangeData', 'stranger', { exchangeId: ex2Id }, 's@example.com'),
    )) as { ok: boolean; error?: string };
    expect(strangerDelete.ok).toBe(false);
    expect(strangerDelete.error).toBe('Only the host can delete game data.');
  });

  it('is idempotent when called twice and does not overwrite reveal or TTL', async () => {
    const { store, exchangeId, host } = await setupFourPlayerDrawnGame();

    const first = (await store.handler(
      ev('endExchange', host.sub, { exchangeId, revealSantas: false }, host.email),
    )) as { ok: boolean; revealSantas: boolean };
    expect(first.ok).toBe(true);
    expect(first.revealSantas).toBe(false);

    const writesBeforeSecond = store.getWriteCount();
    store.advanceSeconds(3600);

    const second = (await store.handler(
      ev('endExchange', host.sub, { exchangeId, revealSantas: true }, host.email),
    )) as { ok: boolean; alreadyEnded: boolean; revealSantas: boolean };

    expect(second.ok).toBe(true);
    expect(second.alreadyEnded).toBe(true);
    expect(second.revealSantas).toBe(false);
    expect(store.getWriteCount()).toBe(writesBeforeSecond);
  });

  it('rejects ending before the draw and locks all mutations after ending', async () => {
    const store = createFakeStore();
    const start = (await store.handler(
      ev('startExchange', 'host-1', { name: 'Early End', budgetAmount: 40, currency: 'AUD' }, 'h@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const exchangeId = start.exchange.id;
    const code = start.exchange.joinCode;

    // Open game cannot end
    const preDrawEnd = (await store.handler(
      ev('endExchange', 'host-1', { exchangeId, revealSantas: false }, 'h@example.com'),
    )) as { ok: boolean; error?: string };
    expect(preDrawEnd.ok).toBe(false);
    expect(preDrawEnd.error).toBe('Draw names before ending the game.');

    // End a real drawn game without reveal, then verify every locked action fails with "This game has ended."
    const { store: s2, exchangeId: id2, joinCode: code2, host, players } = await setupFourPlayerDrawnGame();
    const endRes = (await s2.handler(ev('endExchange', host.sub, { exchangeId: id2, revealSantas: false }, host.email))) as {
      ok: boolean;
    };
    expect(endRes.ok).toBe(true);

    // Reveal was NOT chosen -> santa stays null, receiver stays readable
    const bobView = (await s2.handler(
      ev('myAssignment', players[1].sub, { exchangeId: id2 }, players[1].email),
    )) as { ok: boolean; santa: unknown; receiver?: { name: string } };
    expect(bobView.ok).toBe(true);
    expect(bobView.santa).toBeNull();
    expect(bobView.receiver?.name).toBeTruthy();

    // Locked actions all reject cleanly with "This game has ended."
    const joinOld = (await s2.handler(
      ev('joinExchange', 'sub-late', { joinCode: code2, name: 'Latecomer' }, 'late@example.com'),
    )) as { ok: boolean; error?: string };
    expect(joinOld.ok).toBe(false);
    expect(joinOld.error).toBe('This game has ended.');

    const leaveLocked = (await s2.handler(
      ev('leaveExchange', players[1].sub, { exchangeId: id2 }, players[1].email),
    )) as { ok: boolean; error?: string };
    expect(leaveLocked.ok).toBe(false);
    expect(leaveLocked.error).toBe('This game has ended.');

    const banLocked = (await s2.handler(
      ev('setExclusions', players[1].sub, { exchangeId: id2, excludedEmails: [] }, players[1].email),
    )) as { ok: boolean; error?: string };
    expect(banLocked.ok).toBe(false);
    expect(banLocked.error).toBe('This game has ended.');

    const addWishLocked = (await s2.handler(
      ev('saveWishItem', players[1].sub, { exchangeId: id2, title: 'Socks' }, players[1].email),
    )) as { ok: boolean; error?: string };
    expect(addWishLocked.ok).toBe(false);
    expect(addWishLocked.error).toBe('This game has ended.');

    const existingWishId = Array.from(s2.db.wishlists.values()).find((w) => w.owner === players[1].sub)!.id;
    const editWishLocked = (await s2.handler(
      ev('saveWishItem', players[1].sub, { exchangeId: id2, id: existingWishId, title: 'Updated' }, players[1].email),
    )) as { ok: boolean; error?: string };
    expect(editWishLocked.ok).toBe(false);
    expect(editWishLocked.error).toBe('This game has ended.');

    const delWishLocked = (await s2.handler(
      ev('deleteWishItem', players[1].sub, { exchangeId: id2, id: existingWishId }, players[1].email),
    )) as { ok: boolean; error?: string };
    expect(delWishLocked.ok).toBe(false);
    expect(delWishLocked.error).toBe('This game has ended.');

    const drawLocked = (await s2.handler(
      ev('drawAssignments', host.sub, { exchangeId: id2 }, host.email),
    )) as { ok: boolean; error?: string };
    expect(drawLocked.ok).toBe(false);
    expect(drawLocked.error).toBe('This game has ended.');

    const removeLocked = (await s2.handler(
      ev('removePlayer', host.sub, { exchangeId: id2, participantId: 'any' }, host.email),
    )) as { ok: boolean; error?: string };
    expect(removeLocked.ok).toBe(false);
    expect(removeLocked.error).toBe('This game has ended.');

    // Verify helper for legacy exchanges missing status
    expect(resolveStatus({ status: null }, [])).toBe('open');
    expect(resolveStatus({ status: undefined }, [{ id: 'a-1' }])).toBe('drawn');
    expect(code.length).toBe(6);
  });

  it('host can immediately delete private game records after ending while rejecting pre-end deletion', async () => {
    const { store, exchangeId, joinCode, host, players } = await setupFourPlayerDrawnGame();

    const tooEarly = (await store.handler(
      ev('deleteExchangeData', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean; error?: string };
    expect(tooEarly.ok).toBe(false);
    expect(tooEarly.error).toBe('End the game before deleting its data.');

    await store.handler(ev('endExchange', host.sub, { exchangeId, revealSantas: true }, host.email));

    const delRes = (await store.handler(
      ev('deleteExchangeData', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean; dataDeleted: boolean };
    expect(delRes.ok).toBe(true);
    expect(delRes.dataDeleted).toBe(true);

    expect(store.db.assignments.size).toBe(0);
    expect(store.db.wishlists.size).toBe(0);
    expect(store.db.participants.size).toBe(0);

    const ex = store.db.exchanges.get(exchangeId)!;
    expect(ex.status).toBe('ended');
    expect(ex.dataDeleted).toBe(true);
    expect(ex.revealSantas).toBe(false);
    expect(ex.endedPlayerCount).toBe(4);

    // Join code remains blocked after deletion
    const lateJoin = (await store.handler(
      ev('joinExchange', 'sub-new', { joinCode, name: 'Newbie' }, 'new@example.com'),
    )) as { ok: boolean; error?: string };
    expect(lateJoin.ok).toBe(false);
    expect(lateJoin.error).toBe('This game has ended.');

    // Player view shows deleted state without any private assignment or reveal
    const viewAfterDelete = (await store.handler(
      ev('myAssignment', players[0].sub, { exchangeId }, players[0].email),
    )) as { ok: boolean; dataDeleted: boolean; drawn: boolean; santa: unknown };
    expect(viewAfterDelete.ok).toBe(true);
    expect(viewAfterDelete.dataDeleted).toBe(true);
    expect(viewAfterDelete.drawn).toBe(false);
    expect(viewAfterDelete.santa).toBeNull();
  });
});

describe('markCompleted completed-game protections', () => {
  it('rejects completion before the draw', async () => {
    const store = createFakeStore();
    const start = (await store.handler(
      ev('startExchange', 'host', { name: 'Open game', budgetAmount: 30, currency: 'AUD' }, 'host@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    expect(start.ok).toBe(true);
    await store.handler(
      ev('joinExchange', 'host', { joinCode: start.exchange.joinCode, name: 'Host', email: 'host@example.com' }, 'host@example.com'),
    );
    const res = (await store.handler(
      ev('markCompleted', 'host', { exchangeId: start.exchange.id }, 'host@example.com'),
    )) as { ok: boolean; error?: string };
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Names must be drawn before marking this game as completed.');
  });

  it('is idempotent when completed twice', async () => {
    const { store, exchangeId, host } = await setupFourPlayerDrawnGame();
    const first = (await store.handler(
      ev('markCompleted', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean };
    expect(first.ok).toBe(true);
    const second = (await store.handler(
      ev('markCompleted', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean; alreadyCompleted: boolean };
    expect(second.ok).toBe(true);
    expect(second.alreadyCompleted).toBe(true);
  });

  it('rejects non-members and attempts to complete someone else', async () => {
    const { store, exchangeId, host, players } = await setupFourPlayerDrawnGame();
    const mine = Array.from(store.db.participants.values()).find((p) => p.owner === host.sub)!;
    const nonMember = (await store.handler(
      ev('markCompleted', 'not-in-game', { exchangeId }, 'none@example.com'),
    )) as { ok: boolean; error?: string };
    expect(nonMember.error).toBe('You are not in this game.');

    const other = Array.from(store.db.participants.values()).find((p) => p.owner === players[1].sub)!;
    const rejected = (await store.handler(
      ev('markCompleted', host.sub, { exchangeId, participantId: other.id }, host.email),
    )) as { ok: boolean; error?: string };
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toBe('You can only mark your own membership as completed.');
    expect(mine.completed).not.toBe(true);
  });

  it('transfers the host when the host completes', async () => {
    const { store, exchangeId, host, players } = await setupFourPlayerDrawnGame();
    const res = (await store.handler(
      ev('markCompleted', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean; hostTransferred: boolean };
    expect(res.ok).toBe(true);
    expect(res.hostTransferred).toBe(true);
    expect(store.db.exchanges.get(exchangeId)?.hostOwner).toBe(players[1].sub);
  });

  it('ends on the last completion and sets TTL with an invalid join code', async () => {
    const { store, exchangeId, joinCode, host, players } = await setupFourPlayerDrawnGame();
    for (const player of [host, ...players.slice(1)]) {
      const res = (await store.handler(
        ev('markCompleted', player.sub, { exchangeId }, player.email),
      )) as { ok: boolean; ended: boolean };
      expect(res.ok).toBe(true);
    }
    const ex = store.db.exchanges.get(exchangeId)!;
    expect(ex.status).toBe('ended');
    expect(ex.joinCode).not.toBe(joinCode);
    expect(ex.joinCode.startsWith('ENDED:')).toBe(true);
    const expectedTtl = store.clock() + SEVEN_DAYS_SECONDS;
    for (const row of store.db.participants.values()) expect(row.ttl).toBe(expectedTtl);
  });

  it('lets a completed member join a new game', async () => {
    const first = await setupFourPlayerDrawnGame();
    await first.store.handler(
      ev('markCompleted', first.host.sub, { exchangeId: first.exchangeId }, first.host.email),
    );
    const second = await first.store.handler(
      ev('startExchange', first.host.sub, { name: 'Second game', budgetAmount: 40, currency: 'AUD' }, first.host.email),
    ) as { ok: boolean; exchange: { id: string; joinCode: string } };
    expect(second.ok).toBe(true);
    expect(second.exchange.id).not.toBe(first.exchangeId);
  });

  it('does not change assignments or wishlists when completing', async () => {
    const { store, exchangeId, host } = await setupFourPlayerDrawnGame();
    const assignmentBefore = Array.from(store.db.assignments.values()).map((row) => JSON.stringify(row));
    const wishBefore = Array.from(store.db.wishlists.values()).map((row) => JSON.stringify(row));
    await store.handler(ev('markCompleted', host.sub, { exchangeId }, host.email));
    expect(Array.from(store.db.assignments.values()).map((row) => JSON.stringify(row))).toEqual(assignmentBefore);
    expect(Array.from(store.db.wishlists.values()).map((row) => JSON.stringify(row))).toEqual(wishBefore);
  });

  it('does not let a drawn-game leave reduce active players below three', async () => {
    const { store, exchangeId, host, players } = await setupFourPlayerDrawnGame();
    await store.handler(ev('markCompleted', players[2].sub, { exchangeId }, players[2].email));
    const leave = (await store.handler(
      ev('leaveExchange', host.sub, { exchangeId }, host.email),
    )) as { ok: boolean; error?: string };
    expect(leave.ok).toBe(false);
    expect(leave.error).toBe('At least three active people are needed to keep a drawn game.');
  });
});

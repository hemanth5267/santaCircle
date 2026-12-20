import { describe, expect, it } from 'vitest';
import { drawSecretSanta, type DrawPair, type DrawPerson } from '../draw';
import { computeRepair, type RepairPair } from '../repair';
import {
  createSantaHandler,
  type AssignmentRecord,
  type ExchangeRecord,
  type LambdaEvent,
  type ParticipantRecord,
  type SantaDataClient,
  type WishlistItemRecord,
} from '../operations';

function p(id: string, email: string, banned: string[] = []): DrawPerson {
  return { participantId: id, email, excludedEmails: banned };
}

function makeGroup(count: number, bans: Record<number, number[]> = {}): DrawPerson[] {
  return Array.from({ length: count }, (_, i) => {
    const excluded = (bans[i] ?? []).map((targetIdx) => `p${targetIdx}@example.com`);
    return p(`p${i}`, `p${i}@example.com`, excluded);
  });
}

function assertValidMatching(people: DrawPerson[], pairs: DrawPair[]) {
  expect(pairs).toHaveLength(people.length);
  const byId = new Map(people.map((person) => [person.participantId, person]));
  const givers = new Set(pairs.map((pair) => pair.giverParticipantId));
  const receivers = new Set(pairs.map((pair) => pair.receiverParticipantId));

  expect(givers.size).toBe(people.length);
  expect(receivers.size).toBe(people.length);

  for (const person of people) {
    expect(givers.has(person.participantId)).toBe(true);
    expect(receivers.has(person.participantId)).toBe(true);
  }

  for (const pair of pairs) {
    expect(pair.giverParticipantId).not.toBe(pair.receiverParticipantId);
    const giver = byId.get(pair.giverParticipantId)!;
    const receiver = byId.get(pair.receiverParticipantId)!;
    expect(giver.excludedEmails).not.toContain(receiver.email);
  }
}

function applyRepair(
  droppedId: string,
  pairs: RepairPair[],
  changes: RepairPair[],
  deleteIds: string[],
): RepairPair[] {
  const changeMap = new Map(changes.map((c) => [c.giverParticipantId, c.receiverParticipantId]));
  const deleted = new Set(deleteIds);
  return pairs
    .filter((row) => !deleted.has(row.giverParticipantId) && row.giverParticipantId !== droppedId)
    .map((row) => ({
      giverParticipantId: row.giverParticipantId,
      receiverParticipantId: changeMap.get(row.giverParticipantId) ?? row.receiverParticipantId,
    }));
}

function createMockStore() {
  let seq = 1;
  let now = 1_766_000_000;
  let writeCount = 0;

  const exchanges = new Map<string, ExchangeRecord>();
  const participants = new Map<string, ParticipantRecord>();
  const wishlists = new Map<string, WishlistItemRecord>();
  const assignments = new Map<string, AssignmentRecord>();

  const client: SantaDataClient = {
    models: {
      Exchange: {
        get: async ({ id }) => ({ data: exchanges.get(id) ?? null }),
        list: async ({ filter }) => {
          const code = filter?.joinCode?.eq;
          const all = Array.from(exchanges.values());
          return { data: code ? all.filter((e) => e.joinCode === code) : all };
        },
        create: async (input) => {
          writeCount += 1;
          const id = `ex-${seq++}`;
          const row = { id, ...input } as ExchangeRecord;
          exchanges.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = exchanges.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as ExchangeRecord;
          exchanges.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = exchanges.get(id) ?? null;
          exchanges.delete(id);
          return { data: cur };
        },
      },
      Participant: {
        listParticipantsByExchange: async ({ exchangeId }) => ({
          data: Array.from(participants.values()).filter((row) => row.exchangeId === exchangeId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `part-${seq++}`;
          const row = { id, ...input } as ParticipantRecord;
          participants.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = participants.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as ParticipantRecord;
          participants.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = participants.get(id) ?? null;
          participants.delete(id);
          return { data: cur };
        },
      },
      WishlistItem: {
        listByParticipant: async ({ participantId }) => ({
          data: Array.from(wishlists.values()).filter((row) => row.participantId === participantId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `wish-${seq++}`;
          const row = { id, ...input } as WishlistItemRecord;
          wishlists.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = wishlists.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as WishlistItemRecord;
          wishlists.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = wishlists.get(id) ?? null;
          wishlists.delete(id);
          return { data: cur };
        },
      },
      Assignment: {
        listAssignmentsByExchange: async ({ exchangeId }) => ({
          data: Array.from(assignments.values()).filter((row) => row.exchangeId === exchangeId),
        }),
        create: async (input) => {
          writeCount += 1;
          const id = `asg-${seq++}`;
          const row = { id, ...input } as AssignmentRecord;
          assignments.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          writeCount += 1;
          const id = String(input.id);
          const cur = assignments.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as AssignmentRecord;
          assignments.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          writeCount += 1;
          const cur = assignments.get(id) ?? null;
          assignments.delete(id);
          return { data: cur };
        },
      },
    },
  };

  return {
    exchanges,
    participants,
    wishlists,
    assignments,
    getWriteCount: () => writeCount,
    handler: createSantaHandler(client, () => now),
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

describe('Part A.1: Draw validity across 500+ randomized runs per case', () => {
  const cases: Array<{ label: string; people: DrawPerson[] }> = [
    { label: '3 players, no bans', people: makeGroup(3) },
    { label: '4 players, 2 bans', people: makeGroup(4, { 0: [1], 2: [3] }) },
    { label: '5 players with mixed bans', people: makeGroup(5, { 0: [1, 2], 3: [4] }) },
    { label: '10 players with bans', people: makeGroup(10, { 0: [1, 2], 3: [4], 5: [6, 7], 8: [9] }) },
    {
      label: '20 players with bans',
      people: makeGroup(20, { 0: [1, 2], 5: [6, 7], 10: [11], 14: [15, 16], 18: [19] }),
    },
  ];

  for (const testCase of cases) {
    it(`maintains perfect derangement & ban compliance over 500 runs: ${testCase.label}`, () => {
      for (let run = 0; run < 500; run++) {
        const pairs = drawSecretSanta(testCase.people);
        expect(pairs).not.toBeNull();
        assertValidMatching(testCase.people, pairs!);
      }
    });
  }

  it('respects one-directional bans over 500 runs while allowing the reverse direction', () => {
    const people = makeGroup(4, { 0: [1] });
    let reverseObserved = 0;
    for (let run = 0; run < 500; run++) {
      const pairs = drawSecretSanta(people);
      expect(pairs).not.toBeNull();
      assertValidMatching(people, pairs!);
      const p1Row = pairs!.find((row) => row.giverParticipantId === 'p1')!;
      if (p1Row.receiverParticipantId === 'p0') reverseObserved += 1;
    }
    expect(reverseObserved).toBeGreaterThan(20);
  });

  it('enforces mutual bans in both directions across 500 runs', () => {
    const people = makeGroup(5, { 0: [1], 1: [0], 2: [3], 3: [2] });
    for (let run = 0; run < 500; run++) {
      const pairs = drawSecretSanta(people);
      expect(pairs).not.toBeNull();
      assertValidMatching(people, pairs!);
      for (const pair of pairs!) {
        expect(pair.giverParticipantId === 'p0' && pair.receiverParticipantId === 'p1').toBe(false);
        expect(pair.giverParticipantId === 'p1' && pair.receiverParticipantId === 'p0').toBe(false);
        expect(pair.giverParticipantId === 'p2' && pair.receiverParticipantId === 'p3').toBe(false);
        expect(pair.giverParticipantId === 'p3' && pair.receiverParticipantId === 'p2').toBe(false);
      }
    }
  });
});

describe('Part A.2: Impossible draws, < 3 players, and zero-save guarantees', () => {
  it('refuses fewer than 3 players (0, 1, 2) cleanly', async () => {
    expect(drawSecretSanta([])).toBeNull();
    expect(drawSecretSanta(makeGroup(1))).toBeNull();
    expect(drawSecretSanta(makeGroup(2))).toBeNull();

    const store = createMockStore();
    const start = (await store.handler(
      ev('startExchange', 'host', { name: 'Too Small', budgetAmount: 50, currency: 'AUD' }, 'h@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };

    for (const [idx, name] of ['Alice', 'Bob'].entries()) {
      await store.handler(
        ev('joinExchange', `u${idx}`, { joinCode: start.exchange.joinCode, name, city: 'Perth' }, `u${idx}@example.com`),
      );
    }

    const writesBefore = store.getWriteCount();
    const drawRes = (await store.handler(
      ev('drawAssignments', 'host', { exchangeId: start.exchange.id }, 'h@example.com'),
    )) as { ok: boolean; error?: string };

    expect(drawRes.ok).toBe(false);
    expect(drawRes.error).toBe('At least three people are needed to pick names.');
    expect(store.getWriteCount()).toBe(writesBefore);
    expect(store.assignments.size).toBe(0);
    expect(store.exchanges.get(start.exchange.id)!.status).toBe('open');
  });

  it('refuses 3-player game with 2 bans leaving no valid draw and saves nothing', async () => {
    // 2 bans in 3 players: u0->u1 and u1->u0 forces both u0 & u1 onto u2 -> impossible.
    // Also verify single player banning both others is impossible in drawSecretSanta.
    expect(drawSecretSanta(makeGroup(3, { 0: [1, 2] }))).toBeNull();
    expect(drawSecretSanta(makeGroup(3, { 0: [1], 1: [0] }))).toBeNull();

    const store = createMockStore();
    const start = (await store.handler(
      ev('startExchange', 'u0', { name: 'Trio Ban', budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exchangeId, joinCode } = start.exchange;

    for (const idx of [0, 1, 2]) {
      await store.handler(
        ev('joinExchange', `u${idx}`, { joinCode, name: `P${idx}`, city: 'Sydney' }, `u${idx}@example.com`),
      );
    }
    const tickEveryone = (await store.handler(
      ev('setExclusions', 'u0', { exchangeId, excludedEmails: ['u1@example.com', 'u2@example.com'] }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(tickEveryone.ok).toBe(false);

    const b1 = (await store.handler(
      ev('setExclusions', 'u0', { exchangeId, excludedEmails: ['u1@example.com'] }, 'u0@example.com'),
    )) as { ok: boolean };
    const b2 = (await store.handler(
      ev('setExclusions', 'u1', { exchangeId, excludedEmails: ['u0@example.com'] }, 'u1@example.com'),
    )) as { ok: boolean };
    expect(b1.ok).toBe(true);
    expect(b2.ok).toBe(true);

    const writesBefore = store.getWriteCount();
    const drawRes = (await store.handler(ev('drawAssignments', 'u0', { exchangeId }, 'u0@example.com'))) as {
      ok: boolean;
      error?: string;
    };

    expect(drawRes.ok).toBe(false);
    expect(drawRes.error).toBe('These restrictions make a draw impossible, remove a ban.');
    expect(store.getWriteCount()).toBe(writesBefore);
    expect(store.assignments.size).toBe(0);
    expect(store.exchanges.get(exchangeId)!.status).toBe('open');
  });

  it('refuses over-constrained 5-player Hall-violation case and preserves existing draws untouched', async () => {
    // Players 0, 1, 2 each ban {0, 1, 2}, leaving only {3, 4} as valid receivers for 3 givers -> impossible.
    const impossible5 = makeGroup(5, {
      0: [1, 2],
      1: [0, 2],
      2: [0, 1],
    });
    expect(drawSecretSanta(impossible5)).toBeNull();

    const store = createMockStore();
    const start = (await store.handler(
      ev('startExchange', 'u0', { name: 'Five Guard', budgetAmount: 60, currency: 'USD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exchangeId, joinCode } = start.exchange;

    for (const idx of [0, 1, 2, 3, 4]) {
      await store.handler(
        ev('joinExchange', `u${idx}`, { joinCode, name: `P${idx}`, city: 'NYC' }, `u${idx}@example.com`),
      );
    }
    await store.handler(ev('drawAssignments', 'u0', { exchangeId }, 'u0@example.com'));
    const snapshot = Array.from(store.assignments.values()).map((r) => ({ ...r }));
    const writesBefore = store.getWriteCount();

    const secondDraw = (await store.handler(ev('drawAssignments', 'u0', { exchangeId }, 'u0@example.com'))) as {
      ok: boolean;
      error?: string;
    };
    expect(secondDraw.ok).toBe(false);
    expect(secondDraw.error).toBe('Names are picked already.');
    expect(store.getWriteCount()).toBe(writesBefore);
    expect(Array.from(store.assignments.values())).toEqual(snapshot);
  });
});

describe('Part A.3: Randomness, join-order independence, and host independence', () => {
  it('produces varied valid matchings across repeated runs regardless of input order or host position', () => {
    const people = makeGroup(6, { 0: [1], 4: [5] });
    const reversed = [...people].reverse();

    const forwardSignatures = new Set<string>();
    const reverseSignatures = new Set<string>();

    for (let i = 0; i < 80; i++) {
      const m1 = drawSecretSanta(people)!;
      const m2 = drawSecretSanta(reversed)!;
      assertValidMatching(people, m1);
      assertValidMatching(reversed, m2);
      forwardSignatures.add(
        [...m1]
          .sort((a, b) => a.giverParticipantId.localeCompare(b.giverParticipantId))
          .map((r) => `${r.giverParticipantId}->${r.receiverParticipantId}`)
          .join(','),
      );
      reverseSignatures.add(
        [...m2]
          .sort((a, b) => a.giverParticipantId.localeCompare(b.giverParticipantId))
          .map((r) => `${r.giverParticipantId}->${r.receiverParticipantId}`)
          .join(','),
      );
    }

    expect(forwardSignatures.size).toBeGreaterThan(10);
    expect(reverseSignatures.size).toBeGreaterThan(10);
  });
});

describe('Part A.4: Dropout repair exhaustiveness, minimal changes, and edge cases', () => {
  for (const size of [4, 5, 10]) {
    it(`repairs every possible single-player dropout in a ${size}-player game with minimal changes`, () => {
      const people = makeGroup(size, size >= 5 ? { 0: [1], 2: [3] } : { 0: [1] });
      const changeCounts: number[] = [];

      // Run 20 valid random draws per group size and drop every single player
      for (let trial = 0; trial < 20; trial++) {
        const pairs = drawSecretSanta(people)!;
        expect(pairs).not.toBeNull();

        for (const dropped of people) {
          const repair = computeRepair(dropped.participantId, people, pairs);
          expect(repair).not.toBeNull();
          expect(repair!.changes.length).toBeGreaterThanOrEqual(1);
          expect(repair!.changes.length).toBeLessThanOrEqual(4);
          changeCounts.push(repair!.changes.length);

          const nextPeople = people.filter((item) => item.participantId !== dropped.participantId);
          const nextPairs = applyRepair(
            dropped.participantId,
            pairs,
            repair!.changes,
            repair!.deleteGiverParticipantIds,
          );
          assertValidMatching(nextPeople, nextPairs);
        }
      }

      const maxChanged = Math.max(...changeCounts);
      const avgChanged = changeCounts.reduce((a, b) => a + b, 0) / changeCounts.length;
      expect(maxChanged).toBeLessThanOrEqual(3);
      expect(avgChanged).toBeGreaterThanOrEqual(1);
      expect(avgChanged).toBeLessThan(2);
    });
  }

  it('handles banned direct splice with a 2-to-3 row swap, unrecoverable dropouts, host transfer, pre-draw leaves, and sequential repairs', async () => {
    // 1. Direct splice banned: p0 -> p1 -> p2 -> p3 -> p0, p0 bans p2 -> dropping p1 cannot do p0 -> p2
    const people5 = makeGroup(5, { 0: [2] });
    const cycle5: RepairPair[] = [
      { giverParticipantId: 'p0', receiverParticipantId: 'p1' },
      { giverParticipantId: 'p1', receiverParticipantId: 'p2' },
      { giverParticipantId: 'p2', receiverParticipantId: 'p3' },
      { giverParticipantId: 'p3', receiverParticipantId: 'p4' },
      { giverParticipantId: 'p4', receiverParticipantId: 'p0' },
    ];
    const r1 = computeRepair('p1', people5, cycle5);
    expect(r1).not.toBeNull();
    expect(r1!.changes.length).toBe(2);
    const repaired4 = applyRepair('p1', cycle5, r1!.changes, r1!.deleteGiverParticipantIds);
    assertValidMatching(
      people5.filter((x) => x.participantId !== 'p1'),
      repaired4,
    );

    // 2. Second dropout after a repair
    const remaining4People = people5.filter((x) => x.participantId !== 'p1');
    const r2 = computeRepair('p3', remaining4People, repaired4);
    expect(r2).not.toBeNull();
    const repaired3 = applyRepair('p3', repaired4, r2!.changes, r2!.deleteGiverParticipantIds);
    assertValidMatching(
      remaining4People.filter((x) => x.participantId !== 'p3'),
      repaired3,
    );

    // 3. Unrecoverable dropout leaves DB untouched
    const store = createMockStore();
    const start = (await store.handler(
      ev('startExchange', 'u0', { name: 'Repair Guard', budgetAmount: 50, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exId, joinCode } = start.exchange;
    for (const i of [0, 1, 2, 3]) {
      await store.handler(
        ev('joinExchange', `u${i}`, { joinCode, name: `P${i}`, city: 'Hobart' }, `u${i}@example.com`),
      );
    }
    // Ban u1 & u2 for u0 so if u3 drops out, u0 has nobody valid left
    await store.handler(
      ev('setExclusions', 'u0', { exchangeId: exId, excludedEmails: ['u1@example.com', 'u2@example.com'] }, 'u0@example.com'),
    );
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: exId }, 'u0@example.com'));
    const snapshot = Array.from(store.assignments.values()).map((a) => ({ ...a }));
    const failDrop = (await store.handler(ev('leaveExchange', 'u3', { exchangeId: exId }, 'u3@example.com'))) as {
      ok: boolean;
      error?: string;
    };
    expect(failDrop.ok).toBe(false);
    expect(Array.from(store.assignments.values())).toEqual(snapshot);

    // 4. Pre-draw dropout removes participant, wishes, and transfers host role
    const preStore = createMockStore();
    const s2 = (await preStore.handler(
      ev('startExchange', 'host-sub', { name: 'Pre-Draw Drop', budgetAmount: 30, currency: 'EUR' }, 'h@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    await preStore.handler(ev('joinExchange', 'host-sub', { joinCode: s2.exchange.joinCode, name: 'Host', city: 'Berlin' }, 'h@example.com'));
    await preStore.handler(ev('joinExchange', 'p2-sub', { joinCode: s2.exchange.joinCode, name: 'Friend', city: 'Paris' }, 'f@example.com'));
    await preStore.handler(ev('saveWishItem', 'host-sub', { exchangeId: s2.exchange.id, title: 'Book' }, 'h@example.com'));
    await preStore.handler(ev('setExclusions', 'host-sub', { exchangeId: s2.exchange.id, excludedEmails: ['f@example.com'] }, 'h@example.com'));
    const hostLeave = (await preStore.handler(ev('leaveExchange', 'host-sub', { exchangeId: s2.exchange.id }, 'h@example.com'))) as { ok: boolean };
    expect(hostLeave.ok).toBe(true);
    expect(preStore.wishlists.size).toBe(0);
    expect(preStore.participants.size).toBe(1);
    expect(preStore.exchanges.get(s2.exchange.id)!.hostOwner).toBe('p2-sub');
  });

  it('transfers host role safely when host drops out after draw in 4-player game', async () => {
    const store = createMockStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Host Drop Post Draw', budgetAmount: 50, currency: 'GBP' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    for (const i of [0, 1, 2, 3]) {
      await store.handler(
        ev('joinExchange', `u${i}`, { joinCode: s.exchange.joinCode, name: `P${i}`, city: 'London' }, `u${i}@example.com`),
      );
    }
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: s.exchange.id }, 'u0@example.com'));
    const res = (await store.handler(ev('leaveExchange', 'u0', { exchangeId: s.exchange.id }, 'u0@example.com'))) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(['u1', 'u2', 'u3']).toContain(store.exchanges.get(s.exchange.id)!.hostOwner);
    expect(store.assignments.size).toBe(3);
  });

  it('3-player drawn dropout leaves a clear minimum-players message', async () => {
      const store = createMockStore();
      const s = (await store.handler(
        ev('startExchange', 'u0', { name: 'Three Drop', budgetAmount: 50, currency: 'AUD' }, 'u0@example.com'),
      )) as { ok: boolean; exchange: { id: string; joinCode: string } };
      for (const i of [0, 1, 2]) {
        await store.handler(
          ev('joinExchange', `u${i}`, { joinCode: s.exchange.joinCode, name: `P${i}`, city: 'Adelaide' }, `u${i}@example.com`),
        );
      }
      await store.handler(ev('drawAssignments', 'u0', { exchangeId: s.exchange.id }, 'u0@example.com'));
      const res = (await store.handler(ev('leaveExchange', 'u2', { exchangeId: s.exchange.id }, 'u2@example.com'))) as {
        ok: boolean;
        error?: string;
      };
      expect(res.ok).toBe(false);
      expect(res.error?.toLowerCase()).toMatch(/three|2 players|too few/);
  });
});

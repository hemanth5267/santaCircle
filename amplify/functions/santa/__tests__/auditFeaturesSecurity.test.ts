import { describe, expect, it } from 'vitest';
import {
  createSantaHandler,
  type AssignmentRecord,
  type ExchangeRecord,
  type LambdaEvent,
  type ParticipantRecord,
  type SantaDataClient,
  type WishlistItemRecord,
} from '../operations';
import { safeExternalUrl } from '../../../../src/utils/url';

function createSecurityStore() {
  let seq = 1;
  const now = 1_766_000_000;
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
          const id = `ex-${seq++}`;
          const row = { id, ...input } as ExchangeRecord;
          exchanges.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          const id = String(input.id);
          const cur = exchanges.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as ExchangeRecord;
          exchanges.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          const cur = exchanges.get(id) ?? null;
          exchanges.delete(id);
          return { data: cur };
        },
      },
      Participant: {
        listParticipantsByExchange: async ({ exchangeId }) => ({
          data: Array.from(participants.values()).filter((p) => p.exchangeId === exchangeId),
        }),
        create: async (input) => {
          const id = `p-${seq++}`;
          const row = { id, ...input } as ParticipantRecord;
          participants.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          const id = String(input.id);
          const cur = participants.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as ParticipantRecord;
          participants.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          const cur = participants.get(id) ?? null;
          participants.delete(id);
          return { data: cur };
        },
      },
      WishlistItem: {
        listByParticipant: async ({ participantId }) => ({
          data: Array.from(wishlists.values()).filter((w) => w.participantId === participantId),
        }),
        create: async (input) => {
          const id = `w-${seq++}`;
          const row = { id, ...input } as WishlistItemRecord;
          wishlists.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          const id = String(input.id);
          const cur = wishlists.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as WishlistItemRecord;
          wishlists.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
          const cur = wishlists.get(id) ?? null;
          wishlists.delete(id);
          return { data: cur };
        },
      },
      Assignment: {
        listAssignmentsByExchange: async ({ exchangeId }) => ({
          data: Array.from(assignments.values()).filter((a) => a.exchangeId === exchangeId),
        }),
        create: async (input) => {
          const id = `a-${seq++}`;
          const row = { id, ...input } as AssignmentRecord;
          assignments.set(id, row);
          return { data: row };
        },
        update: async (input) => {
          const id = String(input.id);
          const cur = assignments.get(id);
          if (!cur) return { data: null, errors: [{ message: 'Not found' }] };
          const next = { ...cur, ...input } as AssignmentRecord;
          assignments.set(id, next);
          return { data: next };
        },
        delete: async ({ id }) => {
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
    handler: createSantaHandler(client, () => now),
  };
}

function ev(fieldName: string, sub: string, args: Record<string, unknown>, email?: string): LambdaEvent {
  return {
    fieldName,
    arguments: args,
    identity: { sub, claims: email ? { email } : undefined },
  };
}

describe('Part A.5-A.9 & Part B: Feature, Privacy, IDOR, and Validation Audit', () => {
  it('enforces dropout privacy: leaveExchange hides who dropped and bumps revision only for affected givers', async () => {
    const store = createSecurityStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'MultiCity', budgetAmount: 80, currency: 'EUR' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exId, joinCode } = s.exchange;

    const cities = ['Tokyo', 'Sydney', 'London', 'Toronto'];
    for (let i = 0; i < 4; i++) {
      await store.handler(
        ev('joinExchange', `u${i}`, { joinCode: `  ${joinCode.toLowerCase()} `, name: `P${i}`, city: cities[i] }, `u${i}@example.com`),
      );
    }
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: exId }, 'u0@example.com'));

    const beforeBySub = new Map<string, string>();
    for (const sub of ['u0', 'u1', 'u2']) {
      const pre = (await store.handler(ev('myAssignment', sub, { exchangeId: exId }, `${sub}@example.com`))) as {
        receiver: { name: string };
        revision: number;
      };
      expect(pre.revision).toBe(1);
      beforeBySub.set(sub, pre.receiver.name);
    }

    const leaveRes = (await store.handler(ev('leaveExchange', 'u3', { exchangeId: exId }, 'u3@example.com'))) as Record<
      string,
      unknown
    >;
    expect(leaveRes).toEqual({ ok: true });
    expect(JSON.stringify(leaveRes)).not.toContain('P3');

    let bumpedCount = 0;
    for (const sub of ['u0', 'u1', 'u2']) {
      const view = (await store.handler(ev('myAssignment', sub, { exchangeId: exId }, `${sub}@example.com`))) as {
        ok: boolean;
        revision: number;
        budgetAmount: number;
        currency: string;
        receiver: { name: string; city: string };
      };
      expect(view.ok).toBe(true);
      expect(view.budgetAmount).toBe(80);
      expect(view.currency).toBe('EUR');
      expect(cities.slice(0, 3)).toContain(view.receiver.city);
      const changed = view.receiver.name !== beforeBySub.get(sub);
      if (changed) {
        expect(view.revision).toBe(2);
        bumpedCount += 1;
      } else {
        expect(view.revision).toBe(1);
      }
    }
    expect(bumpedCount).toBeGreaterThanOrEqual(1);
    expect(bumpedCount).toBeLessThanOrEqual(3);
  });

  it('enforces join normalization, duplicates, wrong codes, and post-draw blocking', async () => {
    const store = createSecurityStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Join Rules', budgetAmount: 50, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exId, joinCode } = s.exchange;

    const wrong = (await store.handler(ev('joinExchange', 'u1', { joinCode: 'ZZZZZZ', name: 'Wrong' }, 'w@example.com'))) as {
      ok: boolean;
      error: string;
    };
    expect(wrong).toEqual({ ok: false, error: 'No game has that code.' });

    const first = (await store.handler(
      ev('joinExchange', 'u0', { joinCode: ` ${joinCode.toLowerCase()} `, name: 'Host', city: 'Berlin' }, 'u0@example.com'),
    )) as { ok: boolean; alreadyJoined?: boolean };
    expect(first.ok).toBe(true);
    expect(first.alreadyJoined).toBeUndefined();

    // Duplicate join by same sub returns alreadyJoined without adding second participant row
    const dup = (await store.handler(
      ev('joinExchange', 'u0', { joinCode, name: 'Host Again', city: 'Berlin' }, 'u0@example.com'),
    )) as { ok: boolean; alreadyJoined?: boolean };
    expect(dup).toEqual({ ok: true, exchangeId: exId, alreadyJoined: true });
    expect(store.participants.size).toBe(1);

    await store.handler(ev('joinExchange', 'u1', { joinCode, name: 'P1', city: 'Rome' }, 'u1@example.com'));
    await store.handler(ev('joinExchange', 'u2', { joinCode, name: 'P2', city: 'Oslo' }, 'u2@example.com'));
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: exId }, 'u0@example.com'));

    const postDraw = (await store.handler(ev('joinExchange', 'u3', { joinCode, name: 'Late', city: 'Lima' }, 'u3@example.com'))) as {
      ok: boolean;
      error: string;
    };
    expect(postDraw).toEqual({ ok: false, error: 'Names are picked already. No one new can join.' });
  });

  it('validates positive budget, allowed currencies, frontend safeExternalUrl, and server IDOR protections', async () => {
    const store = createSecurityStore();

    const badBudget = (await store.handler(
      ev('startExchange', 'u0', { name: 'Bad', budgetAmount: 0, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; error: string };
    expect(badBudget.ok).toBe(false);

    const badCurrency = (await store.handler(
      ev('startExchange', 'u0', { name: 'BadCur', budgetAmount: 25, currency: 'JPY' }, 'u0@example.com'),
    )) as { ok: boolean; error: string };
    expect(badCurrency.ok).toBe(false);

    // Frontend URL sanitizer blocks dangerous protocols
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalUrl('https://example.com/gift')).toBe('https://example.com/gift');
    expect(safeExternalUrl('example.com/gift')).toBe('https://example.com/gift');

    // Setup valid exchange for IDOR & cross-user tests
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'IDOR Check', budgetAmount: 45, currency: 'INR' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    const { id: exId, joinCode } = s.exchange;

    await store.handler(ev('joinExchange', 'u0', { joinCode, name: 'A', city: 'Mumbai' }, 'u0@example.com'));
    await store.handler(ev('joinExchange', 'u1', { joinCode, name: 'B', city: 'Delhi' }, 'u1@example.com'));
    await store.handler(ev('joinExchange', 'u2', { joinCode, name: 'C', city: 'Pune' }, 'u2@example.com'));

    const u0Wish = (await store.handler(
      ev('saveWishItem', 'u0', { exchangeId: exId, title: 'Tea set', link: 'https://example.com/tea' }, 'u0@example.com'),
    )) as { ok: boolean; id: string };
    expect(u0Wish.ok).toBe(true);

    // IDOR: u1 tries to edit or delete u0's wish by supplying u0's wish id
    const tamperEdit = (await store.handler(
      ev('saveWishItem', 'u1', { exchangeId: exId, id: u0Wish.id, title: 'Hacked' }, 'u1@example.com'),
    )) as { ok: boolean; error: string };
    expect(tamperEdit).toEqual({ ok: false, error: 'Wish item not found.' });

    const tamperDelete = (await store.handler(
      ev('deleteWishItem', 'u1', { exchangeId: exId, id: u0Wish.id }, 'u1@example.com'),
    )) as { ok: boolean; error: string };
    expect(tamperDelete).toEqual({ ok: false, error: 'Wish item not found.' });

    // Non-host u1 cannot start draw or remove player
    const nonHostDraw = (await store.handler(ev('drawAssignments', 'u1', { exchangeId: exId }, 'u1@example.com'))) as {
      ok: boolean;
      error: string;
    };
    expect(nonHostDraw).toEqual({ ok: false, error: 'Only the host can pick names.' });

    const u0ParticipantId = Array.from(store.participants.values()).find((p) => p.owner === 'u0')!.id;
    const nonHostRemove = (await store.handler(
      ev('removePlayer', 'u1', { exchangeId: exId, participantId: u0ParticipantId }, 'u1@example.com'),
    )) as { ok: boolean; error: string };
    expect(nonHostRemove).toEqual({ ok: false, error: 'Only the host can remove a player.' });

    // Non-member cannot read assignment after draw
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: exId }, 'u0@example.com'));
    const strangerRead = (await store.handler(
      ev('myAssignment', 'outsider', { exchangeId: exId }, 'out@example.com'),
    )) as { ok: boolean; error: string };
    expect(strangerRead).toEqual({ ok: false, error: 'You are not in this game.' });
  });

  it('myAssignment response does not expose the recipient email', async () => {
    const store = createSecurityStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Privacy Check', budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    await store.handler(
      ev('joinExchange', 'u0', { joinCode: s.exchange.joinCode, name: 'A', city: 'Mumbai' }, 'u0@example.com'),
    );
    await store.handler(
      ev('joinExchange', 'u1', { joinCode: s.exchange.joinCode, name: 'B', city: 'Delhi' }, 'u1@example.com'),
    );
    await store.handler(
      ev('joinExchange', 'u2', { joinCode: s.exchange.joinCode, name: 'C', city: 'Pune' }, 'u2@example.com'),
    );
    await store.handler(ev('drawAssignments', 'u0', { exchangeId: s.exchange.id }, 'u0@example.com'));

    const view = (await store.handler(
      ev('myAssignment', 'u0', { exchangeId: s.exchange.id }, 'u0@example.com'),
    )) as {
      ok: boolean;
      receiver?: { name?: string; city?: string; email?: string };
    };
    expect(view.ok).toBe(true);
    expect(view.receiver?.name).toBeTruthy();
    expect(view.receiver).not.toHaveProperty('email');
  });

  it('rejects unsafe javascript wish links', async () => {
    const store = createSecurityStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Link Guard', budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    await store.handler(ev('joinExchange', 'u0', { joinCode: s.exchange.joinCode, name: 'A' }, 'u0@example.com'));

    const badLink = (await store.handler(
      ev('saveWishItem', 'u0', { exchangeId: s.exchange.id, title: 'Gift', link: 'javascript:alert(1)' }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(badLink.ok).toBe(false);
    expect(badLink.error).toBe('Wish link must be an absolute http:// or https:// URL.');
  });

  it('accepts https wish links and a normal wish', async () => {
    const store = createSecurityStore();
    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Normal Game', budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    await store.handler(ev('joinExchange', 'u0', { joinCode: s.exchange.joinCode, name: 'A' }, 'u0@example.com'));

    const wish = (await store.handler(
      ev('saveWishItem', 'u0', { exchangeId: s.exchange.id, title: 'Coffee mug', link: 'https://example.com/gift', note: 'Small mug', price: 25 }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(wish.ok).toBe(true);
  });

  it('rejects over-length user fields', async () => {
    const store = createSecurityStore();
    const overLengthName = (await store.handler(
      ev('startExchange', 'u0', { name: 'A'.repeat(61), budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(overLengthName.ok).toBe(false);
    expect(overLengthName.error).toBe('Game name must be 60 characters or fewer.');

    const s = (await store.handler(
      ev('startExchange', 'u0', { name: 'Len Guard', budgetAmount: 40, currency: 'AUD' }, 'u0@example.com'),
    )) as { ok: boolean; exchange: { id: string; joinCode: string } };
    await store.handler(ev('joinExchange', 'u0', { joinCode: s.exchange.joinCode, name: 'A' }, 'u0@example.com'));

    const hugeWish = (await store.handler(
      ev('saveWishItem', 'u0', { exchangeId: s.exchange.id, title: 'A'.repeat(101) }, 'u0@example.com'),
    )) as { ok: boolean; error?: string };
    expect(hugeWish.ok).toBe(false);
    expect(hugeWish.error).toBe('Wish title must be 100 characters or fewer.');
  });
});

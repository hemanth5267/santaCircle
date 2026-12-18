import { describe, expect, it } from 'vitest';
import { computeRepair } from '../repair';
import type { DrawPerson } from '../draw';

function person(id: string, email: string, banned: string[] = []): DrawPerson {
  return { participantId: id, email, excludedEmails: banned };
}

describe('computeRepair', () => {
  it('splices the cycle with a single changed row when that is valid', () => {
    const people = [
      person('a', 'a@x.io'),
      person('b', 'b@x.io'),
      person('c', 'c@x.io'),
      person('d', 'd@x.io'),
    ];
    const pairs = [
      { giverParticipantId: 'a', receiverParticipantId: 'b' },
      { giverParticipantId: 'b', receiverParticipantId: 'c' },
      { giverParticipantId: 'c', receiverParticipantId: 'd' },
      { giverParticipantId: 'd', receiverParticipantId: 'a' },
    ];
    const repair = computeRepair('c', people, pairs);
    expect(repair).not.toBeNull();
    expect(repair!.deleteGiverParticipantIds).toEqual(['c']);
    expect(repair!.changes).toEqual([{ giverParticipantId: 'b', receiverParticipantId: 'd' }]);
  });

  it('rotates a small set of rows when the splice hits a ban', () => {
    // b must not give to d, so b -> d is illegal after c drops out.
    const people = [
      person('a', 'a@x.io'),
      person('b', 'b@x.io', ['d@x.io']),
      person('c', 'c@x.io'),
      person('d', 'd@x.io'),
    ];
    const pairs = [
      { giverParticipantId: 'a', receiverParticipantId: 'b' },
      { giverParticipantId: 'b', receiverParticipantId: 'c' },
      { giverParticipantId: 'c', receiverParticipantId: 'd' },
      { giverParticipantId: 'd', receiverParticipantId: 'a' },
    ];
    const repair = computeRepair('c', people, pairs);
    expect(repair).not.toBeNull();
    const changedRows = repair!.changes;
    expect(changedRows.length).toBeGreaterThan(0);
    expect(changedRows.length).toBeLessThan(people.length);
    // Every changed receiver is distinct and nobody gives to themselves.
    const receivers = changedRows.map((r) => r.receiverParticipantId);
    expect(new Set(receivers).size).toBe(receivers.length);
    for (const row of changedRows) {
      expect(row.giverParticipantId).not.toBe(row.receiverParticipantId);
      if (row.giverParticipantId === 'b') {
        expect(row.receiverParticipantId).not.toBe('d');
      }
    }
  });

  it('returns null when no valid repair exists, leaving the draw untouched', () => {
    // After d leaves, a can give to nobody: both other survivors are banned.
    const people = [
      person('a', 'a@x.io', ['b@x.io', 'c@x.io']),
      person('b', 'b@x.io'),
      person('c', 'c@x.io'),
      person('d', 'd@x.io'),
    ];
    const pairs = [
      { giverParticipantId: 'a', receiverParticipantId: 'd' },
      { giverParticipantId: 'b', receiverParticipantId: 'a' },
      { giverParticipantId: 'c', receiverParticipantId: 'b' },
      { giverParticipantId: 'd', receiverParticipantId: 'c' },
    ];
    const repair = computeRepair('d', people, pairs);
    expect(repair).toBeNull();
  });

  it('returns null when an unknown participant id is given', () => {
    const people = [person('a', 'a@x.io'), person('b', 'b@x.io'), person('c', 'c@x.io')];
    expect(computeRepair('zz', people, [])).toBeNull();
  });
});

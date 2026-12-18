import { describe, expect, it } from 'vitest';
import { drawSecretSanta, type DrawPerson } from '../draw';

function person(id: string, email: string, banned: string[] = []): DrawPerson {
  return { participantId: id, email, excludedEmails: banned };
}

describe('drawSecretSanta', () => {
  it('returns null for fewer than three people', () => {
    const people = [person('a', 'a@x.io'), person('b', 'b@x.io')];
    expect(drawSecretSanta(people)).toBeNull();
  });

  it('builds a perfect matching that respects one-directional bans', () => {
    const people = [
      person('a', 'a@x.io', ['b@x.io']),
      person('b', 'b@x.io', ['a@x.io']),
      person('c', 'c@x.io'),
      person('d', 'd@x.io', ['d@x.io']),
      person('e', 'e@x.io'),
    ];
    const pairs = drawSecretSanta(people);
    expect(pairs).not.toBeNull();
    const givers = pairs!.map((p) => p.giverParticipantId).sort();
    const receivers = pairs!.map((p) => p.receiverParticipantId).sort();
    expect(givers).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(receivers).toEqual(['a', 'b', 'c', 'd', 'e']);
    for (const pair of pairs!) {
      expect(pair.giverParticipantId).not.toBe(pair.receiverParticipantId);
      const giver = people.find((p) => p.participantId === pair.giverParticipantId)!;
      const receiver = people.find((p) => p.participantId === pair.receiverParticipantId)!;
      expect(giver.excludedEmails).not.toContain(receiver.email);
    }
  });

  it('keeps the reverse direction legal when a ban is one-directional', () => {
    // a must not give to b; b giving to a stays allowed.
    const people = [
      person('a', 'a@x.io', ['b@x.io']),
      person('b', 'b@x.io'),
      person('c', 'c@x.io'),
    ];
    const pairs = drawSecretSanta(people);
    expect(pairs).not.toBeNull();
    const aRow = pairs!.find((p) => p.giverParticipantId === 'a')!;
    expect(aRow.receiverParticipantId).not.toBe('b');
    // One of the two directions b/a must exist somewhere in the cycle.
    const bRow = pairs!.find((p) => p.giverParticipantId === 'b')!;
    expect(['a', 'c']).toContain(bRow.receiverParticipantId);
  });

  it('returns null when bans make every matching impossible', () => {
    const people = [
      person('a', 'a@x.io', ['b@x.io', 'c@x.io', 'd@x.io']),
      person('b', 'b@x.io'),
      person('c', 'c@x.io'),
      person('d', 'd@x.io'),
    ];
    expect(drawSecretSanta(people)).toBeNull();
  });
});

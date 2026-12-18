/**
 * Server-side Secret Santa draw.
 *
 * Ban semantics: ONE-DIRECTIONAL. A ban stored on person P (their
 * excludedEmails list) means "P must not GIVE to that person". It does not
 * stop that person giving to P. Ticking is therefore directional, and both
 * partners ticking each other is what makes a mutual pair off-limits.
 */

export type DrawPerson = {
  participantId: string;
  email: string;
  excludedEmails: string[];
};

export type DrawPair = {
  giverParticipantId: string;
  receiverParticipantId: string;
};

export function isBanned(giver: DrawPerson, receiver: DrawPerson): boolean {
  if (giver.participantId === receiver.participantId) return false; // self is handled by the matcher
  return giver.excludedEmails.includes(receiver.email);
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function canGive(giver: DrawPerson, receiver: DrawPerson): boolean {
  if (giver.participantId === receiver.participantId) return false;
  if (giver.email === receiver.email) return false;
  return !isBanned(giver, receiver);
}

// One randomized backtracking pass over a shuffled receiver order.
function attempt(givers: DrawPerson[], receivers: DrawPerson[]): (string | null)[] | null {
  const taken: boolean[] = receivers.map(() => false);
  const match: (string | null)[] = givers.map(() => null);

  const place = (index: number): boolean => {
    if (index === givers.length) return true;
    for (let r = 0; r < receivers.length; r++) {
      if (taken[r]) continue;
      if (!canGive(givers[index], receivers[r])) continue;
      taken[r] = true;
      match[index] = receivers[r].participantId;
      if (place(index + 1)) return true;
      taken[r] = false;
      match[index] = null;
    }
    return false;
  };

  return place(0) ? match : null;
}

/**
 * Returns a perfect matching: every person gives once and receives once,
 * nobody gives to themselves, and every (directional) ban is respected.
 * Returns null when the bans make any valid draw impossible.
 */
export function drawSecretSanta(people: DrawPerson[]): DrawPair[] | null {
  if (people.length < 3) return null;
  for (let tryIndex = 0; tryIndex < 400; tryIndex++) {
    const givers = shuffle(people);
    const receivers = shuffle(people);
    const match = attempt(givers, receivers);
    if (match) {
      return givers.map((giver, i) => ({
        giverParticipantId: giver.participantId,
        receiverParticipantId: match[i]!,
      }));
    }
  }
  return null;
}

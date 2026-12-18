export type DrawPerson = {
  participantId: string;
  email: string;
  excludedEmails: string[];
};

export type DrawPair = {
  giverParticipantId: string;
  receiverParticipantId: string;
};

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A pair is off-limits when either side listed the other.
function forbidden(giver: DrawPerson, receiver: DrawPerson): boolean {
  if (giver.participantId === receiver.participantId) return true;
  if (giver.email === receiver.email) return true;
  if (giver.excludedEmails.includes(receiver.email)) return true;
  if (receiver.excludedEmails.includes(giver.email)) return true;
  return false;
}

// Try one greedy pass with backtracking over a shuffled receiver order.
function attempt(givers: DrawPerson[], receivers: DrawPerson[]): (string | null)[] | null {
  const taken: boolean[] = receivers.map(() => false);
  const match: (string | null)[] = givers.map(() => null);

  const place = (index: number): boolean => {
    if (index === givers.length) return true;
    for (let r = 0; r < receivers.length; r++) {
      if (taken[r]) continue;
      if (forbidden(givers[index], receivers[r])) continue;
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
 * Returns a valid assignment (each person gives once, receives once, no
 * self-pairs, no forbidden pairs), or null when the exclusions make any
 * valid draw impossible.
 */
export function drawSecretSanta(people: DrawPerson[]): DrawPair[] | null {
  if (people.length < 3) return null;
  for (let tryIndex = 0; tryIndex < 200; tryIndex++) {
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

/**
 * Minimal-change repair after a player drops out of an already-drawn game.
 *
 * The draw is a single giving cycle. The dropped person D sat between two
 * neighbours: G (who gave to D) and R (who D gave to). Removing D leaves a
 * gap G -> ? -> R, so the preferred repair is the splice G -> R, which
 * changes exactly one assignment row. When the splice breaks a rule (a ban,
 * or G = R), we search for the smallest set of other givers whose receivers
 * can be rotated so that every rule still holds, changing as few rows as
 * possible. If nothing valid exists, the repair is impossible and the draw
 * must stay unchanged.
 */

import { isBanned, type DrawPerson } from './draw';

export type RepairPair = {
  giverParticipantId: string;
  receiverParticipantId: string;
};

export type RepairResult = {
  /** Rows whose receiver changes; every other row keeps its receiver. */
  changes: RepairPair[];
  /** Rows to delete outright: the dropped player's own giving row. */
  deleteGiverParticipantIds: string[];
};

export function computeRepair(
  droppedParticipantId: string,
  people: DrawPerson[],
  currentPairs: RepairPair[],
): RepairResult | null {
  const dropped = people.find((p) => p.participantId === droppedParticipantId);
  if (!dropped) return null;

  const byId = new Map(people.map((p) => [p.participantId, p]));
  const survivors = people.filter((p) => p.participantId !== droppedParticipantId);
  if (survivors.length < 3) return null;

  // Rows untouched by the drop never change and are not returned.
  const droppedRow = currentPairs.find((p) => p.giverParticipantId === droppedParticipantId);
  const pointingAtDropped = currentPairs.find(
    (p) => p.receiverParticipantId === droppedParticipantId && p.giverParticipantId !== droppedParticipantId,
  );
  if (!droppedRow || !pointingAtDropped) return null;

  const giverG = byId.get(pointingAtDropped.giverParticipantId);
  const receiverR = byId.get(droppedRow.receiverParticipantId);
  if (!giverG || !receiverR) return null;

  const givesOk = (giverId: string, receiverId: string): boolean => {
    const giver = byId.get(giverId);
    const receiver = byId.get(receiverId);
    if (!giver || !receiver) return false;
    if (giver.participantId === receiver.participantId) return false;
    return !isBanned(giver, receiver);
  };

  // Case 1: the single-row splice G -> R.
  if (giverG.participantId !== receiverR.participantId && givesOk(giverG.participantId, receiverR.participantId)) {
    return {
      changes: [{ giverParticipantId: giverG.participantId, receiverParticipantId: receiverR.participantId }],
      deleteGiverParticipantIds: [droppedParticipantId],
    };
  }

  // Case 2: rotate receivers among G plus the smallest set of other givers.
  // Candidate receivers are everyone the chosen givers could end up giving to.
  const candidateGivers = survivors.filter((p) => p.participantId !== giverG.participantId);
  const order = [giverG.participantId, ...candidateGivers.map((p) => p.participantId)];

  // Try subsets of increasing size k (G plus k-1 other givers, k >= 2).
  for (let k = 2; k <= Math.min(4, order.length); k++) {
    const others = order.slice(1);
    const chosen: string[] = [];
    const trySubset = (start: number, depth: number): RepairResult | null => {
      if (chosen.length === k - 1) {
        const givers = [giverG.participantId, ...chosen];
        // Receivers the changed rows may redistribute among themselves:
        // their current receivers (minus the dropped one) plus R.
        const pool = [
          ...new Set(
            givers
              .map((id) => receiverOf(currentPairs, id))
              .filter((r): r is string => r !== null && r !== droppedParticipantId)
              .concat(receiverR.participantId),
          ),
        ];
        const result = assignSubset(givers, pool, currentPairs, givesOk);
        if (result) return { changes: result, deleteGiverParticipantIds: [droppedParticipantId] };
        return null;
      }
      for (let i = start; i <= others.length - (k - 1 - chosen.length); i++) {
        chosen.push(others[i]);
        const found = trySubset(i + 1, depth + 1);
        if (found) return found;
        chosen.pop();
      }
      return null;
    };
    const found = trySubset(0, 0);
    if (found) return found;
  }

  return null;
}

function receiverOf(pairs: RepairPair[], giverParticipantId: string): string | null {
  return pairs.find((p) => p.giverParticipantId === giverParticipantId)?.receiverParticipantId ?? null;
}

/**
 * Assign a distinct receiver from `pool` to every giver in `givers`, keeping
 * every other row untouched and valid, and changing as few rows as possible.
 * `pool` always contains R (the receiver that lost its giver), so a valid
 * assignment restores the cycle: R receives from someone in `givers`.
 */
function assignSubset(
  givers: string[],
  pool: string[],
  currentPairs: RepairPair[],
  givesOk: (giverId: string, receiverId: string) => boolean,
): RepairPair[] | null {
  // Only rows whose giver is in `givers` may change. Everyone else keeps
  // their receiver, and those receivers are absent from `pool` already.
  const available = pool;

  let best: RepairPair[] | null = null;
  let bestChanges = Number.POSITIVE_INFINITY;

  const used = new Set<string>();
  const picked: string[] = [];

  const search = (index: number): void => {
    if (index === givers.length) {
      const proposal = givers.map((giverId, i) => ({
        giverParticipantId: giverId,
        receiverParticipantId: picked[i],
      }));
      const changedCount = proposal.filter(
        (row) => receiverOf(currentPairs, row.giverParticipantId) !== row.receiverParticipantId,
      ).length;
      if (changedCount < bestChanges) {
        bestChanges = changedCount;
        best = proposal;
      }
      return;
    }
    for (const receiver of available) {
      if (used.has(receiver)) continue;
      if (!givesOk(givers[index], receiver)) continue;
      used.add(receiver);
      picked.push(receiver);
      search(index + 1);
      picked.pop();
      used.delete(receiver);
    }
  };

  search(0);
  return best;
}

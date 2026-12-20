import type { Schema } from '../../data/resource';
import { drawSecretSanta, type DrawPerson } from './draw';
import { computeRepair } from './repair';

const CURRENCIES = ['AUD', 'USD', 'INR', 'EUR', 'GBP'];
export const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

export type LambdaEvent = {
  fieldName?: string;
  arguments?: Record<string, unknown>;
  identity?: { sub?: string; username?: string; claims?: Record<string, string> };
};

export type ExchangeStatus = 'open' | 'drawn' | 'ended';

export type ExchangeRecord = Schema['Exchange']['type'];
export type ParticipantRecord = Schema['Participant']['type'];
export type AssignmentRecord = Schema['Assignment']['type'];
export type WishlistItemRecord = Schema['WishlistItem']['type'];

type ModelError = { message: string };
type SingleResult<T> = Promise<{ data: T | null | undefined; errors?: ModelError[] | null }>;
type ListResult<T> = Promise<{ data: Array<T | null | undefined>; errors?: ModelError[] | null }>;

export interface SantaDataClient {
  models: {
    Exchange: {
      get: (args: { id: string }) => SingleResult<ExchangeRecord>;
      list: (args: { filter?: { joinCode?: { eq?: string } } }) => ListResult<ExchangeRecord>;
      create: (input: Record<string, unknown>) => SingleResult<ExchangeRecord>;
      update: (input: Record<string, unknown>) => SingleResult<ExchangeRecord>;
      delete: (args: { id: string }) => SingleResult<ExchangeRecord>;
    };
    Participant: {
      listParticipantsByExchange: (args: { exchangeId: string }) => ListResult<ParticipantRecord>;
      create: (input: Record<string, unknown>) => SingleResult<ParticipantRecord>;
      update: (input: Record<string, unknown>) => SingleResult<ParticipantRecord>;
      delete: (args: { id: string }) => SingleResult<ParticipantRecord>;
    };
    WishlistItem: {
      listByParticipant: (args: { participantId: string }) => ListResult<WishlistItemRecord>;
      create: (input: Record<string, unknown>) => SingleResult<WishlistItemRecord>;
      update: (input: Record<string, unknown>) => SingleResult<WishlistItemRecord>;
      delete: (args: { id: string }) => SingleResult<WishlistItemRecord>;
    };
    Assignment: {
      listAssignmentsByExchange: (args: { exchangeId: string }) => ListResult<AssignmentRecord>;
      create: (input: Record<string, unknown>) => SingleResult<AssignmentRecord>;
      update: (input: Record<string, unknown>) => SingleResult<AssignmentRecord>;
      delete: (args: { id: string }) => SingleResult<AssignmentRecord>;
    };
  };
}

function asList<T>(data: Array<T | null | undefined>): T[] {
  return data.filter((item): item is T => item != null);
}

function subOf(event: LambdaEvent): string {
  return event.identity?.sub ?? event.identity?.username ?? '';
}

function emailOf(event: LambdaEvent, fallback: unknown): string {
  const claimed = event.identity?.claims?.['email'];
  if (typeof claimed === 'string' && claimed.length > 0) return claimed;
  return typeof fallback === 'string' ? fallback : '';
}

function arg(event: LambdaEvent, name: string): string {
  const value = event.arguments?.[name];
  return typeof value === 'string' ? value : '';
}

function argNumber(event: LambdaEvent, name: string): number {
  const value = event.arguments?.[name];
  return typeof value === 'number' ? value : 0;
}

function wishPriceValue(event: LambdaEvent): { value: number | null; invalid: boolean } {
  const value = event.arguments?.price;
  if (value === undefined || value === null || value === '') {
    return { value: null, invalid: false };
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { value: null, invalid: true };
  }
  return { value, invalid: false };
}

function overLengthError(field: string, value: string, maxLength: number): string | null {
  return value.length > maxLength ? `${field} must be ${maxLength} characters or fewer.` : null;
}

function wishLinkValue(raw: string): { value: string | null; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, error: null };
  if (trimmed.length > 500) {
    return { value: null, error: 'Wish link must be 500 characters or fewer.' };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return { value: null, error: 'Wish link must be an absolute http:// or https:// URL.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
      || !parsed.hostname
    ) {
      return { value: null, error: 'Wish link must be an absolute http:// or https:// URL.' };
    }
    return { value: parsed.toString(), error: null };
  } catch {
    return { value: null, error: 'Wish link must be an absolute http:// or https:// URL.' };
  }
}

function argBoolean(event: LambdaEvent, name: string): boolean {
  return event.arguments?.[name] === true;
}

function argStringArray(event: LambdaEvent, name: string): string[] {
  const value = event.arguments?.[name];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function newJoinCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function validDate(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function invalidateJoinCode(joinCode: string): string {
  return joinCode.startsWith('ENDED:') ? joinCode : `ENDED:${joinCode}`;
}

export function resolveStatus(
  exchange: Pick<ExchangeRecord, 'status'>,
  assignments: Pick<AssignmentRecord, 'id'>[],
): ExchangeStatus {
  if (exchange.status === 'ended') return 'ended';
  if (exchange.status === 'drawn') return 'drawn';
  if (exchange.status === 'open') return 'open';
  // Legacy exchanges without a status field derive state from whether assignments exist.
  return assignments.length > 0 ? 'drawn' : 'open';
}

function emailsOf(p: ParticipantRecord): string[] {
  return (p.excludedEmails ?? []).filter((e): e is string => typeof e === 'string');
}

function toDrawPeople(participants: ParticipantRecord[]): DrawPerson[] {
  return participants.map((p) => ({
    participantId: p.id,
    email: p.email,
    excludedEmails: emailsOf(p),
  }));
}

function assignmentFieldsFor(
  exchangeId: string,
  giver: ParticipantRecord,
  receiver: ParticipantRecord,
  revision: number,
) {
  return {
    exchangeId,
    giverParticipantId: giver.id,
    receiverParticipantId: receiver.id,
    receiverName: receiver.name,
    receiverCity: receiver.city ?? '',
    receiverEmail: receiver.email,
    giverOwners: [giver.owner],
    revision,
  };
}

function wishlistJson(rows: WishlistItemRecord[]) {
  return rows.map((row) => ({
    title: row.title,
    link: row.link,
    note: row.note,
    price: row.price,
  }));
}

export function createSantaHandler(
  client: SantaDataClient,
  nowSeconds: () => number = () => Math.floor(Date.now() / 1000),
) {
  async function listParticipants(exchangeId: string): Promise<ParticipantRecord[]> {
    const { data, errors } = await client.models.Participant.listParticipantsByExchange({ exchangeId });
    if (errors?.length) throw new Error(errors.map((e) => e.message).join('; '));
    return asList<ParticipantRecord>(data);
  }

  async function listAssignments(exchangeId: string): Promise<AssignmentRecord[]> {
    const { data, errors } = await client.models.Assignment.listAssignmentsByExchange({ exchangeId });
    if (errors?.length) throw new Error(errors.map((e) => e.message).join('; '));
    return asList<AssignmentRecord>(data);
  }

  async function listWishlist(participantId: string): Promise<WishlistItemRecord[]> {
    const { data, errors } = await client.models.WishlistItem.listByParticipant({ participantId });
    if (errors?.length) throw new Error(errors.map((e) => e.message).join('; '));
    return asList<WishlistItemRecord>(data);
  }

  async function deleteWishlistOf(participantId: string): Promise<void> {
    for (const item of await listWishlist(participantId)) {
      await client.models.WishlistItem.delete({ id: item.id });
    }
  }

  async function getExchange(exchangeId: string): Promise<ExchangeRecord | null> {
    const { data, errors } = await client.models.Exchange.get({ id: exchangeId });
    if (errors?.length) throw new Error(errors.map((e) => e.message).join('; '));
    return data ?? null;
  }

  function addMemberOwner(exchange: ExchangeRecord, owner: string): string[] {
    return Array.from(new Set([...(exchange.memberOwners ?? []), owner]));
  }

  function removeMemberOwner(exchange: ExchangeRecord, owner: string): string[] {
    return (exchange.memberOwners ?? []).filter((memberOwner) => memberOwner !== owner);
  }

  function sortEarliestFirst(rows: ParticipantRecord[]): ParticipantRecord[] {
    return [...rows].sort((a, b) => {
      const ta = a.createdAt ?? '';
      const tb = b.createdAt ?? '';
      if (ta !== tb) return ta.localeCompare(tb);
      return a.id.localeCompare(b.id);
    });
  }

  async function finalizeEndedExchange(
    exchange: ExchangeRecord,
    participants: ParticipantRecord[],
    assignments: AssignmentRecord[],
    now: number,
    revealSantas: boolean,
  ): Promise<{ ok: true; ttl: number } | { ok: false; error: string }> {
    const ttl = now + SEVEN_DAYS_SECONDS;

    // Mark assignments, wishlists, bans & membership records for 7-day DynamoDB TTL cleanup.
    for (const row of assignments) {
      const res = await client.models.Assignment.update({ id: row.id, ttl });
      if (res.errors?.length) {
        return { ok: false, error: res.errors.map((e) => e.message).join('; ') };
      }
    }
    for (const member of participants) {
      for (const wish of await listWishlist(member.id)) {
        const res = await client.models.WishlistItem.update({ id: wish.id, ttl });
        if (res.errors?.length) {
          return { ok: false, error: res.errors.map((e) => e.message).join('; ') };
        }
      }
      const res = await client.models.Participant.update({ id: member.id, ttl });
      if (res.errors?.length) {
        return { ok: false, error: res.errors.map((e) => e.message).join('; ') };
      }
    }

    const updatedExchange = await client.models.Exchange.update({
      id: exchange.id,
      status: 'ended',
      revealSantas,
      endedAt: new Date(now * 1000).toISOString(),
      endedPlayerCount: participants.length,
      dataDeleted: false,
      joinCode: invalidateJoinCode(exchange.joinCode),
    });
    if (updatedExchange.errors?.length) {
      return { ok: false, error: updatedExchange.errors.map((e) => e.message).join('; ') };
    }

    return { ok: true, ttl };
  }

  async function findExchangeByCode(code: string): Promise<ExchangeRecord | null> {
    const active = await client.models.Exchange.list({ filter: { joinCode: { eq: code } } });
    if (active.errors?.length) throw new Error(active.errors.map((e) => e.message).join('; '));
    const foundActive = active.data?.filter(Boolean)[0];
    if (foundActive) return foundActive;

    const ended = await client.models.Exchange.list({
      filter: { joinCode: { eq: invalidateJoinCode(code) } },
    });
    if (ended.errors?.length) throw new Error(ended.errors.map((e) => e.message).join('; '));
    return ended.data?.filter(Boolean)[0] ?? null;
  }

  return async (event: LambdaEvent) => {
    try {
      const sub = subOf(event);
      if (!sub) return { ok: false, error: 'You must be signed in.' };

      switch (event.fieldName) {
        case 'startExchange': {
          const name = arg(event, 'name').trim();
          const budgetAmount = Math.round(argNumber(event, 'budgetAmount'));
          const currency = arg(event, 'currency').trim().toUpperCase();
          const exchangeDate = validDate(arg(event, 'exchangeDate').trim());
          if (!name) return { ok: false, error: 'Type a game name.' };
          if (budgetAmount <= 0) return { ok: false, error: 'Type a money limit above zero.' };
          if (!CURRENCIES.includes(currency)) {
            return { ok: false, error: `Pick one of these money types: ${CURRENCIES.join(', ')}.` };
          }
          const nameLengthError = overLengthError('Game name', name, 60);
          if (nameLengthError) return { ok: false, error: nameLengthError };
          const created = await client.models.Exchange.create({
            name,
            budgetAmount,
            currency,
            exchangeDate: exchangeDate ?? '',
            joinCode: newJoinCode(),
            status: 'open',
            revealSantas: false,
            dataDeleted: false,
            hostOwner: sub,
            memberOwners: [sub],
          });
          if (created.errors?.length) {
            return { ok: false, error: created.errors.map((e) => e.message).join('; ') };
          }
          return {
            ok: true,
            isHost: true,
            exchange: {
              id: created.data?.id,
              name,
              budgetAmount,
              currency,
              exchangeDate,
              joinCode: created.data?.joinCode,
              status: 'open',
            },
          };
        }

        case 'joinExchange': {
          const joinCode = arg(event, 'joinCode').trim().toUpperCase();
          const name = arg(event, 'name').trim();
          const city = arg(event, 'city').trim();
          const email = emailOf(event, event.arguments?.email).trim().toLowerCase();
          if (joinCode.length !== 6) return { ok: false, error: 'The code has six letters or numbers.' };
          if (!name) return { ok: false, error: 'Type your name.' };
          const nameLengthError = overLengthError('Display name', name, 50);
          if (nameLengthError) return { ok: false, error: nameLengthError };
          const cityLengthError = overLengthError('City', city, 60);
          if (cityLengthError) return { ok: false, error: cityLengthError };
          if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            return { ok: false, error: 'Your account email looks wrong. Sign in again.' };
          }

          const exchange = await findExchangeByCode(joinCode);
          if (!exchange) return { ok: false, error: 'No game has that code.' };

          const assignments = await listAssignments(exchange.id);
          const status = resolveStatus(exchange, assignments);
          if (status === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }
          if (status !== 'open') {
            return { ok: false, error: 'Names are picked already. No one new can join.' };
          }

          const participants = await listParticipants(exchange.id);
          if (participants.some((p) => p.owner === sub)) {
            await client.models.Exchange.update({
              id: exchange.id,
              memberOwners: addMemberOwner(exchange, sub),
            });
            return { ok: true, exchangeId: exchange.id, alreadyJoined: true };
          }
          if (participants.some((p) => p.email === email)) {
            return { ok: false, error: 'Someone already joined with this email. Sign in as them.' };
          }
          const participant = await client.models.Participant.create({
            exchangeId: exchange.id,
            name,
            city,
            email,
            owner: sub,
            excludedEmails: [],
          });
          if (participant.errors?.length) {
            return { ok: false, error: participant.errors.map((e) => e.message).join('; ') };
          }
          await client.models.Exchange.update({
            id: exchange.id,
            memberOwners: addMemberOwner(exchange, sub),
          });
          return { ok: true, exchangeId: exchange.id, participantId: participant.data?.id };
        }

        case 'setExclusions': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          const status = resolveStatus(exchange, await listAssignments(exchangeId));
          if (status === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }

          const excludedEmails = argStringArray(event, 'excludedEmails')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
          const participants = await listParticipants(exchangeId);
          const mine = participants.find((p) => p.owner === sub);
          if (!mine) return { ok: false, error: 'Join the game first.' };
          const invalid = excludedEmails.filter((e) => !participants.some((p) => p.email === e));
          if (invalid.length > 0) {
            return { ok: false, error: `These people are not in the game: ${invalid.join(', ')}` };
          }
          if (excludedEmails.length >= participants.length - 1) {
            return { ok: false, error: 'You ticked everyone. Untick someone so names can be picked.' };
          }
          const updated = await client.models.Participant.update({ id: mine.id, excludedEmails });
          if (updated.errors?.length) {
            return { ok: false, error: updated.errors.map((e) => e.message).join('; ') };
          }
          return { ok: true, excludedEmails };
        }

        case 'removePlayer': {
          const exchangeId = arg(event, 'exchangeId');
          const participantId = arg(event, 'participantId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (exchange.hostOwner !== sub) return { ok: false, error: 'Only the host can remove a player.' };
          const status = resolveStatus(exchange, await listAssignments(exchangeId));
          if (status === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }
          if (status === 'drawn') {
            return { ok: false, error: 'Names are picked already, so players can only leave by themselves.' };
          }
          const participants = await listParticipants(exchangeId);
          const target = participants.find((p) => p.id === participantId);
          if (!target) return { ok: false, error: 'That player is not in this game.' };
          await deleteWishlistOf(target.id);
          await client.models.Participant.delete({ id: target.id });
          await client.models.Exchange.update({
            id: exchangeId,
            memberOwners: removeMemberOwner(exchange, target.owner),
          });
          return { ok: true };
        }

        case 'drawAssignments': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (exchange.hostOwner !== sub) return { ok: false, error: 'Only the host can pick names.' };
          const existing = await listAssignments(exchangeId);
          const status = resolveStatus(exchange, existing);
          if (status === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }
          if (existing.length > 0 || status === 'drawn') {
            return { ok: false, error: 'Names are picked already.' };
          }
          const participants = await listParticipants(exchangeId);
          if (participants.length < 3) {
            return { ok: false, error: 'At least three people are needed to pick names.' };
          }
          const pairs = drawSecretSanta(toDrawPeople(participants));
          if (!pairs) {
            return { ok: false, error: 'These restrictions make a draw impossible, remove a ban.' };
          }
          const byId = new Map(participants.map((p) => [p.id, p]));
          for (const pair of pairs) {
            const giver = byId.get(pair.giverParticipantId)!;
            const receiver = byId.get(pair.receiverParticipantId)!;
            const created = await client.models.Assignment.create(
              assignmentFieldsFor(exchangeId, giver, receiver, 1),
            );
            if (created.errors?.length) {
              return { ok: false, error: created.errors.map((e) => e.message).join('; ') };
            }
          }
          const statusUpdate = await client.models.Exchange.update({ id: exchangeId, status: 'drawn' });
          if (statusUpdate.errors?.length) {
            return { ok: false, error: statusUpdate.errors.map((e) => e.message).join('; ') };
          }
          return { ok: true };
        }

        case 'leaveExchange': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          const assignments = await listAssignments(exchangeId);
          if (resolveStatus(exchange, assignments) === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }

          const participants = await listParticipants(exchangeId);
          const mine = participants.find((p) => p.owner === sub);
          if (!mine) return { ok: false, error: 'You are not in this game.' };
          if (mine.completed === true) {
            return { ok: false, error: 'You have already completed this game.' };
          }

          const hadDraw = assignments.length > 0;
          const remaining = participants.filter((p) => p.id !== mine.id);
          const activeParticipants = participants.filter((p) => p.completed !== true);
          const remainingActive = activeParticipants.filter((p) => p.id !== mine.id);
          if (hadDraw && activeParticipants.length <= 3) {
            return { ok: false, error: 'At least three active people are needed to keep a drawn game.' };
          }

          let repair = null as ReturnType<typeof computeRepair> | null;
          if (hadDraw) {
            repair = computeRepair(
              mine.id,
              toDrawPeople(activeParticipants),
              assignments.map((row) => ({
                giverParticipantId: row.giverParticipantId,
                receiverParticipantId: row.receiverParticipantId,
              })),
            );
            if (!repair) {
              return { ok: false, error: 'These restrictions make a draw impossible, remove a ban.' };
            }
          }

          await deleteWishlistOf(mine.id);
          await client.models.Participant.delete({ id: mine.id });
          await client.models.Exchange.update({
            id: exchangeId,
            memberOwners: removeMemberOwner(exchange, mine.owner),
          });

          if (hadDraw && repair) {
            const byId = new Map(remaining.map((p) => [p.id, p]));
            const completedIds = new Set(participants.filter((p) => p.completed === true).map((p) => p.id));
            const touchesCompleted = repair.changes.some(
              (change) =>
                completedIds.has(change.giverParticipantId) || completedIds.has(change.receiverParticipantId),
            );
            if (touchesCompleted) {
              return { ok: false, error: 'Completed members must keep their assignments unchanged.' };
            }
            for (const giverId of repair.deleteGiverParticipantIds) {
              const row = assignments.find((a) => a.giverParticipantId === giverId);
              if (row) await client.models.Assignment.delete({ id: row.id });
            }
            for (const change of repair.changes) {
              const row = assignments.find((a) => a.giverParticipantId === change.giverParticipantId);
              const receiver = byId.get(change.receiverParticipantId);
              if (!row || !receiver) continue;
              const updated = await client.models.Assignment.update({
                id: row.id,
                receiverParticipantId: receiver.id,
                receiverName: receiver.name,
                receiverCity: receiver.city ?? '',
                receiverEmail: receiver.email,
                revision: (row.revision ?? 1) + 1,
              });
              if (updated.errors?.length) {
                return { ok: false, error: updated.errors.map((e) => e.message).join('; ') };
              }
            }
          }

          if (participants.length <= 1) {
            await client.models.Exchange.delete({ id: exchangeId });
          } else if (hadDraw && repair) {
            const uncompletedSurvivors = sortEarliestFirst(
              remaining.filter((p) => p.completed !== true),
            );
            if (uncompletedSurvivors.length === 0) {
              const survivorAssignments = assignments.filter(
                (a) => a.giverParticipantId !== mine.id,
              );
              const finalized = await finalizeEndedExchange(
                exchange,
                remaining,
                survivorAssignments,
                nowSeconds(),
                Boolean(exchange.revealSantas),
              );
              if (!finalized.ok) return finalized;
            } else if (exchange.hostOwner === mine.owner) {
              const transfer = await client.models.Exchange.update({
                id: exchangeId,
                hostOwner: uncompletedSurvivors[0].owner,
              });
              if (transfer.errors?.length) {
                return { ok: false, error: transfer.errors.map((e) => e.message).join('; ') };
              }
            }
          } else if (exchange.hostOwner === mine.owner && remaining.length > 0) {
            const newHost = sortEarliestFirst(remaining)[0];
            const transfer = await client.models.Exchange.update({
              id: exchangeId,
              hostOwner: newHost.owner,
            });
            if (transfer.errors?.length) {
              return { ok: false, error: transfer.errors.map((e) => e.message).join('; ') };
            }
          }
          return { ok: true };
        }

        case 'saveWishItem': {
          const exchangeId = arg(event, 'exchangeId');
          const id = arg(event, 'id').trim();
          const title = arg(event, 'title').trim();
          const note = arg(event, 'note').trim() || null;
          const linkCheck = wishLinkValue(arg(event, 'link'));
          const priceCheck = wishPriceValue(event);

          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (resolveStatus(exchange, await listAssignments(exchangeId)) === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }
          if (!title) return { ok: false, error: 'Type what you wish for.' };
          const titleLengthError = overLengthError('Wish title', title, 100);
          if (titleLengthError) return { ok: false, error: titleLengthError };
          const noteLengthError = overLengthError('Wish note', note ?? '', 500);
          if (noteLengthError) return { ok: false, error: noteLengthError };
          if (linkCheck.error) return { ok: false, error: linkCheck.error };
          if (priceCheck.invalid || (priceCheck.value !== null && priceCheck.value < 0)) {
            return { ok: false, error: 'Price must be a number, or empty.' };
          }
          const link = linkCheck.value;
          const price = priceCheck.value;

          const participants = await listParticipants(exchangeId);
          const mine = participants.find((p) => p.owner === sub);
          if (!mine) return { ok: false, error: 'Join the game first.' };

          if (id) {
            const mineWishes = await listWishlist(mine.id);
            const existing = mineWishes.find((w) => w.id === id && w.owner === sub);
            if (!existing) return { ok: false, error: 'Wish item not found.' };
            const updated = await client.models.WishlistItem.update({
              id,
              title,
              link,
              note,
              price,
            });
            if (updated.errors?.length) {
              return { ok: false, error: updated.errors.map((e) => e.message).join('; ') };
            }
            return { ok: true, id };
          }

          const created = await client.models.WishlistItem.create({
            exchangeId,
            participantId: mine.id,
            title,
            link,
            note,
            price,
            owner: sub,
          });
          if (created.errors?.length) {
            return { ok: false, error: created.errors.map((e) => e.message).join('; ') };
          }
          return { ok: true, id: created.data?.id };
        }

        case 'deleteWishItem': {
          const exchangeId = arg(event, 'exchangeId');
          const id = arg(event, 'id').trim();
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (resolveStatus(exchange, await listAssignments(exchangeId)) === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }

          const participants = await listParticipants(exchangeId);
          const mine = participants.find((p) => p.owner === sub);
          if (!mine) return { ok: false, error: 'Join the game first.' };
          const mineWishes = await listWishlist(mine.id);
          const existing = mineWishes.find((w) => w.id === id && w.owner === sub);
          if (!existing) return { ok: false, error: 'Wish item not found.' };

          const deleted = await client.models.WishlistItem.delete({ id });
          if (deleted.errors?.length) {
            return { ok: false, error: deleted.errors.map((e) => e.message).join('; ') };
          }
          return { ok: true };
        }

        case 'endExchange': {
          const exchangeId = arg(event, 'exchangeId');
          const revealSantas = argBoolean(event, 'revealSantas');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (exchange.hostOwner !== sub) {
            return { ok: false, error: 'Only the host can end the game.' };
          }
          if (exchange.status === 'ended') {
            return {
              ok: true,
              alreadyEnded: true,
              status: 'ended',
              revealSantas: Boolean(exchange.revealSantas),
              endedPlayerCount: exchange.endedPlayerCount ?? null,
            };
          }

          const assignments = await listAssignments(exchangeId);
          const status = resolveStatus(exchange, assignments);
          if (status !== 'drawn') {
            return { ok: false, error: 'Draw names before ending the game.' };
          }

          const participants = await listParticipants(exchangeId);
          const now = nowSeconds();
          const finalized = await finalizeEndedExchange(
            exchange,
            participants,
            assignments,
            now,
            revealSantas,
          );
          if (!finalized.ok) return finalized;

          return {
            ok: true,
            status: 'ended',
            revealSantas,
            ttl: finalized.ttl,
            endedPlayerCount: participants.length,
          };
        }

        case 'markCompleted': {
          const exchangeId = arg(event, 'exchangeId');
          const requestedParticipantId = arg(event, 'participantId').trim();
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };

          const participants = await listParticipants(exchangeId);
          const mine = participants.find((p) => p.owner === sub);
          if (!mine) return { ok: false, error: 'You are not in this game.' };
          if (requestedParticipantId && requestedParticipantId !== mine.id) {
            return { ok: false, error: 'You can only mark your own membership as completed.' };
          }

          const assignments = await listAssignments(exchangeId);
          const status = resolveStatus(exchange, assignments);

          if (mine.completed === true) {
            return {
              ok: true,
              alreadyCompleted: true,
              ended: status === 'ended',
              completedAt: mine.completedAt ?? null,
            };
          }

          if (status === 'open') {
            return { ok: false, error: 'Names must be drawn before marking this game as completed.' };
          }
          if (status === 'ended') {
            return { ok: false, error: 'This game has ended.' };
          }

          const now = nowSeconds();
          const completedAt = new Date(now * 1000).toISOString();
          const updatedMember = await client.models.Participant.update({
            id: mine.id,
            completed: true,
            completedAt,
          });
          if (updatedMember.errors?.length) {
            return { ok: false, error: updatedMember.errors.map((e) => e.message).join('; ') };
          }
          const memberOwners = removeMemberOwner(exchange, mine.owner);
          await client.models.Exchange.update({
            id: exchangeId,
            memberOwners,
          });

          const remainingUncompleted = sortEarliestFirst(
            participants.filter((p) => p.id !== mine.id && p.completed !== true),
          );

          let ended = false;
          let hostTransferred = false;

          if (remainingUncompleted.length === 0) {
            const finalized = await finalizeEndedExchange(
              exchange,
              participants,
              assignments,
              now,
              Boolean(exchange.revealSantas),
            );
            if (!finalized.ok) return finalized;
            await client.models.Exchange.update({
              id: exchangeId,
              memberOwners: [],
            });
            ended = true;
          } else if (exchange.hostOwner === mine.owner) {
            const transfer = await client.models.Exchange.update({
              id: exchangeId,
              hostOwner: remainingUncompleted[0].owner,
            });
            if (transfer.errors?.length) {
              return { ok: false, error: transfer.errors.map((e) => e.message).join('; ') };
            }
            hostTransferred = true;
          }

          return {
            ok: true,
            completedAt,
            ended,
            hostTransferred,
          };
        }

        case 'completionProgress': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (exchange.hostOwner !== sub) {
            return { ok: false, error: 'Only the host can view completion progress.' };
          }
          const participants = await listParticipants(exchangeId);
          const completedCount = participants.filter((p) => p.completed === true).length;
          return {
            ok: true,
            completedCount,
            totalCount: participants.length,
          };
        }

        case 'deleteExchangeData': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };
          if (exchange.hostOwner !== sub) {
            return { ok: false, error: 'Only the host can delete game data.' };
          }
          if (exchange.status !== 'ended') {
            return { ok: false, error: 'End the game before deleting its data.' };
          }
          if (exchange.dataDeleted) {
            return { ok: true, alreadyDeleted: true, dataDeleted: true };
          }

          for (const row of await listAssignments(exchangeId)) {
            await client.models.Assignment.delete({ id: row.id });
          }
          for (const member of await listParticipants(exchangeId)) {
            await deleteWishlistOf(member.id);
            await client.models.Participant.delete({ id: member.id });
          }

          const updated = await client.models.Exchange.update({
            id: exchangeId,
            dataDeleted: true,
            revealSantas: false,
          });
          if (updated.errors?.length) {
            return { ok: false, error: updated.errors.map((e) => e.message).join('; ') };
          }

          return { ok: true, dataDeleted: true };
        }

        case 'myAssignment': {
          const exchangeId = arg(event, 'exchangeId');
          const exchange = await getExchange(exchangeId);
          if (!exchange) return { ok: false, error: 'No game found.' };

          const assignments = await listAssignments(exchangeId);
          const status = resolveStatus(exchange, assignments);

          if (status === 'open') {
            return {
              ok: true,
              status: 'open',
              drawn: false,
              dataDeleted: false,
              isHost: exchange.hostOwner === sub,
              santa: null,
              budgetAmount: exchange.budgetAmount,
              currency: exchange.currency,
            };
          }

          if (status === 'ended' && exchange.dataDeleted) {
            return {
              ok: true,
              status: 'ended',
              drawn: false,
              dataDeleted: true,
              revealSantas: false,
              isHost: exchange.hostOwner === sub,
              santa: null,
              budgetAmount: exchange.budgetAmount,
              currency: exchange.currency,
            };
          }

          const participants = await listParticipants(exchangeId);
          const mineParticipant = participants.find((p) => p.owner === sub);
          const mineRow = assignments.find((a) => (a.giverOwners ?? []).includes(sub));
          if (!mineParticipant || !mineRow) {
            return { ok: false, error: 'You are not in this game.' };
          }

          const wishlist = await listWishlist(mineRow.receiverParticipantId);

          let santa: { name: string; city: string } | null = null;
          if (status === 'ended' && exchange.revealSantas === true) {
            const santaRow = assignments.find(
              (a) => a.receiverParticipantId === mineRow.giverParticipantId,
            );
            const santaPerson = santaRow
              ? participants.find((p) => p.id === santaRow.giverParticipantId)
              : undefined;
            if (santaPerson) {
              santa = { name: santaPerson.name, city: santaPerson.city ?? '' };
            }
          }

          return {
            ok: true,
            status,
            drawn: true,
            completed: mineParticipant.completed === true,
            dataDeleted: false,
            revealSantas: Boolean(exchange.revealSantas),
            isHost: exchange.hostOwner === sub,
            revision: mineRow.revision,
            receiver: {
              name: mineRow.receiverName,
              city: mineRow.receiverCity,
            },
            wishlist: wishlistJson(wishlist),
            santa,
            budgetAmount: exchange.budgetAmount,
            currency: exchange.currency,
          };
        }

        default:
          return { ok: false, error: 'Something went wrong. Try again.' };
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
    }
  };
}

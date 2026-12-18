import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import type { Schema } from '../../data/resource';
import { drawSecretSanta, type DrawPerson } from './draw';

// The typed `$amplify/env/santa` module only exists after a successful sandbox
// codegen pass, so read the same injected variables from process.env.
const env = process.env as unknown as Parameters<typeof getAmplifyDataClientConfig>[0];

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();

type LambdaEvent = {
  fieldName?: string;
  arguments?: Record<string, unknown>;
  identity?: { sub?: string; username?: string; claims?: Record<string, string> };
};

type Participant = Schema['Participant']['type'];
type Assignment = Schema['Assignment']['type'];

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

async function listParticipants(exchangeId: string): Promise<Participant[]> {
  const { data, errors } = await client.models.Participant.listParticipantsByExchange({ exchangeId });
  if (errors) throw new Error(errors.map((e) => e.message).join('; '));
  return asList<Participant>(data);
}

async function listAssignments(exchangeId: string): Promise<Assignment[]> {
  const { data, errors } = await client.models.Assignment.listAssignmentsByExchange({ exchangeId });
  if (errors) throw new Error(errors.map((e) => e.message).join('; '));
  return asList<Assignment>(data);
}

async function listWishlist(participantId: string): Promise<string[]> {
  const { data, errors } = await client.models.WishlistItem.listByParticipant({ participantId });
  if (errors) throw new Error(errors.map((e) => e.message).join('; '));
  return asList<{ content: string }>(data).map((w) => w.content);
}

async function getExchange(exchangeId: string) {
  const { data, errors } = await client.models.Exchange.get({ id: exchangeId });
  if (errors) throw new Error(errors.map((e) => e.message).join('; '));
  return data ?? null;
}

function emailsOf(p: Participant): string[] {
  return (p.excludedEmails ?? []).filter((e): e is string => typeof e === 'string');
}

function pairForbidden(giver: Participant, receiver: Participant): boolean {
  return emailsOf(giver).includes(receiver.email) || emailsOf(receiver).includes(giver.email);
}

export const handler = async (event: LambdaEvent) => {
  try {
    const sub = subOf(event);
    if (!sub) return { ok: false, error: 'You must be signed in.' };

    switch (event.fieldName) {
      case 'startExchange': {
        const name = arg(event, 'name').trim();
        const budgetAmount = argNumber(event, 'budgetAmount');
        const currency = arg(event, 'currency').trim().toUpperCase() || 'AUD';
        if (!name || budgetAmount <= 0) {
          return { ok: false, error: 'Give the exchange a name and a budget above zero.' };
        }
        const exchange = await client.models.Exchange.create({
          name,
          budgetAmount,
          currency,
          joinCode: newJoinCode(),
          status: 'open',
          owner: sub,
          hostOwner: sub,
        });
        if (exchange.errors) return { ok: false, error: exchange.errors.map((e) => e.message).join('; ') };
        return {
          ok: true,
          exchange: {
            id: exchange.data?.id,
            name,
            budgetAmount,
            currency,
            joinCode: exchange.data?.joinCode,
            status: 'open',
          },
        };
      }

      case 'joinExchange': {
        const joinCode = arg(event, 'joinCode').trim().toUpperCase();
        const name = arg(event, 'name').trim();
        const city = arg(event, 'city').trim();
        const email = emailOf(event, event.arguments?.email).trim().toLowerCase();
        if (!joinCode || !name || !email) {
          return { ok: false, error: 'Code, display name and email are needed to join.' };
        }
        const exchanges = await client.models.Exchange.list({ filter: { joinCode: { eq: joinCode } } });
        if (exchanges.errors) return { ok: false, error: exchanges.errors.map((e) => e.message).join('; ') };
        const exchange = exchanges.data?.filter(Boolean)[0];
        if (!exchange) return { ok: false, error: 'No exchange uses that code.' };
        if (exchange.status !== 'open') {
          return { ok: false, error: 'The draw already happened, so nobody new can join.' };
        }
        const participants = await listParticipants(exchange.id);
        if (participants.some((p) => p.owner === sub || p.email === email)) {
          return { ok: true, exchangeId: exchange.id, alreadyJoined: true };
        }
        const participant = await client.models.Participant.create({
          exchangeId: exchange.id,
          name,
          city,
          email,
          owner: sub,
          excludedEmails: [],
        });
        if (participant.errors) return { ok: false, error: participant.errors.map((e) => e.message).join('; ') };
        return { ok: true, exchangeId: exchange.id, participantId: participant.data?.id };
      }

      case 'setExclusions': {
        const exchangeId = arg(event, 'exchangeId');
        const excludedEmails = argStringArray(event, 'excludedEmails')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);
        const participants = await listParticipants(exchangeId);
        const mine = participants.find((p) => p.owner === sub);
        if (!mine) return { ok: false, error: 'Join the exchange before setting exclusions.' };
        const invalid = excludedEmails.filter((e) => !participants.some((p) => p.email === e));
        if (invalid.length > 0) {
          return { ok: false, error: `These emails are not in the exchange: ${invalid.join(', ')}` };
        }
        if (excludedEmails.length >= participants.length - 1) {
          return { ok: false, error: 'That excludes everyone, so no valid draw exists.' };
        }
        const updated = await client.models.Participant.update({ id: mine.id, excludedEmails });
        if (updated.errors) return { ok: false, error: updated.errors.map((e) => e.message).join('; ') };
        return { ok: true, excludedEmails };
      }

      case 'drawAssignments': {
        const exchangeId = arg(event, 'exchangeId');
        const exchange = await getExchange(exchangeId);
        if (!exchange) return { ok: false, error: 'No such exchange.' };
        if (exchange.hostOwner !== sub) return { ok: false, error: 'Only the host can draw.' };
        const participants = await listParticipants(exchangeId);
        if (participants.length < 3) {
          return { ok: false, error: 'A draw needs at least three people.' };
        }
        const existing = await listAssignments(exchangeId);
        if (existing.length > 0 || exchange.status === 'drawn') {
          return { ok: false, error: 'The draw already happened.' };
        }
        const people: DrawPerson[] = participants.map((p) => ({
          participantId: p.id,
          email: p.email,
          excludedEmails: emailsOf(p),
        }));
        const pairs = drawSecretSanta(people);
        if (!pairs) {
          return { ok: false, error: 'These exclusions leave no valid draw. Ask someone to loosen theirs.' };
        }
        const byId = new Map(participants.map((p) => [p.id, p]));
        for (const pair of pairs) {
          const giver = byId.get(pair.giverParticipantId)!;
          const receiver = byId.get(pair.receiverParticipantId)!;
          const created = await client.models.Assignment.create({
            exchangeId,
            giverParticipantId: giver.id,
            receiverParticipantId: receiver.id,
            receiverName: receiver.name,
            receiverCity: receiver.city ?? '',
            receiverEmail: receiver.email,
            giverOwners: [giver.owner],
            revision: 1,
          });
          if (created.errors) return { ok: false, error: created.errors.map((e) => e.message).join('; ') };
        }
        const statusUpdate = await client.models.Exchange.update({ id: exchangeId, status: 'drawn' });
        if (statusUpdate.errors) {
          return { ok: false, error: statusUpdate.errors.map((e) => e.message).join('; ') };
        }
        return { ok: true };
      }

      case 'leaveExchange': {
        const exchangeId = arg(event, 'exchangeId');
        const exchange = await getExchange(exchangeId);
        if (!exchange) return { ok: false, error: 'No such exchange.' };
        const participants = await listParticipants(exchangeId);
        const mine = participants.find((p) => p.owner === sub);
        if (!mine) return { ok: false, error: 'You are not in this exchange.' };
        const assignments = await listAssignments(exchangeId);
        const hadDraw = assignments.length > 0;

        const droppedRow = assignments.find((a) => a.giverParticipantId === mine.id);
        const pointingAtDropped = assignments.find(
          (a) => a.receiverParticipantId === mine.id && a.giverParticipantId !== mine.id,
        );
        const droppedReceiverId = droppedRow?.receiverParticipantId;

        for (const item of await client.models.WishlistItem.listByParticipant({ participantId: mine.id }).then(
          (r) => r.data.filter(Boolean),
        )) {
          await client.models.WishlistItem.delete({ id: item.id });
        }
        await client.models.Participant.delete({ id: mine.id });

        if (hadDraw) {
          const remaining = participants.filter((p) => p.id !== mine.id);
          const receiver = remaining.find((p) => p.id === droppedReceiverId);
          const giver = participants.find((p) => p.id === pointingAtDropped?.giverParticipantId);
          const spliceWorks =
            Boolean(pointingAtDropped) &&
            Boolean(receiver) &&
            Boolean(giver) &&
            giver!.id !== receiver!.id &&
            !pairForbidden(giver!, receiver!);

          if (droppedRow) await client.models.Assignment.delete({ id: droppedRow.id });

          if (spliceWorks && pointingAtDropped && receiver && giver) {
            // Quiet chain repair: only this giver's row changes.
            await client.models.Assignment.update({
              id: pointingAtDropped.id,
              receiverParticipantId: receiver.id,
              receiverName: receiver.name,
              receiverCity: receiver.city ?? '',
              receiverEmail: receiver.email,
              revision: (pointingAtDropped.revision ?? 1) + 1,
            });
          } else {
            // Quiet full redraw; each member still sees only their own row.
            const people: DrawPerson[] = remaining.map((p) => ({
              participantId: p.id,
              email: p.email,
              excludedEmails: emailsOf(p),
            }));
            const pairs = drawSecretSanta(people);
            if (!pairs) {
              return { ok: false, error: 'After this dropout the exclusions allow no valid draw.' };
            }
            const byId = new Map(remaining.map((p) => [p.id, p]));
            for (const row of assignments.filter((a) => a.giverParticipantId !== mine.id)) {
              await client.models.Assignment.delete({ id: row.id });
            }
            for (const pair of pairs) {
              const g = byId.get(pair.giverParticipantId)!;
              const r = byId.get(pair.receiverParticipantId)!;
              await client.models.Assignment.create({
                exchangeId,
                giverParticipantId: g.id,
                receiverParticipantId: r.id,
                receiverName: r.name,
                receiverCity: r.city ?? '',
                receiverEmail: r.email,
                giverOwners: [g.owner],
                revision: 1,
              });
            }
          }
        }

        if (participants.length <= 1) {
          await client.models.Exchange.delete({ id: exchangeId });
        }
        return { ok: true };
      }

      case 'myAssignment': {
        const exchangeId = arg(event, 'exchangeId');
        const exchange = await getExchange(exchangeId);
        if (!exchange) return { ok: false, error: 'No such exchange.' };
        if (exchange.status !== 'drawn') {
          return { ok: true, drawn: false, budgetAmount: exchange.budgetAmount, currency: exchange.currency };
        }
        const assignments = await listAssignments(exchangeId);
        const mine = assignments.find((a) => (a.giverOwners ?? []).includes(sub));
        if (!mine) return { ok: false, error: 'You are not part of this draw.' };
        const wishlist = await listWishlist(mine.receiverParticipantId);
        return {
          ok: true,
          drawn: true,
          revision: mine.revision,
          receiver: {
            name: mine.receiverName,
            city: mine.receiverCity,
            email: mine.receiverEmail,
          },
          wishlist,
          budgetAmount: exchange.budgetAmount,
          currency: exchange.currency,
        };
      }

      default:
        return { ok: false, error: 'Unknown request.' };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
};

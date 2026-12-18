import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { santa } from '../functions/santa/resource';

const schema = a
  .schema({
  Exchange: a
    .model({
      name: a.string().required(),
      budgetAmount: a.integer().required(),
      currency: a.string().default('AUD'),
      exchangeDate: a.string(),
      joinCode: a.string().required(),
      status: a.enum(['open', 'drawn']),
      hostOwner: a.string().required(),
    })
    .authorization((allow) => [
      allow.owner(), // the host creates, edits and deletes the exchange
      allow.authenticated().to(['read']), // members read basics (name, budget, code)
    ]),

  Participant: a
    .model({
      exchangeId: a.string().required(),
      name: a.string().required(),
      city: a.string(),
      email: a.string().required(),
      owner: a.string().required(), // Cognito sub of the member
      excludedEmails: a.string().array(),
    })
    .secondaryIndexes((index) => [index('exchangeId').queryField('listParticipantsByExchange')])
    .authorization((allow) => [
      allow.authenticated().to(['read']), // members see names and cities
    ]),

  WishlistItem: a
    .model({
      exchangeId: a.string().required(),
      participantId: a.string().required(),
      title: a.string().required(),
      link: a.string(),
      note: a.string(),
      price: a.float(),
      owner: a.string().required(),
    })
    .secondaryIndexes((index) => [index('participantId').queryField('listByParticipant')])
    .authorization((allow) => [
      allow.owner(), // only the writer sees their own wishlist
    ]),

  Assignment: a
    .model({
      exchangeId: a.string().required(),
      giverParticipantId: a.string().required(),
      receiverParticipantId: a.string().required(),
      receiverName: a.string().required(),
      receiverCity: a.string(),
      receiverEmail: a.string().required(),
      giverOwners: a.string().array().required(), // sub of the one member allowed to read this row
      revision: a.integer().default(1),
    })
    .secondaryIndexes((index) => [index('exchangeId').queryField('listAssignmentsByExchange')])
    .authorization((allow) => [
      allow.ownersDefinedIn('giverOwners').to(['read']), // only the giver can read their row
    ]),

  // Host creates the game (server makes the join code).
  startExchange: a
    .mutation()
    .arguments({
      name: a.string().required(),
      budgetAmount: a.integer().required(),
      currency: a.string(),
      exchangeDate: a.string(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // A signed-in friend joins with the code the host shared.
  joinExchange: a
    .mutation()
    .arguments({
      joinCode: a.string().required(),
      name: a.string().required(),
      city: a.string(),
      email: a.string(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // A member marks emails they must not be paired with.
  setExclusions: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      excludedEmails: a.string().array().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Host only, before the draw: remove a player and their bans and wishes.
  removePlayer: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      participantId: a.string().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Host only: make the draw. Fails cleanly when bans make it impossible.
  drawAssignments: a
    .mutation()
    .arguments({ exchangeId: a.string().required() })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // A player leaves. If the draw already happened, the cycle is repaired
  // quietly with as few changed rows as possible; affected players are told
  // their assignment changed, and nobody learns anything else.
  leaveExchange: a
    .mutation()
    .arguments({ exchangeId: a.string().required() })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Each member asks for their own assignment and the receiver's wishlist.
  myAssignment: a
    .query()
    .arguments({ exchangeId: a.string().required() })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),
});

// Schema-level grant: the santa Lambda gets data-API access to every model,
// so it can run joins, draws and dropout repairs server-side.
export const schemaWithAccess = schema.authorization((allow) => [allow.resource(santa)]);

export type Schema = ClientSchema<typeof schemaWithAccess>;

export const data = defineData({
  schema: schemaWithAccess,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});

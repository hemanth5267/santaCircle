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
      status: a.enum(['open', 'drawn', 'ended']),
      revealSantas: a.boolean().default(false),
      endedAt: a.string(),
      endedPlayerCount: a.integer(),
      dataDeleted: a.boolean().default(false),
      hostOwner: a.string().required(),
      memberOwners: a.string().array(),
    })
    .authorization((allow) => [
      allow.ownersDefinedIn('memberOwners').to(['read']), // only hosts and current members read exchange basics
      allow.ownerDefinedIn('hostOwner').to(['read']), // host keeps read access even before a member list migration
    ]),

  Participant: a
    .model({
      exchangeId: a.string().required(),
      name: a.string().required(),
      city: a.string(),
      email: a.string().required(),
      owner: a.string().required(), // Cognito sub of the member
      excludedEmails: a
        .string()
        .array()
        .authorization((allow) => [allow.owner().to(['read'])]),
      completed: a
        .boolean()
        .default(false)
        .authorization((allow) => [allow.owner().to(['read'])]),
      completedAt: a.string().authorization((allow) => [allow.owner().to(['read'])]),
      ttl: a.integer(),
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
      ttl: a.integer(),
    })
    .secondaryIndexes((index) => [index('participantId').queryField('listByParticipant')])
    .authorization((allow) => [
      allow.owner().to(['read']), // only the writer reads their own wishlist; writes go through Lambda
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
      ttl: a.integer(),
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

  // Member saves (adds or updates) a wish item while the game is not ended.
  saveWishItem: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      id: a.string(),
      title: a.string().required(),
      link: a.string(),
      note: a.string(),
      price: a.float(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Member removes their wish item while the game is not ended.
  deleteWishItem: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      id: a.string().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Host only, after draw: end the game, set 7-day TTL, and choose whether to reveal Santas.
  endExchange: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      revealSantas: a.boolean().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Host only, after end: immediately delete assignments, wishlists, bans, and membership rows.
  deleteExchangeData: a
    .mutation()
    .arguments({ exchangeId: a.string().required() })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Member only, after draw: mark own membership completed without disturbing assignments or wishlists.
  markCompleted: a
    .mutation()
    .arguments({
      exchangeId: a.string().required(),
      participantId: a.string(),
    })
    .returns(a.json())
    .handler(a.handler.function(santa))
    .authorization((allow) => [allow.authenticated()]),

  // Host only: returns aggregate N of M completed count without exposing who has completed.
  completionProgress: a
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

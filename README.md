# Secret Santa, Sorted 🎁

A Christmas gift exchange for friends in different cities. One host starts a
game, everyone joins with a six-character code, writes private wishes and ticks
people they must not draw. The server picks names, and every player sees only
the one person they give to — including the host's own person, and nothing else.

## Stack

| Layer | Service |
|---|---|
| Sign-up / sign-in | Amazon Cognito (Amplify `defineAuth`, email + verification code) |
| Private API | AWS AppSync (Amplify `defineData`) |
| Storage | Amazon DynamoDB (Amplify models: Exchange, Participant, WishlistItem, Assignment) |
| Game logic | AWS Lambda (`amplify/functions/santa`) |

Region: ap-southeast-2. These are the only backend services.

## How bans work

A ticked name is a **one-directional ban**: the ticker will not GIVE to that
person. It does not stop that person giving back. Two partners who tick each
other create a mutual off-limits pair. The draw, the repair and their unit
tests all use this rule.

## Privacy model

- `WishlistItem` rows are owner-only. The Lambda reads them server-side to
  show them to exactly the drawn giver.
- `Assignment` rows use `allow.ownersDefinedIn('giverOwners')`, so only the
  giver can read a row, and the host is not in any other giver's owner list.
  No client-side query or subscription can list other people's assignments.
- Every mutation (`startExchange`, `joinExchange`, `setExclusions`,
  `removePlayer`, `drawAssignments`, `leaveExchange`) and the `myAssignment`
  query runs in the Lambda, which re-checks the caller's identity and the host
  role. The frontend is never trusted.
- Dropout repair changes as few assignment rows as possible and bumps a
  `revision` counter only on changed rows, so affected players see "your
  assignment changed" and learn nothing else. If no valid repair exists the
  draw stays untouched and the player is told to remove a ban.

## Local development

```bash
npm install
npx ampx sandbox --once   # your own private AWS stack + amplify_outputs.json
npm run dev               # Vite dev server
```

## Tests

```bash
npm test        # vitest: draw matching + dropout repair
npm run build   # tsc + vite production build
```

Test files live in `amplify/functions/santa/__tests__/` and cover valid
matchings, ban-respecting draws, impossible draws, single-row splice repairs,
multi-row rotations, and unrecoverable dropouts.

## Team workflow

- One branch per change, PRs into `main`; `main` is the only shared source.
- Each teammate runs their own sandbox stack; sandbox names include your
  username, so stacks never collide.
- Never commit `amplify_outputs.json`, `.amplify/`, `.env*` or `node_modules`.

## Future: hosting

Ask for the Amplify Hosting setup to get one public HTTPS URL for the whole
group.

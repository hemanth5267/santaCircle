# SantaCircle: Secret Santa, Sorted

A Christmas gift exchange for friends in different cities: set a budget, share private wishes, mark off-limits pairs, and give every player their secret recipient.

## How it answers the brief

- A host creates a game and shares its six-character join code.
- Players join with their name and city, add private wishes, and mark people they must not draw.
- The host presses **Pick names now**. A Lambda builds the whole draw server-side: every player gives once and receives once, nobody draws themselves, one-directional bans are respected, and mutual bans are respected in both directions.
- If fewer than three players join or the bans make a matching impossible, the draw is refused with a clear message and no assignments are saved.
- The browser never receives the complete assignment list; each player receives only their own recipient and wishlist.
- Late dropout repair removes the leaver's giver-receiver edge and generally splices it into one changed assignment. If that splice is banned or would create a self-match, the server searches a small rearrangement set (up to four changed givers) for the fewest valid changes.
- Only affected players receive an assignment-change revision; nobody is told who left.
- A drawn three-player game is protected against leaving to two players, so nobody can be left knowing the other's Secret Santa. The host can end the game, and any member can use **Completed** to leave for a new game without changing assignments.

## Architecture

| Area | Technology |
|---|---|
| Frontend | React, TypeScript and Vite |
| Authentication | Amazon Cognito through Amplify `defineAuth` |
| GraphQL API | AWS AppSync created by Amplify `defineData` |
| Game logic | AWS Lambda: `amplify/functions/santa/handler.ts` routes requests to `amplify/functions/santa/operations.ts` |
| Draw engine | `amplify/functions/santa/draw.ts` |
| Dropout repair | `amplify/functions/santa/repair.ts` |
| Storage | Amazon DynamoDB models for Exchange, Participant, WishlistItem and Assignment |
| Amplify infrastructure | `amplify/backend.ts` |
| Private-record cleanup | Participant, WishlistItem and Assignment records receive a seven-day TTL after the game ends |

## Privacy design

- A user can read only the assignment row for the person they give to.
- A user can read their own wishlist and the wishlist of the person they drew.
- `excludedEmails` is field-authorized so only the member who owns that Participant row can read it.
- The host does not receive extra assignment access.
- The `myAssignment` Lambda response contains the recipient's name, city and wishlist; it does not expose the recipient's email.
- Direct Participant model reads still expose names, cities and account emails to signed-in users; see Known limits below.

## Estimated cost

At demo scale, such as 100 games with 10 players, the app stays within AWS Free Tier usage and is expected to cost well under US$1 per month. Cognito sign-in, AppSync requests, Lambda runs, DynamoDB storage and Amplify Hosting usage determine actual cost.

The Game tab polls every 8 seconds only while the Game tab is visible. Polling stops in hidden tabs, on other tabs and after the game ends.

## Known limits and next steps

- Participant records are not restricted by game membership in the direct model read. A signed-in user can read Participant names, cities and account emails today; only the `excludedEmails` ban list is restricted to its owner. Serving the Players tab through the Lambda is the next privacy step.
- The dropout repair searches at most four changed givers. A highly constrained game can therefore be reported as unrecoverable even if a valid repair requiring more rearrangement exists.
- Game updates use refresh, visibility/focus refresh and 8-second polling rather than live subscriptions.
- Leaving after a draw deletes or updates several records separately, so those writes are not one DynamoDB transaction.
- `memberOwners` membership should be migrated or refreshed for existing games; host/member state is maintained on create, join, leave and completion.

## Tests

Vitest is used for draw validity, impossible draws, dropout repair, End game, completed-member behavior and security audits.

Test files:

- `amplify/functions/santa/__tests__/draw.test.ts`
- `amplify/functions/santa/__tests__/repair.test.ts`
- `amplify/functions/santa/__tests__/auditDrawRepair.test.ts`
- `amplify/functions/santa/__tests__/auditFeaturesSecurity.test.ts`
- `amplify/functions/santa/__tests__/endGame.test.ts`

## AI tools used

AI coding assistants were used to build this project: [FILL IN: Kiro, Antigravity, GitHub Copilot, Claude, image generator name].

## Credits and licences

| Asset | Source | Licence |
|---|---|---|
| Inter font | Google Fonts | SIL Open Font License |
| Playfair Display font | Google Fonts | SIL Open Font License |
| React and React DOM | npm/package.json | MIT |
| Vite | npm/package.json | MIT |
| Vitest | npm/package.json | MIT |
| TypeScript | npm/package.json | Apache-2.0 |
| AWS Amplify libraries | npm/package.json | Apache-2.0 |
| `public/santa` artwork | [FILL IN: source] | [FILL IN: licence or AI tool used] |
| `public/snowman` artwork | [FILL IN: source] | [FILL IN: licence or AI tool used] |
| `public/tree` artwork | [FILL IN: source] | [FILL IN: licence or AI tool used] |
| `public/decor/candy-cane.png` | [FILL IN: source] | [FILL IN: licence or AI tool used] |
| `public/backgrounds` artwork | [FILL IN: source] | [FILL IN: licence or AI tool used] |

## How bans work

A ticked name is a **one-directional ban**: the ticker will not give to that person. It does not stop that person giving to the ticker. Two partners who tick each other create a mutual off-limits pair.

## Privacy model

- `WishlistItem` rows are owner-only. The Lambda reads a recipient's wishes server-side for exactly the drawn giver.
- `Assignment` rows use `allow.ownersDefinedIn('giverOwners')`, so only the giver can read a row.
- Every mutation and the `myAssignment` query runs in the Lambda, which rechecks identity and host role.
- Dropout repair changes as few assignment rows as possible and increments a revision only on changed rows.
- If no valid repair exists, the draw stays unchanged and the player is told to remove a ban or cannot leave under the three-player rule.

## Local development

```bash
npm install
npx ampx sandbox
npm run dev
```

## Tests

```bash
npx vitest run
npm run build
```

`amplify_outputs.json` is generated by the sandbox and is not committed.

## Team workflow

- One branch per change, with pull requests into `main`.
- Each teammate runs a separate sandbox stack.
- Never commit `amplify_outputs.json`, `.amplify/`, `.env*` or `node_modules`.

## Demo

https://main.dt67ro65csob8.amplifyapp.com/

[FILL IN: demo video link]

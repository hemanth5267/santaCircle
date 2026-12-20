# Audit & Test Report — "Secret Santa, Sorted" (`SantaCircle`)

- **Audit Date:** 2026-12-19
- **Branch Reviewed:** `feature/end-game` (unmodified read-only audit of source, schema, Lambda, IAM, and UI)
- **Rules Honored:** No existing source file, schema, Lambda function, auth rule, config, or stylesheet was modified; no AWS CLI or `ampx` deploy/delete commands were executed; no secrets, tokens, or `amplify_outputs.json` values are printed or stored.
- **New Automated Test Suites Added (Read-Only Imports):**
  - [`amplify/functions/santa/__tests__/auditDrawRepair.test.ts`](../amplify/functions/santa/__tests__/auditDrawRepair.test.ts)
  - [`amplify/functions/santa/__tests__/auditFeaturesSecurity.test.ts`](../amplify/functions/santa/__tests__/auditFeaturesSecurity.test.ts)

---

## Executive Scorecard

| Area | Summary Verdict | Details |
|---|---|---|
| **Local Checks (`lint`, `test`, `build`)** | **PASS (with 3 expected audit-gap fails)** | `oxlint`: 0 errors (4 pre-existing warnings); `vitest run`: 5 files, 32 passed + 3 `it.fails` audit gaps; `tsc -b && vite build`: passed (`6.8M` `dist/`) |
| **Part A — Draw, Repair & Core Features** | **PARTIAL (7 PASS, 2 FAIL)** | Matching/repair core & join/budget/city flows are solid; fails on 3→2 player dropout error message and missing server URL/length validation |
| **Part B — Privacy & Security** | **PARTIAL (High-severity read-auth gaps)** | Assignments & wishlists are strongly protected (`giverOwners` / `owner` / Lambda), **but** `Exchange` and `Participant` allow any signed-in user to read `joinCode` and other players' `excludedEmails` (bans); no join rate limit |
| **Part C — Hackathon Submission** | **PARTIAL / MANUAL** | Build passes locally, **no `amplify.yml`**, README missing hosting instructions, cost estimate, AI-art note, and screenshots; Video/Article/URL/Screenshots remain **MANUAL** |

---

## PART A: Feature and Logic Tests

### A.1 Draw Validity (`500` Randomized Runs per Case) — **PASS**

Executed in [`auditDrawRepair.test.ts`](../amplify/functions/santa/__tests__/auditDrawRepair.test.ts) importing `drawSecretSanta` directly from [`amplify/functions/santa/draw.ts`](../amplify/functions/santa/draw.ts) (`500` runs × `7` configurations = `3,500` verified runs):

| Case | Runs | Valid Matchings | Self-Draws | Forbidden Pairs | Result |
|---|---:|---:|---:|---:|---|
| 3 players, no bans | 500 | 500 / 500 | 0 | 0 | **PASS** |
| 4 players, 2 bans (`0!->1`, `2!->3`) | 500 | 500 / 500 | 0 | 0 | **PASS** |
| 5 players, mixed bans | 500 | 500 / 500 | 0 | 0 | **PASS** |
| 10 players, multiple bans | 500 | 500 / 500 | 0 | 0 | **PASS** |
| 20 players, multiple bans | 500 | 500 / 500 | 0 | 0 | **PASS** |
| One-directional ban (`0!->1`, `1->0` legal) | 500 | 500 / 500 | 0 | 0 (reverse `1->0` observed >20 times) | **PASS** |
| Mutual bans (`0<->1`, `2<->3`) | 500 | 500 / 500 | 0 | 0 in either direction | **PASS** |

Every run produced a bijective derangement where every player was a giver once, a receiver once, never matched with themselves, and never matched with an excluded email.

---

### A.2 Impossible Draws & `< 3` Players — **PASS**

Verified via both unit tests and `createSantaHandler` mock DynamoDB/AppSync store:
- **Fewer than 3 players (`0`, `1`, `2`):** `drawSecretSanta` returns `null` (`draw.ts:69`); `drawAssignments` rejects with `"At least three people are needed to pick names."` (`operations.ts:360-362`), performs `0` writes (`writeCount` unchanged), and leaves `Exchange.status === 'open'`.
- **3 players with 2 impossible bans (`p0` bans `p1`, `p1` bans `p0`):** Returns `null` from `drawSecretSanta` and `{ ok: false, error: 'These restrictions make a draw impossible, remove a ban.' }` from `drawAssignments` (`operations.ts:364-366`), saving **nothing**.
  - *Implementation nuance:* `setExclusions` (`operations.ts:315-317`) prevents one player from ticking `>= participants.length - 1` upfront (`"You ticked everyone. Untick someone so names can be picked."`), whereas bans distributed across two players (`u0!->u1`, `u1!->u0`) can still create an unsolvable graph and are cleanly caught at draw time.
- **Over-constrained 5-player Hall violation** (`p0,p1,p2` only allowed to give to `{p3,p4}`): Returns `null`, saves nothing.
- **Repeated draw attempt:** Calling `drawAssignments` after a draw returns `{ ok: false, error: 'Names are picked already.' }` (`operations.ts:356-358`), performs `0` writes, and leaves existing `Assignment` rows untouched.

---

### A.3 Randomness, Join-Order Independence & Host Independence — **PASS**

- `drawSecretSanta` (`draw.ts:26-33, 70-73`) applies Fisher-Yates shuffling (`shuffle`) to both `givers` and `receivers` before backtracking (`attempt`).
- Over `80` runs on a 6-player constrained group (both original and reversed input order), both orderings produced `>10` distinct valid matchings and zero positional bias.
- `drawSecretSanta` receives `{ participantId, email, excludedEmails }` with no `host` flag (`operations.ts:125-131, 363`), so who created the exchange has zero effect on who draws whom.

---

### A.4 Dropout Repair (`computeRepair` & `leaveExchange`) — **PARTIAL (1 FAIL, 1 Algorithmic Note)**

#### Measured Minimal-Change Statistics (`100` random draws per size × every single-player dropout)

| Group Size | Simulated Dropouts | Min Changes | Max Changes | Average Changed Rows | Result |
|---:|---:|---:|---:|---:|---|
| 4 players (1 ban) | 400 | 1 | **3** | **1.450** | **PASS** |
| 5 players (2 bans) | 500 | 1 | **2** | **1.292** | **PASS** |
| 10 players (2 bans) | 1,000 | 1 | **2** | **1.123** | **PASS** |

*Why `max = 3` and `avg = 1.450` at `N = 4`:* Because `drawSecretSanta` generates valid derangements (which include two 2-cycles ~33% of the time at `N = 4`, where `G === R`), dropping a member of a 2-cycle prevents the 1-row splice (`G -> R`) and triggers a minimal 2- or 3-row rotation (`k = 2..3`). At `N = 10`, 2-cycles are rarer (`1/9`), so average changed rows converges toward `1.123`.

#### Specific Dropout Edge Cases

- **Banned simple splice (`G -> R` banned):** Rotates a minimal 2–3 giver subset cleanly (`repair.ts:67-103`). **PASS**
- **Unrecoverable dropout:** When bans leave no valid repair for remaining players, `computeRepair` returns `null`, `leaveExchange` returns an error before any deletion/update (`operations.ts:411-413`), leaving all `Participant`, `WishlistItem`, and `Assignment` rows untouched. **PASS**
- **Host dropping out (pre-draw and post-draw):** When `exchange.hostOwner === mine.owner` and survivors remain, `leaveExchange` transfers `hostOwner` to `remaining[0].owner` (`operations.ts:443-452`). Post-draw assignments still repair cleanly (`N = 4 -> 3`). If the last player leaves (`participants.length <= 1`), the exchange is deleted (`operations.ts:454-456`). **PASS**
- **Dropout before draw:** Deletes caller's `WishlistItem` rows and `Participant` row (`operations.ts:416-417`), removing them and their exclusions cleanly. **PASS**
- **Second dropout after a repair:** Verified (`5 -> 4 -> 3`); second dropout repairs the already-repaired pairings and increments `revision` again for the newly affected giver. **PASS**

#### Audit Gaps Found (FAIL / Notes)

1. **FAIL — 3-player drawn game dropout leaving 2 players shows a misleading ban error**
   - **Where:** [`amplify/functions/santa/repair.ts#L38`](../amplify/functions/santa/repair.ts#L38) and [`amplify/functions/santa/operations.ts#L411-L413`](../amplify/functions/santa/operations.ts#L411-L413)
   - **Observed Behavior:** In a 3-player drawn game (even with **zero bans**), when 1 player leaves (`survivors.length === 2`), `computeRepair` returns `null` at `if (survivors.length < 3) return null;`. `leaveExchange` treats every `null` identically and returns `"These restrictions make a draw impossible, remove a ban."`, even though removing bans cannot fix a 2-player draw. (Confirmed via `it.fails` in [`auditDrawRepair.test.ts`](../amplify/functions/santa/__tests__/auditDrawRepair.test.ts)).
   - **Suggested Fix:** In `operations.ts` right after `if (hadDraw)` (~line 402), check `if (remaining.length < 3) return { ok: false, error: 'At least three players are needed after names are drawn, so you cannot drop out to two players.' };` before calling `computeRepair`.
2. **ALGORITHMIC NOTE — Rotation cap (`k <= 4`) in `computeRepair`**
   - **Where:** [`amplify/functions/santa/repair.ts#L73`](../amplify/functions/santa/repair.ts#L73)
   - **Observed Behavior:** `for (let k = 2; k <= Math.min(4, order.length); k++)` stops searching at `4` changed rows. While minimal repairs almost always need `1–3` rows, a heavily constrained `>= 6`-player exchange whose valid repair requires rotating `>= 5` rows will return `null`.
3. **RELIABILITY NOTE — Non-atomic multi-step writes in `leaveExchange`**
   - **Where:** [`amplify/functions/santa/operations.ts#L416-L452`](../amplify/functions/santa/operations.ts#L416-L452)
   - **Observed Behavior:** Deletion of `WishlistItem`/`Participant` executes before updating repaired `Assignment` rows (`client.models.*` individual GraphQL mutations, no DynamoDB transaction). A mid-flight failure could leave inconsistent state.

---

### A.5 Dropout Privacy — **PASS (with Architectural Note)**

- `leaveExchange` returns strictly `{ ok: true }` (`operations.ts:457`) — no dropped player name, email, or modified pairings returned.
- `drawAssignments` creates `Assignment` rows with `revision: 1` (`operations.ts:372`). On repair, `leaveExchange` increments `revision` **only** on updated rows (`operations.ts:435`). Unaffected players retain `revision: 1` and see no change alert (`App.tsx:287-291`).
- Zero `console.log`/`error`/`warn` statements exist anywhere in `amplify/functions/santa/`.
- *Architectural Caveat:* Because `leaveExchange` deletes the dropped `Participant` record (`operations.ts:417`), players who remember the prior `Players` list can infer who left by checking who disappeared from the lobby — though neither the API nor UI reveals who that person drew or who drew them (nor any other unchanged/changed assignments).

---

### A.6 Join Rules — **PASS (with Uniqueness Note)**

- Code normalized via `.trim().toUpperCase()` on both UI ([`src/components/HomeView.tsx#L247`](../src/components/HomeView.tsx#L247), [`src/App.tsx#L353`](../src/App.tsx#L353)) and server ([`amplify/functions/santa/operations.ts#L253`](../amplify/functions/santa/operations.ts#L253)).
- Wrong code returns `'No game has that code.'`; `< 6` chars rejected with `'The code has six letters or numbers.'`.
- Duplicate join by the same Cognito `sub` returns `{ ok: true, exchangeId, alreadyJoined: true }` (`operations.ts:276-278`) without creating a duplicate `Participant`. Different `sub` with an already-used email is rejected (`'Someone already joined with this email. Sign in as them.'`).
- Post-draw joins blocked (`'Names are picked already. No one new can join.'`); post-end joins blocked (`'This game has ended.'`, using invalidated `'ENDED:' + code` lookup).
- *Minor Note (`operations.ts:93-100, 223-233`):* `newJoinCode()` generates a 6-character code (`30^6 = 729,000,000` possibilities) without querying DynamoDB to verify uniqueness first; `findExchangeByCode` reads `foundActive[0]`.

---

### A.7 Budget & Currency — **PASS**

- Server validates `Math.round(argNumber(event, 'budgetAmount')) > 0` and checks `currency` against `CURRENCIES = ['AUD', 'USD', 'INR', 'EUR', 'GBP']` (`operations.ts:5, 215-222`).
- Stored on `Exchange` (`budgetAmount: a.integer()`, `currency: a.string().default('AUD')`), returned in `myAssignment`, and displayed on both [`GameLobbyView.tsx#L108-L110`](../src/components/GameLobbyView.tsx#L108-L110) and [`PersonView.tsx#L228-L230`](../src/components/PersonView.tsx#L228-L230).

---

### A.8 Cities — **PASS**

- `Participant.city` stored on `joinExchange` (`operations.ts:285`), copied into `Assignment.receiverCity` during `drawAssignments` (`144`) and `leaveExchange` repair (`433`), returned on `santa.city` post-end reveal (`694`), and rendered with a pin chip on [`PlayersView.tsx#L96-L101`](../src/components/PlayersView.tsx#L96-L101) and [`PersonView.tsx#L237-L242`](../src/components/PersonView.tsx#L237-L242). Verified with multi-city groups.

---

### A.9 Wishlists, Input Validation & XSS — **PARTIAL (2 FAIL Findings)**

- **Add / Edit / Delete:** Handled server-side via `saveWishItem` and `deleteWishItem` (`operations.ts:460-535`), verifying membership (`mine`), ownership (`w.owner === sub`), non-ended game state, non-empty `title`, and non-negative numeric `price`. **PASS**
- **UI XSS Rendering (`dangerouslySetInnerHTML`, links):** Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, or `eval` across `src/` and `index.html`. All strings render via React JSX text interpolation (auto-escaped). All external wishlist links pass through `safeExternalUrl` ([`src/utils/url.ts#L1-L15`](../src/utils/url.ts#L1-L15)), allowing strictly `http:` / `https:` and rendering with `rel="noopener noreferrer"`. **PASS**
- **FAIL #1 — Server accepts unsafe link schemes (`javascript:`, `data:`, etc.)**
  - **Where:** [`amplify/functions/santa/operations.ts#L464`](../amplify/functions/santa/operations.ts#L464)
  - **Observed Behavior:** `const link = arg(event, 'link').trim() || null;` saves `javascript:alert(1)` into DynamoDB unvalidated (confirmed by `it.fails` in [`auditFeaturesSecurity.test.ts`](../amplify/functions/santa/__tests__/auditFeaturesSecurity.test.ts)). Only frontend rendering neutralizes it via `safeExternalUrl`.
  - **Suggested Fix:** Import/replicate URL protocol validation in `operations.ts`: normalize/parse with `new URL(...)`, allow only `http:` and `https:`, and return `{ ok: false, error: 'Product link must start with http:// or https://' }` when non-empty and invalid.
- **FAIL #2 — No max-length validation on user text inputs (client or server)**
  - **Where:** [`amplify/functions/santa/operations.ts#L214-L218`](../amplify/functions/santa/operations.ts#L214-L218) (`Exchange.name`), [`#L254-L256`](../amplify/functions/santa/operations.ts#L254-L256) (`name`, `city`), [`#L463-L465`](../amplify/functions/santa/operations.ts#L463-L465) (`title`, `link`, `note`), plus [`HomeView.tsx`](../src/components/HomeView.tsx) and [`WishesView.tsx`](../src/components/WishesView.tsx).
  - **Observed Behavior:** Strings of 20,000+ characters pass validation (confirmed by `it.fails` in [`auditFeaturesSecurity.test.ts`](../amplify/functions/santa/__tests__/auditFeaturesSecurity.test.ts)), risking DynamoDB item-size errors or layout overflow.
  - **Suggested Fix:** Enforce server-side and `maxLength` UI bounds (e.g., `exchange.name <= 80`, `player.name <= 60`, `city <= 60`, `wish.title <= 120`, `wish.note <= 300`, `wish.link <= 1000`).

---

## PART B: Privacy and Security Review

### B.1 Complete Schema, Operation & Authorization Inventory

Evidence inspected directly from [`amplify/data/resource.ts`](../amplify/data/resource.ts) and synthesized AppSync GraphQL/VTL artifacts in `.amplify/artifacts/cdk.out/`:

| Category | Name(s) | Auth Rule (`amplify/data/resource.ts` & Compiled VTL) | Client Access Summary |
|---|---|---|---|
| **Model** | `Exchange` | `allow.authenticated().to(['read'])` + `allow.resource(santa)` | Any signed-in Cognito user can call `getExchange`, `listExchanges`, `onCreate/Update/DeleteExchange`. CUD mutations (`create/update/deleteExchange`) reject User Pool callers (`$util.unauthorized()` in VTL) and allow IAM `santa` Lambda only. |
| **Model** | `Participant` | `allow.authenticated().to(['read'])` + `allow.resource(santa)` | Any signed-in Cognito user can call `getParticipant`, `listParticipants`, `listParticipantsByExchange`, `onCreate/Update/DeleteParticipant` (including **`excludedEmails`** and **`email`**!). CUD mutations reject User Pool callers. |
| **Model** | `WishlistItem` | `allow.owner().to(['read'])` + `allow.resource(santa)` | Only `owner === sub` can query/subscribe to their own wishlist rows (`getWishlistItem`, `listWishlistItems`, `listByParticipant`, `onCreate/Update/DeleteWishlistItem`). CUD mutations reject User Pool callers. |
| **Model** | `Assignment` | `allow.ownersDefinedIn('giverOwners').to(['read'])` + `allow.resource(santa)` | Only callers whose Cognito `sub`/`username` is in `giverOwners` (set solely to `[giver.owner]`) can read via `getAssignment`, `listAssignments`, `listAssignmentsByExchange`, or subscribe via `onCreate/Update/DeleteAssignment`. CUD mutations reject User Pool callers. |
| **Query** | `myAssignment` | `allow.authenticated()` (`santa` Lambda) | Verifies `sub` membership (`mineParticipant && mineRow`), returns caller's receiver + receiver's wishlist (+ caller's Santa only if `status === 'ended' && revealSantas === true`). |
| **Mutation** | `startExchange` | `allow.authenticated()` (`santa` Lambda) | Creates `Exchange` with `hostOwner: sub` and server-generated `joinCode`. |
| **Mutation** | `joinExchange` | `allow.authenticated()` (`santa` Lambda) | Normalizes code, rejects `'ended'` / `'drawn'`, creates `Participant` with `owner: sub`. |
| **Mutation** | `setExclusions` | `allow.authenticated()` (`santa` Lambda) | Updates `mine.excludedEmails` where `mine.owner === sub`. |
| **Mutation** | `removePlayer` | `allow.authenticated()` (`santa` Lambda) | Host-only (`exchange.hostOwner === sub`), pre-draw (`status === 'open'`). |
| **Mutation** | `drawAssignments` | `allow.authenticated()` (`santa` Lambda) | Host-only (`exchange.hostOwner === sub`), open & `>= 3` players. |
| **Mutation** | `leaveExchange` | `allow.authenticated()` (`santa` Lambda) | Caller-only (`mine.owner === sub`), active game (`status !== 'ended'`). |
| **Mutation** | `saveWishItem` | `allow.authenticated()` (`santa` Lambda) | Member-only, `owner === sub` on edits, active game (`status !== 'ended'`). |
| **Mutation** | `deleteWishItem` | `allow.authenticated()` (`santa` Lambda) | Member-only, `w.owner === sub`, active game (`status !== 'ended'`). |
| **Mutation** | `endExchange` | `allow.authenticated()` (`santa` Lambda) | Host-only, drawn-only, idempotent, sets 7-day `ttl`, invalidates `joinCode`. |
| **Mutation** | `deleteExchangeData` | `allow.authenticated()` (`santa` Lambda) | Host-only, ended-only, deletes `Assignment`, `WishlistItem`, `Participant` rows. |

#### Verification of Claims `(a)` through `(h)`

- **(a) No API lets any user, including the host, list ALL assignments of a game — PROVED (PASS)**
  - `Assignment` uses `allow.ownersDefinedIn('giverOwners').to(['read'])` (`resource.ts:69`), and AppSync VTL (`0bd672102...vtl`) enforces `$authFilter = { or: [{ giverOwners: { contains: sub } }, ...] }`. `operations.ts:146` sets `giverOwners: [giver.owner]`. A non-member host is in zero `giverOwners` arrays; a participating host is in only their own row. Subscriptions (`40e53bca...vtl`) apply `{ giverOwners: { contains: username } }` runtime filters.
- **(b) A user can read only THEIR OWN assignment — PROVED (PASS)**
  - Verified both on AppSync model queries (`giverOwners`) and `myAssignment` (`assignments.find(a => (a.giverOwners ?? []).includes(sub))`). Note: when `endExchange(..., revealSantas: true)` is chosen, `myAssignment` adds only `santa: { name, city }` (the single person who gave to the caller), never the full assignment table.
- **(c) A user can read only the wishlist of the person they drew, plus their own — PROVED (PASS)**
  - `WishlistItem` allows only `owner` read (`resource.ts:52`), and `myAssignment` fetches `listWishlist(mineRow.receiverParticipantId)` server-side (`operations.ts:683`). Wait: note that if a member queries `WishlistItem` directly, they see only their own rows.
- **(d) Bans are NOT readable by other players — DISPROVED (FAIL — HIGH PRIVACY RISK)**
  - **Evidence:** `excludedEmails` is stored directly on [`Participant`](../amplify/data/resource.ts#L31) whose auth is `allow.authenticated().to(['read'])` (`#L36`) with **no field-level restriction**. Confirmed in VTL (`88d5b708...vtl` & `6f3a2a9d...vtl`) and called in [`src/App.tsx#L242`](../src/App.tsx#L242): `listParticipantsByExchange` returns all fields (`excludedEmails`, `email`, etc.) of all players to any authenticated user over GraphQL/wire, and anyone can subscribe to `onUpdateParticipant` to watch teammates' ban edits in real time.
  - **Suggested Fix:** Move `excludedEmails` out of `Participant` into an owner-only model (e.g., `ExclusionPreference` with `allow.owner().to(['read'])`), or restrict `Participant.excludedEmails` via field-level `allow.owner().to(['read'])` / remove `allow.authenticated()` model reads in favor of a Lambda query returning only `{ id, name, city, owner, email: for-ban-ui }` without `excludedEmails`.
- **(e) Only the host can start the draw, checked on the server — PROVED (PASS)**
  - Enforced server-side at [`operations.ts#L350`](../amplify/functions/santa/operations.ts#L350): `if (exchange.hostOwner !== sub) return { ok: false, error: 'Only the host can pick names.' };`.
- **(f) Only members of a game can read its data — DISPROVED (FAIL — HIGH PRIVACY / IDOR RISK)**
  - **Evidence:** Both [`Exchange`](../amplify/data/resource.ts#L20-L22) and [`Participant`](../amplify/data/resource.ts#L35-L37) authorize `allow.authenticated().to(['read'])` globally with no membership check. Any signed-in Cognito user outside a game can run `listExchanges` / `getExchange` / `listParticipantsByExchange` and read arbitrary exchanges' `name`, `budgetAmount`, **`joinCode`** (allowing unauthorized joins!), player names, cities, emails, and `excludedEmails`.
  - **Suggested Fix:** Either replace direct `Exchange`/`Participant` reads with membership-verified Lambda queries (or store `memberOwners: string[]` synced on join/leave and authorize `allow.ownersDefinedIn('memberOwners').to(['read'])` while keeping `joinCode` host-only or unexposed to non-members).
- **(g) A user cannot modify another user's wishlist, bans, membership, or assignment — PROVED (PASS)**
  - Direct GraphQL CUD mutations on all 4 models deny all Cognito User Pool callers in VTL (`6918fc77...vtl`). All Lambda mutations derive caller `sub` from `event.identity.sub`, verify row ownership (`w.owner === sub`, `p.owner === sub`) or host status (`exchange.hostOwner === sub`), and ignore client-supplied identity fields.
- **(h) The draw and repair run server-side in Lambda and the browser never receives the full mapping — PROVED (PASS)**
  - Both `drawSecretSanta` and `computeRepair` run strictly inside `santa` Lambda (`operations.ts`). Neither `drawAssignments`, `leaveExchange`, nor `myAssignment` returns full pairings.

---

### B.2 IDOR Analysis (Every Client-Supplied ID Checked)

| Operation / Vector | Client ID Input | Server / Auth Verification | Status |
|---|---|---|---|
| `getExchange` / `listExchanges` | `exchangeId` | `allow.authenticated().to(['read'])` — trusts **any** authenticated user; leaks `joinCode`, title, budget, status of games caller is not in | **FAIL (IDOR Read)** |
| `getParticipant` / `listParticipants` / `listParticipantsByExchange` | `id` or `exchangeId` | `allow.authenticated().to(['read'])` — leaks players' names, cities, emails, and `excludedEmails` across games | **FAIL (IDOR Read)** |
| `saveWishItem` / `deleteWishItem` | `exchangeId`, `id` (wish id) | Server verifies `mine` (`p.owner === sub`) in `exchangeId`, then `mineWishes.find(w => w.id === id && w.owner === sub)` (`operations.ts:484, 527`) | **PASS** |
| `setExclusions` / `leaveExchange` / `myAssignment` | `exchangeId` | Derives `mine` from `event.identity.sub`, never takes `participantId` or `owner` from client (`operations.ts:309, 395, 677-679`) | **PASS** |
| `drawAssignments` / `removePlayer` / `endExchange` / `deleteExchangeData` | `exchangeId`, `participantId` | Verifies `exchange.hostOwner === sub`; `removePlayer` verifies `target` belongs to `exchangeId` (`operations.ts:330, 339, 350, 542, 611`) | **PASS** |
| `joinExchange` `email` argument | `email` | `emailOf(event, event.arguments.email)` (`operations.ts:63-67`) prioritizes Cognito `claims.email` (tamper-proof with ID token), **but** falls back to client-supplied `event.arguments.email` if `claims.email` is missing (e.g., Access token). | **NOTE (Low-Med)** |

---

### B.3 Lambda IAM Permissions (`santa`) — **PASS (with Minor Scoping Note)**

Evidence from synthesized CDK template in `.amplify/artifacts/cdk.out/`:
- `santalambdaServiceRole21A6460D`: Managed `AWSLambdaBasicExecutionRole` (CloudWatch Logs only).
- `santalambdaServiceRoleDefaultPolicy9261C830`: `ssm:GetParameters` scoped strictly to the 4 stack-specific AppSync/S3 parameter ARNs.
- `GraphqlAccessPolicy11EF5618C`: `s3:GetObject` scoped strictly to `modelIntrospectionSchema.json` in the stack's schema bucket, and `appsync:GraphQL` scoped to this stack's `amplifyDataGraphQLAPI` (`types/Query/*`, `types/Mutation/*`, `types/Subscription/*`).
- The Lambda execution role receives **no** direct `dynamodb:*` permissions; DynamoDB table access stays isolated in per-table AppSync data source IAM roles.
- *Minor least-privilege note:* Because `allow.resource(santa)` (`amplify/data/resource.ts:194`) applies schema-wide, `santa` is also granted AppSync permission on `types/Subscription/*`, which it never calls.

---

### B.4 Logging Audit — **PASS**

- Searched `amplify/` and `src/` for `console.*`: **0 matches**.
- Exceptions in [`operations.ts#L721-L723`](../amplify/functions/santa/operations.ts#L721-L723) return JSON error objects directly without `console.log`/`error` of assignments, wishlists, or bans.

---

### B.5 Repo Secrets, Git History & `.gitignore` Audit — **PASS**

- Checked tracked files (`git ls-files`) and full git commit history (`git log --all --name-only`): **zero** `.env*`, `amplify_outputs*`, `amplifyconfiguration*`, `.pem`, `.key`, `AKIA*`, or RSA private key commits exist (`NONE_COMMITTED`).
- Inspected `.gitignore` ([lines 10-31](../.gitignore#L10-L31)): covers `node_modules`, `.env`, `.env.*`, `.amplify`, `amplify_outputs*`, `amplifyconfiguration*`.
- Inspected `amplify_outputs.json` keys safely: contains only public Cognito/AppSync client metadata (`auth`: `user_pool_id`, `aws_region`, `user_pool_client_id`, `identity_pool_id`, `unauthenticated_identities_enabled`; `data`: `url`, `aws_region`, `default_authorization_type`, `authorization_types: ['AWS_IAM']`, `model_introspection`), with **`hasApiKey: false`** and **`allowUnauthenticatedIdentities = false`** ([`amplify/backend.ts#L15`](../amplify/backend.ts#L15)).

---

### B.6 Input Validation, Abuse Protection & Error Leakage — **PARTIAL (FAIL on Rate Limiting)**

- **FAIL — No rate limiting / abuse throttling:** Neither Lambda nor AppSync/WAF configures per-user/IP rate limits on `joinExchange` (6-char code guessing against active `joinCode`s), `startExchange` (unbounded `Exchange` creation), or `drawAssignments` (400-pass retry CPU loop).
  - *Suggested Fix:* Add AWS WAF rate-based rule on the AppSync endpoint or per-user DynamoDB cooldown/counter on `joinExchange` failed attempts (e.g., max 10 wrong codes per minute per `sub`).
- **Error leakage check:** Business errors return plain user-friendly messages; unexpected exceptions in `operations.ts:722` forward `err.message`, which could occasionally expose an internal runtime string if a network/SDK exception occurs.

---

### B.7 Decorative Animations & Dependencies Audit — **PASS**

- Audited [`SantaFlyover.tsx`](../src/components/santa/SantaFlyover.tsx), [`SantaDragging.tsx`](../src/components/santa/SantaDragging.tsx), [`SantaPeek.tsx`](../src/components/santa/SantaPeek.tsx) + [`useSantaPeek.ts`](../src/components/santa/useSantaPeek.ts), [`SnowmanBuilder.tsx`](../src/components/snowman/SnowmanBuilder.tsx) + [`useSnowmanBuilder.ts`](../src/components/snowman/useSnowmanBuilder.ts), [`XmasTree.tsx`](../src/components/tree/XmasTree.tsx), [`HangingCandyCane.tsx`](../src/components/decor/HangingCandyCane.tsx), [`Atmosphere.tsx`](../src/components/Atmosphere.tsx), and [`StarCursorTrail.tsx`](../src/components/StarCursorTrail.tsx) + [`useStarCursor.ts`](../src/components/useStarCursor.ts).
- **Privacy & Isolation:** Zero decorative components import `aws-amplify`, read app state/assignments/wishlists/bans/player counts, persist typed text (`useSantaPeek` accepts numeric `length` and `wordCount` only), or store data remotely; all respect `prefers-reduced-motion` and use `aria-hidden="true"` + `pointer-events: none` (except intentionally draggable snowman parts which pause during drag and clamp inside viewport).
- **Dependencies ([`package.json`](../package.json)):** Production dependencies contain only `react`, `react-dom`, `aws-amplify`, and `@aws-amplify/ui-react`. No heavy animation/game libraries added.

---

## PART C: AWS "Amplify Your Ideas" Hackathon Requirements

### 1. Built with Amplify Gen 2 & AWS Agent Toolkit Amplify Skill — **MANUAL**
- **Code check (`PASS`):** Uses `@aws-amplify/backend` `1.25.1` and `@aws-amplify/backend-cli` `1.10.1` (`defineAuth`, `defineData`, `defineFunction`, `defineBackend`).
- **Your Manual Action:** Keep screenshots proving installation and usage of the AWS Agent Toolkit / Amplify skill in your IDE/workspace during development.

### 2. Deployed on AWS Amplify Hosting from GitHub (`amplify.yml` & Build) — **FAIL (Missing `amplify.yml`) / Build PASS**
- **Local Build (`PASS`):** `npm run build` (`tsc -b && vite build`) succeeded cleanly (`dist/` = `6.8M`, `index-*.js` gzipped `258.25 kB`).
- **Hosting Config (`FAIL`):** No `amplify.yml` exists in the repository root (`NO_AMPLIFY_YML`). Amplify Hosting needs an explicit build spec for Gen 2 backend (`ampx pipeline-deploy`) + Vite frontend (`dist`).
- **Recommended `amplify.yml` to add when ready (do not commit secrets):**
```yaml
version: 1
backend:
  phases:
    build:
      commands:
        - npm ci --cache .npm --prefer-offline
        - npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID
frontend:
  phases:
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - '**/*'
  cache:
    paths:
      - .npm/**/*
      - node_modules/**/*
```
  *(In AWS Amplify Console, make sure the app branch build role has `BackendDeploy` / `AdministratorAccess-Amplify` permissions attached so `ampx pipeline-deploy` succeeds.)*

### 3. Live Public URL Verification — **MANUAL**
Follow these steps once deployed to Amplify Hosting:
1. Open the live `https://*.amplifyapp.com` URL in a **logged-out Private / Incognito desktop browser** AND on a **real mobile phone (or 375px viewport)**.
2. **Sign up & Sign in:** Register a host account (`User 1`), enter the Cognito email verification code, and confirm the Sign-in → Start/Join screen fits cleanly without horizontal scroll.
3. **Create game:** Start `"Winter Gift Circle"`, budget `50`, currency `AUD`, verify 6-character code and `Status: Open`.
4. **Join 3+ friends (`User 2`, `User 3`, `User 4`) in separate incognito sessions/phones:**
   - Join with the 6-char code (try lowercase + spaces), add different cities (e.g., Sydney, London, Tokyo), confirm automatic redirect to **My wishes** with the welcome banner and focused input.
   - Add wishes (1 with a safe `https://` link + note + price, 1 simple item).
   - Visit **Players**, tick an exclusion (`Do not pick me for`), or test `"Skip, nobody to avoid"` on the checklist.
5. **Draw names (`User 1` Host):** Verify `Draw names` unlocks at 3+ players, draw, check each user's **My person** card shows one unique match, city, budget, and their recipient's wishlist (no one else's!).
6. **Late dropout test:** While drawn (`4 -> 3`), have `User 4` click `Leave this game`. Confirm `User 4` returns to Home, **only affected giver(s)** see `"Your assignment changed..."`, and `User 4`'s name is never leaked in change banners.
7. **End game test:** Click **End game** as Host, choose reveal (or keep secret), verify **My person** and `Ended` summary card + 7-day data-retention note.

### 4. Public GitHub Repo & `README.md` Audit — **FAIL (Incomplete README + Uncommitted Changes)**
Remote configured: `https://github.com/parigalajashwanth-alt/secret-santa-sorted.git`.

| README Requirement | Status | Notes (`README.md:1-71`) |
|---|---|---|
| Repo is Public & pushed | **MANUAL** | Local working tree still has uncommitted changes (`M App.tsx`, `operations.ts`, `repair.ts`, `endGame.test.ts`, animations, `ChecklistCard.tsx`, etc.). Commit/push the target branch and verify GitHub visibility = Public. |
| What the app does | **PASS** | Present in [`README.md:3-6`](../README.md#L3-L6). Note: UI displays **SantaCircle** while README title says **Secret Santa, Sorted** — unify or clarify both names. |
| How it answers brief (draw + repair explained simply) | **PARTIAL** | [`README.md:19-40`](../README.md#L19-L40) summarizes directional bans & minimal-change `revision` repair, but lacks a clear step-by-step plain-English walkthrough of backtracking & cycle-splicing/rotation + the new End Game reveal/TTL lifecycle. |
| Architecture (Cognito, Lambda, DynamoDB, Amplify) | **PASS** | [`README.md:8-17`](../README.md#L8-L17) lists Cognito, AppSync, DynamoDB (`Exchange`, `Participant`, `WishlistItem`, `Assignment`), and Lambda in `ap-southeast-2`. |
| How to run locally | **PASS** | [`README.md:42-48`](../README.md#L42-L48) (`npm install`, `npx ampx sandbox --once`, `npm run dev`). |
| How to deploy to Hosting | **FAIL** | [`README.md:68-71`](../README.md#L68-L71) only says *"Ask for the Amplify Hosting setup..."* — missing real deployment steps (`amplify.yml`, connecting GitHub repo in Amplify Console). |
| Privacy design | **PASS** | [`README.md:26-40`](../README.md#L26-L40) covers owner-only `WishlistItem`, `giverOwners` `Assignment` auth, and server-side Lambda enforcement (note: fix Part B.1(d)/(f) read scopes before claiming bans/lobby metadata are private). |
| Estimated monthly cost | **FAIL** | Missing completely from `README.md`. |
| Note on AI-assisted artwork / licensed assets | **FAIL** | Missing completely (needs attribution/disclosure for generated artwork in `public/backgrounds/*.jpg`, `public/santa/*.png`, `public/snowman/*.png`, `public/tree/*.png`, `public/decor/candy-cane.png`). |
| Screenshots section | **FAIL** | Missing completely from `README.md`. |

### 5. Demo Video (`< 3 minutes` — **165-second Shot-by-Shot Script**) — **MANUAL**

- **0:00 – 0:15 (15s) — Hook & Problem:** Show landing/sign-in page (`SantaCircle`). VO: *"Organizing a friend-group Secret Santa across cities breaks down quickly: spreadsheets leak pairings to the host, couples need exclusions, and a last-minute dropout normally forces a complete restart."*
- **0:15 – 0:35 (20s) — Auth & Game Creation (Host):** Sign in via Cognito. On Home (with sleigh flyover), host creates `"Cross-City Holiday"`, sets budget `AUD 50`, clicks **Create the game** -> shows **Game** tab, Invite Ticket (`copy code`), and `0 of 3 needed`.
- **0:35 – 1:05 (30s) — Friend Joins & Private Wishlist Flow (2nd Window):** Switch to incognito friend (`Bob`, city `London`). Enter code -> immediate redirect to **My wishes** with welcome banner and focused input (`SantaPeek` peeks after typing!). Add `"Pour-over Coffee Kettle"` (`https://...`, `AUD 45`). Switch to **Game** to show **Your Secret Santa checklist** (`1 of 4 done`, thin gold progress bar).
- **1:05 – 1:30 (25s) — Multi-City Players & Hard Part #1 (Directional Bans):** Switch to **Players** tab with 4 friends (`Melbourne`, `London`, `Tokyo`, `Toronto`) and animated tree. Tick directional ban (`Alice` excludes `Bob`, **Players** checklist updates). Show **Draw names** unlocking at 3+, click **Draw names**. Explain server-side shuffled backtracking in Lambda (`draw.ts`).
- **1:30 – 1:55 (25s) — Unwrap Match & Host-Blind Privacy:** Show **My person** gift-box unwrap animation -> `"You are gifting to..."`, city chip, budget pill, and recipient's private wishlist. Briefly highlight AppSync `giverOwners` rule so **not even the host** can list others' matches.
- **1:55 – 2:20 (25s) — Hard Part #2 (Late Dropout Minimal Repair):** Have 1 player leave mid-game via **Leave this game**. Show in another player's view: either unchanged (`revision: 1`, zero spoilers) OR the single affected giver seeing `"Your assignment changed after a player left"` (`revision: 2`) while nobody learns who left or other matches (`computeRepair` splice / `k <= 4` rotation).
- **2:20 – 2:45 (25s) — End Game, Architecture & Close:** Host clicks **End game -> reveal Santas**, showing `"Your Secret Santa was: ..."` and 7-day DynamoDB `ttl` retention note. Cut to architecture slide (Cognito + AppSync + Lambda + DynamoDB + Amplify Gen 2) and live URL. Total: **2m 45s (165s)**.

### 6. Hackathon Article (`>= 500 words` — Outline & Factual Details) — **MANUAL**

Use this structured outline (~750–900 words when expanded) grounded directly in verified repo details:

1. **Title Idea:** *Zero-Spoiler Secret Santa Across Cities with AWS Amplify Gen 2, Minimal-Change Graph Repair, and DynamoDB TTL*
2. **What I Built & Why It Matters (~100 words):**
   - `SantaCircle` ("Secret Santa, Sorted"), a full-stack Christmas gift exchange for friends across different cities (budget + currency selector `AUD`/`USD`/`INR`/`EUR`/`GBP`, city tags, private wishlists, directional exclusions, host-blind matching, interactive festive canvas-free CSS/PNG animations, and clean End Game lifecycle).
3. **The Hard Problem It Solves (~120 words):**
   - Standard tools let the organizer peek at a spreadsheet or require full re-draws whenever someone drops out after names are picked—spoiling existing matches.
   - Requirements: (1) valid derangement under one-directional & mutual exclusions (`draw.ts`), (2) minimal disruption when a player drops out late (`repair.ts`), and (3) strict server-side isolation so no client—including the host—can query anyone else's match (`Assignment` `ownersDefinedIn('giverOwners')`).
4. **The "Aha!" Moment (~150 words):**
   - Modeling a Secret Santa draw as directed edges and solving dropout repair incrementally instead of regenerating the whole graph: `computeRepair` first attempts a 1-row splice (`G -> R`) when giver `G` to the dropped player `D` can legally take `D`'s recipient `R`. When that breaks a self-loop or ban, it searches subsets of `k = 2..4` givers for the rotation with minimum changed rows (`1.123` changed rows on average in a 10-player game across 1,000 simulated drops!).
   - Bumping an integer `revision` field **only** on modified rows lets affected players get a calm `"Your assignment changed"` notice without logging or exposing *who* dropped out.
5. **Architecture & Helpful Amplify Gen 2 Tip/Resource (~150 words):**
   - **Stack:** Cognito (email OTP auth, unauthenticated identities disabled), AppSync GraphQL (`userPool` + IAM), 1 TypeScript Lambda (`santa` on Node 22), 4 DynamoDB tables (`Exchange`, `Participant`, `WishlistItem`, `Assignment`) with 7-day `ttl` enabled via CDK `cfnResources`.
   - **Tip:** Using `schema.authorization((allow) => [allow.resource(santa)])` on custom mutations/queries keeps sensitive multi-record orchestration inside Lambda while blocking direct AppSync CUD mutations from clients. Injecting `SantaDataClient` via `createSantaHandler(client)` in `operations.ts` makes the entire AppSync + DynamoDB workflow unit-testable in `Vitest` in milliseconds without deploying on every edit!
6. **What I Learned & What I Would Do Differently (~120 words):**
   - Code-auditing our own AppSync VTL templates revealed that putting `excludedEmails` directly on `Participant` (`allow.authenticated().to(['read'])`) allows authenticated users to read others' exclusion lists and lobby `joinCode`s over GraphQL. Next iteration: split exclusions into a strict `allow.owner().to(['read'])` model and gate lobby metadata behind membership-verified reads.
   - Add WAF/per-user rate limiting on `joinExchange` and server-side URL/max-length guards on `saveWishItem`, plus refine the `3 -> 2` post-draw dropout error message.
7. **Estimated Monthly Running Cost (~100 words — Factual Estimate):**
   - For a typical holiday circle (`10` friends, `~1,000` GraphQL/Lambda invocations & `~2,000` DynamoDB reads/writes over December, `< 7 MB` frontend):
     - **Amazon Cognito:** Free Tier (`50,000` MAUs free/mo) → **\$0.00**
     - **AWS Lambda (`santa`):** Free Tier (`1M` requests & `400,000 GB-seconds`/mo free) → **\$0.00**
     - **Amazon DynamoDB (on-demand + 7-day TTL cleanup):** Pay-per-request well under Free Tier (`25 GB` + `2.5M` requests) → **\$0.00** (typically `< \$0.10` outside Free Tier)
     - **AWS AppSync & Amplify Hosting (`dist/` 6.8 MB):** Within Free Tier (`250k` AppSync queries + `1,000` build minutes + `15 GB` served); outside Free Tier **~\$0.50–\$2.00/mo** depending on traffic/builds.
     - **Total estimated monthly cost:** **\$0.00/mo** (under AWS Free Tier) to **< \$2.00/mo**.

### 7. Category Tag — **MANUAL**
*(Note: Prompt truncated at `"7. One category tag. MANUAL: suggest"` — confirm exact tag spelling on the hackathon submission portal.)*
- **Best primary category tag:** **Consumer Apps** (or **Social & Community** / **Web Apps**, depending on the portal's exact dropdown list — **Best Solo/Holiday App** if a themed tag exists).

---

## Automated Checks Run (Post Test-Creation, Unmodified Source)

```text
npm run lint   -> 0 errors, 4 warnings (pre-existing fast-refresh/effect warnings in src/main.tsx & src/App.tsx)
npm test       -> 5 test files, 32 passed | 3 expected fail (it.fails audit gaps proving Part A.4 3->2 error & A.9 server validation)
npm run build  -> tsc -b && vite build passed (dist/ = 6.8M; largest chunk index-*.js 935.17 kB / 258.25 kB gzipped)
```

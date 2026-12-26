# Oriath Scales

Oriath Scales is a free, open-source price checker for Path of Exile 2. You copy an item in the game and paste it into the app. The app then opens a matching search on the official trade site. It is a SvelteKit app with no accounts and no database.

## A note from lost-saint

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

## What we protect

1. **Searching works without settings.** Pasting an item and clicking search gives useful results. Every setting is optional.
2. **Users see what we couldn't match.** A search that drops a stat without saying so gives a wrong price.
3. **We send few requests to the trade API.** It is undocumented and rate limited, and the app can't work without it. Keep the "not affiliated" disclaimer in the README.
4. **The app works on phones.** Layouts fit a 390px wide screen. Make new buttons and menus at least 44px tall.
5. **The app stays fast.** Lots of apps have gotten bogged down with bad tech decisions and "slop". Make sure all changes are considerate of performance impact.

## Terminology

- **you** = the agent reading this file. **we / us** = lost-saint and the people building Oriath Scales. **user** = the player checking a price.

## Where code lives

- `src/routes` - the page and the API endpoints. Keep endpoints thin.
- `src/lib/components` - Svelte UI. Components only display results.
- `src/lib/utils` - item parsing, stat matching, query building and saved searches. Put logic here, where tests can import it.
- `src/lib/server` - everything that calls Path of Exile, plus the in-memory cache. The browser never gets this code.
- `src/lib/constants` - the map from item classes to trade categories.
- `src/lib/types` - types shared by more than one file.
- `src/styles` - global CSS and the color, font and size variables.
- `scripts` - the script that refreshes the files in `src/lib/server/cache`.
- `tests` - unit tests. `tests/fixtures` holds real item text copied from the game.

## Three ways to hurt yourself

1. **Killing by pattern.** Never `pkill -f`, `pgrep | kill`, or `kill` a PID you found by matching a name or path. Your own agent process can have this repo's path in its argv, and other dev servers may be running. Kill only a PID you captured at spawn, or the owner of your port from `ss -H -ltnp` after confirming `/proc/<pid>/cwd` is this repo.
2. **Unbounded loop scripts.** Cap ad hoc scripts that build, bundle, or replay data in a loop. Limit the item count and wrap the command in `timeout`. After an unexpected kill (exit 137), make the job smaller before you run it again.
3. **Detached servers.** Start dev servers and builds from your own shell so they exit with your session. Never detach with `systemd-run`, `nohup`, `setsid`, or `tmux` unless asked.

## Easy ways to break it

- **Local and global stats have different ids.** "+30 to maximum Energy Shield" on a chest is not the same trade stat as on a ring. The wrong id returns zero results and no error. See `isLocalStat`.
- **Labels are also keys.** Ticked stats and edited minimums are stored by the option's label. If you reword a label, saved searches lose their ticks for it.
- **The app needs the files in `src/lib/server/cache`.** The server uses `stats.json` when the trade API is down, and the tests read it. `exchange-items.json` names the items on the currency exchange, so new items have no price until it is refreshed. Don't edit them by hand. Run `bun run update-cache`, which needs `PUBLIC_EXILE_CONTACT_EMAIL`.
- **Don't convert currency prices.** Show the currency the item really sold for. Few players trade Divines for Exalted Orbs, so going through that rate is 10% off.
- **TypeScript stays on 6.** `typescript-eslint` doesn't support 7 yet.
- **`bun run lint` changes files.** It runs Prettier on `src` and `tests` first.

## Cover every case

Most bugs here come from a change that works for one item and fails for others. Check every case your change affects:

- **Copy formats.** The detailed copy adds `{ Prefix Modifier ... }` lines and roll ranges like `104(100-119)`. The plain copy has neither.
- **Rarities.** Test normal, magic, rare, unique and unidentified items.
- **Item classes.** Weapons search by DPS. Waystones, tablets, charms and relics search by base type. Add a new class to `item-class-map.ts`. If its base type sets the price, add it to `BASE_TYPE_BY_CLASS` too.
- **Stat wording.** Some stats have no number, and some have a range like "Adds 5 to 10". Some say "reduced" or "less". An item can list the same stat twice, or mark it `(rune)` or `(implicit)`.
- **Saved searches.** Give a new setting a default and a check in `saved-searches.ts`, so older saved searches still load.
- **Reverse states.** Every way in needs a way out and a way to see it (save/delete, tick/untick). A one-way door is a bug.
- **Shared logic.** Before fixing logic in one place, search for a copy and fix every copy, or replace them with one shared version.
- **Text.** Update the guide in `tip.svelte` and the feature list in the README when the app changes.

## Checking your work

- Run `bun run test`, `bun run check` and `bun run lint` before you hand work back. The tests don't use the network.
- Run `bun run build` after you change dependencies or config.
- Run `npx -y @sveltejs/mcp svelte-autofixer <file>` on each Svelte component you change.
- Add a test for each matching bug, with item text in the game's real format. Assert the exact id or value. A test that compares two lookups passes when both find nothing.
- For other fixes, proof is not automatically a permanent test. Zero new tests is valid.
- Give user-visible changes one integrated pass in a real browser, at desktop and phone width. Walk the flow as a user using the feature. Check layout, visual hierarchy, and ergonomics, and fix anything rough until you are satisfied before handing back.
- When you change the query, try it on the live trade API. Unit tests can't tell whether the trade site accepts it. Use a current item, because base types that left the game return a 400 error.
- Wait at least 4 seconds between live searches, and send fewer than ten per change. The limit is per IP address, so `curl` and your browser share it.
- Keep `curl`'s default user agent. Cloudflare blocks requests that pretend to be a browser.

## Taste

- Complexity belongs at the edges, where the app talks to Path of Exile. UI stays dumb.
- Inferred types over annotations. any is the enemy.
- Use Svelte 5 runes. Use `$derived` for values you can compute. Use `$effect` only to sync with something outside Svelte.
- Validate API responses, `localStorage` and request bodies. Don't cast them.
- Use the CSS variables in `src/styles/tokens.css`.
- Default to no comment. Write one only for a constraint, external quirk, or invariant the code can't show (1 to 4 lines max).
- No continuously repainting animations. They peg the GPU on high-refresh displays. A loading spinner is fine.
- Security matters, but do not over-index on dev-only features.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.

## Documentation

- Most code changes do not need a documentation change. Agents can read the code.
- Before adding a paragraph here, ask what an agent would get wrong without it. If reading the relevant code answers the question, leave it out.
- When a rule here changes, rewrite or remove the old text. Do not append another account of the new behavior.

## Git and pull requests

- Commit, push, merge or open a PR only when asked.
- Work on a branch such as `feat/pick-stats`.
- Start commit and PR titles with `feat:`, `fix:`, `docs:` or `chore:`. Then say what changes for the user.
- One request is one PR. Split only when asked.
- In the PR body, give the problem in a sentence or two, then how you fixed it, then your proof. End with the model and harness that did the work.
- UI changes need before and after images. Motion or timing needs a short video. Upload them to GitHub.
- Verify each review bot finding against the source. Fix real ones, and dismiss false positives with a written reason.
- Keep plans, notes and test screenshots out of the repo.

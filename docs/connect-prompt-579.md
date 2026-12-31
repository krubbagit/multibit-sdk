# Connect prompt: Designer FTUE (game 579)

Paste this into an AI coding agent in an empty folder. Replace `<SDK>` with the path of this repository, built with
`npm run build`. The game must be set to Direct Link or higher.

---

Build a small web front end for my MultiBit game "Designer FTUE" (game 579). The game already runs on the MultiBit
server; you only build the screens, with its SDK.

Setup:

1. Create a Vite project with the `vanilla-ts` template and run `npm install <SDK>/packages/sdk`.
2. Read `node_modules/@multibit/sdk/AGENTS.md` and `node_modules/@multibit/sdk/README.md` before writing code.
3. Run `npx --no-install multibit contract 579 --out src/multibit.contract.ts`. If it says the game cannot be read,
   stop and tell me to set it to Direct Link. A warning that `startLocation` could not be read is fine:
   `save.navs()` knows its navigation items.
4. Keep the dev server on port 5173. The API refuses other addresses.

The game: a woodcutter starts with 30 gold beside a tree, a shop and an old journal.

- `axe.buy` costs 25 gold. With an axe, `tree.harvest` gives wood.
- `wood.buy` costs 5 gold and `wood.sell` pays 3.
- `axe.upgrade` costs 40 gold and a sharpening stone.
- `sawmill.build` costs 5 gold. `sawmill.produce` turns 2 wood that lie at the place into 1 lumber.
- `oldJournal.open` gives a story. Play it with `playStory` of `@multibit/sdk/story`, in a 16:9 box over the page: see "Stories" in the README.
- The navigation item `toOverlook` leads to the overlook and costs 1 gold. Nothing leads back.

Build one page with: the gold count, the name of the current place, a "go to" button for every entry of `save.navs()`
that calls `save.travel` with it, a Play button for every story in `save.stories()` and `save.openStories()`, the bag, what lies at the place, the shop, a button for every other action in
`save.available()`, and a line that says what the last action changed or why it was refused. Reloading the page must
continue the same save. Keep the default loading of places: each one is read when the player arrives.

Done means: from a fresh page I can buy the axe, harvest the tree, sell the wood and see the gold change each time, a
reload shows the same numbers, and travelling to the overlook changes the place on the page. `npx tsc --noEmit` passes.

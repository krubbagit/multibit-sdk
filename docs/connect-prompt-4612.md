# Connect prompt: Tide Market (game 4612)

Paste this into an AI coding agent in an empty folder. Replace `<SDK>` with the path of this repository, built with
`npm run build`. Tide Market is a small game made for trying the SDK; it is set to Direct Link.

---

Build a small web front end for the MultiBit game "Tide Market" (game 4612). The game already runs on the MultiBit
server; you only build the screens, with its SDK.

Setup:

1. Create a Vite project with the `vanilla-ts` template and run `npm install <SDK>/packages/sdk`.
2. Read `node_modules/@multibit/sdk/AGENTS.md` and `node_modules/@multibit/sdk/README.md` before writing code.
3. Run `npx --no-install multibit contract 4612 --out src/multibit.contract.ts`. If it says the game cannot be read,
   stop and tell me.
4. Keep the dev server on the address I gave you. The API refuses addresses it does not know.

The game: a fisher starts at the Dock with 20 coins. There are two places, the Dock and the Market.

- At the Market: `net.buy` costs 10 coins, `bait.buy` costs 3, `lantern.buy` costs 30 (there is one lantern).
  `fish.sell` pays 2 coins and `smokedFish.sell` pays 8.
- At the Dock: with a net in the bag, `fishingSpot.catchFish` gives 1 fish at once.
  `smokehouse.smokeFish` takes 2 fish and 10 seconds, then the player collects 1 smoked fish.
- The navigation items `toMarket` and `toDock` lead between the two places. Travel is free and instant.
- The game has no stories, so leave out `@multibit/sdk/story`.
- A net also lies on the ground at the Dock. Give it a Pick up button (`save.pickUp`).

Build one page with: the coin count, the name of the current place, a "go to" button for every entry of `save.navs()`
that calls `save.travel` with it, the bag, what lies at the place, the shop, a button for every other action in
`save.available()`, a progress bar and a Collect button for what is running, and a line that says what the last action
changed or why it was refused. Reloading the page must continue the same save. Keep the default loading of places:
each one is read when the player arrives.

Done means: from a fresh page I can go to the Market, buy the net, go back, catch two fish, smoke them, watch the
ten seconds run, collect the smoked fish, sell it at the Market and see the coins change each time; a reload shows
the same numbers; and buying the lantern works once I have 30 coins. `npx tsc --noEmit` passes.

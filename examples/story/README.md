# Story test page

Plays the stories of a MultiBit game with `playStory`, in one HTML page and one script, without a bundler. It is set up for game
3553, "Night Train to the Border", on the hosted API. Each call writes one line of JSON to the log on the page and to `window.__log`.

From the root of the repository:

```sh
npm install
npm run build
node examples/story/copy-sdk.mjs
python3 -m http.server 5173 --directory examples/story
```

Then open `http://localhost:5173/`. The port matters: the API refuses other addresses. Stop the server with Ctrl+C.

- **Stories here** are `save.stories()`, **Stories not finished** are `save.openStories()`. Nothing plays by itself: press Play.
- **Close the story** ends one with `signal`. A story that repeats for ever ends only that way.
- **Start over** deletes this browser's save of the game and makes a new one.
- `requests` in a line are those that the SDK made during the call. The pictures, the sounds and the player file are not counted.

| In the address | |
|---|---|
| `?game=other.json` | Another contract file, beside `index.html` |
| `&marker=arrivalMarker` | The key of the game's arrival marker, for `travel.spot`. Game 3553 has none |
| `&api=https://localhost:7182/api` | Another server |

`multibit.contract.json` was made with the first line below, without a token. Run it again when the game's rules have changed, or for another
game:

```sh
node packages/sdk/bin/multibit.mjs contract 3553 --format json --out examples/story/multibit.contract.json
node packages/sdk/bin/multibit.mjs contract <gameId> --format json --out examples/story/other.json
```

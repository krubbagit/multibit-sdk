# MultiBit SDK

Build your own front end for a MultiBit game. **Preview: anything may change.**

- `packages/sdk`: the SDK, the contract generator and their [README](packages/sdk/README.md)
- `examples/vanilla`: a front end in one HTML page and one script
- `examples/slice3d`: a 3D game played from start to reload by a script, without a screen; it needs a game with the content named at its top, and plays stories when that game has them
- `examples/story`: a page that plays the stories of a game, with their choices, and writes down what each call gave ([README](examples/story/README.md))
- `docs/static-site-guide.md`: adding MultiBit rules to a game that is plain files, without npm: get the one-file build, make the contract, guest saves, stories, a request queue, refusals
- `docs/connect-prompt-4612.md`: a prompt that has an AI agent build a front end for Tide Market, a small game made for trying the SDK (`docs/connect-prompt-579.md` is the same for a second game)

```sh
npm install
npm run build
npm test
npm run example   # http://localhost:5173, against a local API on https://localhost:7182
```

The example needs a local API with a certificate your browser trusts: open
`https://localhost:7182/api/GameConfig/579` once and accept it. The game must be set to Direct Link or higher.
The contract generator runs in Node, which has its own certificate list; give it the local one with
`dotnet dev-certs https --export-path dev-cert.pem --format PEM --no-password` and `NODE_EXTRA_CA_CERTS=dev-cert.pem`.

After the server's enums change, run `npm run gen:enums -w @multibit/sdk` with a WorkshopAPI checkout beside
this repository, or point `WORKSHOP_API_DIR` at one.

# Tests

`./run.sh` runs them all; screenshots land in `out/`.

| | |
|---|---|
| `unit/` | reply parsing, gestures, expressions, memory, reminders (plain node) |
| `web/` | the page in Chromium, with the Android side played by a stand-in |

`web/journey.js` walks through nearly everything and takes a few minutes.
None of them needs a model, a phone or an API key.

The app's native side has its own tests, run on the computer with a simulated
Android: `cd ../android && ./gradlew testReleaseUnitTest`.

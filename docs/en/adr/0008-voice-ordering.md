# ADR 0008 — Voice ordering & kitchen read-aloud

- Status: Accepted · Date: 2026-12-02

## Context

Waiters (and guests via QR) want to speak an order, with notes, into a phone instead of
tapping every item; the kitchen wants to **hear** new tickets instead of watching a screen.
Restaurants are noisy (fans, music, blenders, chatter), phones vary widely, and guests
install nothing. Speech must never create an order nobody checked; guests' voices must not be
kept (personal data — Decree 13/2023); and there must be no per-minute cost before a paid
plan exists.

## Decision

1. **Recognition on the device.** The app uses `speech_to_text` (the Android/iOS recogniser);
   the guest web page uses the browser's Web Speech API. The speaker picks `vi-VN` or
   `en-US`. There is no recognition server of our own.
2. **The API takes text only and returns a draft.** Text ≤ 500 characters (`plainText`); the
   parser runs on the server against the current menu (prices and sold-out state come from
   the server), with caps on tokens, lines and quantities, accent-insensitive matching that
   tolerates small mistakes, and suggested alternatives. It creates no order, writes nothing
   to the database and never logs what was said. The user always reviews the draft and then
   submits through the normal ordering API (`Idempotency-Key`, prices recalculated, every
   check that a hand-built order gets).
3. **Noise is handled in layers, without audio filtering (DSP).** Google/Apple recognisers
   are trained on raw audio — noise suppression or automatic gain before recognition usually
   **lowers** accuracy; and a web page on a phone cannot insert a filter into the Web Speech
   API's microphone stream (`start(audioTrack)` exists only in desktop Chrome). Instead:
   - the screen gives tips for noisy places and shows a level meter so users know the mic is
     listening;
   - listening stops when the speaker pauses, after 20 s at most if the noise never stops;
   - a result with no letters or digits (noise only) counts as "nothing heard" and is not
     sent to the server;
   - phrases the recogniser never finalised or scored below 0.6 show an "unclear" warning;
   - the server drops hesitations ("ờ", "ừm", "uh"…); lines matched approximately, quantities
     cut to the cap and unusually long notes (> 8 words) are marked "unsure" for checking.
4. **A `voice_ordering` module** (on by default, depends on `orders` + `menu`) with a
   `guestVoice` setting to turn it off for guests only. Module off → the API returns 403, the
   mic buttons disappear and the kitchen stops reading. No separate permission: anyone with
   `order.create` can use it. Throttles: 30/min (staff), 20/min per table + IP (guests);
   guests have tighter quantity/line caps.
5. **The kitchen reads aloud on the device** with `flutter_tts`: only on the kitchen (KDS)
   surface while the module is on; auto-reading new tickets is a per-device choice, off by
   default; the queue holds at most 5 utterances, markup characters are removed, and leaving
   the screen, switching branch or turning the module off stops it at once. The spoken sentences are
   translatable texts (`kitchen.speech.*`) that the shop can customise.
6. **Plugin workarounds.** `speech_to_text` 7.5.0 miscalculates its `listenFor`/`pauseFor`
   timer (cutting speech off after a few seconds) → the app runs its own timers (3 s of
   silence, 6 s for the first words, 20 s at most), sets `finalTimeout` to zero and waits
   300 ms after "done" because Android reports errors after it. `flutter_tts` 4.2.5: no
   `awaitSpeakCompletion` (on iOS `stop` never resolves the pending wait); iOS plays through
   the `playback` category with `duckOthers`.

## Consequences

- No recognition fees and no server of ours ever holds audio. In exchange, accuracy depends
  on the phone/browser, and Google/Apple recognisers may process audio on their own servers
  — the UI says so (a privacy line next to the mic button, the iOS microphone permission
  text).
- Firefox and some browsers have no Web Speech API → the mic button hides itself and guests
  still order by tapping. Safari may not score results (a score of 0 means unscored), in
  which case only the finalised state is used.
- A draft can be wrong → the review step is mandatory; voice opens no new path into orders.
- Future work: per-product voice aliases, phrase hints for recognisers, cloud recognition for
  higher plans (with explicit consent) — see [EXTENSIONS.md](../EXTENSIONS.md).

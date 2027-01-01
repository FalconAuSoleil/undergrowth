# Undergrowth

**Real grass has roots. Astroturf has wires.**

Is this outrage real, or was it planted? Type a story, or paste a YouTube link. Every public post we find about it grows as a tuft of grass on a 3D island. Posts that people wrote on their own grow as wild grass with their own roots. Posts that several accounts push together in lockstep grow as plastic turf, all wired to the same box. Dive underground and follow the wires.

![The island for the French protests of October 2026](docs/field.jpg)
![Under the island: pale roots, and orange wires that lead to three owners](docs/underground.jpg)

Built for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## Three things to do

1. **Grow** a story. Gemini turns your words, or the claim made in a video, into a multilingual search. The posts arrive live.
2. **Look underground.** Click a box to see the proof: two posts side by side, the seconds between them, and the odds of that happening by chance.
3. **Ask.** "Who planted this?" Gemini answers by flying the camera to the evidence.

Two fields are already grown, so you can look around without waiting: the French protests of October 2026 (a real movement, with a layer of plastic on top) and the anger over 2026 World Cup ticket prices (it grew on its own).

## What Gemini does, and what it is not allowed to do

| Role | Model | Job |
| --- | --- | --- |
| Scout | `gemini-helium` | Reads the request, or watches the YouTube video, and writes the search plan in several languages. Refuses to search private people. |
| Sorter | `gemini-helium`, `gemini-3.5-flash-lite` | Names the stories inside the event, then reads every post and files it, or sets it aside as off topic. |
| Skeptic | `gemini-helium` | Defends the accused. Looks for an innocent reason behind each flagged group: a petition, a lyric, a game score. |
| Guide | `gemini-helium` | Answers questions with function calls that move the 3D camera and open the evidence. |

All calls go through the Interactions API with `@google/genai`. Typed answers use a JSON schema and are validated again with Zod.

**Gemini can clear, never accuse.** Coordination is decided by arithmetic, not by a model. The skeptic can only release a group, and only by quoting words that really are in the posts: a quote that does not exist is thrown away. If Gemini does not answer, groups without a documented owner are hidden, not shown.

## How plastic is measured

- **Same words.** Posts are compared by three-word sequences. Signatures that a channel adds to every post are learnt and removed first.
- **Too fast, too often.** People repeat each other, but not instantly, again and again. We timed 532 pairs of ordinary accounts on everyday topics (`scripts/calibrate.ts`, `data/reaction.json`) and compare each pair, and each crowd, with that.
- **Corrected for luck.** With thousands of pairs, some coincidences are certain. p-values are combined with Fisher's method, then corrected with Benjamini-Hochberg at a 1% false discovery rate.
- **Benefit of the doubt.** Newsrooms, shared headlines, cross-posting and declared bots are left out. Two private people are never flagged on one coincidence.
- **Copied is not guilty.** When a network copies a channel, only the copies hang on the wire.

**We tried to make it fail** (`pnpm eval`, results in `data/eval.json`). On 19,951 Bluesky posts by 15,706 accounts about 24 ordinary topics, it flagged nobody. Then we hid artificial swarms among real posts:

| Swarm | copies within 5 s | 30 s | 2 min | 10 min |
| --- | --- | --- | --- | --- |
| 12 accounts, 1 text | 100% | 100% | 96% | 0% |
| 5 accounts, 2 texts | 100% | 96% | 20% | 0% |
| 2 accounts, 4 texts | 100% | 96% | 56% | 0% |
| 2 accounts, 1 text | 0% | 0% | 0% | 0% |

So it is strict, and a patient or rewording swarm escapes it. That is the trade we chose.

## Who is named

A country appears only when a public body, a research group or the outlet itself documented it (`data/actors.json`, each entry with its references). Otherwise the wire ends in the dark and the page says so. Coordination shows who amplified a story, never who started it.

## What it cannot see

- It reads Bluesky, Mastodon, public Telegram channels, news articles and the sites of the Pravda network. It does **not** read X, TikTok, Facebook or private groups.
- It looks on purpose at channels known to feed an influence network. The share of plastic on an island is **not** the share of plastic on the internet.
- "With their own roots" means that we found no coordination. It does not prove that a post is sincere or true.

## Private people

Accounts of private people become a random code before anything leaves the server. The key lives in memory for one process, so nobody can reverse it, us included. Handles, addresses and personal pages are masked in the text, times are rounded to the minute unless the time is the evidence, and we never link to their posts. `test/privacy.test.ts` checks this on every published file.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add your key from https://aistudio.google.com/apikey
pnpm dev
```

```bash
pnpm test                               # detector, layout, privacy
pnpm eval                               # false alarms and blind spots, on live data
pnpm case paris-october-2026            # collect a past event again
pnpm case paris-october-2026 --reuse    # only sort it again
```

The collectors need no key. Without `GEMINI_API_KEY` the two prepared fields still open, sorted by keywords instead of by Gemini, and the page says which one it was.

## Where things are

```
lib/sources/   collectors          lib/detect/   the arithmetic
lib/gemini/    the four roles      lib/grow.ts   the pipeline, streamed to the page
world/         the 3D island       components/   the page around it
data/          measurements, actors, watchlist, prepared cases
```

Next.js, React and TypeScript. The island is three.js with our own shaders and geometry: no 3D model or texture was downloaded.

## What is new, and what is not

All the code, design and data in this repository were made during the hackathon. The question comes from an earlier hackathon project of ours, a monitoring dashboard about online propaganda. No code, interface or data was carried over. We built it with an AI coding assistant.

Made by others:

- Libraries: `@google/genai`, `next`, `react`, `three`, `postprocessing`, `zod`. Font: Bricolage Grotesque (SIL Open Font License).
- Telegram watchlist: [CheckFirst, pravda-network](https://github.com/CheckFirstHQ/pravda-network).
- Attribution of the Pravda network: [VIGINUM, Portal Kombat](https://www.sgdsn.gouv.fr/publications/portal-kombat-un-reseau-structure-et-coordonne-de-propagande-prorusse).
- Posts belong to their authors and are shown as short excerpts.

## Licence

MIT for the code. See [LICENSE](LICENSE).

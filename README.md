# Undergrowth

**Who is really talking about this?**

Type a news story, or paste a YouTube link. We find public posts about it and show each one as a plant on a 3D island.

- **Wild grass**: separate posts. We found no link between them.
- **Tulips in rows**: connected posts. They have the same text, or the same publisher.
- **Daisies**: news articles.

Then look underground. Separate posts have their own white roots. Connected posts share a root, and you can see why.

![The island for the French protests of October 2026](docs/field.jpg)
![Under the island: white roots, and coloured roots that share a bulb](docs/underground.jpg)

Made for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## We show facts. We do not blame.

- **Connected does not mean fake.** News agencies, clubs and fans also post the same text. Every card explains how it can be normal.
- **Separate does not mean true.** It means that we found no link.
- **We never say who is responsible.** We say where a post was published, how many people saw it, and who wrote about the publisher, with a link.
- **We show how far it went.** In our French example, 333 posts are connected. But none of the 2,497 personal posts we read link to those publishers.

`test/words.test.ts` checks our own words: no accusing words, no long sentences.

## Three things to do

1. **Search** a story. Gemini turns your words, or a video, into a search in several languages.
2. **Look underground.** Click a bulb to compare two posts, see the time between them, and see how far they went.
3. **Ask** a question. Gemini answers and moves the camera to the facts.

Two examples are ready to open: the French protests of October 2026 (most posts are separate, some are connected) and World Cup ticket prices (almost all posts are separate).

## What Gemini does

| Role | Model | Job |
| --- | --- | --- |
| Scout | `gemini-helium` | Reads the request, or watches the YouTube video, and writes the search plan. It refuses to search for private people. |
| Sorter | `gemini-helium`, `gemini-3.5-flash-lite` | Names the stories inside the event. Then it reads every post and puts it in a story, or removes it if it is about something else. |
| Skeptic | `gemini-helium` | Looks for a normal reason behind each connected group: a petition, a song, a game score. |
| Guide | `gemini-helium` | Answers questions with function calls that move the 3D camera and open the cards. |

All calls use the Interactions API with `@google/genai`. Typed answers use a JSON schema and are checked again with Zod.

**Gemini can remove a connection. It can never add one.** Simple maths finds the connections, not a model. To remove one, Gemini must quote words that are really in the posts. Our code checks the quote. If Gemini does not answer, groups with no known publisher are hidden.

## How we find connected posts

- **Same text.** We compare posts by groups of three words. First we remove the signatures that a channel adds to every post.
- **Very fast, many times.** We measured how fast ordinary people repeat a text: 532 pairs of accounts, on everyday topics (`scripts/calibrate.ts`). Half take more than 65 minutes.
- **Not by luck.** With thousands of pairs, some will match by chance. We combine the results with Fisher's method and correct them with Benjamini-Hochberg (1% false discovery rate).
- **Careful by default.** We leave out newsrooms, shared headlines, cross-posting and declared bots. Two private people are never connected after only one match.
- **Reposted is not connected.** When a website reposts a channel, only the website's articles are in the group. The channel is not.

### We tested it

`pnpm eval` runs the test again. Results are in `data/eval.json`.

On 19,955 Bluesky posts by 15,831 accounts about 24 everyday topics, our tool connected 3 accounts. We checked them by hand. They are automatic accounts that post the same countdown twice a day, a few seconds apart. So the connection is real, and harmless. An earlier run on the same day connected none.

Then we hid groups of copies among real posts. This is how many we found:

| Group | copies within 5 s | 30 s | 2 min | 10 min |
| --- | --- | --- | --- | --- |
| 12 accounts, 1 text | 96% | 100% | 92% | 0% |
| 5 accounts, 2 texts | 100% | 96% | 28% | 0% |
| 2 accounts, 4 texts | 100% | 96% | 60% | 4% |
| 2 accounts, 1 text | 0% | 0% | 0% | 0% |

So it makes few mistakes, but it misses slow copies.

## Limits

- We read Bluesky, Mastodon, public Telegram channels, news articles and the Pravda websites. We do **not** read X, TikTok, Facebook or private groups.
- We look on purpose in Telegram channels that are often reposted. The numbers are **not** a share of the internet.
- View counts come from Telegram. Other publishers may show none, and then we say so.

## Private people

We replace each person's name with a random code before anything leaves the server. The key stays in memory and is never saved. We hide names, addresses and personal pages in the text. We round the time to the minute, unless the time is why the post is connected. We never link to a private person's post. `test/privacy.test.ts` checks this on every published file.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add your key from https://aistudio.google.com/apikey
pnpm dev
```

```bash
pnpm test                               # maths, island, privacy, words
pnpm eval                               # mistakes and misses, on live data
pnpm case paris-october-2026            # collect an example again
pnpm case paris-october-2026 --reuse    # only sort it again
```

The search tools need no key. Without `GEMINI_API_KEY` the two examples still open. They are then sorted by keywords, not by Gemini, and the page says so.

## Where things are

```
lib/sources/   collect posts       lib/detect/   find connections, measure reach
lib/gemini/    the four roles      lib/grow.ts   all the steps, streamed to the page
world/         the 3D island       components/   the page around it
data/          measurements, publishers, examples
```

Next.js, React and TypeScript. The island uses three.js with our own shaders and shapes. We did not download any 3D model or image.

## What is new, and what is not

We made all the code, design and data in this repository during the hackathon. The question comes from an earlier hackathon project of ours, a dashboard. We did not reuse its code, design or data. We used an AI coding assistant.

Made by others:

- Libraries: `@google/genai`, `next`, `react`, `three`, `postprocessing`, `zod`. Font: Bricolage Grotesque (SIL Open Font License).
- List of Telegram channels: [CheckFirst, pravda-network](https://github.com/CheckFirstHQ/pravda-network).
- Descriptions of publishers: the public sources linked in `data/actors.json`.
- Posts belong to their authors. We show short parts of them.

## Licence

MIT for the code. See [LICENSE](LICENSE).

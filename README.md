# Undergrowth

**Who is really talking about this?**

Type a news story, or paste a YouTube link. We find public posts about it on TikTok, Instagram, YouTube and Facebook. Each post becomes a flower on a 3D island, and each network has its own garden.

- **Sunflowers**: people who use their own words.
- **Tulips in rows**: three or more accounts that use the same words, written or spoken.
- **Daisies**: news articles.
- **A taller flower** was seen by more people.

Then look underground. Posts with the same words share a root, even when they stand in different gardens.

Made for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## We show facts. We do not blame.

- **Same words does not mean fake.** Fans, clubs and news pages share the same text every day. Each card gives an ordinary reason.
- **Own words does not mean true.** It means that we found no one else with the same text.
- **We never say who is responsible.** We say where a text was posted, by how many accounts, and how many people saw it.

`test/words.test.ts` checks our own words: no accusing words, no long sentences.

## Three things to do

1. **Search** a story. Gemini turns your words, or a video, into a search in several languages.
2. **Look underground.** Click a bulb to read the shared text, and see how far it went.
3. **Ask** a question. Gemini answers and moves the camera to the facts.

## What Gemini does

| Role | Model | Job |
| --- | --- | --- |
| Scout | `gemini-helium` | Reads the request, or watches the YouTube video, and writes the search plan. It refuses to search for private people. |
| Sorter | `gemini-helium`, `gemini-3.5-flash-lite` | Names what people talk about. Then it reads every post, and removes the ones about something else. |
| **Listener** | `gemini-3.5-flash-lite` | Listens to the videos and writes down what people say, word for word. Sound only, first three minutes. |
| Explainer | `gemini-helium` | Names each group and looks for an ordinary reason. It can remove a group when the shared words mean nothing. |
| Guide | `gemini-helium` | Answers questions with function calls that move the 3D camera and open the cards. |

All calls use the Interactions API with `@google/genai`. Typed answers use a JSON schema and are checked again with Zod.

**Gemini can remove a group. It can never add one.** A simple rule finds the groups, not a model: the same posts always give the same groups.

## How we find the same words

Two people can read the same text in two videos and write two different captions. Nobody sees it by scrolling. So we compare two things: what people **write**, and what they **say**.

- We cut each text into groups of three words and count how many are shared.
- A caption needs 8 words or more, and 80% in common. A speech needs 30 words or more, and 60% in common, because people skip words.
- A group needs **three different accounts**. Your own text posted twice is still one person.
- Every post must match the same central post. So a group cannot drift from one text to another.
- News articles are never grouped. Newspapers print the same agency reports every day.

The code is in `lib/detect/groups.ts`, and `test/groups.test.ts` shows each rule.

## Where posts come from

| Network | How | Cost |
| --- | --- | --- |
| TikTok | [Apify, `clockworks/tiktok-scraper`](https://apify.com/clockworks/tiktok-scraper) | paid per post |
| Instagram | [Apify, `deepmine/instagram-reels-search`](https://apify.com/deepmine/instagram-reels-search) | paid per post |
| Facebook | [Apify, `topapi/facebook-search-posts-scraper`](https://apify.com/topapi/facebook-search-posts-scraper) | paid per post |
| YouTube | YouTube Data API | free, with a daily limit |
| News | Google News RSS | free |

A search costs about 0.45 $. Two brakes protect the bill: each run has its own maximum price, and the site stops searching when the day's budget is spent (`APIFY_DAILY_USD`). Then it says so, and the examples still open.

## Limits

- We see some of the public posts, not all of them. The numbers are **not** a share of the internet.
- We do not read private groups or X.
- We miss a text that people change a lot, or translate.
- On Instagram we only search video posts.
- Facebook hides the views of photos and texts. There, the size of the flower comes from the likes.

## Private people

Only pages, and accounts with more than 100,000 followers, keep their name. For everyone else, we replace the name with a random code before anything leaves the server. The key stays in memory and is never saved. We hide names and addresses in the text, we round the time and the counters, and we never link to the post. We do not keep the videos: Apify holds a copy for a few days, then deletes it. `test/privacy.test.ts` checks this on every published file.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add your keys, the file explains where to get them
pnpm dev
```

```bash
pnpm test                               # rules, networks, spending, island, privacy, words
pnpm case paris-october-2026            # collect an example (about 1.60 $ of Apify)
pnpm case paris-october-2026 --reuse    # read it again, no Apify cost
```

## Where things are

```
lib/sources/   read each network     lib/detect/   find the same words
lib/gemini/    the five roles        lib/grow.ts   all the steps, streamed to the page
world/         the 3D island         components/   the page around it
```

Next.js, React and TypeScript. The island uses three.js with our own shaders and shapes. We did not download any 3D model or image.

## What is new, and what is not

We made all the code, design and data in this repository during the hackathon. The question comes from an earlier hackathon project of ours, a dashboard. We did not reuse its code, design or data. We used an AI coding assistant.

Made by others: the libraries `@google/genai`, `next`, `react`, `three`, `postprocessing` and `zod`, the font Bricolage Grotesque (SIL Open Font License), and the three Apify tools above. Posts belong to their authors. We show short parts of them.

## Licence

MIT for the code. See [LICENSE](LICENSE).

# Undergrowth

**What do people post about this story? Do some accounts push it together? How big is it?**

Type a news story, or paste a YouTube link. We find public posts about it on TikTok, Instagram, YouTube and Facebook. Each post becomes a flower on a 3D island, and each theme has its own garden.

- **Sunflowers**: people who post on their own.
- **Tulips in rows**: a group. Three or more accounts that share the same text, speech, video or row of hashtags.
- **Daisies**: news articles.
- **A taller flower** was seen by more people.

Then look underground. The accounts of a group share a root, even when they are on different networks. The deeper a group is, the less ordinary it looks.

Made for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## Two things to do

1. **See the themes and their size.** Each garden shows its views, and how much of them comes from groups.
2. **Look underground.** Click a name to see what a group did: how many accounts, how fast, on which networks, how many views, and how its text tries to influence people.

You can also keep one network: click its logo.

## We show what accounts did. We do not blame.

- **A group is not always bad.** Unions, clubs and news pages work together too. Each card gives an ordinary reason.
- **We cannot see why.** Posts can show that accounts work together. They cannot show what these accounts want, or who pays them. So we never say it.
- **Own words does not mean true.** It means that we found no one else who posts the same thing.

`test/words.test.ts` checks our own words: no accusing words, no long sentences.

## How we use Gemini: one model for each job

| Step | Model | Job |
| --- | --- | --- |
| Search engine | `gemini-helium` | Reads the request, or watches a YouTube video. Writes the searches in the languages of the story, with the words of each side, and a list of names for the listener. It refuses to search for private people. |
| Listen | `gemini-transcribe-1` | Writes down what people say, and the second when each word starts. YouTube only gives an address, so `gemini-3.5-flash-lite` opens it, sound only. |
| Compare | `gemini-embedding-2` | Turns texts and key pictures into numbers, in one space for all languages. It only chooses the pairs that are worth a second look. |
| Check | `gemini-decision-2` | Answers closed questions with a probability. Same text in other words? Same filmed recording? Which theme? It writes nothing. |
| Search again | `gemini-helium`, with two tools | Takes the text of a group, picks its rarest words, and searches for more copies. It reads the results, tries again, or stops. It also looks for a newspaper that published the same text: then copying it is normal. |
| Explain | `gemini-helium` | Names each group, quotes the words that try to influence people, and gives an ordinary reason. |

All calls go through `@google/genai`: the Interactions API, the Decisions API and the embeddings. Typed answers use a JSON schema, and Zod checks them again.

### Ideas we like in there

- **The seconds of the words tell a trend from a script.** On TikTok, thousands of people reuse one sound. That is ordinary. Several people who read one text, each with their own voice, is not. The words are the same in both cases. So we compare *when* each word starts. If one straight line links the two clocks, it is one recording, even cut or played faster (`lib/detect/rhythm.ts`).
- **We never send a whole video.** The server takes the video file apart without decoding it: the sound for the listener, and six key pictures as a tiny film for the matcher. In our test, 4.8 MB became 0.4 MB, in 55 ms (`lib/media.ts`).
- **Numbers choose, a judge decides.** Embeddings are cheap but vague. The decision model is exact, but it cannot read every pair. Together they cover tens of thousands of pairs with a few hundred questions (`lib/gemini/matcher.ts`).
- **To warn, two models must agree. To excuse, one is enough.** The decision model reads the text again, and never sees what the first model said. Below 90%, the claim is dropped.
- **A post cannot give orders.** The model that files and checks posts has no way to write. A post that says "ignore your rules" can only get a number.
- **What Gemini finds by following a text stays apart.** We looked harder for these copies than for anything else. So they never count in the percentages.

**Gemini never decides alone that there is a group.** It answers yes or no about two posts. Fixed rules in the code do the rest.

## How we find groups

Three or more accounts must share one of these:

| What they share | Rule |
| --- | --- |
| The same text | 8 words or more, and 80% of the groups of three words in common |
| The same speech | 30 words or more, 60% in common, because people skip words. One sound that people reuse does not count. |
| The same video | Gemini sees the same filmed recording, 90% sure or more |
| The same text in other words | Gemini sees a translation or a rewriting, 90% sure or more |
| The same hashtags | Four rare hashtags or more, in the same order. We remove the common ones, and the ones we searched. |

- Your own text posted twice is still one person.
- Every post must match the same central post. So a group cannot drift from one text to another.
- News articles are never grouped. Newspapers print the same agency reports every day.

### Three levels

| Level | What we saw |
| --- | --- |
| They only share it | Nothing more. This is ordinary. |
| **Looks organised** | Half of the posts came within one hour, and the group was three times as sudden as the whole story. Or two accounts also share another text. Or two accounts posted the text several times. Or three different voices read it aloud. |
| **Warning signs** | The group looks organised, and there is more. Most accounts are less than two months old. Or most posts hide words from search with letters of another alphabet. Or the text calls for violence, insults a whole group, or is a "personal" story that several accounts tell. Or a post links to a website on a public list. |

- **Words alone never raise the level.** An angry text that strangers share is only an angry text.
- **Gemini must quote.** It names how a text tries to influence people, and copies the exact words. If the quote is in none of the posts, the code throws the claim away (`proven` in `lib/gemini/explainer.ts`).
- **Gemini can lower the level, never raise it alone.** A news headline, an official text or a song that many people copy stays ordinary. So does a text that a newspaper published.
- We look for habits in everything we collected, even posts about other topics.
- A date without a time does not count as "the same hour".

The public lists are in `data/known-sites.json`: the VIGINUM report of 2024, the list of CheckFirst, and the threat reports of Meta from 2022 to 2026 (MIT licence). The file has a link to each source. We say which list, and nothing more. A link to a listed website never makes a group by itself.

"Warning signs" does not mean guilty. It means: look at this one first.

These signs come from public research on accounts that act together, such as CooRnet (Giglietto and others, 2020) and "Uncovering coordinated networks on social media" (Pacheco and others, 2021).

The code is in `lib/detect/`. Each rule has its test, in `groups`, `shared`, `rhythm`, `matcher` and `impact`.

## Where posts come from

| Network | How | Cost |
| --- | --- | --- |
| TikTok | [Apify, `clockworks/tiktok-scraper`](https://apify.com/clockworks/tiktok-scraper) | paid per post |
| Instagram | [Apify, `deepmine/instagram-reels-search`](https://apify.com/deepmine/instagram-reels-search) | paid per post |
| Facebook | [Apify, `topapi/facebook-search-posts-scraper`](https://apify.com/topapi/facebook-search-posts-scraper) | paid per post |
| YouTube | YouTube Data API | free, with a daily limit |
| News | Google News RSS | free |

A search costs about 0.50 $ of Apify and, by our estimate, 0.50 $ of Gemini. Two brakes protect the bill: each run has its own maximum price, and the site stops searching when the day's budget is spent (`APIFY_DAILY_USD`). Then it says so, and the examples still open.

## Limits

- We see some of the public posts, not all of them. The numbers are **not** a share of the internet.
- The search words decide what we find. When people disagree, we search the words of each side.
- We count only the views of the groups themselves. We cannot know how many people saw other posts because of them.
- We do not read private groups or X.
- We listen to the most seen videos of each network, not to all of them.
- On YouTube we compare the cover pictures, and only short videos. We do not get the seconds of the words there.
- The limits we chose, such as 90%, come from tests, not from thousands of labelled posts.
- Only YouTube says when an account was opened. On the other networks we cannot see new accounts.
- On Instagram we only search video posts.
- Facebook hides the views of photos and texts. There, the size of the flower comes from the likes.

## Private people

Only pages, and accounts with more than 100,000 followers, keep their name. For everyone else, we replace the name with a random code before anything leaves the server. The key stays in memory and is never saved. We hide names and addresses in the text, we round the time and the counters, and we never link to the post. Gemini compares scenes, and never looks for who people are. We do not keep the videos: Apify holds a copy for a few days, then deletes it. `test/privacy.test.ts` checks this on every published file.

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
lib/sources/   read each network     lib/detect/   find the groups and their size
lib/gemini/    one file per job      lib/grow.ts   all the steps, streamed to the page
world/         the 3D island         components/   the page around it
```

Next.js, React and TypeScript. The island uses three.js with our own shaders and shapes. We did not download any 3D model or picture.

## What is new, and what is not

We made all the code, design and data in this repository during the hackathon. The question comes from an earlier hackathon project of ours, a dashboard. We learned there which signs are useful, for example two accounts that meet again on several texts. We did not reuse its code, design or data: everything here is written again, for other networks. We used an AI coding assistant.

Made by others: the libraries `@google/genai`, `next`, `react`, `three`, `postprocessing`, `zod` and `mediabunny` (MPL-2.0), the font Bricolage Grotesque (SIL Open Font License), the logos of the networks from [Simple Icons](https://simpleicons.org) (CC0), the three Apify tools, and the public lists above. The logos belong to their owners, and posts to their authors. We show short parts of them.

## Licence

MIT for the code. See [LICENSE](LICENSE).

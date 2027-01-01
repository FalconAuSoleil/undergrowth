# Undergrowth

**What do people post about this story? Do some accounts push it together? How big is it?**

Type a news story, or paste a YouTube link. We find public posts about it on TikTok, Instagram, YouTube and Facebook. Each post becomes a flower on a 3D island, and each theme has its own garden.

- **Sunflowers**: people who post on their own.
- **Tulips in rows**: a group. Three or more accounts that post the same text, written or spoken.
- **Daisies**: news articles.
- **A taller flower** was seen by more people.

Then look underground. The accounts of a group share a root, even when they are on different networks.

Made for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## Two things to do

1. **See the themes and their size.** Each garden shows its views, and how much of them comes from groups.
2. **Look underground.** Click a name to see what a group did: how many accounts, how fast, on which networks, how many views, and how its text tries to influence people.

You can also keep one network, or ask a question. Gemini answers and moves the camera to the facts.

## We show what accounts did. We do not blame.

- **A group is not always bad.** Unions, clubs and news pages work together too. Each card gives an ordinary reason.
- **We cannot see why.** Posts can show that accounts work together. They cannot show what these accounts want, or who pays them. So we never say it.
- **Own words does not mean true.** It means that we found no one else with the same text.

`test/words.test.ts` checks our own words: no accusing words, no long sentences.

## What Gemini does

| Role | Model | Job |
| --- | --- | --- |
| Scout | `gemini-helium` | Reads the request, or watches the YouTube video, and writes the search plan, with the words of each side. It refuses to search for private people. |
| **Listener** | `gemini-3.5-flash-lite` | Listens to the videos and writes down what people say, word for word. Sound only, first three minutes. |
| Sorter | `gemini-helium`, `gemini-3.5-flash-lite` | Finds the themes in what people write and say. Then it puts every post in a theme, and removes the ones about something else. |
| Explainer | `gemini-helium` | Names each group, says what its text asks, quotes the words that try to influence people, and looks for an ordinary reason. It can remove a group when the shared words mean nothing. |
| Guide | `gemini-helium` | Answers questions with function calls that move the 3D camera, open the cards or keep one network. |

All calls use the Interactions API with `@google/genai`. Typed answers use a JSON schema and are checked again with Zod.

**Gemini can remove a group. It can never add one.** A simple rule finds the groups, not a model: the same posts always give the same groups.

## How we find groups

Two people can read the same text in two videos and write two different captions. Nobody sees it by scrolling. So we compare two things: what people **write**, and what they **say**.

- We cut each text into groups of three words and count how many are shared.
- A caption needs 8 words or more, and 80% in common. A speech needs 30 words or more, and 60% in common, because people skip words.
- A group needs **three different accounts**. Your own text posted twice is still one person.
- Every post must match the same central post. So a group cannot drift from one text to another.
- News articles are never grouped. Newspapers print the same agency reports every day.

### Three levels

| Level | What we saw |
| --- | --- |
| They only share a text | Nothing more. This is ordinary. |
| **Looks organised** | Half of the posts came within one hour, and the group was three times as sudden as the whole story. Or two accounts also share another text. Or two accounts posted the text several times. |
| **Warning signs** | The group looks organised, and there is more. Most accounts are less than two months old. Or most posts hide words from search with letters of another alphabet. Or the text calls for violence, insults a whole group, or is a "personal" story that several accounts tell. |

- **Words alone never raise the level.** An angry text that strangers share is only an angry text.
- **Gemini must quote.** It names how a text tries to influence people, and copies the exact words. If the quote is in none of the posts, the code throws the claim away (`proven` in `lib/gemini/explainer.ts`).
- **Gemini can lower the level, never raise it alone.** A news headline, an official text or a song that many people copy stays ordinary.
- We look for habits in everything we collected, even posts about other topics.
- A date without a time does not count as "the same hour".

"Warning signs" does not mean guilty. It means: look at this one first.

These signs come from public research on accounts that act together, such as CooRnet (Giglietto and others, 2020) and "Uncovering coordinated networks on social media" (Pacheco and others, 2021).

The code is in `lib/detect/`, and `test/groups.test.ts` and `test/impact.test.ts` show each rule.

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
- The search words decide what we find. When people disagree, we search the words of each side.
- We count only the views of the groups themselves. We cannot know how many people saw other posts because of them.
- We do not read private groups or X.
- We miss a text that people change a lot, or translate.
- Only YouTube says when an account was opened. On the other networks we cannot see new accounts.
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
lib/sources/   read each network     lib/detect/   find the groups and their size
lib/gemini/    the five roles        lib/grow.ts   all the steps, streamed to the page
world/         the 3D island         components/   the page around it
```

Next.js, React and TypeScript. The island uses three.js with our own shaders and shapes. We did not download any 3D model or picture.

## What is new, and what is not

We made all the code, design and data in this repository during the hackathon. The question comes from an earlier hackathon project of ours, a dashboard. We learned there which signs are useful, for example two accounts that meet again on several texts. We did not reuse its code, design or data: everything here is written again, for other networks. We used an AI coding assistant.

Made by others: the libraries `@google/genai`, `next`, `react`, `three`, `postprocessing` and `zod`, the font Bricolage Grotesque (SIL Open Font License), the logos of the networks from [Simple Icons](https://simpleicons.org) (CC0), and the three Apify tools above. The logos belong to their owners, and posts to their authors. We show short parts of them.

## Licence

MIT for the code. See [LICENSE](LICENSE).

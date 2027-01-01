# Undergrowth

**What do people post about this story? Do some accounts push it together? How big is it?**

![The home page: a search box above an island full of sunflowers](docs/home.jpg)

Type a news story, or paste a YouTube link. We find public posts about it on TikTok, Instagram, YouTube and Facebook. Each post becomes a flower on a 3D island, and each theme has its own garden.

- **Sunflowers**: people who post on their own.
- **Tulips in rows**: a group. Three or more accounts that share the same text, speech, video or row of hashtags, or the same text in other words.
- **Daisies**: news articles.
- **A taller flower** was seen by more people. When a network hides the views, we use the likes.

![The island from above: four themes, each with its views and the part that comes from groups](docs/field.jpg)
*An example with invented posts.*

Then look underground. The accounts of a group share a root, even when they are on different networks. The deeper a group is, the less ordinary it looks.

![Under the island: eight groups of accounts, the less ordinary ones deeper](docs/underground.jpg)
![The card of one group: its views, what its accounts did, and two of its posts](docs/group.jpg)
*The same example. The posts, the accounts and the numbers are invented.*

Made for *Build the future with the Gemini API: New Year Virtual Hackathon*, January 2027.

## Where we are today

- The code is complete, and its tests pass. They use invented posts and stand-in servers.
- **We have not run it with real keys yet.** So this page gives no result about a real story.
- The prices below are our estimates. We have not measured them.

## Two things to do

1. **See the themes and their size.** Each garden shows its views, and how much of them comes from groups.
2. **Look underground.** Click a group to see what it did: how many accounts, how fast, on which networks, how many views, and how its text tries to influence people.

You can also keep one network: click its logo.

## We show what accounts did. We do not blame.

- **A group is not always bad.** Unions, clubs and news pages work together too.
- **We cannot see why.** Posts can show that accounts work together. They cannot show what these accounts want, or who pays them. So we never say it.
- **Alone does not mean true.** It means that we found no one else who posts the same thing.

`test/words.test.ts` checks our own words: no accusing words, no long sentences.

## How we use Gemini: one model for each job

| Step | Model | Job |
| --- | --- | --- |
| Search engine | `gemini-helium` | Reads the request, or watches a YouTube video. Writes the searches in the languages of the story, with the words of each side, and a list of names for the listener. Apify, the YouTube API and Google News then run these searches and bring the posts. We refuse a request about a private person. |
| Listen | `gemini-transcribe-1` | Writes down what people say, and the second when each word starts. YouTube only gives an address, so `gemini-3.5-flash-lite` opens it, sound only. |
| Watch | `gemini-embedding-2` | Turns the key pictures of each video into numbers. On YouTube, it uses the cover picture. |
| Read | `gemini-embedding-2` | Turns the text of each post into numbers, in one space for all languages. |
| Check | `gemini-decision-2` | Answers closed questions with a probability. Same text in other words? Same filmed recording? Is this post about the story, and which theme? It writes nothing. |
| Search again | `gemini-helium`, with two tools | For the most seen texts that a group shares: picks rare words, and searches for more copies. It reads the results, tries again, or stops. It also looks for a news headline with the same words: then copying it is normal. |
| Explain | `gemini-helium` | Says what happened, names the themes and the groups, and quotes the words that try to influence people. |

"Watch" and "Read" only choose the pairs of posts that are worth a second look. "Check" looks at them.

All calls go through `@google/genai`: the Interactions API, the Decisions API and the embeddings. Typed answers use a JSON schema, and Zod checks them again.

### Ideas we like in there

- **The seconds of the words tell a trend from a script.** On TikTok, thousands of people reuse one sound. That is ordinary. Several people who read one text, each with their own voice, is not. The words are the same in both cases. So we compare *when* each word starts. If one straight line links the two clocks, it is one recording, even cut or played faster (`lib/detect/rhythm.ts`).
- **We send a small part of each video file.** For TikTok, Instagram and Facebook, the server takes the file apart without decoding it: the sound of the first three minutes for the listener, and up to six key pictures as a tiny film for the matcher (`lib/media.ts`). On a test video, 6.2 MB became 0.6 MB, in 15 ms. YouTube gives no file, so Gemini opens the page itself.
- **Numbers choose, a judge decides.** Embeddings are cheap but vague. The decision model is more careful, but it cannot read every pair. In our test, with invented posts and a stand-in for Gemini, 27,000 pairs needed fewer than 200 questions (`lib/gemini/matcher.ts`).
- **To warn, two models must agree. To excuse, one is enough.** The decision model reads the text again, and never sees the quote that the first model chose. Below 90%, the claim is dropped.
- **It is hard for a post to give orders.** The model that checks the pairs cannot write. A post that says "ignore your rules" can only get a number. Other models do read posts and write, so their answers have a fixed form, and our code checks their quotes.
- **What Gemini finds by following a text stays apart.** We looked harder for these copies than for anything else. So they never count in the percentages.

**Fixed rules in the code make the groups.** Gemini answers yes or no about two posts, and the code counts. Gemini can also remove a group, when the shared words say nothing, such as "link in bio".

## How we find groups

Three or more accounts must share one of these:

| What they share | Rule |
| --- | --- |
| The same text | 8 words or more, and 80% of the groups of three words of the shorter text. A short line quoted in a long text does not count. |
| The same speech | 30 words or more, 60% in common, because people skip words. One sound that people reuse does not count, except on YouTube, where we cannot tell. |
| The same video | Gemini sees the same filmed recording, 90% sure or more |
| The same text in other words | Gemini sees a translation or a rewriting, 90% sure or more |
| The same hashtags | Four rare hashtags or more, in the same order. We remove the common ones, and the ones we searched. Only when we have 25 posts or more. |

- Your own text posted twice is still one person.
- Every post must match the same central post. So a group cannot drift from one text to another.
- News articles are never grouped. Newspapers print the same agency reports every day.

### Three levels

| Level | What we saw |
| --- | --- |
| They only share it | Nothing more. We treat it as ordinary. |
| **Looks organised** | Half of the posts came within one hour, at least three, and the group was three times as sudden as the whole story. Or two accounts also share another text or video. Or two accounts posted it several times. Or three different voices read it aloud. |
| **Warning signs** | The group looks organised, and its text calls for violence, insults a whole group, or is a "personal" story that several accounts tell. Or it looks organised, and a post links to a website on a public list. |
| **Warning signs**, directly | At least half of the accounts, and three or more, are less than two months old. Or at least half of the posts, and three or more, hide words from search with letters of another alphabet. |

- **Words alone are never enough.** An angry text that strangers share is only an angry text.
- **Gemini must quote.** It names how a text tries to influence people, and copies the exact words. If the quote is in none of the posts, the code throws the claim away (`proven` in `lib/gemini/explainer.ts`).
- **Gemini can raise the level only for a group that already looks organised**, and only when two models agree. It can lower it alone: a news headline, an official text or a song that many people copy stays ordinary.
- We look for habits in everything we collected, even posts about other topics.
- A date without a time does not count as "the same hour".

The public lists are in `data/known-sites.json`: the VIGINUM report of 2024, the list of CheckFirst, and the threat reports of Meta from 2022 to 2026 (MIT licence). The file has a link to each source. We say which list, and nothing more. A link to a listed website never makes a group by itself.

"Warning signs" does not mean guilty. It means: look at this one first.

These signs come from public research on accounts that act together, such as CooRnet (Giglietto and others, 2020) and "Uncovering coordinated networks on social media" (Pacheco and others, 2021).

The code is in `lib/detect/`. The tests of the rules are `groups`, `shared`, `rhythm`, `matcher`, `impact` and `disguise`.

## Where posts come from

| Network | How | Cost |
| --- | --- | --- |
| TikTok | [Apify, `clockworks/tiktok-scraper`](https://apify.com/clockworks/tiktok-scraper) | paid per post |
| Instagram | [Apify, `deepmine/instagram-reels-search`](https://apify.com/deepmine/instagram-reels-search) | paid per post |
| Facebook | [Apify, `topapi/facebook-search-posts-scraper`](https://apify.com/topapi/facebook-search-posts-scraper) | paid per post |
| YouTube | YouTube Data API | free, with a daily limit |
| News | Google News RSS | free |

We expect a search to cost about 0.50 $ of Apify and 0.50 $ of Gemini. Two brakes protect the bill:

- Each Apify run has its own maximum price. For one search, they add up to 0.70 $.
- When the day's budget is spent (`APIFY_DAILY_USD`), the site stops reading TikTok, Instagram and Facebook until the next day, and says so. This brake does not cover Gemini. There, we only limit the number of searches: three in ten minutes for one visitor.

## Limits

- We see some of the public posts, not all of them. The numbers are **not** a share of the internet.
- The search words decide what we find. When people disagree, we search the words of each side.
- We count only the views of the groups themselves. We cannot know how many people saw other posts because of them.
- We do not read private groups or X.
- We listen to the most seen videos of each network, not to all of them, and only to their first three minutes.
- We do not read the text written on the pictures of a video.
- On YouTube we compare videos of three minutes or less, and choose the pairs from their cover pictures. We do not get the seconds of the words there.
- We chose the limits ourselves, such as 90%. We have not measured how often they are wrong on real posts.
- Only YouTube tells us when an account was opened. On the other networks we cannot see new accounts.
- On Instagram we only search video posts.
- Facebook hides the views of photos and texts. There, the size of the flower comes from the likes.

## Private people

Only Facebook pages, and accounts with 100,000 followers or more, keep their name. For everyone else:

- We replace the account name with a random code before anything reaches the page. The key stays in memory and is never saved.
- In the text, we hide @names, e-mail addresses and links to personal pages. We do not find a name that someone wrote as a normal word.
- We round the time and the counters, and we never link to the post.

Gemini receives the texts as they were posted, the sounds and the key pictures, without the account name of a private person. For YouTube, it receives the address of the video. It compares scenes, and we never ask it who people are. We do not keep the videos. Apify may hold a copy for some days.

`test/privacy.test.ts` checks the names, the links and the numbers of every published file.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add your keys, the file explains where to get them
pnpm dev
```

```bash
pnpm test                               # rules, networks, spending, island, privacy, words
pnpm case paris-october-2026            # collect an example: 3.50 $ of Apify at most
pnpm case paris-october-2026 --reuse    # read the same posts again: 1.30 $ of Apify at most
```

The live site asks Gemini for the searches. For the two examples in `data/cases`, we wrote the searches and the dates ourselves.

## Where things are

```
lib/sources/   read each network     lib/detect/   find the groups and their size
lib/gemini/    one file per job      lib/grow.ts   all the steps, streamed to the page
world/         the 3D island         components/   the page around it
```

Next.js, React and TypeScript. The island uses three.js with our own shaders and shapes. We did not download any 3D model or picture.

## What is new, and what is not

We made the code and the design in this repository during the hackathon. We used an AI coding assistant.

The question comes from an earlier hackathon project of ours, a dashboard. It also read TikTok, Instagram and YouTube. We learned there which signs are useful, for example two accounts that meet again on several texts. So the idea is not new, but the work is: we did not reuse the code, the design or the data.

Made by others: the libraries `@google/genai`, `next`, `react`, `three`, `postprocessing`, `zod` and `mediabunny` (MPL-2.0), the font Bricolage Grotesque (SIL Open Font License), the logos of the networks from [Simple Icons](https://simpleicons.org) (CC0), the three Apify tools, and the public lists above. The logos belong to their owners, and posts to their authors. We show 600 characters of each text at most.

## Licence

MIT for the code. See [LICENSE](LICENSE).

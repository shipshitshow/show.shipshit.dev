---
title: "In 2027, Can Your Business REALLY Run Itself?"
slug: "autonomous-businesses-in-2027"
source: "Vincent's call with Jorge (27 Nov 2026) and Mitchell's setup, from his own messages (26-27 Nov 2026)"
status: "in_progress"
date: "2026-12-01"
announcement_tweet: null
thumbnail_prompt: null
---

## Sources — Livestream Notes

- **Ship Sh*t Show — Tue 1 December 2026, 16:00 CET, live on YouTube.** Hosts: Vincent and Mitchell. Guest: Jorge (easyrender.ai).
- **Watch:** https://www.youtube.com/watch?v=O12-AMh-Ugg
- **The question:** which businesses are worth building in 2027, and where does a human stay in the loop?
- **How to read this:** a conversation, not a script. Jorge and Mitchell tell their own stories. Anything said about their setups is their own account.
- **Disclosure:** Vincent helps with Easy Render content and SEO. Say it up front.
- **Jorge's choice:** he decides what to share. Skip revenue and ad numbers unless he says so. "Pass" is fine.
- **Mitchell's choice:** no customer names, no customer data.
- **Not confirmed yet:** what lince.finance does, what the refurbish business sells. Ask Jorge on air.

### Open these first

1. [Easy Render](https://easyrender.ai), [Try it](https://easyrender.ai/try), [Pricing](https://easyrender.ai/pricing), [MCP](https://easyrender.ai/mcp)
2. [lince.finance](https://lince.finance)

## Segment 1 — Jorge: four businesses in order

- Smithii tools: token creator, crypto. Solana stronger than Ethereum.
- The 200k-view YouTube video.
- People still pay 0.5 SOL to create a token. You can prompt Claude to do it free.
- lince.finance: what is it, still running?
- The refurbish business: ads-driven. What does it sell?
- Easy Render, now: photo to 3D (next segment).
- Floor plan to images to video clips, for real estate clients. Part of the demo (Vincent: it works).
- What did each business teach you?
- Which are still running? Which earn?
- Where did AI change the work?
- Which one could run unattended for a month?
- Which one could not?

## Segment 2 — Easy Render: built in days, now testing distribution

Vincent and Jorge built it together in a matter of days (Vincent's account). What we are testing now is marketing and distribution. Disclosure first: Vincent helps with Easy Render content and SEO.

**Why build it**
- **Jorge:** why this business, after Smithii and the others? Which real estate problem started it?
- Why photo to 3D, and why architects and interior studios first?
- **Vincent:** what "built together in days" looked like. What did the agents do, what did we still decide ourselves?
- **Jorge:** how he uses it across his other real estate businesses, and the transition away from the refurbish business. His own account, he decides what to share.

**Live demo (rehearse once before 16:00, have a fallback photo ready)**
1. Open [Try it](https://easyrender.ai/try). Upload one real furniture or fixture photo. Pick a piece an architect would actually specify.
2. Show the free preview: the same piece from several angles, before any credit is spent.
3. Say the cost out loud: a finished model is 35 credits, $0.01 a credit on pay as you go, so about $0.35. Pro is $49 a month for 5,500 credits (about 157 models). Credits never expire, failed builds are refunded.
4. Build it (credits are Jorge's call), then show the GLB and USDZ. The site lists Blender, SketchUp, three.js, Shopify and AR as targets: only show a target we tested beforehand.
5. **For the architect:** the piece goes into a render as a real, buyable object the client can see. Say what it does not do: it does not model whole rooms and does not invent measurements. Check dimensions yourself.
6. **For the ICP:** Jorge says who the ideal customer is and what they get from one photo. Ask: who converts better, beginners or experts?
7. **With Claude (MCP):** ask the agent to preview, report the credit cost, and wait for approval before building. Skill: `npx skills add easyrenderai/easyrender.ai --skill easyrender-image-to-3d`. Only claim this works once we have run it.

**Floor plan to video (Jorge's pipeline)**
- Part of the demo, after the photo-to-3D steps. Vincent says it works.
- Show one floor plan going to images and then video clips, as Jorge uses it for real estate clients.
- It is not on the public site, so say it is Jorge's workflow, not the product page. Do a quick dry run beforehand like the rest.

**Distribution test (what we are measuring)**
- Jorge's guides on easyrender.ai: furniture, AR, GLB and USDZ, Shopify and WooCommerce, n8n. The site says Easy Render publishes them and sells the product, so say that too.
- What worked, what did not, what we try next week. Numbers (ad spend, buyers, revenue) only if Jorge says so. "Pass" is fine.
- **Chat question:** what would you want to turn into a 3D model from a photo?

## Segment 3 — Bridge: where does the human go?

- **Jorge:** no human in the loop means a race to the bottom on price.
- **Vincent:** sell the finished outcome, not the software.
- **Jorge:** then why wouldn't the client just prompt it?
- Everyone has the same tools. Expertise and distribution are what is left.
- Beginners converted better than experts. Experts prompt Claude directly.
- What does the human do all day in your business?

## Segment 4 — Mitchell: the two Mac Minis

- Two Mac Minis. One is the coding street. One is the testing street.
- **Mitchell:** told Claude months ago to run all deployment checks on the second Mac Mini over the house network.
- He shut the second one down. His ATS system then said it couldn't run the deployment check.
- It had been building and improving the checks and the test street the whole time. He didn't know.
- Each check runs about 2.5 hours.
- Every night Claude opens a GitHub issue per problem. The other Mac Mini fixes them.
- **Vincent:** so you have an autonomous dev?
- **Mitchell's rules for Claude in Terminal:**
  - Log everything to a text file
  - Keep the log 5 days, then delete it
  - Every night, read the last 24 hours, take max 3 bugs or improvements, at least 1 a day
  - Open a GitHub issue, check back in 12 hours, test, update, repeat
  - Never go offline, never stop checking
- Even unused for 7 days, he forces it to find something to update.
- Claude wrote the system.
- Are you upgrading to 2 a day?
- What does it cost?
- What did it get wrong? What do you not let it touch?
- Is it improving the product, or just making activity?

## Segment 5 — The CS employee

- Grok bot still does customer service today.
- Building a CS employee, for a customer first. Then for himself if it works.
- Laravel: database, local storage, scraping, internal FAQ.
- Grok bot: integrations and logic. Talks to Laravel through MCP and webhooks.
- Claude API: the thinking work, to save Grok usage.
- Goal: give the bot a memory of its own, in its own database.
- Goal: switch to a Grok bot competitor by replacing the connection.
- Would you let it answer a customer unattended?
- Will every app become one bot in Telegram? **Jorge:** a few winners, the normal web UX stays.

## Segment 6 — Autonomous business in 2027

- Is this an autonomous business, or an autonomous dev team inside a normal business?
- What is the first job you hand to an agent with no review?
- What is the first you never would?
- Who takes the call when a customer is angry? Who takes the legal risk?
- Software, service, or both: what does the winning small business look like?
- If you started from zero in 2027, what would you build? What would you refuse?
- **Chat question:** do you run anything with agents while you sleep?

## Close — What we do next week

One sentence from each of us: what we build or test next week, and what is still unknown.

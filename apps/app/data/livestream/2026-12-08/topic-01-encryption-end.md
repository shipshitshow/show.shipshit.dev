---
title: "Did AI Just Break Encryption?"
slug: "encryption-end"
source: "Vincent's brief (6 and 7 Dec 2026), press and primary statements (6 Dec), and 8 Dec morning refresh (NYT ECC report, BTC/ETF, Fed, NIST)"
status: "in_progress"
date: "2026-12-08"
announcement_tweet: "The NSA told agencies to accelerate post-quantum encryption, the NYT says AI labs found an elliptic-curve flaw, and Bitcoin dropped 40%. Live at 15:00 Paris to separate what broke from who is selling panic."
thumbnail_prompt: null
---

## Cold Open

- "The NSA just told everyone to accelerate post-quantum encryption, the New York Times says AI labs found an elliptic-curve flaw, and Bitcoin dropped 40%. Did AI break encryption—or is half of Silicon Valley selling panic? That's what we're going to talk about this week on the Ship Sh*t Show. Let's go!"

## Sources — Livestream Notes

- **Live:** Tue 8 Dec 2026, 15:00 Paris (14:00 UTC) · Vincent & Mitchell.
- **Watch:** https://www.youtube.com/watch?v=GbQx5tUywlw
- **Disclosure:** we pay for Claude daily; Anthropic is in this story.
- **Guardrail:** no break of RSA shown; attribute NYT elliptic-curve report to NYT (labs have not confirmed).

### Open these first

1. [Anthropic and OpenAI joint statement on X, 5 Dec](https://x.com/AnthropicAI/status/2129264898932899987)
2. [Anthropic's lattice cryptography post on X, 1 Dec](https://x.com/AnthropicAI/status/2127538548119339339)
3. [CIRG statement](https://cirg.org/statements/1)
4. [CNBC: NSA post-quantum warning, 2 Dec](https://www.cnbc.com/2026/12/02/nsa-post-quantum-cryptography-ai-risk.html)
5. [TechCrunch: not an immediate threat, 5 Dec](https://techcrunch.com/2026/12/05/openai-and-anthropic-say-newfound-cryptography-vulnerabilities-arent-an-immediate-threat/)

## The Story So Far — 7 Posts (on screen: Artifacts → AI vs Encryption Tweets)

1. **2 Dec · @DzambhalaHODL:** NSA, CISA and ONCD say AI advances are "not an immediate and widespread threat". The same statement tells national security systems to accelerate post-quantum migration.
2. **3 Dec · @annamacmillan:** the same statement, retold as "what are they REALLY hiding?!".
3. **6 Dec · @RepThomasMassie:** links Reuters (NSA weighing limits on AI crypto work) and says it's about government backdoors. That's his opinion; he shows no evidence.
4. **7 Dec · @WatcherGuru:** 14 minutes later, Massie's opinion becomes a "JUST IN" headline.
5. **7 Dec · @Kalshi:** the NSA "considers" requiring a clearance for AI encryption researchers. Per Reuters it's under consideration, not a rule.
6. **8 Dec · @Cointelegraph:** the NYT reports the weakness is in elliptic-curve crypto. The labs confirmed flaws on 5 Dec but haven't named ECC.
7. **8 Dec · @kimmonismus:** per the NYT, Anthropic found it in October and OpenAI replicated it in November. It hits a weaker ECC variant and needs no quantum computer. The fear is old stolen data.

**Still running (8 Dec):**
- Reuters, the NYT and Axios report the labs paused this research at the government's request ([CoinDesk, 7 Dec](https://www.coindesk.com/tech/2026/12/07/google-openai-and-anthropic-reportedly-froze-ai-encryption-research-at-the-nsa-s-request)).
- The NSA reportedly wants a first look at any code-breaking finding ([Gizmodo](https://gizmodo.com/the-nsa-reportedly-wants-a-first-look-at-any-encryption-flaws-ai-finds-2000849717)).
- Which curves are affected is still argued: Filippo Valsorda suspects the 256-bit curves, while Rob Joyce says ECC is "still solid" ([Gizmodo](https://gizmodo.com/here-are-the-best-guesses-about-the-undisclosed-encryption-flaws-found-by-anthropic-and-openai-2000849470)).

## Vincent vs Mitchell — Questions

- **Vincent → Mitchell:** the NSA says "no immediate threat" and "accelerate now" in the same breath. Which half should a founder act on?
- **Mitchell → Vincent:** two private labs found a flaw in public math and told only the government. Responsible disclosure, or a problem?
- **Vincent → Mitchell:** should a security clearance ever be needed to do crypto research with AI? Who would even enforce it?
- **Mitchell → Vincent:** Massie says backdoors. Watcher Guru made it news in 14 minutes. How do you spot a take dressed up as a headline?
- **Both:** if the NYT is right that it's a weaker ECC variant, what's actually exposed: your TLS, your wallet, or data stolen years ago?
- **Both:** the labs paused this research at the government's request. Good call, or does it just hand the lead to someone who won't pause?
- **Chat poll:** panic, prudence or PR?

## Segment 1 — What Broke vs. Who's Selling Panic

- Three separate events: Anthropic lattice papers (30 Nov) · NSA advisory (1–2 Dec) · secret 5 Dec flaws.
- NYT (7 Dec) reports the secret flaw is in elliptic-curve crypto (Anthropic Oct, OpenAI Nov); labs haven't confirmed.
- RSA still not broken (Rob Joyce, FT); NIST backs FIPS 203/204/205, reviewing faster RSA/ECC phase-out.
- **Debate:** private labs found flaws in public math, briefed US gov, hid details from founders. Responsible or unacceptable?
- **Follow the money:** ANT ~$125 ($1.55T cap, Nasdaq-100 on 21 Dec) · cyber stocks +13–14% (3 Dec) · Cloudflare moves 2029 → 2027.
- **Market debate (Short):** buying ANT or cyber stocks? Can OpenAI catch up before its H1 2027 IPO ($1.25T target)?
- **Host check:** what did we actually change this week?

## Segment 2 — Did AI Crash Bitcoin, or Is That a Cover Story?

- BTC ~$47k today (~40% off Nov; ~$41k weekend low); $9B realized losses in 2 days (Glassnode).
- NYT ECC link: ~2M BTC with exposed public keys (Standard Chartered); upgrade needs consensus (BIP-360).
- **Counter-receipt:** $6.2B Nov + $1.8B weekly ETF outflows (IBIT >$1.5B); **Fed 94%+ odds of 25 bp hike tomorrow**.
- **Founder take:** migrating a network nobody owns (Bitcoin) vs. migrating your own stack. *(Not financial advice.)*

## Segment 3 — What Actually Gets You Hacked This Month

- **Hot take:** Q-day isn't hacking you—AI agents exploiting zero-days in **11 minutes** (MONAI Label, CISA KEV) are.
- Deadlines drive spend, not a break: **1 Jan 2027** NSA CNSA 2.0 acquisitions · **17 Feb 2027** BIS AI hardware/remote-compute compliance (Nvidia oversight) · labs H1 2027 · US federal 2030–2035.
- 5 steps this month: 10-year data audit · vendor PQC plan in writing · flip hybrid toggles · crypto-agility · contract questionnaires.
- **Business debate:** fixed-price SMB post-quantum readiness check—real service or Cloudflare checkbox?

## Close

- Panic, prudence, or PR? One sentence each on what we change Monday.
- Chat poll: what did you change this week?

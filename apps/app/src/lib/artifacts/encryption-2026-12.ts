import type { TweetDeckEntry } from '@/lib/tweet-slider';

/**
 * The posts that built the 2026-12-08 livestream story "Did AI Just Break
 * Encryption?", in the order they were posted (2 to 8 Dec). Each note gives
 * what the post claims, then our read of it, checked on 2026-12-08 against
 * the NSA statement and press reports. The New York Times elliptic-curve
 * report is the NYT's; the labs have not confirmed which algorithm is hit.
 */
export const ENCRYPTION_TWEET_DECK: TweetDeckEntry[] = [
  {
    handle: 'NSA press release · 2 Dec',
    id: 'nsa-2026-12-02',
    kind: 'link',
    note: 'The first release: "NSA Advises Immediate Transition to Post-Quantum Cryptography to Protect National Security Systems". It tells NSS owners, operators and vendors to "immediately accelerate" the move to post-quantum crypto, and says frontier AI companies disclosed discoveries that impact the security of some cryptographic systems in use. Our read: this is the alarm; the calmer "no immediate and widespread threat" wording is the joint ONCD, NSA and CISA statement.',
    topicTitle: '1 · The first NSA release',
    url: 'https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/',
  },
  {
    handle: 'DzambhalaHODL',
    id: '2128221765654777968',
    note: '2 Dec, the primary source: the joint ONCD, NSA and CISA statement says recent AI advances "do not present an immediate and widespread threat". Our read: the same statement tells national security systems to accelerate post-quantum migration. Both are true.',
    topicTitle: '2 · The NSA statement',
    url: 'https://x.com/DzambhalaHODL/status/2128221765654777968',
  },
  {
    handle: 'annamacmillan',
    id: '2128390339765645500',
    note: '3 Dec, the panic framing: the same nsa.gov statement in all caps, asking what they are "REALLY hiding". Our read: nothing new is in the post. Telling people to migrate faster is not proof of a cover-up.',
    topicTitle: '3 · The panic framing',
    url: 'https://x.com/annamacmillan/status/2128390339765645500',
  },
  {
    handle: 'RepThomasMassie',
    id: '2129724343496433991',
    note: '6 Dec, Rep. Thomas Massie links Reuters on the NSA weighing limits on AI cryptography work and says it is about government backdoors. Our read: the Reuters report is about possible rules; the backdoor claim is his opinion, with no evidence shown.',
    topicTitle: '4 · The backdoor claim',
    url: 'https://x.com/RepThomasMassie/status/2129724343496433991',
  },
  {
    handle: 'WatcherGuru',
    id: '2129727915797754295',
    note: '7 Dec, Watcher Guru turns the Massie post into a "JUST IN" headline. Our read: a congressman\'s opinion became breaking news in 14 minutes. That is how the backdoor claim spread.',
    topicTitle: '5 · Opinion becomes news',
    url: 'https://x.com/WatcherGuru/status/2129727915797754295',
  },
  {
    handle: 'Kalshi',
    id: '2129753509687923060',
    note: '7 Dec, Kalshi: the NSA "considers" requiring a security clearance for AI researchers working to break encryption. Our read: per Reuters this is under consideration, not a rule, and nobody has said who would enforce it.',
    topicTitle: '6 · Clearance for researchers?',
    url: 'https://x.com/Kalshi/status/2129753509687923060',
  },
  {
    handle: 'Cointelegraph',
    id: '2130105168691650984',
    note: "8 Dec, Cointelegraph: the NYT reports the Anthropic and OpenAI finding is a weakness in elliptic-curve cryptography. Our read: that is the NYT's report. The labs confirmed flaws on 5 Dec but have not named ECC.",
    topicTitle: '7 · The NYT says ECC',
    url: 'https://x.com/Cointelegraph/status/2130105168691650984',
  },
  {
    handle: 'kimmonismus',
    id: '2130203726392516671',
    note: '8 Dec, Chubby summarises the NYT: Anthropic found it in October, OpenAI replicated it in November, it hits a weaker ECC variant, needs no quantum computer, and the fear is old stolen data. Our read: which curves is still unknown, and no public key has been shown broken.',
    topicTitle: '8 · Where it stands',
    url: 'https://x.com/kimmonismus/status/2130203726392516671',
  },
];

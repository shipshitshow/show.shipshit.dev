import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  createWritableStorageError,
  getProducerStorageBackend,
} from './producer-storage';
import { readRedisHash, redisKey, writeRedisHashField } from './redis-storage';

export interface NewsletterSubscriber {
  email: string;
  sourcePath: string;
  subscribedAt: string;
  utmCampaign: string | null;
  utmSource: string | null;
}

const SUBSCRIBERS_KEY = 'newsletter-subscribers';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeSubscriberEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

function localFile() {
  const base = process.env.APP_DATA_DIR || path.join(process.cwd(), 'data');
  return path.join(base, 'subscribers.json');
}

export async function addSubscriber(input: {
  email: string;
  sourcePath: string;
  utmCampaign?: string | null;
  utmSource?: string | null;
}): Promise<NewsletterSubscriber> {
  const email = normalizeSubscriberEmail(input.email);
  if (!email) throw new Error('Enter a valid email address.');

  const backend = getProducerStorageBackend();
  if (backend === 'read-only') {
    throw createWritableStorageError('subscriber');
  }

  const record: NewsletterSubscriber = {
    email,
    sourcePath: input.sourcePath.slice(0, 200),
    subscribedAt: new Date().toISOString(),
    utmCampaign: input.utmCampaign?.slice(0, 120) ?? null,
    utmSource: input.utmSource?.slice(0, 60) ?? null,
  };

  if (backend === 'redis') {
    await writeRedisHashField(redisKey(SUBSCRIBERS_KEY), email, record);
    return record;
  }

  const file = localFile();
  let existing: Record<string, NewsletterSubscriber> = {};
  try {
    existing = JSON.parse(await readFile(file, 'utf8')) as Record<
      string,
      NewsletterSubscriber
    >;
  } catch {
    existing = {};
  }
  existing[email] = record;
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(existing, null, 2)}\n`, {
    flag: 'wx',
  });
  await rename(tmp, file);
  return record;
}

export async function listSubscribers(): Promise<NewsletterSubscriber[]> {
  const backend = getProducerStorageBackend();
  if (backend === 'redis') {
    const map = await readRedisHash<NewsletterSubscriber>(
      redisKey(SUBSCRIBERS_KEY),
    );
    return Object.values(map).sort((a, b) =>
      b.subscribedAt.localeCompare(a.subscribedAt),
    );
  }
  if (backend === 'read-only') return [];
  try {
    const map = JSON.parse(await readFile(localFile(), 'utf8')) as Record<
      string,
      NewsletterSubscriber
    >;
    return Object.values(map).sort((a, b) =>
      b.subscribedAt.localeCompare(a.subscribedAt),
    );
  } catch {
    return [];
  }
}

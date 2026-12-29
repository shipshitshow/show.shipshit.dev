import { buildContentItems, type ContentItem } from './content-library';
import { cachedFetch, TTL } from './youtube/cache';
import { getChannelConfigs } from './youtube/token';
import { fetchUploadStats } from './youtube/video-stats-sync';

/**
 * Every upload of Vincent's channel, private and scheduled ones included, read
 * live from YouTube and cached for 30 minutes. Nothing goes into the show's
 * stored video stats.
 */
export async function loadVincentUploads(): Promise<ContentItem[]> {
  const [channel] = await getChannelConfigs('vincent');
  if (!channel) return [];
  const stats = await cachedFetch(
    `upload-stats:${channel.id}`,
    TTL.VIDEO_LIST,
    () => fetchUploadStats(channel),
  );
  return buildContentItems([], stats);
}

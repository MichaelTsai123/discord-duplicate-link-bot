// A thread inherits monitoring from its parent channel unless the thread
// itself is explicitly listed. An explicitly monitored thread wins over an
// ignored parent; an ignored thread is never monitored.
export function isMonitoredChannelId(channelId, parentId, { monitored, ignored, allowAll }) {
  if (ignored.has(channelId)) return false;
  if (monitored.has(channelId)) return true;
  if (parentId) {
    if (ignored.has(parentId)) return false;
    if (monitored.has(parentId)) return true;
  }
  return allowAll && monitored.size === 0;
}

export function parentIdOf(channel) {
  return channel?.isThread?.() ? channel.parentId ?? null : null;
}

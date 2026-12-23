export function createDesktopLoginRateLimiter({
  windowMs = 15 * 60_000,
  globalLimit = 40,
  userLimit = 10,
  maxTrackedUsers = 2048,
} = {}) {
  let globalBucket = null;
  const userBuckets = new Map();

  function getBucket(bucket, now) {
    return bucket && now - bucket.startedAt < windowMs
      ? bucket
      : { startedAt: now, count: 0 };
  }

  function retryAfter(bucket, now) {
    return Math.max(1, Math.ceil((bucket.startedAt + windowMs - now) / 1000));
  }

  return {
    check(username, now = Date.now()) {
      globalBucket = getBucket(globalBucket, now);
      if (globalBucket.count >= globalLimit) {
        return {
          allowed: false,
          retryAfterSeconds: retryAfter(globalBucket, now),
        };
      }

      const key =
        String(username || "invalid")
          .trim()
          .toLowerCase()
          .slice(0, 32) || "invalid";
      const userBucket = getBucket(userBuckets.get(key), now);
      if (userBucket.count >= userLimit) {
        return {
          allowed: false,
          retryAfterSeconds: retryAfter(userBucket, now),
        };
      }

      globalBucket.count += 1;
      userBucket.count += 1;
      userBuckets.set(key, userBucket);
      if (userBuckets.size > maxTrackedUsers) {
        for (const [userKey, bucket] of userBuckets) {
          if (now - bucket.startedAt >= windowMs) userBuckets.delete(userKey);
        }
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

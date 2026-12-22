export function normalizeRelevantMessageIndexes(
  value: unknown,
  messageCount: number,
) {
  if (!Array.isArray(value) || !Number.isInteger(messageCount) || messageCount < 0)
    return [];
  return [...new Set(
    value.filter(
      (index): index is number =>
        typeof index === "number" &&
        Number.isInteger(index) &&
        index >= 0 &&
        index < messageCount,
    ),
  )].sort((left, right) => left - right);
}

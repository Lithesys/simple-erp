export function resolvePrintableReceipt<T>(
  printSnapshot: T | null,
  activeReceipt: T | null,
  draft: T,
) {
  return printSnapshot ?? activeReceipt ?? draft;
}

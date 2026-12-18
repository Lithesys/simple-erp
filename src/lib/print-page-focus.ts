export function waitForPrintPageFocus(
  hasFocus: () => boolean,
  subscribe: (onFocus: () => void) => () => void,
) {
  if (hasFocus()) return Promise.resolve();

  return new Promise<void>((resolve) => {
    let unsubscribe: (() => void) | null = null;
    let resolved = false;

    const resolveWhenFocused = () => {
      if (resolved || !hasFocus()) return;
      resolved = true;
      unsubscribe?.();
      resolve();
    };

    const cleanup = subscribe(resolveWhenFocused);
    unsubscribe = cleanup;
    if (resolved) cleanup();
    else resolveWhenFocused();
  });
}

/**
 * Sends for the files of the game without running any of them. The build writes down which they are
 * (`gameFiles` in vite.config.ts), and while developing there is no such list.
 */
export function fetchGame(): void {
  const list = document.getElementById('game-files');
  if (!list) return;
  list.remove();
  for (const file of JSON.parse(list.textContent) as string[]) {
    const link = document.createElement('link');
    const code = file.endsWith('.js');
    link.rel = code ? 'modulepreload' : 'prefetch';
    if (!code) link.as = 'style';
    link.fetchPriority = 'low';
    link.href = file;
    document.head.append(link);
  }
}

/** Training page headline, in PageHeader's **bold** markup. */
export function headlineFor(count: number): string {
  if (count === 0) return '**No sessions** in the last 28 days.';
  if (count === 1) return '**1 session.** Logged.';
  return `**${count} sessions.** Every one logged.`;
}

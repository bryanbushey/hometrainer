import type { TodayView, TrainingPhase } from '@hometrainer/shared';
import { localDate } from '@/lib/format';

/** "Recovery is on track." -> "**Recovery is** on track." */
export function emphasise(headline: string) {
  const m = headline.match(/^(.+?\b(?:is|are))\s+(.+)$/i);
  return m ? `**${m[1]}** ${m[2]}` : `**${headline}**`;
}

export function blockWeek(today: TodayView, phases: TrainingPhase[] | undefined) {
  const race = today.nextRace;
  if (!race) return undefined;
  const mine = (phases ?? []).filter((p) => p.raceGoalId === race.id);
  if (mine.length) {
    const start = mine.map((p) => p.startDate).sort()[0];
    const day = (localDate(today.date).getTime() - localDate(start).getTime()) / 86400000;
    const total = Math.ceil(((localDate(race.date).getTime() - localDate(start).getTime()) / 86400000 + 1) / 7);
    if (day >= 0) return `Week ${Math.floor(day / 7) + 1} of ${total}`;
  }
  const weeks = Math.ceil(race.daysOut / 7);
  return `${weeks} week${weeks === 1 ? '' : 's'} to ${race.name}`;
}

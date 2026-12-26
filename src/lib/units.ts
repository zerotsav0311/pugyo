export type Units = 'metric' | 'imperial';

const MILE = 1609.344;

/** Choices for "how far before the stop should it ring", in metres. */
export const alarmDistances: Record<Units, number[]> = {
  metric: [500, 1000, 2000, 5000, 10000],
  imperial: [0.5, 1, 2, 3, 5].map((mi) => mi * MILE),
};

/** Splits a distance into number and unit so the number can be drawn huge. */
export function splitDistance(m: number, units: Units): { value: string; unit: string } {
  if (units === 'imperial') {
    const mi = m / MILE;
    if (mi < 0.2) return { value: format(Math.round((m * 3.28084) / 50) * 50), unit: 'ft' };
    return { value: format(roundNice(mi)), unit: 'mi' };
  }
  if (m < 995) return { value: format(Math.round(m / 10) * 10), unit: 'm' };
  return { value: format(roundNice(m / 1000)), unit: 'km' };
}

export function formatDistance(m: number, units: Units): string {
  const { value, unit } = splitDistance(m, units);
  return `${value} ${unit}`;
}

const roundNice = (n: number) => (n < 20 ? Math.round(n * 10) / 10 : Math.round(n));
const format = (n: number) => n.toLocaleString();

// @ts-check
// The holidays the title dresses up for, by the device's own clock. Easter
// dresses the trails too. They only change looks, so a clock set wrong costs
// nothing.

/**
 * Whether `date` falls in Christmas time in Denmark: from the first of
 * December to Epiphany, the sixth of January. A trail finished in it wins a
 * nissehue for the rider.
 */
export const isChristmas = (date = new Date()) =>
  date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);

/**
 * Whether `date` falls in the days around New Year when Danes may set off
 * fireworks: from 27 December to New Year's Day.
 */
export const isNewYear = (date = new Date()) =>
  (date.getMonth() === 11 && date.getDate() >= 27) || (date.getMonth() === 0 && date.getDate() === 1);

/**
 * Easter Sunday in `year`, at midnight: the Sunday after the first full moon
 * of spring, by the anonymous Gregorian algorithm.
 */
export function easterSunday(year) {
  const cycle = year % 19;
  const century = Math.floor(year / 100), rest = year % 100;
  const moon = (19 * cycle + century - Math.floor(century / 4)
    - Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3) + 15) % 30;
  const weekday = (32 + 2 * (century % 4) + 2 * Math.floor(rest / 4) - moon - (rest % 4)) % 7;
  const late = Math.floor((cycle + 11 * moon + 22 * weekday) / 451);
  const days = moon + weekday - 7 * late + 114;
  return new Date(year, Math.floor(days / 31) - 1, (days % 31) + 1);
}

/**
 * Whether `date` falls in Easter: from Palm Sunday to Easter Monday. The
 * apples are painted like eggs and the rabbits carry baskets of them, and a
 * trail finished in it wins an eggshell for the rider.
 */
export function isEaster(date = new Date()) {
  const sunday = easterSunday(date.getFullYear());
  const day = offset => new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + offset);
  return date >= day(-7) && date < day(2);
}

/** Whether `date` is Grundlovsdag, Denmark's Constitution Day: the fifth of June. */
export const isConstitutionDay = (date = new Date()) => date.getMonth() === 5 && date.getDate() === 5;

/**
 * What the title wears on `date`: fireworks over New Year, which falls inside
 * Christmas time and takes over from its nissehue and lights, the nissehue
 * and lights the rest of Christmas time, a hatching egg at Easter, Dannebrog
 * on Grundlovsdag, and nothing otherwise.
 * @returns {'new-year' | 'christmas' | 'easter' | 'constitution-day' | null}
 */
export function titleHoliday(date = new Date()) {
  if (isNewYear(date)) return 'new-year';
  if (isChristmas(date)) return 'christmas';
  if (isEaster(date)) return 'easter';
  if (isConstitutionDay(date)) return 'constitution-day';
  return null;
}

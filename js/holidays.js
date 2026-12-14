// The holidays the title dresses up for, by the device's own clock. They only
// change looks, so a clock set wrong costs nothing.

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
 * What the title wears on `date`: fireworks over New Year, which falls inside
 * Christmas time and takes over from its nissehue and lights, the nissehue
 * and lights the rest of Christmas time, and nothing otherwise.
 * @returns {'new-year' | 'christmas' | null}
 */
export function titleHoliday(date = new Date()) {
  if (isNewYear(date)) return 'new-year';
  if (isChristmas(date)) return 'christmas';
  return null;
}

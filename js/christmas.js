// Christmas time in Denmark: from the first of December to Epiphany, the
// sixth of January, by the device's own clock. The title wears a nissehue
// then, with lights strung under it, and a trail finished in it wins a
// nissehue for the rider. It only changes looks, so a clock set wrong costs
// nothing.

/** Whether `date` falls in Christmas time, 1 December to 6 January. */
export const isChristmas = (date = new Date()) =>
  date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);

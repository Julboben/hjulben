// @ts-check
// Run-length encoding for per-step ride inputs. A minute of riding is 7200
// steps but usually only a few hundred distinct runs of held input.

/** @typedef {import('./types.js').RideInput} RideInput */

const hundredths = value => Math.round((Number(value) || 0) * 100) / 100;

/**
 * @param {RideInput[]} inputs
 * @returns {number[][]} rows of [count, facing, leanInput, accelerating, braking]
 */
export function encodeInputs(inputs) {
  const rows = [];
  let last = null;
  for (const input of inputs) {
    const row = [1, input.facing < 0 ? -1 : 1, hundredths(input.leanInput), hundredths(input.accelerating), hundredths(input.braking)];
    if (last && last[1] === row[1] && last[2] === row[2] && last[3] === row[3] && last[4] === row[4]) last[0]++;
    else rows.push(last = row);
  }
  return rows;
}

/** @returns {RideInput[]} */
export function decodeInputs(rows) {
  const inputs = [];
  for (const [count, facing, leanInput, accelerating, braking] of rows || []) {
    const input = { facing, leanInput, accelerating, braking };
    for (let index = 0; index < count; index++) inputs.push(input);
  }
  return inputs;
}

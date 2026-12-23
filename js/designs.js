// Ready-made rockets. Positions are the bottom-left corner in grid cells; x = 0 is the middle.
const P = (type, x, y, w, h, extra) => ({ type, x, y, w, h, ...extra });
const pair = (type, x, y, w, h) => [P(type, x, y, w, h), P(type, -x - w, y, w, h, { flip: true })];
export const STARTERS = [
  { name: 'First Hop', note: 'Up to space and back down', parts: [
    P('chute', -1, 14, 2, 1), P('capsule', -2, 11, 4, 3), P('shield', -2, 10, 4, 1), P('sep', -2, 9, 4, 1), P('tank', -2, 3, 4, 6), P('blaze', -2, 0, 4, 3), ...pair('fin', 2, 3, 2, 4)] },
  { name: 'Orbiter', note: 'Reaches orbit with fuel to spare', parts: [
    P('chute', -1, 31, 2, 1), P('capsule', -2, 28, 4, 3), P('shield', -2, 27, 4, 1), P('sep', -2, 26, 4, 1), P('tank', -2, 22, 4, 4), P('beacon', -2, 19, 4, 3), P('sep', -2, 18, 4, 1),
    P('tank', -2, 3, 4, 15), P('blaze', -2, 0, 4, 3), ...pair('fin', 2, 3, 2, 4)] },
  { name: 'Moonshot', note: 'Lands on the Moon and comes home', parts: [
    P('chute', -1, 60, 2, 1), P('capsule', -2, 57, 4, 3), P('shield', -2, 56, 4, 1), P('sep', -2, 55, 4, 1), P('tank', -2, 44, 4, 11), P('beacon', -2, 41, 4, 3), ...pair('leg', 2, 43, 1, 4), P('sep', -2, 40, 4, 1),
    P('adapter', -3, 37, 6, 3, { tw: 4 }), P('tank', -3, 30, 6, 7), P('lantern', -3, 26, 6, 4), P('sep', -3, 25, 6, 1),
    P('tank', -3, 4, 6, 21), P('furnace', -3, 0, 6, 4), ...pair('sidesep', 3, 14, 1, 2), ...pair('sidesep', 3, 6, 1, 2), ...pair('srb2', 4, 1, 4, 18), ...pair('cone', 4, 19, 4, 4)] },
  { name: 'Skywatch', note: 'Puts a satellite in orbit', parts: [
    P('satbus', -2, 27, 4, 4), ...pair('solar', 2, 27, 1, 3), P('dish', -2, 31, 4, 3), P('shroud', -3, 27, 6, 10), P('sep', -2, 26, 4, 1), P('tank', -2, 22, 4, 4), P('beacon', -2, 19, 4, 3), P('sep', -2, 18, 4, 1),
    P('tank', -2, 3, 4, 15), P('blaze', -2, 0, 4, 3), ...pair('fin', 2, 3, 2, 4)] },
  { name: 'Moon Buggy', note: 'Lands a rover on the Moon', parts: [
    P('rover', -3, 56, 6, 2), P('wheel', 1, 54, 2, 2), P('wheel', -3, 54, 2, 2, { flip: true }), ...pair('solar', 3, 56, 1, 3), P('mast', -1, 58, 2, 3), P('shroud', -4, 54, 8, 11), P('sep', -3, 53, 6, 1), P('gyro', -2, 52, 4, 1), P('tank', -2, 44, 4, 8), P('beacon', -2, 41, 4, 3), ...pair('leg', 2, 43, 1, 4), P('sep', -2, 40, 4, 1),
    P('adapter', -3, 37, 6, 3, { tw: 4 }), P('tank', -3, 30, 6, 7), P('lantern', -3, 26, 6, 4), P('sep', -3, 25, 6, 1),
    P('tank', -3, 4, 6, 21), P('furnace', -3, 0, 6, 4), ...pair('sidesep', 3, 14, 1, 2), ...pair('sidesep', 3, 6, 1, 2), ...pair('srb2', 4, 1, 4, 18), ...pair('cone', 4, 19, 4, 4)] },
];

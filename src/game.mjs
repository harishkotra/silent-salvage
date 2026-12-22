export const wrecks = [
  { name: "The Minnow", depth: 42, value: 2 },
  { name: "Orchid Bell", depth: 78, value: 3 },
  { name: "North Star", depth: 116, value: 5 },
];
export const sum = (values) => values.reduce((a, b) => a + b, 0);
export function initial() {
  return { reserve: [9, 9], score: [0, 0], log: [], draft: [0, 0, 0] };
}
export function valid(order, reserve) {
  return (
    Array.isArray(order) &&
    order.length === 3 &&
    order.every((n) => Number.isInteger(n) && n >= 0) &&
    sum(order) <= reserve
  );
}
export function opponent(reserve, dive, random = Math.random) {
  const order = [0, 0, 0];
  const budget =
    dive === 3 ? reserve : Math.min(reserve, 1 + Math.floor(random() * 5));
  for (let i = 0; i < budget; i++) order[Math.floor(random() * 3)]++;
  return order;
}
export function resolve(state, a, b) {
  if (
    state.log.length >= 3 ||
    !valid(a, state.reserve[0]) ||
    !valid(b, state.reserve[1])
  )
    throw Error("Invalid orders");
  const score = [...state.score];
  const outcome = a.map((n, i) => (n === b[i] ? 0 : n > b[i] ? 1 : 2));
  outcome.forEach((winner, i) => {
    if (winner) score[winner - 1] += wrecks[i].value;
  });
  return {
    reserve: [state.reserve[0] - sum(a), state.reserve[1] - sum(b)],
    score,
    log: [...state.log, outcome],
    draft: [0, 0, 0],
  };
}

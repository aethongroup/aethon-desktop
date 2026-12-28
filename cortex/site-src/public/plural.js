// CORTEX v5.162.40 — one plural rule, for every sentence that prints a count.
//
// "1 files" is not a typo to be fixed one string at a time: it is what happens when a sentence builds itself
// out of a number and a plural noun. So the rule lives here, once, and the sentences ask it instead of
// writing their own ternary - or, worse, writing "task(s)" and leaving the reader to choose.
//
// plural(1, 'task', 'tasks') -> 'task'; plural(0, 'task', 'tasks') -> 'tasks'. Zero is plural, as English is.

export function isOne(n) {
  return Number(n) === 1;
}

export function plural(n, one, many) {
  return isOne(n) ? one : many;
}

/* A count and its noun together, which is what most sentences actually want. */
export function countOf(n, one, many) {
  const value = Number.isFinite(Number(n)) ? Number(n) : 0;
  return `${value} ${plural(value, one, many)}`;
}

/* For the verb that follows a count: plural(1,'is','are'). */
export function verb(n, one, many) {
  return isOne(n) ? one : many;
}

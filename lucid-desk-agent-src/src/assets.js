'use strict';
// The orb. One character, four states, the same files the strip uses, so it
// does not change shape between the island and the card. Never drawn here.
const path = require('path');

const ORB = {
  idle: 'assets/orb/orb-idle.png',
  listening: 'assets/orb/orb-listening.png',
  working: 'assets/orb/orb-working.png',
  done: 'assets/orb/orb-done.png'
};

// The orb follows the contract's four states, so the card and the strip can
// never disagree about what LUCID is doing. Waiting on him reads as listening;
// stopped goes back to idle, because nothing is running any more.
const ORB_FOR_STATE = {
  idle: 'idle',
  waiting: 'listening',
  running: 'working',
  done: 'done',
  stopped: 'idle'
};

// The agent's own phases, mapped onto those states.
const PHASE_TO_STATE = {
  idle: 'idle',
  planning: 'waiting',
  awaiting_approval: 'waiting',
  awaiting_permission: 'waiting',
  running: 'running',
  done: 'done',
  stopped: 'stopped'
};

function orbFor(state) {
  const contract = PHASE_TO_STATE[state] || state;
  const key = ORB_FOR_STATE[contract] || 'idle';
  return { state: key, asset: ORB[key], path: path.join(__dirname, '..', ORB[key]) };
}

module.exports = { ORB, ORB_FOR_STATE, PHASE_TO_STATE, orbFor };

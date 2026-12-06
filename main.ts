// rubiks-cube-solver-01: two-phase solver driver built on cs0x7f/min2phase (dual MIT/GPLv3, see NOTICE),
// with solutions verified by make.fun's checker cube model (cube.mjs, ported from cubejs, MIT).
// Deterministic by construction: initFull() once, then per cube (ids sorted) a bounded probe search
// followed by exactly three next() refinements; no clock, no randomness, no network.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import min2phase from './min2phase.cjs';
import { Cube, moveName, parseMoves } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

min2phase.initFull();

/** Verify a move string solves the facelet string with the kit's cubie model. Returns move numbers, or null. */
const validated = (facelets, text) => {
  if (typeof text !== 'string') return null;
  const moves = parseMoves(text);
  if (moves === null) return null;
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return null;
  return cube.apply(moves).isSolved() ? moves : null;
};

let tablesReady = false;

/** Safety fallback: the house baseline solver, lazily initialized. Verified before use; throws on failure. */
const baselineFirstSolution = (facelets) => {
  if (!tablesReady) {
    initTables();
    tablesReady = true;
  }
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error('cube.txt names no cube');
  const { moves } = solve(cube, { maxLength: 22, first: true });
  const sol = (moves ?? []).map(moveName).join(' ');
  if (validated(facelets, sol) === null) throw new Error('baseline fallback failed to verify');
  return moves;
};

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  if (Cube.fromFacelets(facelets) === null) throw new Error(`${id}/cube.txt names no cube`);

  // Schedule is fixed by design: seed at depth 19 over 100000 probes, then exactly three next() refinements.
  const search = new min2phase.Search();
  let seed = null;
  try {
    seed = validated(facelets, search.solution(facelets, 19, 100000, 0, 0));
  } catch {
    seed = null;
  }
  let best = seed ?? baselineFirstSolution(facelets);
  let bestLen = best.length;

  for (let attempt = 0; attempt < 3; attempt++) {
    let candidate = null;
    try {
      candidate = validated(facelets, search.next(10000, 0, 0)); // Error 7/8 et al. parse as null: ignore, keep schedule
    } catch {
      candidate = null;
    }
    if (candidate !== null && candidate.length < bestLen) {
      best = candidate;
      bestLen = candidate.length;
    }
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}

// rubiks-cube-solver-01: two-phase solver driver built on cs0x7f/min2phase (dual MIT/GPLv3, see NOTICE),
// with solutions verified by make.fun's checker cube model (cube.mjs, ported from cubejs, MIT).
// Deterministic by construction: initFull() once, then per cube (ids sorted) a bounded probe search
// followed by exactly three next() refinements; no clock, no randomness, no network.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import min2phase from './min2phase.cjs';
import { Cube, parseMoves } from './cube.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

min2phase.initFull();

const isSol = (s) => typeof s === 'string' && /^([URFDLB][2']?)(\s+[URFDLB][2']?)*$/.test(s.trim());

/** Normalize a solution string: trim, keep only valid move tokens in order. */
const normalize = (s) => s.trim().split(/\s+/).filter((t) => /^([URFDLB])([2']?)$/.test(t)).join(' ');

/** Verify a move string solves the facelet string with the kit's cubie model. */
const solves = (facelets, sol) => {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return false;
  const moves = parseMoves(sol);
  if (moves === null) return false;
  return cube.apply(moves).isSolved();
};

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let best = null; // { sol: normalized string }

  const search = new min2phase.Search();
  let first = null;
  try {
    first = search.solution(facelets, 19, 100000, 0);
  } catch {
    first = null;
  }
  if (isSol(first) && solves(facelets, normalize(first))) {
    best = normalize(first);
    for (let k = 0; k < 3; k++) {
      let n = null;
      try {
        n = search.next(10000, 0);
      } catch {
        n = null; // Error 7/8 and friends: ignore, keep the last valid solution
      }
      if (isSol(n)) {
        const nn = normalize(n);
        if (solves(facelets, nn) && nn.split(/\s+/).length < best.split(/\s+/).length) best = nn;
      }
    }
  }

  if (best === null) {
    // Fallback: the library's default solver, then verify.
    let fb = null;
    try {
      fb = min2phase.solve(facelets);
    } catch {
      fb = null;
    }
    if (isSol(fb) && solves(facelets, normalize(fb))) {
      best = normalize(fb);
    } else {
      best = '';
    }
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best + '\n');
}

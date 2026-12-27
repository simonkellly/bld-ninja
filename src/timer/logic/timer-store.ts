import { Store } from '@tanstack/react-store';

export const TimerStore = new Store({
  solveInProgress: false,
  scramble: '',
  solvedRotation: '',
  originalScramble: '',
  originalSolvedRotation: '',
  rotation: '',
  scrambleIdx: 0,
  solutionMoves: [],
});

export const scrambleHasParity = (scramble: string) =>
  scramble.split(' ').filter(move => move.length === 1 || move[1] !== '2').length % 2 === 1;

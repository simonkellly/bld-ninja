import { algDb, type AlgAttempt } from './alg-db';

/** A break this long between attempts starts a new practice session. */
export const SESSION_GAP = 20 * 60_000;

export type AttemptSession = {
  key: string;
  /** The Stack run's start time, or undefined for a trainer session. */
  run?: number;
  start: number;
  end: number;
  /** Oldest first. */
  attempts: AlgAttempt[];
  meanMs: number;
};

/**
 * Splits a set's attempts (oldest first) into sessions, newest session first.
 * Each Stack run is its own session; trainer attempts are grouped by sitting.
 */
export function groupSessions(attempts: readonly AlgAttempt[], gap = SESSION_GAP): AttemptSession[] {
  const sessions: AttemptSession[] = [];
  let current: AttemptSession | undefined;
  for (const attempt of attempts) {
    const sameSitting = current && current.run === attempt.run && (attempt.run !== undefined || attempt.timestamp - current.end <= gap);
    if (!current || !sameSitting) {
      current = { key: `${attempt.run ?? 't'}-${attempt.id ?? attempt.timestamp}`, run: attempt.run, start: attempt.timestamp, end: attempt.timestamp, attempts: [], meanMs: 0 };
      sessions.push(current);
    }
    current.attempts.push(attempt);
    current.end = attempt.timestamp;
  }
  for (const session of sessions) session.meanMs = session.attempts.reduce((sum, a) => sum + a.time, 0) / session.attempts.length;
  return sessions.reverse();
}

/**
 * Deletes a session's attempts along with the inverses logged during it
 * (since the previous session ended), so its stats vanish completely.
 */
export function deleteSession(set: string, session: AttemptSession, previousEnd = session.start - 1) {
  return algDb.transaction('rw', algDb.algAttempts, algDb.inversePerformed, async () => {
    await algDb.algAttempts.bulkDelete(session.attempts.map(a => a.id!));
    await algDb.inversePerformed
      .where('timestamp')
      .between(previousEnd, session.end, false, true)
      .filter(inverse => inverse.set === set)
      .delete();
  });
}

export function deleteAttempt(id: number) {
  return algDb.algAttempts.delete(id);
}

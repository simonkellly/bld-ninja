import { Store } from '@tanstack/react-store';
import { timerDb, type Session } from './timer-db';

interface SessionStore {
  sessions: Session[];
  /** Undefined until `setup` has loaded the sessions. */
  activeSession: Session | undefined;
}

export const SessionStore = new Store<SessionStore>({ sessions: [], activeSession: undefined });

export const isArchiveSession = (session: Session) => session.name.includes('Archive');

/** Archive sessions are created by archiving, so other names may not mention it. */
export const isReservedSessionName = (name: string) => name.trim().toLowerCase().includes('archive');

const mostRecentlyUsed = (sessions: Session[]) =>
  sessions.reduce((latest, session) => ((session.lastUsed ?? -Infinity) > (latest.lastUsed ?? -Infinity) ? session : latest));

let pendingSetup: Promise<void> | undefined;

/** Loads sessions, creating the default one on first launch. Concurrent callers share one run. */
export function setup() {
  pendingSetup ??= loadSessions().finally(() => {
    pendingSetup = undefined;
  });
  return pendingSetup;
}

async function loadSessions() {
  let sessions = await timerDb.sessions.toArray();

  if (sessions.length === 0) {
    const defaultSession: Session = {
      name: 'Default Session',
      type: '3BLD',
      lastUsed: Date.now(),
    };
    await timerDb.sessions.add(defaultSession);
    sessions = await timerDb.sessions.toArray();
  }

  SessionStore.setState(() => ({
    sessions,
    activeSession: mostRecentlyUsed(sessions),
  }));
}

export function setActiveSession(session: Session) {
  if (!session.id) return;

  timerDb.sessions.update(session.id, { lastUsed: Date.now() });
  SessionStore.setState(state => ({
    ...state,
    activeSession: session,
  }));
}

export async function createSession(session: Session) {
  session.lastUsed = Date.now();
  // Solves recorded straight away need the new session's id.
  session.id = await timerDb.sessions.add(session);
  SessionStore.setState(state => ({
    ...state,
    activeSession: session,
    sessions: [...state.sessions, session],
  }));
}

export function deleteSession(session: Session) {
  if (!session.id) return;

  timerDb.sessions.delete(session.id);
  timerDb.solves.where('sessionId').equals(session.id).delete();
  
  const sessions = SessionStore.state.sessions.filter(s => s.id !== session.id);
  SessionStore.setState(state => ({ ...state, sessions }));
  if (SessionStore.state.activeSession?.id === session.id && sessions.length > 0) {
    setActiveSession(mostRecentlyUsed(sessions));
  }
}

export async function archiveSession(session: Session) {
  if (!session.id) return;

  if (isArchiveSession(session)) return;

  const archiveSession = SessionStore.state.sessions.find(s => s.type === session.type && s.name === `${session.type} Archive`);
  let archiveSessionId = archiveSession?.id;
  if (!archiveSession) {
    const newArchive = {
      name: `${session.type} Archive`,
      type: session.type,
      lastUsed: Date.now(),
    };
    archiveSessionId = await timerDb.sessions.add(newArchive);
  }

  await timerDb.sessions.delete(session.id);
  await timerDb.solves.where('sessionId').equals(session.id).modify({
    sessionId: archiveSessionId,
  });

  const sessions = await timerDb.sessions.toArray();
  const activeArchive = sessions.find(s => s.id === archiveSessionId) ?? sessions[0];
  SessionStore.setState(state => ({
    ...state,
    activeSession: activeArchive,
    sessions,
  }));
}

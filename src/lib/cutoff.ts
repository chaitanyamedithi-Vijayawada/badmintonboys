import type { Day } from '../types';

const PACIFIC_TZ = 'America/Vancouver';

let serverOffsetMs = 0;
let offsetFetched = false;

export async function fetchServerTimeOffset(): Promise<void> {
  if (offsetFetched) return;
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/server-time`;
    const res = await fetch(url);
    if (!res.ok) return;
    const { iso } = await res.json();
    const serverNow = new Date(iso).getTime();
    const clientNow = Date.now();
    serverOffsetMs = serverNow - clientNow;
    offsetFetched = true;
  } catch {
    serverOffsetMs = 0;
  }
}

function getNowPacific(): Date {
  const trustedNow = new Date(Date.now() + serverOffsetMs);
  const pacificStr = trustedNow.toLocaleString('en-US', { timeZone: PACIFIC_TZ });
  return new Date(pacificStr);
}

function getNextSessionDate(day: Day): Date {
  const now = getNowPacific();
  const currentDow = now.getDay();
  const currentHour = now.getHours();
  const session = new Date(now);
  session.setHours(0, 0, 0, 0);

  if (day === 'saturday') {
    // Show this Saturday until 10 PM, then next Saturday
    const daysUntilSat = (6 - currentDow + 7) % 7;
    if (daysUntilSat === 0 && currentHour >= 22) {
      session.setDate(session.getDate() + 7);
    } else {
      session.setDate(session.getDate() + daysUntilSat);
    }
  } else {
    // Tuesday: show this week's Tuesday until Saturday 6 PM
    // After Saturday 6 PM → show next Tuesday
    if (currentDow === 6 && currentHour >= 18) {
      // Saturday after 6 PM → next Tuesday (3 days away)
      session.setDate(session.getDate() + 3);
    } else if (currentDow > 2 && currentDow < 6) {
      // Wed/Thu/Fri → go back to this week's Tuesday
      session.setDate(session.getDate() - (currentDow - 2));
    } else if (currentDow === 6 && currentHour < 18) {
      // Saturday before 6 PM → go back to this week's Tuesday (4 days back)
      session.setDate(session.getDate() - 4);
    } else if (currentDow === 0) {
      // Sunday → next Tuesday
      session.setDate(session.getDate() + 2);
    } else if (currentDow === 1) {
      // Monday → next Tuesday
      session.setDate(session.getDate() + 1);
    }
    // Tuesday (2) → stay on today
  }

  return session;
}

function getCutoffDate(day: Day): Date {
  const session = getNextSessionDate(day);
  const cutoff = new Date(session);
  if (day === 'saturday') {
    cutoff.setDate(session.getDate() - 2); // Thursday
    cutoff.setHours(21, 0, 0, 0);          // 9:00 PM
  } else {
    cutoff.setDate(session.getDate() - 1); // Monday
    cutoff.setHours(11, 0, 0, 0);          // 11:00 AM
  }
  return cutoff;
}

// Returns true when the session end time has passed for the current week's session.
// satEndHour: Saturday session ends at 9 AM (default 9)
// tueEndHour: Tuesday session ends at 8 PM (default 20)
export function isSessionEndPassed(day: Day, satEndHour = 9, tueEndHour = 20): boolean {
  const now = getNowPacific();
  const dow = now.getDay();
  const hour = now.getHours();
  if (day === 'saturday') {
    return dow === 6 && hour >= satEndHour;
  } else {
    return dow === 2 && hour >= tueEndHour;
  }
}

// Returns true when it's within 24 hours of session start (voting fully closed).
// satStartHour: hour the Saturday session starts (default 7 = 7 AM)
// tueStartHour: hour the Tuesday session starts (default 18 = 6 PM)
export function isVotingClosed(day: Day, satStartHour = 7, tueStartHour = 18): boolean {
  const now = getNowPacific();
  const session = getNextSessionDate(day);
  const startHour = day === 'saturday' ? satStartHour : tueStartHour;
  const sessionStart = new Date(session);
  sessionStart.setHours(startHour, 0, 0, 0);
  const msUntilStart = sessionStart.getTime() - now.getTime();
  return msUntilStart <= 24 * 60 * 60 * 1000;
}

export function isCutoffPassed(day: Day): boolean {
  const now = getNowPacific();
  return now > getCutoffDate(day);
}

export function getCutoffInfo(day: Day): { passed: boolean; label: string; deadline: string } {
  const passed = isCutoffPassed(day);
  const dayName = day === 'saturday' ? 'Thursday' : 'Monday';
  const time = day === 'saturday' ? '9:00 PM' : '11:00 AM';
  const deadline = `${dayName} ${time}`;
  const label = passed
    ? `Withdraw cutoff passed (${deadline}) — you can still join!`
    : `Withdraw by ${deadline} · After this you cannot cancel`;
  return { passed, label, deadline };
}

// Keep for backward compatibility
export function getCutoffLabel(day: Day): string {
  return getCutoffInfo(day).label;
}
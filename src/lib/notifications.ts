const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const OS_APP_ID = 'd4b596d7-2437-46e4-b883-cf06b43bc590';

async function sendPush(title: string, message: string, adminOnly = false) {
  try {
    const body: Record<string, unknown> = {
      app_id: OS_APP_ID,
      headings: { en: title },
      contents: { en: message },
      url: 'https://langleybadmintonboys.netlify.app',
    };

    if (adminOnly) {
      body.filters = [{ field: 'tag', key: 'is_admin', relation: '=', value: 'true' }];
    } else {
      body.included_segments = ['All'];
    }

    await fetch(`${SUPABASE_URL}/functions/v1/send-notification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    console.log('Push error:', e);
  }
}

export async function notifyRsvp(playerName: string, day: string, status: 'going' | 'skip', totalGoing: number) {
  const dayLabel = day === 'saturday' ? 'Saturday' : 'Tuesday';
  if (status === 'going') {
    await sendPush(
      `🏸 ${playerName} is joining ${dayLabel}!`,
      `${totalGoing} player${totalGoing !== 1 ? 's' : ''} going so far`,
      true  // admins only
    );
  } else {
    await sendPush(
      `❌ ${playerName} cancelled for ${dayLabel}`,
      `${totalGoing} player${totalGoing !== 1 ? 's' : ''} still going`,
      true  // admins only
    );
  }
}

export async function notifyBroadcast(message: string, sentBy: string) {
  await sendPush(`📢 ${sentBy}`, message);
}

export async function notifySessionComplete(params: {
  day: string;
  week: string;
  perPerson: number;
  totalCost: number;
  courtsCount: number;
  players: { name: string; oldBalance: number; newBalance: number; guestCount?: number }[];
}) {
  const dayLabel = params.day === 'saturday' ? 'Saturday' : 'Tuesday';
  const totalCount = params.players.length;

  const fmt = (n: number) => (n < 0 ? `-$${Math.abs(n).toFixed(2)}` : `$${n.toFixed(2)}`);

  const promises = params.players.map(p => {
    const guestNote = p.guestCount ? ` +${p.guestCount} guest` : '';
    const deducted = p.oldBalance - p.newBalance;
    const body = `−$${deducted.toFixed(2)}${guestNote} | ${fmt(p.oldBalance)} → ${fmt(p.newBalance)} | ${totalCount} players, ${params.courtsCount} court${params.courtsCount !== 1 ? 's' : ''}`;
    return fetch(`${SUPABASE_URL}/functions/v1/send-notification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({
        headings: { en: `🏸 ${dayLabel} session done!` },
        contents: { en: body },
        filters: [{ field: 'tag', key: 'player_name', relation: '=', value: p.name }],
      }),
    }).catch(() => {});
  });

  await Promise.all(promises);
}

export async function sendSessionEmail(params: {
  day: string;
  sessionDate: string;
  courtsCount: number;
  playersCount: number;
  perPerson: number;
  allPlayerNames: string[];
  players: { name: string; email: string; oldBalance: number; newBalance: number; guestCount: number }[];
}) {
  const promises = params.players
    .filter(p => p.email)
    .map(p => {
      const totalDeducted = (1 + p.guestCount) * params.perPerson;
      return fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          type: 'session',
          to: p.email,
          playerName: p.name,
          day: params.day,
          sessionDate: params.sessionDate,
          courtsCount: params.courtsCount,
          playersCount: params.playersCount,
          perPerson: params.perPerson,
          guestCount: p.guestCount,
          totalDeducted,
          oldBalance: p.oldBalance,
          newBalance: p.newBalance,
          allPlayers: params.allPlayerNames,
        }),
      }).catch(() => {});
    });
  await Promise.all(promises);
}

export function registerPlayerForNotifications(playerName: string, adminNames: string[]) {
  const w = window as Window & { OneSignalDeferred?: ((os: OneSignalInstance) => Promise<void>)[] };
  if (!w.OneSignalDeferred) return;
  w.OneSignalDeferred.push(async (OneSignal: OneSignalInstance) => {
    try {
      await OneSignal.login(playerName);
      await OneSignal.User.addTag('player_name', playerName);
      await OneSignal.User.addTag('is_admin', adminNames.includes(playerName) ? 'true' : 'false');
    } catch (e) {
      console.log('OneSignal register error:', e);
    }
  });
}

interface OneSignalInstance {
  login(id: string): Promise<void>;
  User: { addTag(key: string, value: string): Promise<void> };
}
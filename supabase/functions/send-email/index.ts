import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = "Badminton Boys <notifications@badmintonboys.org>";

interface SessionEmailPayload {
  type: "session";
  to: string;
  playerName: string;
  day: string;
  sessionDate: string;
  courtsCount: number;
  playersCount: number;
  perPerson: number;
  guestCount: number;
  totalDeducted: number;
  oldBalance: number;
  newBalance: number;
  allPlayers: string[];
}

interface MonthlyEmailPayload {
  type: "monthly";
  to: string;
  playerName: string;
  month: string; // e.g. "May 2026"
  sessionsAttended: number;
  totalDeducted: number;
  currentBalance: number;
  sessionDetails: { date: string; day: string; perPerson: number; guests: number }[];
  attendanceRate: number; // 0–100
}

type EmailPayload = SessionEmailPayload | MonthlyEmailPayload;

function balanceColor(balance: number): string {
  if (balance < 0) return "#ef4444";
  if (balance < 15) return "#f59e0b";
  return "#22c55e";
}

function sessionEmailHtml(p: SessionEmailPayload): string {
  const dayLabel = p.day === "saturday" ? "Saturday" : "Tuesday";
  const dateFormatted = new Date(p.sessionDate + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
  const newBalColor = balanceColor(p.newBalance);
  const guestLine = p.guestCount > 0
    ? `<tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Guests brought</td><td style="padding:6px 0;color:#f1f5f9;font-size:13px;text-align:right;">${p.guestCount}</td></tr>`
    : "";
  const totalLine = p.guestCount > 0
    ? `<tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Total deducted</td><td style="padding:6px 0;color:#f87171;font-size:13px;font-weight:600;text-align:right;">−$${p.totalDeducted.toFixed(2)}</td></tr>`
    : "";
  const playerList = p.allPlayers.map(n =>
    `<span style="display:inline-block;background:#1e293b;color:#94a3b8;font-size:12px;padding:3px 10px;border-radius:20px;margin:3px 2px;">${n}</span>`
  ).join("");

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0a0f1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:480px;margin:0 auto;padding:24px 16px 40px;">
    <!-- Header -->
    <div style="text-align:center;padding:32px 24px 24px;background:linear-gradient(135deg,#0f2027,#1a3040);border-radius:16px 16px 0 0;border:1px solid #1e3a5f;border-bottom:none;">
      <div style="font-size:36px;margin-bottom:10px;">🏸</div>
      <div style="font-size:22px;font-weight:700;color:#f1f5f9;letter-spacing:-0.5px;">Session Wrapped!</div>
      <div style="font-size:13px;color:#64748b;margin-top:6px;">${dayLabel} · ${dateFormatted}</div>
    </div>

    <!-- Body -->
    <div style="background:#0d1829;border:1px solid #1e3a5f;border-top:none;border-radius:0 0 16px 16px;padding:24px;">

      <!-- Greeting -->
      <div style="font-size:15px;color:#94a3b8;margin-bottom:20px;">
        Hey <strong style="color:#f1f5f9;">${p.playerName}</strong>, here's your recap for today's session.
      </div>

      <!-- Session stats -->
      <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:16px;margin-bottom:20px;">
        <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;">Session Stats</div>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Courts</td><td style="padding:6px 0;color:#f1f5f9;font-size:13px;text-align:right;">${p.courtsCount}</td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Players</td><td style="padding:6px 0;color:#f1f5f9;font-size:13px;text-align:right;">${p.playersCount}</td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;font-size:13px;">Cost per person</td><td style="padding:6px 0;color:#f1f5f9;font-size:13px;text-align:right;">$${p.perPerson.toFixed(2)}</td></tr>
          ${guestLine}
          ${totalLine}
        </table>
      </div>

      <!-- Balance change -->
      <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:20px;margin-bottom:20px;">
        <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:1px;margin-bottom:16px;">Your Balance</div>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="width:33.33%;text-align:center;padding:0 8px;">
              <div style="font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">Before</div>
              <div style="font-size:22px;font-weight:700;color:#cbd5e1;white-space:nowrap;">$${p.oldBalance.toFixed(2)}</div>
            </td>
            <td style="width:33.33%;text-align:center;padding:0 8px;border-left:1px solid #1e293b;border-right:1px solid #1e293b;">
              <div style="font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">Deducted</div>
              <div style="font-size:22px;font-weight:700;color:#f87171;white-space:nowrap;">−$${p.totalDeducted.toFixed(2)}</div>
            </td>
            <td style="width:33.33%;text-align:center;padding:0 8px;">
              <div style="font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">After</div>
              <div style="font-size:22px;font-weight:700;color:${newBalColor};white-space:nowrap;">$${p.newBalance.toFixed(2)}</div>
            </td>
          </tr>
        </table>
        ${p.newBalance < 15 ? `<div style="margin-top:16px;background:#1c0a0a;border:1px solid #7f1d1d;border-radius:8px;padding:10px 12px;font-size:12px;color:#fca5a5;">⚠️ Your balance is low. Please send $50 via Zelle to top up.</div>` : ""}
      </div>

      <!-- Who played -->
      <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:16px;">
        <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;">Who Played (${p.allPlayers.length})</div>
        <div>${playerList}</div>
      </div>

    </div>

    <!-- Footer -->
    <div style="text-align:center;padding:20px 16px 0;font-size:11px;color:#334155;">
      Badminton Boys · You're receiving this because you have an account.
    </div>
  </div>
</body>
</html>`;
}

function monthlyEmailHtml(p: MonthlyEmailPayload): string {
  const balColor = balanceColor(p.currentBalance);
  const sessionRows = p.sessionDetails.map(s => {
    const dateStr = new Date(s.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const dayLabel = s.day === "saturday" ? "Sat" : "Tue";
    const guestNote = s.guests > 0 ? ` (+${s.guests}g)` : "";
    return `<tr>
      <td style="padding:8px 0;color:#94a3b8;font-size:13px;border-bottom:1px solid #1e293b;">${dateStr} ${dayLabel}</td>
      <td style="padding:8px 0;color:#f1f5f9;font-size:13px;text-align:right;border-bottom:1px solid #1e293b;">−$${(p.perPerson + (s.guests * p.perPerson)).toFixed(2)}${guestNote}</td>
    </tr>`;
  }).join("");

  const attendanceBar = Math.round(p.attendanceRate);
  const barColor = attendanceBar >= 70 ? "#22c55e" : attendanceBar >= 40 ? "#f59e0b" : "#ef4444";

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0a0f1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:480px;margin:0 auto;padding:24px 16px 40px;">
    <!-- Header -->
    <div style="text-align:center;padding:32px 24px 24px;background:linear-gradient(135deg,#0f2027,#1a3040);border-radius:16px 16px 0 0;border:1px solid #1e3a5f;border-bottom:none;">
      <div style="font-size:36px;margin-bottom:10px;">📊</div>
      <div style="font-size:22px;font-weight:700;color:#f1f5f9;letter-spacing:-0.5px;">${p.month} Summary</div>
      <div style="font-size:13px;color:#64748b;margin-top:6px;">Your monthly badminton stats</div>
    </div>

    <!-- Body -->
    <div style="background:#0d1829;border:1px solid #1e3a5f;border-top:none;border-radius:0 0 16px 16px;padding:24px;">

      <div style="font-size:15px;color:#94a3b8;margin-bottom:20px;">
        Hey <strong style="color:#f1f5f9;">${p.playerName}</strong>, here's a look back at your ${p.month}.
      </div>

      <!-- Top stats -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:20px;">
        <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:14px;text-align:center;">
          <div style="font-size:22px;font-weight:700;color:#38bdf8;">${p.sessionsAttended}</div>
          <div style="font-size:11px;color:#475569;margin-top:3px;">Sessions</div>
        </div>
        <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:14px;text-align:center;">
          <div style="font-size:22px;font-weight:700;color:#f87171;">$${p.totalDeducted.toFixed(2)}</div>
          <div style="font-size:11px;color:#475569;margin-top:3px;">Spent</div>
        </div>
        <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:14px;text-align:center;">
          <div style="font-size:22px;font-weight:700;color:${balColor};">$${p.currentBalance.toFixed(2)}</div>
          <div style="font-size:11px;color:#475569;margin-top:3px;">Balance</div>
        </div>
      </div>

      <!-- Attendance -->
      <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:16px;margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:1px;">Attendance</div>
          <div style="font-size:13px;font-weight:600;color:${barColor};">${attendanceBar}%</div>
        </div>
        <div style="background:#1e293b;border-radius:99px;height:8px;overflow:hidden;">
          <div style="width:${attendanceBar}%;height:100%;background:${barColor};border-radius:99px;"></div>
        </div>
      </div>

      <!-- Session breakdown -->
      ${p.sessionDetails.length > 0 ? `
      <div style="background:#0a1420;border:1px solid #1e3a5f;border-radius:12px;padding:16px;">
        <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;">Session Breakdown</div>
        <table style="width:100%;border-collapse:collapse;">
          ${sessionRows}
          <tr>
            <td style="padding:10px 0 0;color:#f1f5f9;font-size:13px;font-weight:600;">Total</td>
            <td style="padding:10px 0 0;color:#f87171;font-size:13px;font-weight:700;text-align:right;">−$${p.totalDeducted.toFixed(2)}</td>
          </tr>
        </table>
      </div>
      ` : `<div style="text-align:center;color:#334155;font-size:13px;padding:20px;">No sessions attended this month.</div>`}

      ${p.currentBalance < 15 ? `
      <div style="margin-top:16px;background:#1c0a0a;border:1px solid #7f1d1d;border-radius:12px;padding:14px 16px;font-size:13px;color:#fca5a5;">
        ⚠️ Your balance is low ($${p.currentBalance.toFixed(2)}). Please send $50 via Zelle to top up before the next session.
      </div>` : ""}
    </div>

    <!-- Footer -->
    <div style="text-align:center;padding:20px 16px 0;font-size:11px;color:#334155;">
      Badminton Boys · Monthly summary sent on the 1st of each month.
    </div>
  </div>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const payload: EmailPayload = await req.json();

    let subject = "";
    let html = "";

    if (payload.type === "session") {
      const dayLabel = payload.day === "saturday" ? "Saturday" : "Tuesday";
      subject = `🏸 ${dayLabel} session recap — $${payload.totalDeducted.toFixed(2)} deducted`;
      html = sessionEmailHtml(payload);
    } else if (payload.type === "monthly") {
      subject = `📊 Your ${payload.month} Badminton Summary`;
      html = monthlyEmailHtml(payload);
    } else {
      return new Response(JSON.stringify({ error: "Unknown email type" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM,
        to: [payload.to],
        subject,
        html,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Resend error:", data);
      return new Response(JSON.stringify({ error: data }), {
        status: res.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, id: data.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-email error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

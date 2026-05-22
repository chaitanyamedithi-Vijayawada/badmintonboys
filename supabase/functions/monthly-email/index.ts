import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Determine the previous month's range
    const now = new Date();
    const firstOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const firstOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const monthLabel = firstOfLastMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    // Fetch completed sessions from last month
    const { data: sessions } = await supabase
      .from("completed_sessions")
      .select("*")
      .gte("session_date", firstOfLastMonth.toISOString().split("T")[0])
      .lt("session_date", firstOfThisMonth.toISOString().split("T")[0]);

    if (!sessions || sessions.length === 0) {
      return new Response(JSON.stringify({ message: "No sessions last month, skipping." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch all players with emails and wallets
    const { data: playersData } = await supabase.from("players").select("name, email");
    const { data: walletsData } = await supabase.from("wallets").select("player_name, balance");

    if (!playersData) {
      return new Response(JSON.stringify({ error: "No players found" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const balanceMap: Record<string, number> = {};
    (walletsData ?? []).forEach((w: { player_name: string; balance: number }) => {
      balanceMap[w.player_name] = parseFloat(String(w.balance)) || 0;
    });

    // Total sessions count in the month (for attendance %)
    const totalSessionsInMonth = sessions.length;

    const emailPromises = playersData
      .filter((p: { name: string; email?: string | null }) => p.email)
      .map(async (p: { name: string; email: string }) => {
        // Sessions this player attended
        const attended = sessions.filter((s: { players: string[] | string }) => {
          const playerList = Array.isArray(s.players) ? s.players : JSON.parse(String(s.players || "[]"));
          return playerList.includes(p.name);
        });

        const totalDeducted = attended.reduce((sum: number, s: { per_person: number; guests: string | unknown[] }) => {
          const guestList = Array.isArray(s.guests) ? s.guests : JSON.parse(String(s.guests || "[]"));
          const myGuests = guestList.filter((g: { brought_by?: string }) => g.brought_by === p.name);
          return sum + s.per_person * (1 + myGuests.length);
        }, 0);

        const sessionDetails = attended.map((s: { session_date: string; day: string; per_person: number; guests: string | unknown[] }) => {
          const guestList = Array.isArray(s.guests) ? s.guests : JSON.parse(String(s.guests || "[]"));
          const myGuests = guestList.filter((g: { brought_by?: string }) => g.brought_by === p.name);
          return {
            date: s.session_date,
            day: s.day,
            perPerson: s.per_person,
            guests: myGuests.length,
          };
        });

        const currentBalance = balanceMap[p.name] ?? 0;
        const attendanceRate = totalSessionsInMonth > 0 ? (attended.length / totalSessionsInMonth) * 100 : 0;

        return fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
          },
          body: JSON.stringify({
            type: "monthly",
            to: p.email,
            playerName: p.name,
            month: monthLabel,
            sessionsAttended: attended.length,
            totalDeducted,
            currentBalance,
            sessionDetails,
            attendanceRate,
          }),
        }).catch((e) => console.error(`Email failed for ${p.name}:`, e));
      });

    await Promise.all(emailPromises);

    return new Response(JSON.stringify({ success: true, sent: emailPromises.length, month: monthLabel }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("monthly-email error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

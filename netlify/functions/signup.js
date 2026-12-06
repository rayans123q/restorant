const { db, json, normPhone, daysFromNow, newCode } = require("./_lib");

exports.handler = async (event) => {
  try {
    if (event.httpMethod !== "POST") return json(405, { error: "Use POST" });

    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Netlify environment variables");
      return json(500, { error: "The site is not fully set up yet. Ask the admin to check the Supabase keys in Netlify." });
    }

    let body;
    try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Bad request" }); }

    const name = String(body.name || "").trim();
    const phone = normPhone(body.phone);
    const birthday = String(body.birthday || "");

    if (name.length < 2) return json(400, { error: "Please enter your name.", field: "name" });
    if (!phone) return json(400, { error: "Enter a valid number, like 0700 000 000.", field: "phone" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return json(400, { error: "Add your birthday so we can send your gift.", field: "birthday" });
    if (birthday > new Date().toISOString().slice(0, 10)) return json(400, { error: "Birthday can't be in the future.", field: "birthday" });

    const sb = db();

    // 1. Existing customer with an active code: return that code
    const { data: existing, error: exErr } = await sb
      .from("customers").select("id, name").eq("phone", phone).maybeSingle();
    if (exErr) { console.error("Lookup failed:", exErr.message); return json(500, { error: "Could not check your number. Please try again." }); }

    if (existing) {
      const { data: active } = await sb
        .from("codes")
        .select("code, expires_at, reminder_at")
        .eq("customer_id", existing.id)
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (active) {
        return json(200, {
          returning: true,
          name: existing.name,
          code: active.code,
          expires_at: active.expires_at,
          reminder_at: active.reminder_at,
        });
      }
    }

    // 2. New customer, or no active code left: create customer (if needed) and a new code
    let customerId = existing?.id;
    if (!customerId) {
      const { data: created, error: cErr } = await sb
        .from("customers")
        .insert({ name, phone, birthday })
        .select("id, name")
        .single();
      if (cErr) { console.error("Customer insert failed:", cErr.message); return json(500, { error: "Could not save your details. Please try again." }); }
      customerId = created.id;
    }

    // Code is valid 14 days; reminder on day 7
    const code = newCode(name);
    const reminderAt = daysFromNow(7);
    const expiresAt = daysFromNow(14);

    const { error: codeErr } = await sb.from("codes").insert({
      customer_id: customerId,
      code,
      status: "active",
      reminder_at: reminderAt,
      expires_at: expiresAt,
    });
    if (codeErr) { console.error("Code insert failed:", codeErr.message); return json(500, { error: "Could not create your code. Please try again." }); }

    await sb.from("messages").insert({
      customer_id: customerId,
      kind: "welcome",
      channel: "sms",
      body: `Welcome, ${name.split(" ")[0]}! Your free appetizer code is ${code}. Valid for 14 days.`,
      status: "queued",
    });

    return json(200, {
      returning: false,
      name: existing?.name || name,
      code,
      expires_at: expiresAt,
      reminder_at: reminderAt,
    });
  } catch (e) {
    console.error("Signup crashed:", e);
    return json(500, { error: "Something went wrong on our side. Please try again in a moment." });
  }
};

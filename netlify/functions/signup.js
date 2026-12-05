const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function makeCode(name) {
  const prefix = (name || "CUST").replace(/[^A-Z]/gi, "").toUpperCase().slice(0, 4).padEnd(4, "X");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return prefix + "-" + suffix;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) };
  }

  const { name, phone, birthday } = body;

  if (!name || name.trim().length < 2) {
    return { statusCode: 400, body: JSON.stringify({ error: "Please enter your name.", field: "name" }) };
  }
  if (!phone || !/^(\+?256|0)[\d\s]{9,12}$/.test(phone.trim())) {
    return { statusCode: 400, body: JSON.stringify({ error: "Enter a valid number, like 0700 000 000.", field: "phone" }) };
  }
  if (!birthday) {
    return { statusCode: 400, body: JSON.stringify({ error: "Add your birthday so we can send your gift.", field: "birthday" }) };
  }

  const cleanPhone = phone.trim();
  const cleanName = name.trim();

  // Check if customer already exists
  const { data: existing } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("phone", cleanPhone)
    .single();

  let customerId;
  if (existing) {
    customerId = existing.id;
  } else {
    const { data: newCustomer, error: insertErr } = await supabase
      .from("customers")
      .insert({ name: cleanName, phone: cleanPhone, birthday })
      .select("id")
      .single();

    if (insertErr) {
      return { statusCode: 500, body: JSON.stringify({ error: insertErr.message }) };
    }
    customerId = newCustomer.id;
  }

  // Check for an active code
  const { data: activeCode } = await supabase
    .from("codes")
    .select("id, code, expires_at, reminder_at")
    .eq("customer_id", customerId)
    .eq("status", "active")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (activeCode) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        returning: true,
        name: cleanName,
        code: activeCode.code,
        expires_at: activeCode.expires_at,
        reminder_at: activeCode.reminder_at,
      }),
    };
  }

  // Generate a unique code
  let code;
  let attempts = 0;
  while (attempts < 10) {
    const candidate = makeCode(cleanName);
    const { data: clash } = await supabase
      .from("codes")
      .select("id")
      .eq("code", candidate)
      .single();
    if (!clash) { code = candidate; break; }
    attempts++;
  }
  if (!code) {
    return { statusCode: 500, body: JSON.stringify({ error: "Could not generate a unique code. Try again." }) };
  }

  const now = new Date();
  const reminder_at = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const expires_at = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const { data: newCode, error: codeErr } = await supabase
    .from("codes")
    .insert({ customer_id: customerId, code, reminder_at, expires_at })
    .select("code, expires_at, reminder_at")
    .single();

  if (codeErr) {
    return { statusCode: 500, body: JSON.stringify({ error: codeErr.message }) };
  }

  // Queue welcome message
  await supabase.from("messages").insert({
    customer_id: customerId,
    kind: "welcome",
    channel: "sms",
    body: `Hi ${cleanName}, your Table Rewards code is ${code}. Show it at the restaurant for a free appetizer. Valid 14 days.`,
  });

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      returning: false,
      name: cleanName,
      code: newCode.code,
      expires_at: newCode.expires_at,
      reminder_at: newCode.reminder_at,
    }),
  };
};

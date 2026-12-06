const { createClient } = require("@supabase/supabase-js");

/** Return a Supabase client using the service role key. */
function db() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/** Shorthand for returning a JSON response. */
function json(status, body) {
  return {
    statusCode: status,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

/**
 * Normalise a Ugandan phone number to E.164-ish (+256XXXXXXXXX).
 * Accepts: 0700000000, 0700 000 000, +256700000000, 256700000000
 * Returns null if the number doesn't look valid.
 */
function normPhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/[\s\-().]/g, "");
  // Already has country code
  if (/^\+?256\d{9}$/.test(digits)) {
    return "+256" + digits.replace(/^\+?256/, "");
  }
  // Local format starting with 0
  if (/^0\d{9}$/.test(digits)) {
    return "+256" + digits.slice(1);
  }
  return null;
}

/** Return an ISO timestamp N days from now. */
function daysFromNow(n) {
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Generate a code like MARY-7K2P.
 * Prefix: first 4 letters of name, uppercased and padded with X.
 * Suffix: 4 random alphanumeric chars (ambiguous chars removed).
 */
function newCode(name) {
  const prefix = String(name || "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return prefix + "-" + suffix;
}

module.exports = { db, json, normPhone, daysFromNow, newCode };

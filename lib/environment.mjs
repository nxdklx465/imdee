// Return names only. Never pass values to diagnostics or render them in client responses.
export function productionIssues(env = process.env) {
  const keys = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_LIFF_ID",
    "LINE_CHANNEL_ID",
    "SUPABASE_SERVICE_ROLE_KEY",
    "PROMPTPAY_ID",
  ];
  const missing = keys.filter((k) => !env[k]?.trim());
  const invalid = new Set();
  const check = (k, ok) => {
    if (!ok && !missing.includes(k)) invalid.add(k);
  };
  check(
    "NEXT_PUBLIC_DEV_BYPASS_LIFF",
    env.NEXT_PUBLIC_DEV_BYPASS_LIFF === "false",
  );
  check(
    "NEXT_PUBLIC_SUPABASE_URL",
    /^https:\/\/[a-z0-9.-]+\/?$/i.test(env.NEXT_PUBLIC_SUPABASE_URL),
  );
  check(
    "NEXT_PUBLIC_LIFF_ID",
    /^\d+-[\w-]+$/.test(env.NEXT_PUBLIC_LIFF_ID) &&
      env.NEXT_PUBLIC_LIFF_ID.startsWith(env.LINE_CHANNEL_ID + "-"),
  );
  check("LINE_CHANNEL_ID", /^\d+$/.test(env.LINE_CHANNEL_ID));
  check("PROMPTPAY_ID", /^(0\d{9}|\d{13}|\d{15})$/.test(env.PROMPTPAY_ID));
  for (const [key, role, prefix] of [
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon", "sb_publishable_"],
    ["SUPABASE_SERVICE_ROLE_KEY", "service_role", "sb_secret_"],
  ]) {
    const value = env[key] || "";
    let valid = value.startsWith(prefix) && value.length > prefix.length + 10;
    try {
      valid ||=
        JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString())
          .role === role;
    } catch {}
    check(
      key,
      valid &&
        env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== env.SUPABASE_SERVICE_ROLE_KEY,
    );
  }
  return [...missing, ...invalid];
}

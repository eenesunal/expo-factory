// Kullanıcının kendi hesabını silmesi — Apple Guideline 5.1.1(v) zorunlu.
// "on delete cascade" tanımlı tablolar auth.users silinince otomatik temizlenir.
// Deploy: supabase functions deploy delete-account
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS });
  }

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /i, "");
  if (!jwt) return jsonResponse({ error: "Yetkilendirme gerekli" }, 401);

  // TUZAK: kullanıcının oturumunu bu istemcinin başlığına koyma (`global.headers`).
  // service-role anahtarını ezer; istekler kullanıcı adına gider ve
  // Supabase silmeyi "User not allowed" diye reddeder.
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const {
    data: { user },
  } = await supabase.auth.getUser(jwt);
  if (!user) return jsonResponse({ error: "Geçersiz oturum" }, 401);

  const { error } = await supabase.auth.admin.deleteUser(user.id);
  if (error) return jsonResponse({ error: error.message }, 500);

  return jsonResponse({ ok: true });
});

// Alhayat Plus: sign-in (Supabase magic link), subscription status, progress sync, Stripe checkout.
const C = window.ALH_CONFIG || {};
const P = window.PRO;
const H = window.appHooks;
const say = (en, fr) => (H.getState().lang === "fr" ? fr : en);

if (!C.supabaseUrl || !C.supabaseAnonKey) {
  // Test mode: nothing is connected yet.
  P.demo = true;
  try { P.pro = localStorage.getItem("alh-demo-pro") === "1"; } catch (e) {}
  H.rerender();
} else {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(C.supabaseUrl, C.supabaseAnonKey);
  const back = () => location.origin + location.pathname;

  P.signIn = async (email) => {
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back() + "?signin=1" } });
    if (error) throw error;
  };
  P.signOut = async () => { await sb.auth.signOut(); };

  async function refresh(session) {
    P.user = session?.user || null;
    if (!P.user) { P.pro = false; P.until = null; H.setSync(null); H.rerender(); return; }
    const { data: sub } = await sb.from("subscriptions").select("status,current_period_end").eq("user_id", P.user.id).maybeSingle();
    P.until = sub?.current_period_end || null;
    P.pro = !!sub && ["active", "trialing", "past_due"].includes(sub.status) && (!P.until || new Date(P.until) > new Date());
    const { data: row } = await sb.from("progress").select("data").eq("user_id", P.user.id).maybeSingle();
    const local = H.getState();
    if (row?.data && (row.data.upd || 0) > (local.upd || 0)) H.setState(row.data);
    H.setSync(P.pro ? {
      set: async (d) => {
        const { error } = await sb.from("progress").upsert({ user_id: P.user.id, data: d, updated_at: new Date().toISOString() });
        if (error) throw error;
      }
    } : null);
    H.rerender();
  }
  sb.auth.onAuthStateChange((_e, s) => { setTimeout(() => refresh(s), 0); });
  const { data } = await sb.auth.getSession();
  await refresh(data.session);
  // Back from the sign-in email: Supabase puts the session in the URL hash, so the link must not carry "#account" itself.
  if (new URLSearchParams(location.search).get("signin")) { history.replaceState(null, "", back()); location.hash = "#account"; }

  async function call(fn, body) {
    const { data, error } = await sb.functions.invoke(fn, { body });
    if (error || !data?.url) throw error || new Error("no url");
    location.href = data.url;
  }
  P.checkout = (plan) => call("create-checkout", { plan, returnUrl: back() }).catch(() => window.toastF && toastF(say("Couldn't open checkout. Please try again.", "Impossible d'ouvrir le paiement. Réessayez."), 4000));
  P.portal = () => call("customer-portal", { returnUrl: back() + "#account" }).catch(() => window.toastF && toastF(say("Couldn't open subscription settings.", "Impossible d'ouvrir les réglages d'abonnement."), 4000));

  // Back from checkout: the webhook may take a few seconds to record the subscription.
  if (new URLSearchParams(location.search).get("checkout") === "success") {
    for (let i = 0; i < 6 && !P.pro; i++) { await new Promise((r) => setTimeout(r, 2000)); const { data } = await sb.auth.getSession(); await refresh(data.session); }
    if (P.pro && window.toastF) toastF(say("Welcome to Alhayat Plus!", "Bienvenue dans Alhayat Plus !"), 3000);
    history.replaceState(null, "", back() + location.hash);
  }
}

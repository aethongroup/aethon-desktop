// Alhayat configuration. Fill these in when the accounts exist.
// Leaving supabaseUrl empty runs the app in test mode (no sign-in, a switch to try Plus).
// The anon key is meant to be public; never put the Stripe secret key or the Supabase service key here.
window.ALH_CONFIG = {
  supabaseUrl: "https://ucyxoraunbmpufofqolk.supabase.co",      // e.g. https://xxxx.supabase.co
  supabaseAnonKey: "sb_publishable_qbx6Rcu4CIATFFhe8rGOYw_VjhfC5Sh",    // Supabase > Project settings > API > anon public key
  priceMonth: "$4.99",    // confirmed price; must match the Stripe prices
  priceYear: "$39.99"
};

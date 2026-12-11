function providers(env) {
  const p = {};
  if (env.SENTRIX_GOOGLE_CLIENT_ID && env.SENTRIX_GOOGLE_CLIENT_SECRET)
    p.google = { label: "Google", issuer: "https://accounts.google.com", id: env.SENTRIX_GOOGLE_CLIENT_ID, secret: env.SENTRIX_GOOGLE_CLIENT_SECRET };
  if (env.SENTRIX_GITHUB_CLIENT_ID && env.SENTRIX_GITHUB_CLIENT_SECRET)
    p.github = { label: "GitHub", kind: "github", id: env.SENTRIX_GITHUB_CLIENT_ID, secret: env.SENTRIX_GITHUB_CLIENT_SECRET };
  if (env.SENTRIX_OIDC_ISSUER && env.SENTRIX_OIDC_CLIENT_ID && env.SENTRIX_OIDC_CLIENT_SECRET)
    p.sso = { label: env.SENTRIX_OIDC_NAME || "Company SSO", issuer: env.SENTRIX_OIDC_ISSUER, id: env.SENTRIX_OIDC_CLIENT_ID, secret: env.SENTRIX_OIDC_CLIENT_SECRET };
  return p;
}
__name(providers, "providers");
__name2(providers, "providers");
__name22(providers, "providers");
__name222(providers, "providers");
__name2222(providers, "providers");
__name22222(providers, "providers");
__name222222(providers, "providers");
__name2222222(providers, "providers");
__name22222222(providers, "providers");
__name222222222(providers, "providers");
__name2222222222(providers, "providers");
__name22222222222(providers, "providers");
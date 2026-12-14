async function sendVerification(env, user, code, fetchImpl = fetch) {
  if (!mailReady(env))
    return { sent: false, reason: "email sending is not set up yet" };
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [user.email], subject: "Your IDENT verification code", text: "Your IDENT code is " + code + ". It lets you turn on sending nodes in your workspace." })
  });
  return { sent: res.ok, reason: res.ok ? void 0 : "mail service answered " + res.status };
}
__name(sendVerification, "sendVerification");
__name2(sendVerification, "sendVerification");
__name22(sendVerification, "sendVerification");
__name222(sendVerification, "sendVerification");
__name2222(sendVerification, "sendVerification");
__name22222(sendVerification, "sendVerification");
__name222222(sendVerification, "sendVerification");
__name2222222(sendVerification, "sendVerification");
__name22222222(sendVerification, "sendVerification");
__name222222222(sendVerification, "sendVerification");
__name2222222222(sendVerification, "sendVerification");
__name22222222222(sendVerification, "sendVerification");
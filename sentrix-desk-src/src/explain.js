'use strict';
// Plain-language summary of why a run failed. Pure function over the stored run: no network, nothing is stored.
const RULES = [
  [/refresh failed/i, 'Google no longer accepts the saved refresh token. Make a new one (DEPLOY.md, Google). If the app was still in Testing mode, tokens expire after 7 days.', 'جوجل مش بتقبل الـrefresh token المحفوظ. اعمل واحد جديد (DEPLOY.md، قسم Google). لو التطبيق كان في وضع Testing فالـtoken بينتهي بعد 7 أيام.'],
  [/SMTP host not set|from address not set/i, 'Email is not set up on the server. Set SENTRIX_SMTP_HOST and SENTRIX_SMTP_FROM (see DEPLOY.md).', 'الإيميل مش متظبط على السيرفر. اضبط SENTRIX_SMTP_HOST وSENTRIX_SMTP_FROM (شوف DEPLOY.md).'],
  [/SMTP 535|authentication/i, 'The mail server refused the login. For Gmail use an App Password, not the normal password.', 'سيرفر الإيميل رفض الدخول. مع Gmail استخدم App Password مش الباسورد العادي.'],
  [/SMTP 5\d\d/i, 'The mail server refused the message. Check the recipient address and the from address.', 'سيرفر الإيميل رفض الرسالة. راجع عنوان المستلم وعنوان المرسل.'],
  [/HTTP 401|HTTP 403|invalid_grant|invalid_token|unauthori[sz]ed|bad credentials|API key/i, 'The service refused the key or token. Check that the secret is set, still valid and has the right permissions.', 'الخدمة رفضت المفتاح أو التوكن. اتأكد إن السر متضبط وساري وعنده الصلاحيات.'],
  [/HTTP 404/i, 'The address was not found. Check the URL, IDs and path in this node.', 'العنوان مش موجود. راجع الـURL والـID والمسار في النود دي.'],
  [/HTTP 429/i, 'The service says too many requests. Wait, or add a retry with a longer delay or fewer runs.', 'الخدمة بتقول طلبات كتير. استنى، أو فعّل retry بتأخير أطول.'],
  [/HTTP 4\d\d/i, 'The service rejected the request. Open the step output to read its message and check the fields this node sends.', 'الخدمة رفضت الطلب. افتح ناتج الخطوة واقرا رسالتها وراجع الحقول اللي النود بتبعتها.'],
  [/HTTP 5\d\d/i, 'The service had an error on its side. It is usually temporary: turn on retry for this node, or run again later.', 'الخدمة فيها مشكلة من عندها، وغالبًا مؤقتة. فعّل retry للنود أو شغّل تاني بعدين.'],
  [/private address|localhost|loopback/i, 'This address is private. For safety Sentrix blocks private and local addresses unless the server is started with SENTRIX_ALLOW_PRIVATE=1.', 'العنوان ده خاص. لأمانك سنتريكس بيمنع العناوين الخاصة والمحلية إلا لو السيرفر اتشغّل بـSENTRIX_ALLOW_PRIVATE=1.'],
  [/http and https/i, 'Only http and https addresses are allowed.', 'مسموح بس عناوين http وhttps.'],
  [/ENOTFOUND|getaddrinfo|dns/i, 'The server name was not found. Check for a typo in the address.', 'اسم السيرفر مش موجود. راجع العنوان لو فيه غلطة كتابة.'],
  [/fetch failed|network|EAI_AGAIN/i, 'Sentrix could not reach that server. Check the address for typos, and that the server is online and reachable from here.', 'سنتريكس معرفش يوصل للسيرفر ده. راجع العنوان، وإن السيرفر شغال ومتاح من هنا.'],
  [/ECONNREFUSED/i, 'The server refused the connection. It may be down, or the port is wrong.', 'السيرفر رفض الاتصال. ممكن يكون واقع أو البورت غلط.'],
  [/ECONNRESET|socket hang up|EPIPE/i, 'The connection dropped. Usually temporary: turn on retry.', 'الاتصال اتقطع. غالبًا مؤقت: فعّل retry.'],
  [/ETIMEDOUT|timed out|timeout|aborted/i, 'It took too long. Try again, or raise the timeout on this node.', 'أخد وقت طويل. جرّب تاني أو زوّد الـtimeout في النود.'],
  [/is required|must be an array|not a number|must be/i, 'A required field is missing or has the wrong type. Open the node and check the field named in the error; a template like {{trigger.x}} may have resolved to nothing.', 'في حقل ناقص أو نوعه غلط. افتح النود وراجع الحقل المذكور في الخطأ، وممكن قالب زي {{trigger.x}} طلع فاضي.'],
  [/invalid JSON|Unexpected token|JSON/i, 'Some text was not valid JSON. Check the field that holds JSON.', 'في نص مش JSON صحيح. راجع الحقل اللي فيه الـJSON.'],
  [/unknown op/i, 'The operation name in this node is not one of the allowed ones. Check the spelling.', 'اسم العملية في النود مش من المسموح بيه. راجع الإملاء.'],
  [/depth|recursion/i, 'Workflows are calling each other too deeply (limit 5). Look for a workflow that calls itself.', 'الأتمتات بتنادي بعض بعمق كبير (الحد 5). دوّر على أتمتة بتنادي نفسها.'],
  [/workflow not found|not found/i, 'A referenced workflow or item was not found. Check the name or ID.', 'أتمتة أو عنصر مش موجود. راجع الاسم أو الـID.'],
  [/interrupted/i, 'The server restarted while this ran. Use Resume: finished steps are not repeated.', 'السيرفر اتعمله restart وقت التشغيل. استخدم Resume: الخطوات اللي خلصت مش بتتكرر.'],
  [/waiting for an event/i, 'The event never arrived before the timeout. Check that the other system calls the resume URL, or raise the timeout.', 'الحدث ماوصلش قبل المهلة. اتأكد إن السيستم التاني بيستدعي رابط الاستكمال، أو زوّد المهلة.'],
  [/rejected/i, 'A person rejected the approval.', 'حد رفض الموافقة.'],
];

function explainRun(run) {
  if (!run || !['failed', 'interrupted'].includes(run.status)) return null;
  const steps = run.steps || [];
  const bad = steps.find((s) => s.status === 'failed') || null;
  const err = String((bad && bad.error) || run.error || '').slice(0, 400);
  const rule = RULES.find(([re]) => re.test(err) || (run.status === 'interrupted' && re.source === 'interrupted'));
  const tries = bad && bad.attempts ? bad.attempts.length : 0;
  const done = steps.filter((s) => s.status === 'ok' || s.status === 'succeeded').length;
  const parts = [];
  if (bad) parts.push(`Step "${bad.nodeId}" (${bad.type}) failed${tries > 1 ? ` after ${tries} attempts` : ''}.`);
  else if (run.status === 'interrupted') parts.push('The run was cut off before it finished.');
  if (err) parts.push(`Error: ${err}`);
  return {
    summary: parts.join(' '),
    node: bad ? bad.nodeId : null,
    type: bad ? bad.type : null,
    attempts: tries,
    stepsDone: done,
    advice: rule ? rule[1] : 'Open the failed step to see its input and output, then fix the node or its input.',
    adviceAr: rule && rule[2] ? rule[2] : 'افتح الخطوة اللي فشلت وشوف المدخلات والمخرجات، وبعدين صلّح النود أو مدخلاتها.',
    canResume: !!(bad || run.status === 'interrupted'),
  };
}
module.exports = { explainRun };

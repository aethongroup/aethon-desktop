var require_explain = __commonJS({
  "src/explain.js"(exports, module) {
    "use strict";
    var RULES = [
      [/refresh failed/i, "Google no longer accepts the saved refresh token. Make a new one (DEPLOY.md, Google). If the app was still in Testing mode, tokens expire after 7 days.", "\u062C\u0648\u062C\u0644 \u0645\u0634 \u0628\u062A\u0642\u0628\u0644 \u0627\u0644\u0640refresh token \u0627\u0644\u0645\u062D\u0641\u0648\u0638. \u0627\u0639\u0645\u0644 \u0648\u0627\u062D\u062F \u062C\u062F\u064A\u062F (DEPLOY.md\u060C \u0642\u0633\u0645 Google). \u0644\u0648 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0643\u0627\u0646 \u0641\u064A \u0648\u0636\u0639 Testing \u0641\u0627\u0644\u0640token \u0628\u064A\u0646\u062A\u0647\u064A \u0628\u0639\u062F 7 \u0623\u064A\u0627\u0645."],
      [/SMTP host not set|from address not set/i, "Email is not set up on the server. Set SENTRIX_SMTP_HOST and SENTRIX_SMTP_FROM (see DEPLOY.md).", "\u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0645\u0634 \u0645\u062A\u0638\u0628\u0637 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u0627\u0636\u0628\u0637 SENTRIX_SMTP_HOST \u0648SENTRIX_SMTP_FROM (\u0634\u0648\u0641 DEPLOY.md)."],
      [/SMTP 535|authentication/i, "The mail server refused the login. For Gmail use an App Password, not the normal password.", "\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0631\u0641\u0636 \u0627\u0644\u062F\u062E\u0648\u0644. \u0645\u0639 Gmail \u0627\u0633\u062A\u062E\u062F\u0645 App Password \u0645\u0634 \u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F \u0627\u0644\u0639\u0627\u062F\u064A."],
      [/SMTP 5\d\d/i, "The mail server refused the message. Check the recipient address and the from address.", "\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0631\u0641\u0636 \u0627\u0644\u0631\u0633\u0627\u0644\u0629. \u0631\u0627\u062C\u0639 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0633\u062A\u0644\u0645 \u0648\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0631\u0633\u0644."],
      [/HTTP 401|HTTP 403|invalid_grant|invalid_token|unauthori[sz]ed|bad credentials|API key/i, "The service refused the key or token. Check that the secret is set, still valid and has the right permissions.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0631\u0641\u0636\u062A \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0623\u0648 \u0627\u0644\u062A\u0648\u0643\u0646. \u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u0633\u0631 \u0645\u062A\u0636\u0628\u0637 \u0648\u0633\u0627\u0631\u064A \u0648\u0639\u0646\u062F\u0647 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A."],
      [/HTTP 404/i, "The address was not found. Check the URL, IDs and path in this node.", "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0640URL \u0648\u0627\u0644\u0640ID \u0648\u0627\u0644\u0645\u0633\u0627\u0631 \u0641\u064A \u0627\u0644\u0646\u0648\u062F \u062F\u064A."],
      [/HTTP 429/i, "The service says too many requests. Wait, or add a retry with a longer delay or fewer runs.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0628\u062A\u0642\u0648\u0644 \u0637\u0644\u0628\u0627\u062A \u0643\u062A\u064A\u0631. \u0627\u0633\u062A\u0646\u0649\u060C \u0623\u0648 \u0641\u0639\u0651\u0644 retry \u0628\u062A\u0623\u062E\u064A\u0631 \u0623\u0637\u0648\u0644."],
      [/HTTP 4\d\d/i, "The service rejected the request. Open the step output to read its message and check the fields this node sends.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0631\u0641\u0636\u062A \u0627\u0644\u0637\u0644\u0628. \u0627\u0641\u062A\u062D \u0646\u0627\u062A\u062C \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0627\u0642\u0631\u0627 \u0631\u0633\u0627\u0644\u062A\u0647\u0627 \u0648\u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0648\u0644 \u0627\u0644\u0644\u064A \u0627\u0644\u0646\u0648\u062F \u0628\u062A\u0628\u0639\u062A\u0647\u0627."],
      [/HTTP 5\d\d/i, "The service had an error on its side. It is usually temporary: turn on retry for this node, or run again later.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0641\u064A\u0647\u0627 \u0645\u0634\u0643\u0644\u0629 \u0645\u0646 \u0639\u0646\u062F\u0647\u0627\u060C \u0648\u063A\u0627\u0644\u0628\u064B\u0627 \u0645\u0624\u0642\u062A\u0629. \u0641\u0639\u0651\u0644 retry \u0644\u0644\u0646\u0648\u062F \u0623\u0648 \u0634\u063A\u0651\u0644 \u062A\u0627\u0646\u064A \u0628\u0639\u062F\u064A\u0646."],
      [/private address|localhost|loopback/i, "This address is private. For safety IDENT blocks private and local addresses unless the server is started with SENTRIX_ALLOW_PRIVATE=1.", "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u062F\u0647 \u062E\u0627\u0635. \u0644\u0623\u0645\u0627\u0646\u0643 IDENT \u0628\u064A\u0645\u0646\u0639 \u0627\u0644\u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u062E\u0627\u0635\u0629 \u0648\u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0625\u0644\u0627 \u0644\u0648 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u062A\u0634\u063A\u0651\u0644 \u0628\u0640SENTRIX_ALLOW_PRIVATE=1."],
      [/http and https/i, "Only http and https addresses are allowed.", "\u0645\u0633\u0645\u0648\u062D \u0628\u0633 \u0639\u0646\u0627\u0648\u064A\u0646 http \u0648https."],
      [/ENOTFOUND|getaddrinfo|dns/i, "The server name was not found. Check for a typo in the address.", "\u0627\u0633\u0645 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0644\u0648 \u0641\u064A\u0647 \u063A\u0644\u0637\u0629 \u0643\u062A\u0627\u0628\u0629."],
      [/fetch failed|network|EAI_AGAIN/i, "IDENT could not reach that server. Check the address for typos, and that the server is online and reachable from here.", "IDENT \u0645\u0639\u0631\u0641\u0634 \u064A\u0648\u0635\u0644 \u0644\u0644\u0633\u064A\u0631\u0641\u0631 \u062F\u0647. \u0631\u0627\u062C\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646\u060C \u0648\u0625\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0634\u063A\u0627\u0644 \u0648\u0645\u062A\u0627\u062D \u0645\u0646 \u0647\u0646\u0627."],
      [/ECONNREFUSED/i, "The server refused the connection. It may be down, or the port is wrong.", "\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0631\u0641\u0636 \u0627\u0644\u0627\u062A\u0635\u0627\u0644. \u0645\u0645\u0643\u0646 \u064A\u0643\u0648\u0646 \u0648\u0627\u0642\u0639 \u0623\u0648 \u0627\u0644\u0628\u0648\u0631\u062A \u063A\u0644\u0637."],
      [/ECONNRESET|socket hang up|EPIPE/i, "The connection dropped. Usually temporary: turn on retry.", "\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u062A\u0642\u0637\u0639. \u063A\u0627\u0644\u0628\u064B\u0627 \u0645\u0624\u0642\u062A: \u0641\u0639\u0651\u0644 retry."],
      [/ETIMEDOUT|timed out|timeout|aborted/i, "It took too long. Try again, or raise the timeout on this node.", "\u0623\u062E\u062F \u0648\u0642\u062A \u0637\u0648\u064A\u0644. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A \u0623\u0648 \u0632\u0648\u0651\u062F \u0627\u0644\u0640timeout \u0641\u064A \u0627\u0644\u0646\u0648\u062F."],
      [/is required|must be an array|not a number|must be/i, "A required field is missing or has the wrong type. Open the node and check the field named in the error; a template like {{trigger.x}} may have resolved to nothing.", "\u0641\u064A \u062D\u0642\u0644 \u0646\u0627\u0642\u0635 \u0623\u0648 \u0646\u0648\u0639\u0647 \u063A\u0644\u0637. \u0627\u0641\u062A\u062D \u0627\u0644\u0646\u0648\u062F \u0648\u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0645\u0630\u0643\u0648\u0631 \u0641\u064A \u0627\u0644\u062E\u0637\u0623\u060C \u0648\u0645\u0645\u0643\u0646 \u0642\u0627\u0644\u0628 \u0632\u064A {{trigger.x}} \u0637\u0644\u0639 \u0641\u0627\u0636\u064A."],
      [/invalid JSON|Unexpected token|JSON/i, "Some text was not valid JSON. Check the field that holds JSON.", "\u0641\u064A \u0646\u0635 \u0645\u0634 JSON \u0635\u062D\u064A\u062D. \u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0644\u064A \u0641\u064A\u0647 \u0627\u0644\u0640JSON."],
      [/unknown op/i, "The operation name in this node is not one of the allowed ones. Check the spelling.", "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0641\u064A \u0627\u0644\u0646\u0648\u062F \u0645\u0634 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u064A\u0647. \u0631\u0627\u062C\u0639 \u0627\u0644\u0625\u0645\u0644\u0627\u0621."],
      [/depth|recursion/i, "Workflows are calling each other too deeply (limit 5). Look for a workflow that calls itself.", "\u0627\u0644\u0623\u062A\u0645\u062A\u0627\u062A \u0628\u062A\u0646\u0627\u062F\u064A \u0628\u0639\u0636 \u0628\u0639\u0645\u0642 \u0643\u0628\u064A\u0631 (\u0627\u0644\u062D\u062F 5). \u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0623\u062A\u0645\u062A\u0629 \u0628\u062A\u0646\u0627\u062F\u064A \u0646\u0641\u0633\u0647\u0627."],
      [/workflow not found|not found/i, "A referenced workflow or item was not found. Check the name or ID.", "\u0623\u062A\u0645\u062A\u0629 \u0623\u0648 \u0639\u0646\u0635\u0631 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0640ID."],
      [/interrupted/i, "The server restarted while this ran. Use Resume: finished steps are not repeated.", "\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u062A\u0639\u0645\u0644\u0647 restart \u0648\u0642\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644. \u0627\u0633\u062A\u062E\u062F\u0645 Resume: \u0627\u0644\u062E\u0637\u0648\u0627\u062A \u0627\u0644\u0644\u064A \u062E\u0644\u0635\u062A \u0645\u0634 \u0628\u062A\u062A\u0643\u0631\u0631."],
      [/waiting for an event/i, "The event never arrived before the timeout. Check that the other system calls the resume URL, or raise the timeout.", "\u0627\u0644\u062D\u062F\u062B \u0645\u0627\u0648\u0635\u0644\u0634 \u0642\u0628\u0644 \u0627\u0644\u0645\u0647\u0644\u0629. \u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u062A\u0627\u0646\u064A \u0628\u064A\u0633\u062A\u062F\u0639\u064A \u0631\u0627\u0628\u0637 \u0627\u0644\u0627\u0633\u062A\u0643\u0645\u0627\u0644\u060C \u0623\u0648 \u0632\u0648\u0651\u062F \u0627\u0644\u0645\u0647\u0644\u0629."],
      [/rejected/i, "A person rejected the approval.", "\u062D\u062F \u0631\u0641\u0636 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629."]
    ];
    function explainRun(run) {
      if (!run || !["failed", "interrupted"].includes(run.status))
        return null;
      const steps = run.steps || [];
      const bad2 = steps.find((s) => s.status === "failed") || null;
      const err2 = String(bad2 && bad2.error || run.error || "").slice(0, 400);
      const rule = RULES.find(([re]) => re.test(err2) || run.status === "interrupted" && re.source === "interrupted");
      const tries = bad2 && bad2.attempts ? bad2.attempts.length : 0;
      const done = steps.filter((s) => s.status === "ok" || s.status === "succeeded").length;
      const parts = [];
      if (bad2)
        parts.push(`Step "${bad2.nodeId}" (${bad2.type}) failed${tries > 1 ? ` after ${tries} attempts` : ""}.`);
      else if (run.status === "interrupted")
        parts.push("The run was cut off before it finished.");
      if (err2)
        parts.push(`Error: ${err2}`);
      return {
        summary: parts.join(" "),
        node: bad2 ? bad2.nodeId : null,
        type: bad2 ? bad2.type : null,
        attempts: tries,
        stepsDone: done,
        advice: rule ? rule[1] : "Open the failed step to see its input and output, then fix the node or its input.",
        adviceAr: rule && rule[2] ? rule[2] : "\u0627\u0641\u062A\u062D \u0627\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u0644\u064A \u0641\u0634\u0644\u062A \u0648\u0634\u0648\u0641 \u0627\u0644\u0645\u062F\u062E\u0644\u0627\u062A \u0648\u0627\u0644\u0645\u062E\u0631\u062C\u0627\u062A\u060C \u0648\u0628\u0639\u062F\u064A\u0646 \u0635\u0644\u0651\u062D \u0627\u0644\u0646\u0648\u062F \u0623\u0648 \u0645\u062F\u062E\u0644\u0627\u062A\u0647\u0627.",
        canResume: !!(bad2 || run.status === "interrupted")
      };
    }
    __name(explainRun, "explainRun");
    __name2(explainRun, "explainRun");
    __name22(explainRun, "explainRun");
    __name222(explainRun, "explainRun");
    __name2222(explainRun, "explainRun");
    __name22222(explainRun, "explainRun");
    __name222222(explainRun, "explainRun");
    __name2222222(explainRun, "explainRun");
    __name22222222(explainRun, "explainRun");
    __name222222222(explainRun, "explainRun");
    __name2222222222(explainRun, "explainRun");
    __name22222222222(explainRun, "explainRun");
    module.exports = { explainRun };
  }
});
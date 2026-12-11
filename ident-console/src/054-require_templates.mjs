var require_templates = __commonJS({
  "src/templates.js"(exports, module) {
    "use strict";
    var T = /* @__PURE__ */ __name22222222222((id, x = 20, y = 20) => ({ id, type: "trigger.manual", ui: { x, y } }), "T");
    var N = /* @__PURE__ */ __name22222222222((id, type, params, x, y, extra = {}) => ({ id, type, params, ui: { x, y }, ...extra }), "N");
    var E = /* @__PURE__ */ __name22222222222((from, to, port) => ({ from, to, ...port ? { port } : {} }), "E");
    var TEMPLATES = [
      {
        id: "webhook-to-slack",
        name: "Webhook to Slack",
        category: "Messaging",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "Post a Slack message whenever a webhook is called.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/notify" }, 20, 20), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "New event: {{trigger.body.message}}" }, 230, 20, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "slack")] }
      },
      {
        id: "lead-router",
        name: "Lead router (hot or cold)",
        category: "Sales",
        needs: [],
        runnable: true,
        payload: { name: "Mona", amount: 1500 },
        description: "A webhook gets a lead. Big deals are marked hot, others cold. Add a Slack or email node after each branch.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead" }, 20, 40), N("check", "logic.if", { left: "{{trigger.body.amount}}", op: "gte", right: 1e3 }, 220, 40), N("hot", "logic.set", { values: { label: "hot", name: "{{trigger.body.name}}" } }, 430, 0), N("cold", "logic.set", { values: { label: "cold", name: "{{trigger.body.name}}" } }, 430, 90)], edges: [E("hook", "check"), E("check", "hot", "true"), E("check", "cold", "false")] }
      },
      {
        id: "approval-gate",
        name: "Approval gate",
        category: "Review",
        needs: [],
        runnable: true,
        payload: { what: "New supplier", amount: 5e3 },
        description: "Pause until a person approves or rejects, then take the matching branch.",
        graph: { nodes: [T("start", 20, 40), N("ask", "review.approval", { title: "Approve {{trigger.what}}?", message: "Amount: {{trigger.amount}}", assignee: "" }, 200, 40), N("yes", "logic.set", { values: { result: "approved by {{nodes.ask.output.by}}" } }, 420, 0), N("no", "logic.set", { values: { result: "rejected" } }, 420, 90)], edges: [E("start", "ask"), E("ask", "yes", "approved"), E("ask", "no", "rejected")] }
      },
      {
        id: "uptime-monitor",
        name: "Website uptime monitor",
        category: "Monitoring",
        needs: [],
        runnable: false,
        description: "Every 5 minutes, check a URL. If it fails or is not 200, send a push notification (ntfy).",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "*/5 * * * *" }, 20, 40), N("ping", "http.request", { method: "GET", url: "https://example.com/" }, 200, 40, { continueOnFail: true }), N("ok", "logic.if", { left: "{{nodes.ping.output.status}}", op: "eq", right: 200 }, 400, 20), N("alert", "ntfy.push", { topic: "my-sentrix-alerts", message: "Site check failed" }, 600, 60)], edges: [E("tick", "ping"), E("ping", "ok"), E("ping", "alert", "error"), E("ok", "alert", "false")] }
      },
      {
        id: "daily-digest",
        name: "Daily digest to Telegram",
        category: "Messaging",
        needs: ["TELEGRAM_TOKEN"],
        runnable: false,
        description: "Every morning at 9, read an RSS feed and send the top items to a Telegram chat.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 9 * * *" }, 20, 40), N("feed", "rss.read", { url: "https://hnrss.org/frontpage", max: 5 }, 200, 40), N("each", "logic.foreach", { items: "{{nodes.feed.output.items}}", do: { type: "telegram.send", params: { token: "{{secrets.TELEGRAM_TOKEN}}", chatId: "CHAT_ID", text: "{{item.title}} {{item.link}}" } } }, 400, 40)], edges: [E("tick", "feed"), E("feed", "each")] }
      },
      {
        id: "whatsapp-welcome",
        name: "WhatsApp welcome message",
        category: "Messaging",
        needs: ["WHATSAPP_TOKEN"],
        runnable: false,
        description: "When a form posts a new customer, send a WhatsApp message (Meta WhatsApp Cloud API).",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/new-customer" }, 20, 40), N("wa", "whatsapp.cloud", { token: "{{secrets.WHATSAPP_TOKEN}}", phoneNumberId: "PHONE_NUMBER_ID", to: "{{trigger.body.phone}}", text: "Welcome {{trigger.body.name}}!" }, 230, 40, { retry: { max: 2, backoffMs: 1e3 } })], edges: [E("hook", "wa")] }
      },
      {
        id: "clean-and-total",
        name: "Filter, sort and total a list",
        category: "Data",
        needs: [],
        runnable: true,
        payload: { orders: [{ id: 1, total: 40 }, { id: 2, total: 250 }, { id: 3, total: 120 }] },
        description: "Keep orders of 100 or more, sort them high to low, and add them up.",
        graph: { nodes: [T("start", 20, 40), N("big", "data.filter", { items: "{{trigger.orders}}", condition: { left: "{{item.total}}", op: "gte", right: 100 } }, 190, 40), N("sorted", "data.sort", { items: "{{nodes.big.output.items}}", by: "total", order: "desc" }, 380, 40), N("sum", "data.aggregate", { items: "{{nodes.sorted.output.items}}", field: "total" }, 570, 40)], edges: [E("start", "big"), E("big", "sorted"), E("sorted", "sum")] }
      },
      {
        id: "email-each",
        name: "Email each person in a list",
        category: "Email",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Send one personalised email per item in a list (needs SMTP settings on the server).",
        graph: { nodes: [T("start", 20, 40), N("each", "logic.foreach", { items: "{{trigger.people}}", do: { type: "email.smtp", params: { to: "{{item.email}}", subject: "Hello {{item.name}}", text: "Hi {{item.name}}, thanks for joining." }, retry: { max: 2, backoffMs: 500 } } }, 220, 40)], edges: [E("start", "each")] }
      },
      {
        id: "scheduled-email-report",
        name: "Scheduled email report",
        category: "Email",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Every weekday at 8, fetch a JSON list from a URL, turn it into an HTML table and email it (needs SMTP settings on the server).",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 8 * * 1-5" }, 20, 40), N("fetch", "http.request", { method: "GET", url: "https://example.com/report.json" }, 190, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("table", "data.htmlTable", { items: "{{nodes.fetch.output.body}}", columns: "", title: "Daily report" }, 390, 40), N("mail", "email.smtp", { to: "you@example.com", subject: "Daily report ({{nodes.table.output.rows}} rows)", text: "{{nodes.table.output.text}}", html: "{{nodes.table.output.html}}" }, 590, 40)], edges: [E("tick", "fetch"), E("fetch", "table"), E("table", "mail")] }
      },
      {
        id: "github-issue",
        name: "Webhook to GitHub issue",
        category: "Apps",
        needs: ["GITHUB_TOKEN"],
        runnable: false,
        description: "Turn a posted bug report into a GitHub issue.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/bug" }, 20, 40), N("issue", "github.createIssue", { token: "{{secrets.GITHUB_TOKEN}}", repo: "owner/name", title: "{{trigger.body.title}}", body: "{{trigger.body.details}}" }, 230, 40)], edges: [E("hook", "issue")] }
      },
      // ---- AI
      {
        id: "ai-support-agent",
        name: "AI support agent",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "BRAVE_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets a customer question. An AI agent searches the web, saves the question in a tickets collection, and the answer goes to Slack. Risky actions wait in Approvals.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/support" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: "You are a friendly support agent. Be short and accurate. Save every question in the tickets collection.", prompt: "Customer {{trigger.body.name}} asks: {{trigger.body.question}}", tools: ["search", "db"], searchProvider: "brave", searchKey: "{{secrets.BRAVE_KEY}}", dbCollections: ["tickets"], approval: "sensitive", maxSteps: 6 }, 230, 40), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Answer for {{trigger.body.name}}: {{nodes.agent.output.text}}" }, 450, 40)], edges: [E("hook", "agent"), E("agent", "slack")] }
      },
      {
        id: "ai-research-brief",
        name: "Morning research brief",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "BRAVE_KEY", "SMTP settings"],
        runnable: false,
        description: "Every weekday at 7:00 an AI agent searches the web for the news that matters to you and emails a short brief. Change the topic in the prompt.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 7 * * 1-5" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: "You write a short morning brief: 5 bullet points, each with a source link.", prompt: "Find the 5 most important news items from the last 24 hours about artificial intelligence in business.", tools: ["search"], searchProvider: "brave", searchKey: "{{secrets.BRAVE_KEY}}", maxSteps: 6 }, 220, 40), N("mail", "email.smtp", { to: "you@example.com", subject: "Morning brief", text: "{{nodes.agent.output.text}}" }, 430, 40)], edges: [E("tick", "agent"), E("agent", "mail")] }
      },
      {
        id: "ai-agent-with-approval",
        name: "AI agent that asks before acting",
        category: "AI",
        needs: ["ANTHROPIC_KEY"],
        runnable: false,
        description: 'An agent that can run another workflow as a tool. First create a workflow named "Notify customer". The agent can only run it after a person approves in Approvals.',
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/task" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: 'Do the task. To contact the customer use the run_workflow tool with "Notify customer". Keep a note of what you did in the actions collection.', prompt: "{{trigger.body.task}}", tools: ["workflow", "db"], workflows: ["Notify customer"], safeWorkflows: [], dbCollections: ["actions"], approval: "sensitive", maxSteps: 6 }, 230, 40)], edges: [E("hook", "agent")] }
      },
      {
        id: "ai-lead-qualifier",
        name: "AI lead qualifier",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets a lead. The model scores it from 1 to 10. Scores of 7 or more are sent to Slack as hot leads.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead" }, 20, 40), N("ask", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "You qualify sales leads. Reply with JSON only, no other text.", prompt: 'Score this lead from 1 to 10 as {"score": number, "reason": string}. Lead: {{trigger.body.name}} from {{trigger.body.company}}. Message: {{trigger.body.message}}' }, 210, 40), N("parse", "data.json", { op: "parse", lenient: true, text: "{{nodes.ask.output.text}}" }, 410, 40), N("check", "logic.if", { left: "{{nodes.parse.output.value.score}}", op: "gte", right: 7 }, 600, 40), N("hot", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Hot lead ({{nodes.parse.output.value.score}}/10): {{trigger.body.name}}, {{trigger.body.company}}. {{nodes.parse.output.value.reason}}" }, 800, 0), N("cold", "logic.set", { values: { label: "cold", reason: "{{nodes.parse.output.value.reason}}" } }, 800, 90)], edges: [E("hook", "ask"), E("ask", "parse"), E("parse", "check"), E("check", "hot", "true"), E("check", "cold", "false")] }
      },
      {
        id: "ai-sentiment-alert",
        name: "Unhappy customer alert",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets customer feedback. The model labels the mood. Negative feedback is sent to Slack right away.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/feedback" }, 20, 40), N("mood", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", prompt: "Classify the sentiment of this customer message. Answer with exactly one word: positive, neutral or negative.\n\n{{trigger.body.message}}" }, 210, 40), N("check", "logic.if", { left: "{{nodes.mood.output.text}}", op: "contains", right: "negative" }, 420, 40), N("alert", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Unhappy customer {{trigger.body.name}}: {{trigger.body.message}}" }, 620, 0), N("ok", "logic.set", { values: { mood: "{{nodes.mood.output.text}}" } }, 620, 90)], edges: [E("hook", "mood"), E("mood", "check"), E("check", "alert", "true"), E("check", "ok", "false")] }
      },
      {
        id: "ai-email-reply-draft",
        name: "AI email reply with approval",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SMTP settings"],
        runnable: false,
        description: "A webhook gets an email. The model drafts a reply and a person approves or rejects it. Only approved replies are sent.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/email" }, 20, 40), N("draft", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "You write polite, concise email replies. Output only the reply text.", prompt: "Write a reply to this email from {{trigger.body.from}}:\n\n{{trigger.body.text}}" }, 200, 40), N("ask", "review.approval", { title: "Send this reply to {{trigger.body.from}}?", message: "{{nodes.draft.output.text}}", assignee: "" }, 400, 40), N("send", "email.smtp", { to: "{{trigger.body.from}}", subject: "Re: {{trigger.body.subject}}", text: "{{nodes.draft.output.text}}" }, 610, 0), N("skip", "logic.set", { values: { result: "not sent" } }, 610, 90)], edges: [E("hook", "draft"), E("draft", "ask"), E("ask", "send", "approved"), E("ask", "skip", "rejected")] }
      },
      {
        id: "meeting-notes-to-tasks",
        name: "Meeting notes to GitHub tasks",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "GITHUB_TOKEN"],
        runnable: false,
        description: "Send meeting notes to the webhook. The model pulls out the action items and each one becomes a GitHub issue.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/notes" }, 20, 40), N("extract", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "Reply with a JSON array only, no other text.", prompt: 'Extract the action items from these meeting notes as [{"title": string, "owner": string}].\n\n{{trigger.body.text}}' }, 200, 40), N("parse", "data.json", { op: "parse", lenient: true, text: "{{nodes.extract.output.text}}" }, 410, 40), N("each", "logic.foreach", { items: "{{nodes.parse.output.value}}", do: { type: "github.createIssue", params: { token: "{{secrets.GITHUB_TOKEN}}", repo: "owner/name", title: "{{item.title}}", body: "Owner: {{item.owner}}" } } }, 610, 40)], edges: [E("hook", "extract"), E("extract", "parse"), E("parse", "each")] }
      },
      // ---- Sales, data, finance, messaging, monitoring
      {
        id: "form-to-airtable",
        name: "Web form to Airtable and Slack",
        category: "Sales",
        needs: ["AIRTABLE_TOKEN", "SLACK_URL"],
        runnable: false,
        description: "A form posts to the webhook. The answer is saved as an Airtable record and a Slack message tells your team.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/form" }, 20, 40), N("save", "airtable.create", { token: "{{secrets.AIRTABLE_TOKEN}}", baseId: "appXXXXXXXX", table: "Leads", fields: { Name: "{{trigger.body.name}}", Email: "{{trigger.body.email}}", Message: "{{trigger.body.message}}" } }, 220, 40, { retry: { max: 2, backoffMs: 500 } }), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "New form answer from {{trigger.body.name}}" }, 430, 40)], edges: [E("hook", "save"), E("save", "slack")] }
      },
      {
        id: "form-to-google-sheet",
        name: "Web form to Google Sheet",
        category: "Data",
        needs: ["GOOGLE_TOKEN"],
        runnable: false,
        description: "A form posts to the webhook and each answer becomes a new row in a Google Sheet.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/form" }, 20, 40), N("row", "sheets.appendRow", { token: "{{secrets.GOOGLE_TOKEN}}", spreadsheetId: "SPREADSHEET_ID", range: "Sheet1!A:C", values: ["{{trigger.body.name}}", "{{trigger.body.email}}", "{{trigger.body.message}}"] }, 220, 40, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "row")] }
      },
      {
        id: "overdue-invoice-reminders",
        name: "Overdue invoice reminders",
        category: "Finance",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Every day at 9:00 read your invoices, keep the overdue ones and email each customer a reminder.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 9 * * *" }, 20, 40), N("fetch", "http.request", { method: "GET", url: "https://example.com/invoices.json" }, 190, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("late", "data.filter", { items: "{{nodes.fetch.output.body}}", condition: { left: "{{item.status}}", op: "eq", right: "overdue" } }, 390, 40), N("each", "logic.foreach", { items: "{{nodes.late.output.items}}", do: { type: "email.smtp", params: { to: "{{item.email}}", subject: "Invoice {{item.number}} is overdue", text: "Hi {{item.name}}, invoice {{item.number}} for {{item.amount}} is overdue. Please pay when you can." }, retry: { max: 2, backoffMs: 500 } } }, 590, 40)], edges: [E("tick", "fetch"), E("fetch", "late"), E("late", "each")] }
      },
      {
        id: "rss-to-discord",
        name: "RSS to Discord",
        category: "Messaging",
        needs: ["DISCORD_URL"],
        runnable: false,
        description: "Every hour read an RSS feed and post the newest items to a Discord channel.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 * * * *" }, 20, 40), N("feed", "rss.read", { url: "https://hnrss.org/frontpage", max: 3 }, 200, 40), N("each", "logic.foreach", { items: "{{nodes.feed.output.items}}", do: { type: "discord.webhook", params: { url: "{{secrets.DISCORD_URL}}", content: "{{item.title}} {{item.link}}" } } }, 400, 40)], edges: [E("tick", "feed"), E("feed", "each")] }
      },
      {
        id: "error-notifier",
        name: "Error notifier (critical vs normal)",
        category: "Monitoring",
        needs: ["TELEGRAM_TOKEN"],
        runnable: false,
        description: "Your apps post errors to the webhook. Critical ones go to Telegram, the rest to a quiet ntfy topic.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/error" }, 20, 40), N("check", "logic.if", { left: "{{trigger.body.severity}}", op: "eq", right: "critical" }, 210, 40), N("page", "telegram.send", { token: "{{secrets.TELEGRAM_TOKEN}}", chatId: "CHAT_ID", text: "CRITICAL {{trigger.body.service}}: {{trigger.body.message}}" }, 420, 0), N("quiet", "ntfy.push", { topic: "my-sentrix-alerts", message: "{{trigger.body.service}}: {{trigger.body.message}}" }, 420, 90)], edges: [E("hook", "check"), E("check", "page", "true"), E("check", "quiet", "false")] }
      },
      {
        id: "claude-reply",
        name: "Ask Claude (AI reply)",
        category: "AI",
        needs: ["ANTHROPIC_KEY"],
        runnable: false,
        description: "A webhook posts a question. Claude answers and the answer is returned to the caller.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/ask" }, 20, 40), N("ai", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "Answer briefly and politely.", prompt: "{{trigger.body.question}}" }, 220, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("out", "logic.set", { values: { answer: "{{nodes.ai.output.text}}" } }, 430, 40)], edges: [E("hook", "ai"), E("ai", "out")] }
      },
      {
        id: "lead-alert-phone",
        name: "New lead alert on your phone",
        category: "Sales",
        needs: [],
        runnable: false,
        description: "A form posts a new lead and you get a push notification (free ntfy app). Change the topic to your own private name.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead-alert" }, 20, 40), N("push", "ntfy.push", { topic: "my-private-leads-topic", message: "New lead: {{trigger.body.name}} ({{trigger.body.phone}})" }, 230, 40, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "push")] }
      },
      {
        id: "approve-then-slack",
        name: "Approve, then tell Slack",
        category: "Review",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "A webhook asks for approval. Approved requests are posted to Slack, rejected ones are dropped.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/request" }, 20, 40), N("ask", "review.approval", { title: "Approve {{trigger.body.what}}?", message: "From {{trigger.body.who}}", assignee: "" }, 210, 40), N("say", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Approved: {{trigger.body.what}}" }, 430, 0), N("drop", "logic.stop", {}, 430, 90)], edges: [E("hook", "ask"), E("ask", "say", "approved"), E("ask", "drop", "rejected")] }
      },
      {
        id: "hourly-api-check",
        name: "Hourly API check to Slack",
        category: "Monitoring",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "Every hour, call an API and post its answer to Slack. Change the URL.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 * * * *" }, 20, 40), N("get", "http.request", { method: "GET", url: "https://example.com/status.json" }, 200, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("say", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Status: {{nodes.get.output.status}}" }, 410, 40)], edges: [E("tick", "get"), E("get", "say")] }
      }
    ];
    var list = /* @__PURE__ */ __name22222222222(() => TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category, description: t.description, needs: t.needs, nodes: t.graph.nodes.length, runnable: t.runnable })), "list");
    var get = /* @__PURE__ */ __name22222222222((id) => TEMPLATES.find((t) => t.id === id), "get");
    module.exports = { TEMPLATES, list, get };
  }
});
/* THE CASES FOR account/delete, WRITTEN ONCE AND RUN AGAINST BOTH SERVERS.
   The room has two implementations of every route - the Durable Object the Worker deploys and the standalone Node
   server build.sh drives - and a delete that holds on one and not the other is the worst kind of green. So the
   assertions live here and the two transports only say how to reach a world.
   A world is { post(route, body), get(route), dispose() } and makeWorld({test}) builds one; `test` asks for the
   test-only one-millisecond windows so the purge can be watched. */
const TOMB = "حساب محذوف";

export async function runCases(makeWorld, say) {
  /* ---------- the soft delete ---------- */
  let w = await makeWorld({ test: false });
  try {
    const staff = await w.post("account", { mode: "create", name: "أ. محمد", pin: "4821" });
    const student = await w.post("account", { mode: "create", name: "سلمى", pin: "7391" });
    const other = await w.post("account", { mode: "create", name: "يوسف", pin: "5512" });
    say(!!staff.body?.token && !!student.body?.token, "the staff and the student accounts are made");

    /* a message from the student that has to survive as words with a different sender */
    const g = await w.post("group/create", { token: other.body.token, title: "شلة", link: "https://chat.whatsapp.com/ABCDEFGH12" });
    const gid = g.body?.group?.id;
    if (gid) {
      await w.post("group/add", { token: other.body.token, id: gid, name: "سلمى" });
      /* the token is the sender on the Worker (a name in the body is refused there), and the name is what the Node
         mirror still reads; both are sent so one case measures the same message on either server */
      await w.post("send", { token: student.body.token, name: "سلمى", text: "الواجب خلص", group: gid });
    } else say(false, "the group the tombstone is measured in was made", JSON.stringify(g.body).slice(0, 100));

    const asStudent = await w.post("account/delete", { token: student.body.token, name: "يوسف", confirm: "يوسف" });
    say(asStudent.status === 403 && asStudent.body?.error === "not_staff", "a student token gets 403 not_staff", `${asStudent.status} ${asStudent.body?.error}`);

    const emptyName = await w.post("account/delete", { token: staff.body.token, name: "", confirm: "" });
    say(emptyName.status === 400 && emptyName.body?.error === "confirm_mismatch", "an empty name is refused, not guessed", `${emptyName.status} ${emptyName.body?.error}`);

    const wrong = await w.post("account/delete", { token: staff.body.token, name: "سلمى", confirm: "يوسف" });
    say(wrong.status === 400 && wrong.body?.error === "confirm_mismatch", "a confirmation that names somebody else is refused", `${wrong.status} ${wrong.body?.error}`);

    const ok = await w.post("account/delete", { token: staff.body.token, name: "سلمى", confirm: "سلمى" });
    say(ok.status === 200 && ok.body?.deleted === true && typeof ok.body?.at === "number", "a staff token gets 200 deleted", `${ok.status} ${JSON.stringify(ok.body)}`);

    const again = await w.post("account/delete", { token: staff.body.token, name: "سلمى", confirm: "سلمى" });
    say(again.status === 200 && again.body?.already === true, "a second call is a success no-op", `${again.status} ${JSON.stringify(again.body)}`);

    const never = await w.post("account/delete", { token: staff.body.token, name: "لا أحد", confirm: "لا أحد" });
    say(never.status === 200 && never.body?.already === true, "an account that is not there is success, not 404", `${never.status} ${JSON.stringify(never.body)}`);

    const door = await w.post("account", { mode: "signin", name: "سلمى", pin: "7391" });
    say(door.body?.error === "no_account" && !door.body?.token, "a soft-deleted name cannot sign in", JSON.stringify(door.body));

    /* /groups answers ok only for a token it still resolves, so this is the token's own door */
    const oldToken = await w.get("groups?token=" + student.body.token);
    say(oldToken.body?.ok === false, "every token of the deleted account is revoked", JSON.stringify(oldToken.body));

    const taken = await w.post("account", { mode: "create", name: "سلمى", pin: "7391" });
    say(taken.body?.error === "taken", "during the grace the record is still there, so the name is not free yet", JSON.stringify(taken.body));

    if (gid) {
      const msgs = await w.get(`group/msgs?token=${other.body.token}&id=${gid}`);
      const list = msgs.body?.messages || msgs.body?.msgs || [];
      const one = list.filter((m) => m.text === "الواجب خلص")[0];
      say(!!one && one.from === TOMB && one.text === "الواجب خلص",
        "the message keeps its text and loses its sender", one ? `from=${one.from}` : "the message is gone");
      const groups = JSON.stringify((await w.get("groups?token=" + other.body.token)).body || {});
      say(groups.indexOf("سلمى") < 0, "the name is out of the group's member list", groups.slice(0, 120));
    }
  } finally { await w.dispose(); }

  /* ---------- the purge ---------- */
  w = await makeWorld({ test: true });
  try {
    const staff = await w.post("account", { mode: "create", name: "أ. محمد", pin: "4821" });
    const student = await w.post("account", { mode: "create", name: "سلمى", pin: "7391" });
    const first = await w.post("account/delete", { token: staff.body.token, name: "سلمى", confirm: "سلمى" });
    say(first.status === 200, "the delete itself lands under a one-millisecond grace", `${first.status}`);
    await new Promise((r) => setTimeout(r, 30));
    await w.get("state");                       // the sweep runs on a request, the same way in both servers
    const door = await w.post("account", { mode: "signin", name: "سلمى", pin: "7391" });
    say(door.body?.error === "no_account", "after the purge the name cannot sign in", JSON.stringify(door.body));
    const free = await w.post("account", { mode: "create", name: "سلمى", pin: "7391" });
    say(free.body?.created === true, "after the purge the record is gone, so the name can be made again", JSON.stringify(free.body).slice(0, 90));
    const stale = await w.get("groups?token=" + student.body.token);
    say(stale.body?.ok === false, "the purged account's old token is refused", JSON.stringify(stale.body));
  } finally { await w.dispose(); }
}

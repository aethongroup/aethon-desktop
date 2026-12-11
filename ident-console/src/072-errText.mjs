function errText(e) {
  const s = String((e && e.message) || '');
  if (!s || /failed to fetch|networkerror|load failed|fetch|aborted|timeout|network connection/i.test(s))
    return T('The server could not answer just now. Try again.');
  return s;
}
/* errText runs in the page script, where the bundler helpers do not exist */
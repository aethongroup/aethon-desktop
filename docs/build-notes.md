# Build notes

Failures that looked like something else, and what the thing actually was.

## A queued macOS job that dies at 15 minutes is a label no runner carries

Symptom: the mac job sits in `queued` with `runner_name` empty and zero steps, then dies at exactly
15 minutes. It looks like capacity, a quota, or a transient. It is none of those.

What it was, on 2026-12-07: the job asked for `macos-latest`. Pinning the job to a concrete image
(`macos-15-intel`) got a runner on the first dispatch, eight steps in, while `macos-latest` had failed the
same way twice in a row. `macos-14` also came back with zero steps in the same minute.

How to tell the two apart:

- `runner_name` empty and zero steps, ending at the queue timeout: no runner matched the label.
- A runner assigned, steps started, then a failure: a real build problem, read the log.

How to prove a label works before spending a build on it: dispatch and check `runner_name` and the step
count within a minute. A job that is going to queue forever has zero steps a minute in.

Rule: pin platform jobs to a concrete image. Never `-latest`, for any OS.

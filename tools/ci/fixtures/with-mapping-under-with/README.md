# The two files that were broken on 2027-01-02, kept because they are the only real evidence

Both were pushed that morning with the one value their gate needed passed as an `env:` mapping inside a composite
action's `with:`. That is valid YAML and it is not a string, and GitHub refuses the whole workflow file for it. The
symptom is a run named after the file's path, no job in it, at 0s, on every push - which reads exactly like a queue, and
nothing fails, so nothing asks to be read.

  majlis-android-2027-01-02.yml                  aethon-desktop .github/workflows/majlis-android.yml at 93dac6372
  alhayat-room-published-frames-2027-01-02.yml   .../alhayat-room-android-published-frames.yml at 5f6aa058

Neither file is a workflow: nothing triggers them, they live outside .github/workflows, and they exist so the rule that
refuses this shape has a case that is not invented. The frames one also carries the 21,845-character step that was the
visible half of the same outage, which is why removing the cap changed nothing.

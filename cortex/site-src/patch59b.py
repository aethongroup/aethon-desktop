p = '/tmp/merge/flows59.mjs'
s = open(p).read()

# notes: delete the first (pinned) note, not the last
s = s.replace("await clickIn('[data-del]'); await wait(600);",
              "await clickIn('[data-del]', 0); await wait(600);")

# tasks: complete the first (newest) task, not the last
s = s.replace("await clickIn('input[data-t]'); await wait(600);",
              "await clickIn('input[data-t]', 0); await wait(600);")

# creator: template -> name -> create -> studio, then reopen via the space list
old = """  await openApp('creator'); await wait(900);
  await clickIn('[data-tp]'); await wait(1300);
  await closeAll();
  await openApp('creator'); await wait(900);
  await clickIn('[data-edit]'); await wait(1000);"""
new = """  await openApp('creator'); await wait(900);
  await clickIn('[data-tp]'); await wait(800);
  await typeIn('#cw-name', 'Studio Test');
  await clickIn('#cw-create'); await wait(1200);
  const created = await txt();
  ok('creator: named space is created with its address', /Studio Test|cortex:\\/\\/world/.test(created), created.slice(0, 140));
  await clickIn('#cw-edit'); await wait(1000);"""
assert old in s
s = s.replace(old, new, 1)

# after reload, reopen the space from the list
s = s.replace("""  await openApp('creator'); await wait(1000);
  await clickIn('[data-edit]'); await wait(1000);""",
"""  await openApp('creator'); await wait(1000);
  await clickIn('[data-edit]', 0); await wait(1000);""")
open(p, 'w').write(s)
print('patched')

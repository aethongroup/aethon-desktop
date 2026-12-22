#!/usr/bin/env python3
"""The two readers of a wrangler config must know the same binding tables.

declared() takes the tomllib path on a runner and _declared_fallback() takes over on a python older than
3.11. On 2026-12-22 (run 51103448588) declared() still carried its own six-table list while the fallback
carried TABLE_KIND, so aethon-dl and datum-dl - which declare DL_ANALYTICS in [[analytics_engine_datasets]] -
were reported "LIVE and not declared". The check was right about the file and wrong about the config.

Two assertions:
  1. declared() reads TABLE_KIND and names no binding table of its own. Structural, because it is the shape
     that drifted, and because it holds on a python without tomllib.
  2. When tomllib is present, every table TABLE_KIND names is read end to end from a fixture config.

Usage: worker-vars-drift-tables-readers.py tools/release/worker-vars-drift.py
"""
import ast
import importlib.util
import os
import sys
import tempfile

BINDING_FIXTURES = {
    'durable_objects': 'name = "x"\n[[durable_objects.bindings]]\nname = "DO"\nclass_name = "C"\n',
}


def load(path):
    spec = importlib.util.spec_from_file_location('wvd', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main(path):
    src = open(path, encoding='utf-8').read()
    tree = ast.parse(src)
    fn = next((n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == 'declared'), None)
    if fn is None:
        print('declared() is not in the file, so this check is measuring nothing')
        return 1
    names = {n.id for n in ast.walk(fn) if isinstance(n, ast.Name)}
    consts = {n.value for n in ast.walk(fn) if isinstance(n, ast.Constant) and isinstance(n.value, str)}
    if 'TABLE_KIND' not in names:
        print('declared() carries its own table list again instead of reading TABLE_KIND - that is the drift '
              'that reported DL_ANALYTICS as live-only on run 51103448588')
        return 1
    if 'analytics_engine_datasets' in consts:
        print('declared() still names a binding table itself; TABLE_KIND is the one place a table is added')
        return 1
    print('declared() reads TABLE_KIND and names no binding table of its own')

    try:
        import tomllib  # noqa: F401
    except ImportError:
        print('SKIP the per-table end-to-end read: this python has no tomllib, so declared() takes the '
              'fallback here and the tomllib path is only exercised on the runner')
        return 0

    mod = load(path)
    missing = []
    for table in mod.TABLE_KIND:
        body = BINDING_FIXTURES.get(table, 'name = "x"\n[[%s]]\nbinding = "B_ONE"\n' % table)
        with tempfile.NamedTemporaryFile('w', suffix='.toml', delete=False) as fh:
            fh.write(body)
            cfg = fh.name
        try:
            got = mod.declared(cfg)
        except SystemExit:
            got = {}
        finally:
            os.unlink(cfg)
        if not got:
            missing.append(table)
    print('tables the tomllib path does not read: ' + (', '.join(missing) if missing else 'none'))
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))

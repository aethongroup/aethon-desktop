#!/usr/bin/env python3
"""Candidate list: values that contain a word the locale's dictionary does not know.

Not a gate. The rate is measured and the false positives are named, because a list that is
mostly non-errors stops being read and then it protects nothing.

  python3 tools/release/i18n_dictionary_candidates.py --dicts <dir> it-IT pt-BR
  python3 tools/release/i18n_dictionary_candidates.py --dicts <dir> --all

Needs spylls (pip install spylls) and hunspell .aff/.dic pairs named <lang>_<REGION>.aff or
<lang>.aff in the directory given by --dicts. There is no default: the repository ships no
dictionary pairs, and the old default of /tmp/dic measured whatever happened to be in that
directory - nothing, or somebody's experiment - and printed either as a result. Name the
directory, or the tool refuses and says why.
"""
import json, os, re, sys, glob

try:
    from spylls.hunspell import Dictionary
except Exception:  # named at the point of use, below: an import error here would read as a crash, not a reason
    Dictionary = None

DIR = 'lucid-web/i18n'
# Words that are not defects: product and brand names, provider names, the English technical vocabulary
# these packs keep, command names, and the elided Italian forms the dictionaries list only in full.
EXCLUDE = set('''
lucid datum prism cortex canvas ferry code codes chat streaming smart xo name names all error errors index
google github gitlab perplexity chrome chromium firefox safari edge brave opera android ios windows macos linux
ubuntu apple microsoft gemini groq openai anthropic llama mistral claude gpt ai llm api apis url urls uri
http https html css js json yaml xml sql csv md txt png svg jpg jpeg gif pdf zip tar gz sh bash zsh cli ssh
sdk ui ux cdn dns lan vpn ssl tls ip tcp udp usb cpu ram gpu os pc mac web site link links email mail smtp
sandbox diff log logs build repo commit branch merge push pull clone fork npm npx pip python node deno bun
react vue svelte tailwind docker kubernetes k8s terraform ansible nginx apache redis postgres mysql sqlite
mongo cache cached offline online cloud server host port localhost token tokens prompt prompts seed seeds slot
slots backup backups profile profiles model models voice image images video audio file files folder folders
help ls run open save new delete edit copy paste undo redo settings config preferences theme dark light
ok cancel yes no true false null none auto manual default custom
dall dell nell sull coll all dall' dell' nell' sull' coll' l' d' un' de' que'
'''.split())

def load_names():
    names = set()
    for f in ('tools/release/i18n-invariant-tokens.json', 'tools/release/prism-i18n-glossary.json'):
        try:
            d = json.load(open(f))
        except Exception:
            continue
        for key in ('names', 'tokens', 'terms'):
            v = d.get(key)
            if isinstance(v, list):
                for n in v:
                    names.add(str(n).lower())
    return names

def parse_pack(text):
    m = re.search(r'window\.LUCIDTR\[', text)
    if not m:
        return None
    i = text.index('{', m.end() - 1); depth = 0; end = -1; q = False; esc = False; j = i
    while j < len(text):
        c = text[j]
        if q:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': q = False
            j += 1; continue
        if c == '"': q = True
        elif c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0: end = j; break
        j += 1
    try:
        return json.loads(text[i:end + 1])
    except Exception:
        return None

def dict_for(lang, dicdir):
    for pat in (f'{lang}_*.aff', f'{lang}.aff'):
        hits = sorted(glob.glob(os.path.join(dicdir, pat)))
        for aff in hits:
            base = aff[:-4]
            if not os.path.exists(base + '.dic'):
                continue
            # A failed download leaves an HTML error page where a dictionary should be, and spylls will load it
            # and call every word unknown. Validate before use: a dictionary that cannot load is not a dictionary.
            head = open(aff, encoding='utf-8', errors='replace').read(4096)
            if 'SET ' not in head or '<html' in head.lower():
                continue
            return base
    return None

def main():
    argv = sys.argv[1:]
    dicdir = argv[argv.index('--dicts') + 1] if '--dicts' in argv else ''
    # Two ways this tool measured nothing and said something: a default directory that is not the
    # repository (/tmp/dic), and an import that fails before the first word is looked up. Both are
    # refusals with a reason, not results.
    if not dicdir:
        print('COULD-NOT-RUN [dictionary candidates]: no --dicts directory was named, and this repository ships no '
              'hunspell pairs. The default used to be /tmp/dic, which measures whatever happens to be there. Pass '
              '--dicts <dir> holding <lang>.aff and <lang>.dic.')
        return 3
    if not os.path.isdir(dicdir):
        print(f'COULD-NOT-RUN [dictionary candidates]: {dicdir} is not a directory, so no word could be looked up.')
        return 3
    if Dictionary is None:
        print('COULD-NOT-RUN [dictionary candidates]: spylls is not installed here (pip install spylls), so no '
              'word could be looked up.')
        return 3
    declared = json.load(open('lucid-web/i18n-src.json'))['keys']
    names = load_names() | EXCLUDE
    codes = [a for a in argv if not a.startswith('--') and a not in (dicdir,)]
    if '--all' in argv:
        codes = sorted(f[:-3] for f in os.listdir(DIR) if f.endswith('.js') and f not in ('en.js', 'folder-seeds.js'))
    tok = re.compile(r'[^\W\d_]+', re.UNICODE)
    total_values = total_flagged = 0
    no_dict = []
    for code in codes:
        lang = code.split('-')[0]
        base = dict_for(lang, dicdir)
        if not base:
            no_dict.append(code); continue
        D = Dictionary.from_files(base)
        pack = parse_pack(open(f'{DIR}/{code}.js', encoding='utf-8').read())
        if not pack:
            print(f'{code}: pack does not parse'); continue
        flagged = []
        for k in declared:
            v = pack.get(k)
            if not isinstance(v, str): continue
            # A word is looked up as written before it is lowercased: a language name or a proper noun is
            # correct in its capitalised form, and lowercasing first reported "Luistert in het Arabisch" as a
            # word Dutch does not have. Both forms are tried, so capitalisation alone never makes a candidate.
            bad = [w for w in tok.findall(v)
                   if len(w) > 1 and w.lower() not in names
                   and not D.lookup(w) and not D.lookup(w.lower())]
            if bad:
                flagged.append((k, v, bad))
        total_values += sum(1 for k in declared if isinstance(pack.get(k), str))
        total_flagged += len(flagged)
        print(f'{code}\t{len(flagged)}')
        for k, v, bad in flagged:
            print(f'  {code}\t{k[:60]!r}\t{v[:90]!r}\t{bad}')
    print(f'\nTOTAL: {total_flagged} flagged of {total_values} value(s) in {len(codes)-len(no_dict)} pack(s) with a dictionary')
    if no_dict:
        print(f'no dictionary for {len(no_dict)} pack(s): ' + ' '.join(no_dict))

if __name__ == '__main__':
    sys.exit(main())

#!/bin/sh
# build + syntax check + scan for code hidden after a // comment (the bug that keeps biting)
cd /home/claude/work/v168src && sh build.sh >/dev/null || exit 1
(printf "(async()=>{"; cat a_core.js b_world.js bz_game.js e_v121.js f_v122.js g_v123.js i_v126.js c_main.js; printf "})()") > /tmp/chk.js && node --check /tmp/chk.js || exit 1
python3 - <<'PY' || exit 1
import re,sys
ok={('a_core.js','the system\'s own star'),('b_world.js','the system\'s own star'),('bz_game.js','An arc lives on a cast record')}
bad=0
for f in ['a_core.js','b_world.js','bz_game.js','e_v121.js','f_v122.js','g_v123.js','i_v126.js','c_main.js']:
    for n,line in enumerate(open(f),1):
        for m in re.finditer(r"//",line):
            if line[max(0,m.start()-5):m.start()].endswith(':'): continue
            c=line[m.end():]
            if re.search(r"\b(const|let|var)\s+\w+\s*=|[a-zA-Z_]\w*\s?=[^=>].*;|\b(vec[234]|float)\s+\w+\s*=|\belse\b\s*\{|\}\s*else\b",c):
                if not any(f==a and b in c for a,b in ok): print(f"HIDDEN CODE? {f}:{n}: //{c[:110].rstrip()}"); bad=1
            break
sys.exit(bad)
PY
echo "check ok"

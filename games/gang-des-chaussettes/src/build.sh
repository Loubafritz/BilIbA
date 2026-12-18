#!/bin/bash
# Reconstruit games/gang-des-chaussettes/index.html à partir des morceaux de src/ (lancer depuis n'importe où).
# Les morceaux sont en .part (et non .js) : ce sont des bouts d'un seul <script>, pas des scripts autonomes
# (biliba-check fait node --check sur chaque .js du dépôt).
set -e
D="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$D/../index.html}"
{ cat "$D/head.part" "$D/a_data.part" "$D/b_world.part" "$D/c_render.part" "$D/d_game.part" "$D/e_ui.part" "$D/f_main.part"; printf '</script>\n</body>\n</html>\n'; } > "$OUT"
python3 - "$OUT" <<'PY'
import re,sys
s=open(sys.argv[1]).read()
b=max(re.findall(r'<script>(.*?)</script>',s,re.S),key=len)
open('/tmp/gang_check.js','w').write(b)
PY
node --check /tmp/gang_check.js && echo "OK $(wc -c < "$OUT") octets -> $OUT"

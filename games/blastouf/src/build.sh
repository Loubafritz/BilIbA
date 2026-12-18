#!/bin/bash
# Reconstruit games/blastouf/index.html à partir de src/ puis vérifie la syntaxe du gros <script>.
set -e
cd "$(dirname "$0")/.."
cat src/head.html src/a_data.part src/b_world.part src/c_render.part src/d_game.part src/e_ui.part src/f_main.part > index.html
python3 -c "
import re;s=open('index.html').read();b=max(re.findall(r'<script>(.*?)</script>',s,re.S),key=len);open('/tmp/bf_check.js','w').write(b)" && node --check /tmp/bf_check.js && echo OK && wc -c index.html

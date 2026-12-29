#!/bin/bash
# تشغيل كل فحوصات التطبيق:  NODE_PATH=/tmp/node_modules bash /home/user/tests/run.sh
cd "$(dirname "$0")"
TOTAL=0
for f in test43-dark-contrast.js test42-done-persist-and-anim.js test41-baqarah-and-basmala.js test40-led-and-palestine.js \
         test39-done-and-theme.js test38-new-groups.js test37-settings-back.js \
         test36-drawer-fullscreen-reset.js test34-phone-fixes.js test35-regression.js; do
  echo "===== $f ====="
  node "/home/user/tests/$f" || FAILED=1
done
[ -z "$FAILED" ] && echo "كل الفحوصات نجحت" || echo "فيه فحوصات فشلت"

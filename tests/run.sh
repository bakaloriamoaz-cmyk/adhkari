#!/usr/bin/env bash
# تشغيل كل فحوصات التطبيق (يشتغل من أي مكان):
#   npm test
# بيرجّع كود خروج ≠ 0 لو أي فحص فشل — عشان CI يقدر يعتمد عليه.
set -uo pipefail
cd "$(dirname "$0")"

FILES=$(ls test*.js 2>/dev/null | sort -V)
if [ -z "$FILES" ]; then
  echo "✖ مفيش ملفات اختبار"
  exit 1
fi

TOTAL=0
FAILED=0
FAILED_NAMES=""

for f in $FILES; do
  echo "===== $f ====="
  if ! node "$f"; then
    FAILED=$((FAILED + 1))
    FAILED_NAMES="$FAILED_NAMES $f"
  fi
  TOTAL=$((TOTAL + 1))
  echo
done

echo "الملفات: $TOTAL — الفاشلة: $FAILED"
if [ "$FAILED" -ne 0 ]; then
  echo "✖ فحوصات فشلت:$FAILED_NAMES"
  exit 1
fi
echo "✅ كل الفحوصات نجحت"
exit 0

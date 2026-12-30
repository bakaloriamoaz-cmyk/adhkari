#!/usr/bin/env python3
"""يولّد أيقونة نسخة الكمبيوتر (icon.ico) من **نفس** أيقونة الموبايل.

المشكلة اللي بيحلها: كانت أيقونة الويندوز علم فلسطين لوحده، وأيقونة الموبايل
فيها العلم + اسم «أذكاري» — فكانوا مختلفين. السكربت بياخد أيقونة المشغّل
(`adhkar-app/app-icons/launcher-xxxhdpi.png`) ويطلّع منها أيقونة .ico بكل
المقاسات اللي ويندوز بيستخدمها (16 → 256).

الاستخدام:
    python3 tools/make-icons.py
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER = os.path.join(ROOT, "adhkar-app", "app-icons", "launcher-xxxhdpi.png")
OUT_ICO = os.path.join(ROOT, "adhkari-desktop", "icon.ico")
OUT_PNG = os.path.join(ROOT, "adhkari-desktop", "icon.png")
SIZES = [16, 24, 32, 48, 64, 128, 256]

def main() -> int:
    if not os.path.exists(MASTER):
        print("✖ مش لاقي الأيقونة الأصلية:", MASTER)
        return 1

    src = Image.open(MASTER).convert("RGBA")
    # نكبّرها لـ512 بـLANCZOS عشان مقاس 256 يطلع نضيف قدر الإمكان
    base = src.resize((512, 512), Image.LANCZOS)

    # الأيقونة لازم تبقى مربّعة بدون حواف شفافة مفاجئة
    frames = [base.resize((s, s), Image.LANCZOS) for s in SIZES]
    frames[-1].save(OUT_ICO, format="ICO", sizes=[(s, s) for s in SIZES])
    base.resize((256, 256), Image.LANCZOS).save(OUT_PNG, format="PNG")

    print("✓ اتكتب:", OUT_ICO, "بالمقاسات", SIZES)
    print("✓ اتكتب:", OUT_PNG)
    return 0

if __name__ == "__main__":
    sys.exit(main())

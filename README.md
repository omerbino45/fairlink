# FairLink

חיבור ישיר בין מפיקי ירידים לבעלי דוכנים בישראל. אב-טיפוס של פרויקט גמר ביזמות, יצירתיות וחדשנות.

- **מפיק יריד** – פותח יריד, מסנן דוכנים לפי אזור, קטגוריה, טווח מחירים וחשמל, מעיין בעד 5 תמונות מכל דוכן ומזמין בלחיצה או בוואטסאפ.
- **בעל/ת דוכן** – נרשם בחינם עם עד 5 תמונות, מפרט שולחן וצורך בחשמל, והדוכן מופיע מיד אצל המפיק.

אתר חי: https://fairlink.pages.dev

## טכנולוגיות

- [TypeScript](https://www.typescriptlang.org/) במצב strict, בלי framework
- [Vite](https://vite.dev/) לפיתוח ולבנייה
- [Tailwind CSS 3](https://tailwindcss.com/) לעיצוב
- [Vitest](https://vitest.dev/) לבדיקות

## הרצה

צריך Node.js 20 ומעלה.

```bash
npm install
```

```bash
npm run dev
```

ואז לפתוח את http://localhost:5173

## פקודות

| פקודה | מה היא עושה |
| --- | --- |
| `npm run dev` | שרת פיתוח עם רענון אוטומטי |
| `npm run build` | בדיקת טיפוסים ובנייה לתיקייה `dist` |
| `npm run preview` | הרצת הגרסה הבנויה מקומית |
| `npm run typecheck` | בדיקת טיפוסים בלבד |
| `npm test` | הרצת הבדיקות |
| `npm run test:e2e` | בדיקות קצה-לקצה (Playwright) של כל הפעולות ב-`docs/user-actions.md`, בטלפון ובמחשב. רצות מול שרת הפיתוח וה-Supabase האמיתי, יוצרות נתונים בשם `E2E-…` ומוחקות אותם בסוף. צריך `SUPABASE_ACCESS_TOKEN` ב-`.env.local` |

## מבנה הפרויקט

```
src/
├── main.ts                 נקודת הכניסה
├── app.ts                  מרכיב את כל הדף
├── types.ts                הטיפוסים: Vendor, FairEvent, Filters, AppState…
├── styles.css              Tailwind ועיצובים משותפים
├── data/
│   ├── constants.ts        אזורים, קטגוריות, מחירים, חשמל, צבעים, MAX_PHOTOS
│   └── sampleVendors.ts    8 דוכנים לדוגמה
├── state/
│   ├── store.ts            store קטן עם subscribe
│   └── appStore.ts         מצב האפליקציה והפעולות שמשנות אותו
├── lib/                    לוגיקה טהורה (עם בדיקות)
│   ├── filters.ts          סינון דוכנים
│   ├── photos.ts           מגבלת 5 תמונות, הקטנת תמונות, תמונות לדוגמה
│   ├── validation.ts       בדיקת טפסים ויצירת דוכן מטופס
│   ├── whatsapp.ts         קישור wa.me עם הודעה מוכנה
│   └── dom.ts              עזרים קטנים ל-DOM
└── components/             חלקי הממשק
    ├── header.ts           סרגל עליון ומעבר מפיק / בעל דוכן
    ├── banner.ts           היריד הפעיל ומונה ההזמנות
    ├── producerView.ts     מסך המפיק: סינון ורשימת דוכנים
    ├── vendorCard.ts       כרטיס דוכן
    ├── galleryModal.ts     גלריית תמונות
    ├── fairModal.ts        טופס פתיחת יריד
    ├── vendorView.ts       מסך בעל הדוכן: הרשמה והעלאת תמונות
    └── toast.ts            הודעות קצרות
```

### איך זה עובד

כל המצב נמצא ב-`state/appStore.ts`. רכיבים לא משנים מצב ישירות: הם קוראים לפעולות כמו `toggleBooking`, `openFair` או `publishVendor`, וכל רכיב שנרשם ב-`store.subscribe` מצייר את עצמו מחדש כשהחלק שלו משתנה.

הנתונים נשמרים בזיכרון בלבד, אז רענון של הדף מחזיר את הדוכנים לדוגמה. התמונות של הדוכנים לדוגמה הן איורים; דוכן חדש מציג את התמונות שהועלו.

## העלאה ל-Cloudflare Pages

```bash
npm run build
```

```bash
npx wrangler@4 pages deploy dist --project-name fairlink --branch main
```

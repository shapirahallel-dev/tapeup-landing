# TapeUp Media · דף נחיתה VSL

דף הנחיתה לשיחת אבחון לקליניקות. האתר מתפרסם אוטומטית דרך GitHub Pages מהקובץ `index.html`.

## מה מחובר
- **CRM** – הטופס שולח כל ליד ל-Google Apps Script (`leadEndpoint` ב-CONFIG), כולל utm_content (שם המודעה), אחוז צפייה ב-VSL, event_id, fbp ו-fbc.
- **פיקסל מטא** – `TapeUp Media - Pixel` (2244147263152285): PageView, Lead (עם event_id למניעת כפילות מול ה-CAPI), Schedule, VSL_25/50/75/100.
- **Conversions API + התראות** – בקובץ `tapeup-addons.gs`.

## מה נשאר למלא ב-CONFIG (בתחתית index.html)
| שדה | מה לשים |
|---|---|
| `videoId` | מזהה הסרטון ביוטיוב (סרטון "לא רשום"), בלי הקישור המלא |
| `videoLengthSeconds` | אורך ה-VSL בשניות |
| `bookingUrl` | קישור לקביעת שיחה (Google Calendar appointment / Calendly). עד שממלאים, הכפתור מוסתר |
| `checklistUrl` | קישור לצ׳קליסט. עד שממלאים, השורה מוסתרת |

## התקנת התוספות ב-Apps Script
1. פתח את פרויקט ה-Apps Script של ה-CRM → קובץ חדש → הדבק את `tapeup-addons.gs`.
2. ב-`doPost` הקיים, אחרי שמירת השורה בגיליון, הוסף: `tapeupOnNewLead(data);`
3. Project Settings → Script properties: `META_PIXEL_ID`, `META_CAPI_TOKEN` (Events Manager → הפיקסל → Settings → Generate access token), `ALERT_EMAIL`, ולא חובה `CLIENT_VALUE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
4. Triggers → Add trigger → `tapeupOnEdit` · From spreadsheet · On edit.
5. Deploy → Manage deployments → גרסה חדשה (אחרת השינוי ב-doPost לא נכנס לתוקף).

## פרמטרים למודעות במטא
בכל מודעה, תחת URL parameters:
```
utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
```
כך כל ליד ב-CRM מגיע עם שם המודעה שהביאה אותו, ומעקב הקריאייטיבים יודע לשייך אותו.

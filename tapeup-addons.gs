/**
 * TapeUp Media · תוספות ל-CRM (Google Apps Script)
 * ------------------------------------------------------------
 * 1. התראה מיידית במייל (ואופציונלית בטלגרם) על כל ליד חדש
 * 2. שליחת Lead למטא דרך Conversions API (בשרת, לא נחסם בדפדפן)
 * 3. כשמסמנים בסטטוס "זום נקבע" / "לקוח" נשלח למטא Schedule / Purchase
 *
 * התקנה: ראו README.md בתיקייה הראשית.
 * הגדרות (Project Settings → Script properties):
 *   META_PIXEL_ID      2244147263152285
 *   META_CAPI_TOKEN    טוקן מ-Events Manager (אל תכניס אותו לקוד!)
 *   ALERT_EMAIL        המייל שאליו יגיעו התראות על לידים
 *   CLIENT_VALUE       ערך לקוח בשקלים (ברירת מחדל 12000 = 3 × 4,000)
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   (לא חובה)
 */

function tuProps_() { return PropertiesService.getScriptProperties(); }

/** קרא לפונקציה הזו מתוך doPost הקיים שלך, אחרי ששמרת את הליד בגיליון:
 *    tapeupOnNewLead(data);   // data = האובייקט שהדף שולח
 */
function tapeupOnNewLead(data) {
  try { tuAlert_(data); } catch (e) { console.error('alert failed', e); }
  try { tuSendCapi_('Lead', data.event_id, data.phone, data.name, data, 0); } catch (e) { console.error('capi lead failed', e); }
}

/* ---------- התראה ---------- */
function tuAlert_(d) {
  var phone = String(d.phone || '');
  var intl = tuPhone972_(phone);
  var lines = [
    'ליד חדש מדף ה-VSL',
    'שם: ' + (d.name || ''),
    'טלפון: ' + phone,
    'קליניקה: ' + (d.clinic || '—'),
    'מודעה: ' + (d.utm_content || '—') + ' · קמפיין: ' + (d.utm_campaign || '—'),
    'צפה ב-VSL: ' + (d.watched_percent != null ? d.watched_percent + '%' : '—'),
    'וואטסאפ: https://wa.me/' + intl
  ];
  var to = tuProps_().getProperty('ALERT_EMAIL');
  if (to) MailApp.sendEmail(to, '🔔 ליד חדש: ' + (d.name || '') + ' · ' + (d.clinic || ''), lines.join('\n'));

  var bot = tuProps_().getProperty('TELEGRAM_BOT_TOKEN'), chat = tuProps_().getProperty('TELEGRAM_CHAT_ID');
  if (bot && chat) {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + bot + '/sendMessage', {
      method: 'post', payload: { chat_id: chat, text: lines.join('\n') }, muteHttpExceptions: true
    });
  }
}

/* ---------- Conversions API ---------- */
function tuSendCapi_(eventName, eventId, phone, name, extra, value) {
  var p = tuProps_();
  var pixel = p.getProperty('META_PIXEL_ID'), token = p.getProperty('META_CAPI_TOKEN');
  if (!pixel || !token) return;
  extra = extra || {};
  var user = { ph: [tuHash_(tuPhone972_(phone))] };
  var first = String(name || '').trim().split(/\s+/)[0];
  if (first) user.fn = [tuHash_(first.toLowerCase())];
  if (extra.fbp) user.fbp = extra.fbp;
  if (extra.fbc) user.fbc = extra.fbc;
  if (extra.user_agent) user.client_user_agent = extra.user_agent;

  var ev = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    action_source: eventName === 'Lead' ? 'website' : 'system_generated',
    event_id: eventId || (eventName.toLowerCase() + '_' + Date.now()),
    user_data: user,
    custom_data: { currency: 'ILS', value: value || 0 }
  };
  if (extra.page) ev.event_source_url = extra.page;

  var res = UrlFetchApp.fetch('https://graph.facebook.com/v19.0/' + pixel + '/events?access_token=' + encodeURIComponent(token), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ data: [ev] }), muteHttpExceptions: true
  });
  console.log(eventName + ' → ' + res.getResponseCode() + ' ' + res.getContentText());
}

function tuPhone972_(phone) {
  var d = String(phone || '').replace(/\D/g, '');
  if (d.indexOf('972') === 0) return d;
  if (d.indexOf('0') === 0) return '972' + d.slice(1);
  return d;
}
function tuHash_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/* ---------- שינוי סטטוס → מטא ----------
 * טריגר מותקן: Triggers → Add trigger → tapeupOnEdit · From spreadsheet · On edit
 */
function tapeupOnEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var col = function (names) { for (var i = 0; i < headers.length; i++) if (names.indexOf(headers[i].trim()) !== -1) return i + 1; return 0; };
  var cStatus = col(['סטטוס', 'status', 'Status']);
  if (!cStatus || e.range.getColumn() !== cStatus || e.range.getRow() < 2) return;

  var status = String(e.value || '').trim();
  var map = { 'זום נקבע': 'Schedule', 'לקוח': 'Purchase' };
  var eventName = map[status];
  if (!eventName) return;

  var row = e.range.getRow();
  var cPhone = col(['טלפון', 'phone', 'Phone']), cName = col(['שם', 'name', 'Name']);
  var cSent = col(['נשלח למטא']);
  if (!cSent) { cSent = sh.getLastColumn() + 1; sh.getRange(1, cSent).setValue('נשלח למטא'); }
  var sent = String(sh.getRange(row, cSent).getValue());
  if (sent.indexOf(eventName) !== -1) return; // כבר נשלח

  var phone = cPhone ? sh.getRange(row, cPhone).getValue() : '';
  var name = cName ? sh.getRange(row, cName).getValue() : '';
  var value = eventName === 'Purchase' ? Number(tuProps_().getProperty('CLIENT_VALUE') || 12000) : 0;
  tuSendCapi_(eventName, eventName.toLowerCase() + '_' + sh.getSheetId() + '_' + row, phone, name, {}, value);
  sh.getRange(row, cSent).setValue((sent ? sent + ', ' : '') + eventName);
}

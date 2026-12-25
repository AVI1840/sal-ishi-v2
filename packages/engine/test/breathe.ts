// בדיקות כבדות רצות ברצף בלי לשחרר את התהליך, ובמכונה איטית כלי הבדיקות מפסיק לקבל תשובה ונכשל.
// לכן משחררים בין בדיקה לבדיקה. אף תנאי לא משתנה.
import { afterEach } from "vitest";
afterEach(() => new Promise<void>((done) => setTimeout(done, 0)));

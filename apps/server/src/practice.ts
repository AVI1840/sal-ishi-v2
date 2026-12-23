// מצב הדגמה: נתוני התרגול והמשתמשים שלו. נבנה לקובץ נפרד, ונטען רק ב-MODE=demo.
import { create } from "@sal-ishi/practice/generate";
import { tidy } from "@sal-ishi/practice/tidy";
import { USERS } from "@sal-ishi/practice/users";

export const world = () => {
  const w = create();
  // הטיפול נמדד לפי הכללים של נתונים אמיתיים, ואחר כך ההדגמה ממשיכה כרגיל
  w.real = true;
  tidy(w);
  w.real = false;
  return w;
};
export const users = USERS;

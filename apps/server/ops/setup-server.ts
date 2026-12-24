// שרת לבדיקת יום ההקמה: מצב אמיתי בלי נתוני תרגול, מסד ריק, וכניסה מקומית לשני משתמשי בדיקה.
// מוחק את הסכמות, ולכן רק מול מסד בדיקות. לא חלק מהשרת.
import path from "node:path";
import pg from "pg";
import { server } from "../src/http";
import { seedUsers, Service } from "../src/service";

const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
await db.query("drop schema public cascade; create schema public");
const s = new Service(db, { demo: false, secret: "setup-check", notes: "setup-check" });
await s.start();
await seedUsers(db, [{ id: "hq", name: "מטה", role: "ops", hq: true }, { id: "coord", name: "רכזת", role: "ops" }]);
server(s, { key: "setup-check", devLogin: true, web: path.resolve("dist/sal-app") }).listen(Number(process.env.PORT ?? 8137), () => console.log("up"));

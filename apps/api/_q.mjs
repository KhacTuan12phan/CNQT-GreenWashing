import pg from 'pg';
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('D:/CNQT-GreenWashing/.env','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>[l.slice(0,l.indexOf('=')), l.slice(l.indexOf('=')+1)]));
const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: env.DATABASE_SSL==='false'?false:{rejectUnauthorized:false} });
await c.connect();
const q = process.argv[2];
const r = await c.query(q);
console.log(JSON.stringify(r.rows, null, 1));
await c.end();

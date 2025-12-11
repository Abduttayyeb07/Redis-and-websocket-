"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// bin/smoke-lib.js
require("dotenv/config");
const db_js_1 = require("../lib/db.js");
const rpc_js_1 = require("../lib/rpc.js");
const lcd_js_1 = require("../lib/lcd.js");
const log_js_1 = require("../lib/log.js");
async function main() {
    await (0, db_js_1.init)();
    // DB ping
    const { rows } = await db_js_1.DB.query('select 1 as ok');
    (0, log_js_1.info)('db ok =', rows[0].ok);
    // RPC ping
    try {
        const st = await (0, rpc_js_1.getStatus)();
        const tip = (0, rpc_js_1.unwrapStatus)(st);
        (0, log_js_1.info)('rpc tip height =', tip);
    }
    catch (e) {
        (0, log_js_1.warn)('rpc smoke failed:', e.message);
    }
    // LCD ping (try a harmless endpoint; adjust denom if needed)
    try {
        const j = await (0, lcd_js_1.lcdFactoryDenom)('uzig'); // if your chain doesn't have this, swap to any known denom
        (0, log_js_1.info)('lcd sample keys =', Object.keys(j || {}));
    }
    catch (e) {
        (0, log_js_1.warn)('lcd smoke failed:', e.message);
    }
    await (0, db_js_1.close)();
}
main().catch(e => { (0, log_js_1.err)(e); process.exit(1); });

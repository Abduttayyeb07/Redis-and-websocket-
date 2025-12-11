"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// bin/start-alerts.js
require("dotenv/config");
const db_js_1 = require("../lib/db.js");
const log_js_1 = require("../lib/log.js");
const alerts_js_1 = require("../jobs/alerts.js");
async function main() {
    await (0, db_js_1.init)();
    (0, log_js_1.info)('alerts: starting…');
    (0, alerts_js_1.startAlertsEngine)();
    setInterval(() => { }, 1 << 30);
}
main().catch(e => {
    console.error(e);
    process.exit(1);
});

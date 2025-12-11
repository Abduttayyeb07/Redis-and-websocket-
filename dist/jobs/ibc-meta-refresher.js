"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startIbcMetaRefresher = startIbcMetaRefresher;
// jobs/meta-refresher.js
const db_js_1 = require("../lib/db.js");
const tokens_js_1 = require("../core/tokens.js");
const log_js_1 = require("../lib/log.js");
const META_REFRESH_SEC = parseInt(process.env.META_REFRESH_SEC || '60', 10);
function startIbcMetaRefresher() {
    (async function loop() {
        while (true) {
            try {
                // Prefer IBC tokens whose meta fields are missing, then others
                const { rows } = await db_js_1.DB.query(`
          SELECT denom FROM tokens
          WHERE (name IS NULL OR symbol IS NULL OR display IS NULL OR exponent IS NULL)
          ORDER BY (denom LIKE 'ibc/%') DESC, token_id DESC
          LIMIT 5
        `);
                if (rows.length)
                    (0, log_js_1.info)('[meta] refreshing', rows.map(r => r.denom));
                await Promise.all(rows.map(r => (0, tokens_js_1.setTokenMetaFromLCD)(r.denom)));
            }
            catch (e) {
                (0, log_js_1.warn)('[meta]', e.message);
            }
            await new Promise(r => setTimeout(r, META_REFRESH_SEC * 1000));
        }
    })().catch(() => { });
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lcdIbcDenomTrace = exports.lcdSmart = exports.lcdDenomOwners = exports.lcdFactoryDenom = exports.lcdDenomsMetadata = exports.lcd = void 0;
// lib/lcd.js
const undici_1 = require("undici");
const promises_1 = require("node:timers/promises");
const log_js_1 = require("./log.js");
const LCDS = [process.env.LCD_PRIMARY, process.env.LCD_BACKUP].filter(Boolean);
let lcdIndex = 0;
async function httpJSON(baseList, idxRef, path) {
    if (!baseList.length)
        throw new Error('no LCD endpoints configured');
    for (let attempt = 0;; attempt++) {
        const base = baseList[(idxRef + attempt) % baseList.length];
        try {
            const url = `${base}${path}`;
            (0, log_js_1.debug)('LCD →', url);
            const r = await (0, undici_1.fetch)(url, { headers: { accept: 'application/json' } });
            if (r.status === 429 || r.status >= 500)
                throw new Error(`HTTP ${r.status}`);
            return await r.json();
        }
        catch (e) {
            const backoff = Math.min(1000 * Math.pow(1.5, attempt), 10_000) + Math.floor(Math.random() * 250);
            (0, log_js_1.warn)(`lcd ${e.message} ${base}${path} → retry in ${backoff}ms`);
            await (0, promises_1.setTimeout)(backoff);
        }
    }
}
const lcd = (path) => httpJSON(LCDS, lcdIndex++, path);
exports.lcd = lcd;
// Helpers used throughout the app
const lcdDenomsMetadata = (denom) => (0, exports.lcd)(`/cosmos/bank/v1beta1/denoms_metadata/${encodeURIComponent(denom)}`);
exports.lcdDenomsMetadata = lcdDenomsMetadata;
const lcdFactoryDenom = (denom) => (0, exports.lcd)(`/zigchain/factory/denom/${encodeURIComponent(denom)}`);
exports.lcdFactoryDenom = lcdFactoryDenom;
const lcdDenomOwners = (denom, nextKey) => {
    const q = nextKey ? `?pagination.key=${encodeURIComponent(nextKey)}` : '';
    return (0, exports.lcd)(`/cosmos/bank/v1beta1/denom_owners/${encodeURIComponent(denom)}${q}`);
};
exports.lcdDenomOwners = lcdDenomOwners;
const lcdSmart = (contract, msgObj) => {
    const msg = Buffer.from(JSON.stringify(msgObj)).toString('base64');
    return (0, exports.lcd)(`/cosmwasm/wasm/v1/contract/${contract}/smart/${msg}`);
};
exports.lcdSmart = lcdSmart;
/** NEW: IBC denom trace (accepts 'ibc/<HASH>' or just '<HASH>') */
const lcdIbcDenomTrace = (ibcId) => {
    const id = (ibcId || '').startsWith('ibc/') ? ibcId : `ibc/${ibcId}`;
    // Path expects the full 'ibc/<HASH>' URL-encoded (e.g. ibc%2FABC...)
    return (0, exports.lcd)(`/ibc/apps/transfer/v1/denoms/${encodeURIComponent(id)}`);
};
exports.lcdIbcDenomTrace = lcdIbcDenomTrace;
exports.default = {
    lcd: exports.lcd,
    lcdDenomsMetadata: exports.lcdDenomsMetadata,
    lcdFactoryDenom: exports.lcdFactoryDenom,
    lcdDenomOwners: exports.lcdDenomOwners,
    lcdSmart: exports.lcdSmart,
    lcdIbcDenomTrace: exports.lcdIbcDenomTrace, // <-- export
};

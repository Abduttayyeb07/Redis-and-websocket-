"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readCheckpoint = readCheckpoint;
exports.writeCheckpoint = writeCheckpoint;
// core/checkpoint.js
const db_js_1 = require("../lib/db.js");
async function readCheckpoint() {
    const { rows } = await db_js_1.DB.query(`SELECT last_height FROM index_state WHERE id='block'`);
    return rows[0]?.last_height || null;
}
async function writeCheckpoint(h) {
    await db_js_1.DB.query(`
    INSERT INTO index_state(id, last_height) VALUES ('block', $1)
    ON CONFLICT (id) DO UPDATE SET last_height = EXCLUDED.last_height, updated_at = now()`, [h]);
}

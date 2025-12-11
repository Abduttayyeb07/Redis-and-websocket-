"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pgNotify = pgNotify;
exports.pgListen = pgListen;
// lib/pg_notify.js
const db_js_1 = require("./db.js");
const log_js_1 = require("./log.js");
// allow only simple channel names (identifiers) to avoid injection via identifier context
const CHAN_RX = /^[a-z_][a-z0-9_]*$/i;
/**
 * Send a Postgres NOTIFY <channel> with JSON payload (safe & parametric).
 */
async function pgNotify(channel, payload) {
    try {
        if (!CHAN_RX.test(channel))
            throw new Error(`invalid channel: ${channel}`);
        // Use the function form to keep both channel and payload parameterized.
        const json = JSON.stringify(payload ?? {});
        await db_js_1.DB.query('SELECT pg_notify($1, $2)', [channel, json]);
        // optional: uncomment if you want to see every notify
        // info('[pgNotify] sent', channel, json);
    }
    catch (e) {
        (0, log_js_1.warn)('[pgNotify]', channel, e.message);
    }
}
/**
 * Listen on a NOTIFY channel. Returns a connected client you should keep alive.
 * If the connection drops, it auto-retries.
 */
async function pgListen(channel, onMessage) {
    if (!CHAN_RX.test(channel))
        throw new Error(`invalid channel: ${channel}`);
    const sleep = (ms) => new Promise(res => setTimeout(res, ms));
    async function connectAndListen() {
        if (!db_js_1.DB.isInitialized) {
            await db_js_1.DB.initialize();
        }
        const runner = db_js_1.DB.createQueryRunner();
        await runner.connect();
        // set generous timeouts on this session
        await runner.query(`SET statement_timeout = '0'; SET idle_in_transaction_session_timeout = '0';`);
        const client = runner.databaseConnection;
        client.on('notification', (msg) => {
            if (msg.channel !== channel)
                return;
            try {
                const data = msg.payload ? JSON.parse(msg.payload) : null;
                onMessage?.(data);
            }
            catch (e) {
                (0, log_js_1.warn)('[pgListen] payload parse', e.message);
            }
        });
        // Identifiers cannot be parameterized; we validated the channel above.
        await runner.query(`LISTEN ${channel}`);
        (0, log_js_1.info)('[pgListen] listening on', channel);
        return { runner, client };
    }
    let state = await connectAndListen();
    let reconnecting = false;
    const reconnect = async (reason) => {
        if (reconnecting)
            return;
        reconnecting = true;
        (0, log_js_1.warn)('[pgListen] reconnecting…', reason);
        try {
            await state?.runner?.release();
        }
        catch { }
        state = await connectAndListen();
        reconnecting = false;
    };
    state.client.on('error', (e) => reconnect(e.message).catch(() => { }));
    state.client.on('end', () => reconnect('end').catch(() => { }));
    // Keep-alive / auto-reconnect loop
    (async function keepAlive() {
        while (true) {
            try {
                await state.runner.query('SELECT 1'); // ping
            }
            catch (e) {
                await reconnect(e.message);
            }
            await sleep(10_000);
        }
    })().catch(() => { });
    return state.client;
}

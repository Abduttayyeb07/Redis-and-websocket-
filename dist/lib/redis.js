"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRedis = getRedis;
exports.newRedisSubscriber = newRedisSubscriber;
exports.publishJson = publishJson;
exports.xadd = xadd;
const ioredis_1 = __importDefault(require("ioredis"));
const log_js_1 = require("./log.js");
function buildOptions() {
    if (process.env.REDIS_URL)
        return process.env.REDIS_URL;
    return {
        host: process.env.REDIS_HOST || '127.0.0.1',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || undefined,
        db: Number(process.env.REDIS_DB || 0),
    };
}
let redisSingleton;
function getRedis() {
    if (!redisSingleton) {
        redisSingleton = new ioredis_1.default(buildOptions());
        redisSingleton.on('error', (e) => (0, log_js_1.warn)('[redis] error', e.message));
        redisSingleton.on('connect', () => (0, log_js_1.info)('[redis] connected'));
    }
    return redisSingleton;
}
function newRedisSubscriber() {
    const sub = new ioredis_1.default(buildOptions());
    sub.on('error', (e) => (0, log_js_1.warn)('[redis/sub] error', e.message));
    return sub;
}
async function publishJson(channel, payload) {
    const client = getRedis();
    try {
        await client.publish(channel, JSON.stringify(payload));
    }
    catch (e) {
        (0, log_js_1.warn)('[redis publish]', channel, e.message);
    }
}
async function xadd(stream, obj) {
    const client = getRedis();
    const fields = [];
    for (const [k, v] of Object.entries(obj)) {
        fields.push(k, v == null ? '' : String(v));
    }
    try {
        await client.xadd(stream, '*', ...fields);
    }
    catch (e) {
        (0, log_js_1.warn)('[redis xadd]', stream, e.message);
    }
}

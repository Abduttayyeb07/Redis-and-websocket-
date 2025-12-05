"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisService = void 0;
const common_1 = require("@nestjs/common");
const ioredis_1 = __importDefault(require("ioredis"));
let RedisService = class RedisService {
    constructor() {
        // build the client from env vars
        this.client = new ioredis_1.default({
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: Number(process.env.REDIS_PORT || 6379),
            password: process.env.REDIS_PASSWORD || undefined,
            db: Number(process.env.REDIS_DB || 0),
            // good defaults:
            lazyConnect: false, // connect immediately so we fail fast on startup
            enableReadyCheck: true, // wait for "ready" before resolving ops
            maxRetriesPerRequest: 2, // keep failures snappy instead of hanging forever
        });
        // optional: log basic connectivity (comment out in prod if too noisy)
        // this.client.on('ready', () => console.log('[redis] ready'));
        // this.client.on('error', (e) => console.error('[redis] error', e));
    }
    /** simple JSON get: returns parsed value or null */
    async get(key) {
        const raw = await this.client.get(key);
        return raw ? JSON.parse(raw) : null;
    }
    /** simple JSON set with TTL (defaults to REDIS_DEFAULT_TTL_SEC) */
    async set(key, value, ttlSec) {
        const ttl = ttlSec ?? Number(process.env.REDIS_DEFAULT_TTL_SEC || 10);
        const payload = JSON.stringify(value);
        if (ttl > 0) {
            await this.client.set(key, payload, 'EX', ttl);
        }
        else {
            await this.client.set(key, payload);
        }
    }
    /** handy raw access if you need native Redis commands */
    get raw() {
        return this.client;
    }
    /** graceful shutdown so Node exits cleanly */
    async onModuleDestroy() {
        try {
            await this.client.quit();
        }
        catch {
            await this.client.disconnect();
        }
    }
};
exports.RedisService = RedisService;
exports.RedisService = RedisService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], RedisService);

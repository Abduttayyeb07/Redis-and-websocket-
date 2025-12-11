"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisCacheInterceptor = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const rxjs_1 = require("rxjs");
const operators_1 = require("rxjs/operators");
const crypto = __importStar(require("crypto"));
const redis_1 = require("redis");
const cache_ttl_decorator_1 = require("../decorators/cache-ttl.decorator");
/**
 * ---- Redis client (singleton) --------------------------------------------
 * Supports:
 * - REDIS_URL (redis:// or rediss://). If rediss://, TLS is auto-enabled.
 * - or REDIS_HOST / REDIS_PORT / REDIS_USER / REDIS_PASSWORD / REDIS_TLS=1
 */
let client = null;
let redisReady = false;
(function initRedis() {
    const url = process.env.REDIS_URL; // e.g. rediss://default:pass@host:port
    const useTlsViaUrl = !!url && url.startsWith('rediss://');
    const useTlsViaEnv = process.env.REDIS_TLS === '1';
    const options = {};
    if (url) {
        options.url = url;
    }
    else {
        const host = process.env.REDIS_HOST || '127.0.0.1';
        const port = Number(process.env.REDIS_PORT || 6379);
        const username = process.env.REDIS_USER;
        const password = process.env.REDIS_PASSWORD;
        options.socket = { host, port, tls: useTlsViaEnv };
        if (username)
            options.username = username;
        if (password)
            options.password = password;
    }
    // If URL says rediss:// enforce TLS
    if (useTlsViaUrl) {
        options.socket = options.socket || {};
        options.socket.tls = true;
    }
    client = (0, redis_1.createClient)(options);
    client.on('error', (err) => {
        redisReady = false;
        // Avoid noisy logs in prod; uncomment for debugging:
        // console.error('[Redis] error:', err?.message || err);
    });
    client.on('ready', () => {
        redisReady = true;
        // console.log('[Redis] ready');
    });
    client
        .connect()
        .then(() => {
        // console.log('[Redis] connected');
    })
        .catch(() => {
        // Swallow connect race during boot; interceptor will BYPASS until ready
    });
})();
/**
 * ---- Interceptor ----------------------------------------------------------
 *
 * - GET-only (idempotent)
 * - Honors @CacheTTL(), x-cache-ttl, CACHE_TTL env, capped by CACHE_TTL_MAX
 * - Bypass with ?__nocache=1 or x-cache-bypass: 1
 * - Adds X-Cache: HIT | MISS | BYPASS
 * - Jittered TTL (80%..120%) to reduce cache stampedes
 * - Skips caching if response status != 200 or body too large
 */
let RedisCacheInterceptor = class RedisCacheInterceptor {
    constructor(reflector) {
        this.reflector = reflector;
        // Defaults + caps
        this.defaultTtlSec = Math.max(1, Number(process.env.CACHE_TTL || 5));
        this.maxTtlSec = Math.max(this.defaultTtlSec, Number(process.env.CACHE_TTL_MAX || 300));
        this.maxCacheBodyBytes = Math.max(32 * 1024, // 32 KB
        Number(process.env.CACHE_MAX_BODY_BYTES || 1_500_000));
    }
    async intercept(ctx, next) {
        const http = ctx.switchToHttp();
        const req = http.getRequest();
        const res = http.getResponse();
        // Only cache GET
        if (!req || String(req.method).toUpperCase() !== 'GET') {
            res?.setHeader?.('X-Cache', 'BYPASS');
            return next.handle();
        }
        // Bypass via query/header
        const bypass = String(req.query?.__nocache || '').toLowerCase() === '1' ||
            String(req.headers?.['x-cache-bypass'] || '').toLowerCase() === '1';
        if (bypass) {
            res?.setHeader?.('X-Cache', 'BYPASS');
            return next.handle();
        }
        // If Redis not ready, bypass
        if (!client || !redisReady) {
            res?.setHeader?.('X-Cache', 'BYPASS');
            return next.handle();
        }
        // Resolve TTL: header > decorator > env default (then cap)
        const headerTtl = Number(req.headers?.['x-cache-ttl'] || NaN);
        const metaTtl = this.reflector.get(cache_ttl_decorator_1.CACHE_TTL, ctx.getHandler());
        const baseTtl = Number.isFinite(headerTtl) && headerTtl > 0
            ? headerTtl
            : Number.isFinite(metaTtl) && metaTtl > 0
                ? metaTtl
                : this.defaultTtlSec;
        const ttl = Math.min(baseTtl, this.maxTtlSec);
        // Key
        const key = this.makeKey(req);
        // Try HIT
        try {
            const cached = await client.get(key);
            if (cached) {
                res?.setHeader?.('X-Cache', 'HIT');
                // Return cached JSON
                return (0, rxjs_1.of)(JSON.parse(cached));
            }
        }
        catch {
            // If Redis read fails, just bypass
            res?.setHeader?.('X-Cache', 'BYPASS');
            return next.handle();
        }
        // MISS -> proceed and cache response (if 200 + within size cap)
        res?.setHeader?.('X-Cache', 'MISS');
        // jitter 80%..120%
        const jitteredTtl = Math.max(1, Math.round(ttl * (0.8 + Math.random() * 0.4)));
        return next.handle().pipe((0, operators_1.tap)(async (body) => {
            try {
                // Only cache successful JSON-ish bodies
                const statusCode = res?.statusCode ?? 200;
                if (statusCode !== 200)
                    return;
                // Serialize and size-check
                const payload = JSON.stringify(body);
                if (!payload || payload === '{}')
                    return;
                if (Buffer.byteLength(payload) > this.maxCacheBodyBytes)
                    return;
                await client.setEx(key, jitteredTtl, payload);
            }
            catch {
                // Swallow cache write errors
            }
        }));
    }
    /** Stable cache key from method + full URL (+ optional vary header) */
    makeKey(req) {
        const method = String(req.method || 'GET').toUpperCase();
        const url = req.originalUrl ||
            req.url ||
            (req.path ? `${req.path}${req._parsedUrl?.search || ''}` : '');
        // Optional extra vary dimension via header (e.g., userId)
        const varyExtra = String(req.headers?.['x-cache-vary'] || '');
        const raw = `${method}:${url}${varyExtra ? `:${varyExtra}` : ''}`;
        const h = crypto.createHash('sha1').update(raw).digest('hex');
        return `api:${h}`;
    }
};
exports.RedisCacheInterceptor = RedisCacheInterceptor;
exports.RedisCacheInterceptor = RedisCacheInterceptor = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], RedisCacheInterceptor);

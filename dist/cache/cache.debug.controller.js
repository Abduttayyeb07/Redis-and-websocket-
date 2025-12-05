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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CacheDebugController = void 0;
const common_1 = require("@nestjs/common");
const redis_service_1 = require("./redis.service");
let CacheDebugController = class CacheDebugController {
    constructor(redis) {
        this.redis = redis;
    }
    async keys(pattern = 'httpcache:*', limit = '10') {
        const max = Number(limit) || 10;
        // KEYS is fine for quick debug; for prod tooling, use SCAN
        const keys = await this.redis.raw.keys(pattern);
        return { count: keys.length, sample: keys.slice(0, max) };
    }
    async get(key) {
        if (!key)
            return { error: 'Provide ?key=' };
        const val = await this.redis.get(key);
        return { key, value: val };
    }
};
exports.CacheDebugController = CacheDebugController;
__decorate([
    (0, common_1.Get)('/keys'),
    __param(0, (0, common_1.Query)('pattern')),
    __param(1, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CacheDebugController.prototype, "keys", null);
__decorate([
    (0, common_1.Get)('/get'),
    __param(0, (0, common_1.Query)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CacheDebugController.prototype, "get", null);
exports.CacheDebugController = CacheDebugController = __decorate([
    (0, common_1.Controller)('/_cache') // debug-only routes
    ,
    __metadata("design:paramtypes", [redis_service_1.RedisService])
], CacheDebugController);

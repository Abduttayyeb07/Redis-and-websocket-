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
Object.defineProperty(exports, "__esModule", { value: true });
exports.RediszController = void 0;
const common_1 = require("@nestjs/common");
const redis_service_1 = require("./redis.service");
let RediszController = class RediszController {
    constructor(redis) {
        this.redis = redis;
    }
    async redisz() {
        try {
            // quick health: PING
            const pong = await this.redis.raw.ping();
            // quick r/w check: set+get a temp key (auto-expires in 1s)
            const key = 'health:ping';
            await this.redis.set(key, { ok: true, ts: Date.now() }, 1);
            const val = await this.redis.get(key);
            return { ok: pong === 'PONG', pong, cache: Boolean(val) };
        }
        catch (e) {
            return { ok: false, error: String(e?.message || e) };
        }
    }
};
exports.RediszController = RediszController;
__decorate([
    (0, common_1.Get)('/redisz'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], RediszController.prototype, "redisz", null);
exports.RediszController = RediszController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [redis_service_1.RedisService])
], RediszController);

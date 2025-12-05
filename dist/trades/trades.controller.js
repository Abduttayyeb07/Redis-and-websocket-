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
exports.TradesController = void 0;
const common_1 = require("@nestjs/common");
const trades_service_1 = require("./trades.service");
// If you already have it:
const redis_cache_interceptor_1 = require("../common/interceptors/redis-cache.interceptor");
const cache_ttl_decorator_1 = require("../common/decorators/cache-ttl.decorator");
let TradesController = class TradesController {
    constructor(svc) {
        this.svc = svc;
    }
    all(q) { return this.svc.getAll(q); }
    token(id, q) { return this.svc.getByToken(id, q); }
    pool(ref, q) { return this.svc.getByPool(ref, q); }
    wallet(address, q) { return this.svc.getByWallet(address, q); }
    large(q) { return this.svc.getLarge(q); }
    recent(q) { return this.svc.getRecent(q); }
};
exports.TradesController = TradesController;
__decorate([
    (0, common_1.Get)(),
    (0, cache_ttl_decorator_1.CacheTTL)(3),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "all", null);
__decorate([
    (0, common_1.Get)('/token/:id'),
    (0, cache_ttl_decorator_1.CacheTTL)(3),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "token", null);
__decorate([
    (0, common_1.Get)('/pool/:ref'),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Param)('ref')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "pool", null);
__decorate([
    (0, common_1.Get)('/wallet/:address'),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Param)('address')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "wallet", null);
__decorate([
    (0, common_1.Get)('/large'),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "large", null);
__decorate([
    (0, common_1.Get)('/recent'),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TradesController.prototype, "recent", null);
exports.TradesController = TradesController = __decorate([
    (0, common_1.Controller)('/trades'),
    (0, common_1.UseInterceptors)(redis_cache_interceptor_1.RedisCacheInterceptor) // <-- enable cache for all /trades (you can remove if you’ll add later)
    ,
    __metadata("design:paramtypes", [trades_service_1.TradesService])
], TradesController);

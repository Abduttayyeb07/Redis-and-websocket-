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
exports.TokensController = void 0;
const common_1 = require("@nestjs/common");
const tokens_service_1 = require("./tokens.service");
const get_tokens_dto_1 = require("./dto/get-tokens.dto");
const get_swap_list_dto_1 = require("./dto/get-swap-list.dto");
const get_pools_dto_1 = require("./dto/get-pools.dto");
const get_holders_dto_1 = require("./dto/get-holders.dto");
const get_gainlosers_dto_1 = require("./dto/get-gainlosers.dto");
const get_ohlcv_adv_dto_1 = require("./dto/get-ohlcv-adv.dto");
const redis_cache_interceptor_1 = require("../common/interceptors/redis-cache.interceptor");
const cache_ttl_decorator_1 = require("../common/decorators/cache-ttl.decorator");
let TokensController = class TokensController {
    constructor(svc) {
        this.svc = svc;
    }
    list(q) {
        const includeChange = q.includeChange === 'true' || q.includeChange === '1';
        return this.svc.listTokens({
            search: q.search,
            sort: q.sort || 'mcap',
            dir: (q.dir || 'desc'),
            priceSource: q.priceSource || 'best',
            bucket: q.bucket || '24h',
            includeChange,
            limit: q.limit ?? 100,
            offset: q.offset ?? 0,
        });
    }
    gainers(q) {
        return this.svc.gainersOrLosers('gainers', q.priceSource || 'best', q.bucket || '24h', q.limit ?? 100, q.offset ?? 0);
    }
    losers(q) {
        return this.svc.gainersOrLosers('losers', q.priceSource || 'best', q.bucket || '24h', q.limit ?? 100, q.offset ?? 0);
    }
    swapList(q) {
        return this.svc.swapList({ bucket: q.bucket || '24h', limit: q.limit ?? 200, offset: q.offset ?? 0 });
    }
    getOne(id) {
        // Later: read query.priceSource & poolId if you want; default mirrors legacy 'best'
        return this.svc.getOne(id, { priceSource: 'best' });
    }
    pools(id, q) {
        return this.svc.poolsForToken(id, q.bucket || '24h', q.limit ?? 100, q.offset ?? 0, q.includeCaps === '1');
    }
    holders(id, q) {
        return this.svc.holders(id, q.limit ?? 200, q.offset ?? 0);
    }
    security(id) {
        return this.svc.security(id);
    }
    ohlcv(id, q) {
        return this.svc.ohlcvAdvanced(id, q);
    }
};
exports.TokensController = TokensController;
__decorate([
    (0, common_1.Get)(),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [get_tokens_dto_1.GetTokensDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('/gainers'),
    (0, cache_ttl_decorator_1.CacheTTL)(10),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [get_gainlosers_dto_1.GetGainLosersDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "gainers", null);
__decorate([
    (0, common_1.Get)('/losers'),
    (0, cache_ttl_decorator_1.CacheTTL)(10),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [get_gainlosers_dto_1.GetGainLosersDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "losers", null);
__decorate([
    (0, common_1.Get)('/swap-list'),
    (0, cache_ttl_decorator_1.CacheTTL)(15),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [get_swap_list_dto_1.GetSwapListDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "swapList", null);
__decorate([
    (0, common_1.Get)('/:id'),
    (0, cache_ttl_decorator_1.CacheTTL)(10),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "getOne", null);
__decorate([
    (0, common_1.Get)('/:id/pools'),
    (0, cache_ttl_decorator_1.CacheTTL)(15),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, get_pools_dto_1.GetPoolsDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "pools", null);
__decorate([
    (0, common_1.Get)('/:id/holders'),
    (0, cache_ttl_decorator_1.CacheTTL)(60),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, get_holders_dto_1.GetHoldersDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "holders", null);
__decorate([
    (0, common_1.Get)('/:id/security'),
    (0, cache_ttl_decorator_1.CacheTTL)(300),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "security", null);
__decorate([
    (0, common_1.Get)('/:id/ohlcv'),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, get_ohlcv_adv_dto_1.GetOhlcvAdvDto]),
    __metadata("design:returntype", void 0)
], TokensController.prototype, "ohlcv", null);
exports.TokensController = TokensController = __decorate([
    (0, common_1.Controller)('/tokens'),
    (0, common_1.UseInterceptors)(redis_cache_interceptor_1.RedisCacheInterceptor),
    __metadata("design:paramtypes", [tokens_service_1.TokensService])
], TokensController);

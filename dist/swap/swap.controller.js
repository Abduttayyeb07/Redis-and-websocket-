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
exports.SwapController = void 0;
const common_1 = require("@nestjs/common");
const swap_service_1 = require("./swap.service");
const redis_cache_interceptor_1 = require("../common/interceptors/redis-cache.interceptor");
const cache_ttl_decorator_1 = require("../common/decorators/cache-ttl.decorator");
let SwapController = class SwapController {
    constructor(svc) {
        this.svc = svc;
    }
    route(q) { return this.svc.route(q); }
};
exports.SwapController = SwapController;
__decorate([
    (0, common_1.Get)(),
    (0, cache_ttl_decorator_1.CacheTTL)(5),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SwapController.prototype, "route", null);
exports.SwapController = SwapController = __decorate([
    (0, common_1.Controller)('/swap'),
    (0, common_1.UseInterceptors)(redis_cache_interceptor_1.RedisCacheInterceptor) // optional; enable cache for swap too
    ,
    __metadata("design:paramtypes", [swap_service_1.SwapService])
], SwapController);

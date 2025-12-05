"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const app_ping_controller_1 = require("./app.ping.controller");
const config_module_1 = require("./config/config.module");
const pg_module_1 = require("./db/pg.module");
const dbz_controller_1 = require("./db/dbz.controller");
const redis_module_1 = require("./cache/redis.module");
const redisz_controller_1 = require("./cache/redisz.controller");
const tokens_module_1 = require("./tokens/tokens.module");
const cache_debug_controller_1 = require("./cache/cache.debug.controller");
const health_module_1 = require("./health/health.module");
const trades_module_1 = require("./trades/trades.module");
const swap_module_1 = require("./swap/swap.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [config_module_1.ConfigModule, pg_module_1.PgModule, redis_module_1.RedisModule, tokens_module_1.TokensModule, health_module_1.HealthModule, trades_module_1.TradesModule, swap_module_1.SwapModule],
        // ⬇️ REMOVE HealthController here. HealthModule already declares it.
        controllers: [app_controller_1.AppController, app_ping_controller_1.AppPingController, dbz_controller_1.DbzController, redisz_controller_1.RediszController, cache_debug_controller_1.CacheDebugController],
        providers: [app_service_1.AppService],
    })
], AppModule);

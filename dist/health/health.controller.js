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
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthController = void 0;
const common_1 = require("@nestjs/common");
const terminus_1 = require("@nestjs/terminus");
const pg_health_1 = require("../db/pg.health");
const redis_health_1 = require("../cache/redis.health");
let HealthController = class HealthController {
    constructor(health, pg, redis) {
        this.health = health;
        this.pg = pg;
        this.redis = redis;
    }
    // Liveness: light and instant (doesn't touch DB/Redis)
    healthz() {
        return { ok: true };
    }
    // Readiness: only "ok" if external deps are ok (DB + Redis)
    readiness() {
        return this.health.check([
            () => this.pg.isHealthy(),
            () => this.redis.isHealthy(),
        ]);
    }
};
exports.HealthController = HealthController;
__decorate([
    (0, common_1.Get)('/healthz'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "healthz", null);
__decorate([
    (0, common_1.Get)('/readyz'),
    (0, terminus_1.HealthCheck)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "readiness", null);
exports.HealthController = HealthController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [typeof (_a = typeof terminus_1.HealthCheckService !== "undefined" && terminus_1.HealthCheckService) === "function" ? _a : Object, pg_health_1.PgHealthIndicator,
        redis_health_1.RedisHealthIndicator])
], HealthController);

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
exports.GetOhlcvAdvDto = void 0;
const class_validator_1 = require("class-validator");
class GetOhlcvAdvDto {
    constructor() {
        // timeframe like '1m','5m','15m','1h','1d','1w','1M','3M' etc.
        this.tf = '1m';
        // 'price' | 'mcap'
        this.mode = 'price';
        // 'native' | 'usd'
        this.unit = 'native';
        // 'best' | 'uzig' | 'pool' | 'all'
        this.priceSource = 'best';
        // fill strategy: 'prev'|'zero'|'none'
        this.fill = 'none';
    }
}
exports.GetOhlcvAdvDto = GetOhlcvAdvDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "tf", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['price', 'mcap']),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "mode", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['native', 'usd']),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "unit", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['best', 'uzig', 'pool', 'all']),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "priceSource", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "poolId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "pair", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['prev', 'zero', 'none']),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "fill", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "from", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "to", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], GetOhlcvAdvDto.prototype, "span", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(5000),
    __metadata("design:type", Number)
], GetOhlcvAdvDto.prototype, "window", void 0);

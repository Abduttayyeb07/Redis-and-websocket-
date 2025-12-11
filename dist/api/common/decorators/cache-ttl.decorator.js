"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CacheTTL = exports.CACHE_TTL = void 0;
const common_1 = require("@nestjs/common");
exports.CACHE_TTL = 'CACHE_TTL';
const CacheTTL = (seconds) => (0, common_1.SetMetadata)(exports.CACHE_TTL, seconds);
exports.CacheTTL = CacheTTL;

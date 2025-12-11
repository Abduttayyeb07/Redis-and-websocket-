"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
const redis_cache_interceptor_1 = require("./common/interceptors/redis-cache.interceptor");
const core_2 = require("@nestjs/core");
const ws_1 = require("./ws");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.useGlobalInterceptors(new redis_cache_interceptor_1.RedisCacheInterceptor(app.get(core_2.Reflector)));
    (0, ws_1.startWS)(app.getHttpServer(), { path: '/ws' });
    const port = Number(process.env.PORT || 3000);
    await app.listen(port);
}
bootstrap();

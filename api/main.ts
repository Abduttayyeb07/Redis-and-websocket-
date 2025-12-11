import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { RedisCacheInterceptor } from './common/interceptors/redis-cache.interceptor';
import { Reflector } from '@nestjs/core';
import { startWS } from './ws';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalInterceptors(new RedisCacheInterceptor(app.get(Reflector)));
  startWS(app.getHttpServer(), { path: '/ws' });
  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
}
bootstrap();

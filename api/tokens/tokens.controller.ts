import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { TokensService } from './tokens.service';
import { GetTokensDto } from './dto/get-tokens.dto';
import { GetSwapListDto } from './dto/get-swap-list.dto';
import { GetPoolsDto } from './dto/get-pools.dto';
import { GetHoldersDto } from './dto/get-holders.dto';
import { GetGainLosersDto } from './dto/get-gainlosers.dto';
import { GetOhlcvAdvDto } from './dto/get-ohlcv-adv.dto';
import { RedisCacheInterceptor } from '../common/interceptors/redis-cache.interceptor';
import { CacheTTL } from '../common/decorators/cache-ttl.decorator';

@Controller('/tokens')
@UseInterceptors(RedisCacheInterceptor)
export class TokensController {
  constructor(private readonly svc: TokensService) {}

  @Get()
  @CacheTTL(5)
  list(@Query() q: GetTokensDto) {
    const includeChange =
      q.includeChange === 'true' || q.includeChange === '1';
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

  @Get('/gainers')
  @CacheTTL(10)
  gainers(@Query() q: GetGainLosersDto) {
    return this.svc.gainersOrLosers('gainers', q.priceSource || 'best', q.bucket || '24h', q.limit ?? 100, q.offset ?? 0);
  }

  @Get('/losers')
  @CacheTTL(10)
  losers(@Query() q: GetGainLosersDto) {
    return this.svc.gainersOrLosers('losers', q.priceSource || 'best', q.bucket || '24h', q.limit ?? 100, q.offset ?? 0);
  }

  @Get('/swap-list')
  @CacheTTL(15)
  swapList(@Query() q: GetSwapListDto) {
    return this.svc.swapList({ bucket: q.bucket || '24h', limit: q.limit ?? 200, offset: q.offset ?? 0 });
  }

  @Get('/:id')
  @CacheTTL(10)
  getOne(@Param('id') id: string) {
    // Later: read query.priceSource & poolId if you want; default mirrors legacy 'best'
    return this.svc.getOne(id, { priceSource: 'best' });
  }

  @Get('/:id/pools')
  @CacheTTL(15)
  pools(@Param('id') id: string, @Query() q: GetPoolsDto) {
    return this.svc.poolsForToken(id, q.bucket || '24h', q.limit ?? 100, q.offset ?? 0, q.includeCaps === '1');
  }

  @Get('/:id/holders')
  @CacheTTL(60)
  holders(@Param('id') id: string, @Query() q: GetHoldersDto) {
    return this.svc.holders(id, q.limit ?? 200, q.offset ?? 0);
  }

  @Get('/:id/security')
  @CacheTTL(300)
  security(@Param('id') id: string) {
    return this.svc.security(id);
  }

  @Get('/:id/ohlcv')
  @CacheTTL(5)
  ohlcv(@Param('id') id: string, @Query() q: GetOhlcvAdvDto) {
    return this.svc.ohlcvAdvanced(id, q);
  }
}

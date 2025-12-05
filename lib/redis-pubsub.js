import { xadd, publishJson } from './redis.js';
import { warn } from './log.js';

const TRADE_STREAM = process.env.REDIS_TRADE_STREAM || 'trades:new';
const OHLCV_CHANNEL = process.env.REDIS_OHLCV_CHANNEL || 'ohlcv:update';

export async function publishTrade(trade) {
  try {
    await xadd(TRADE_STREAM, {
      pool_id: trade.pool_id,
      token_id: trade.token_id ?? '',
      ts: trade.ts || trade.timestamp || new Date().toISOString(),
      price: trade.price,
      vol_zig: trade.vol_zig,
      trade_inc: trade.trade_inc ?? 1,
      liquidity_zig: trade.liquidity_zig ?? '',
    });
  } catch (e) {
    warn('[redis publish trade]', e.message);
  }
}

export async function publishOhlcvUpdate(candle) {
  try {
    await publishJson(OHLCV_CHANNEL, candle);
  } catch (e) {
    warn('[redis publish ohlcv]', e.message);
  }
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.publishTrade = publishTrade;
exports.publishOhlcvUpdate = publishOhlcvUpdate;

const redis_js_1 = require("./redis.js");
const log_js_1 = require("./log.js");

const TRADE_STREAM   = process.env.REDIS_TRADE_STREAM   || "trades:new";
const OHLCV_CHANNEL  = process.env.REDIS_OHLCV_CHANNEL  || "ohlcv:update";
const TRADES_CHANNEL = process.env.REDIS_TRADES_CHANNEL || "trades:update";

/**
 * Publish a trade into:
 *  1) Redis stream (for jobs like redis-ohlcv)
 *  2) Redis pubsub channel (for WS live push)
 *
 * The pubsub payload is enriched with token stats from Redis
 * so WS can send price/mcap in Zig and USD without frontend math.
 */
async function publishTrade(trade) {
  // ────────────────────────────────────────────────
  // Base trade payload: core fields used by jobs + WS
  // ────────────────────────────────────────────────
  const payload = {
    pool_id:       trade.pool_id,
    token_id:      trade.token_id ?? "",
    ts:            trade.ts || trade.timestamp || new Date().toISOString(),
    price:         trade.price != null ? Number(trade.price) : null,   // price in ZIG (per token)
    vol_zig:       trade.vol_zig != null ? Number(trade.vol_zig) : null, // volume in ZIG
    trade_inc:     trade.trade_inc != null ? Number(trade.trade_inc) : 1,
    liquidity_zig: trade.liquidity_zig ?? "",
  };

  // ────────────────────────────────────────────────
  // Pass through TX / side / denom / amount fields
  // (so WS can output the exact shape React expects)
  // ────────────────────────────────────────────────

  // tx / identity
  if (trade.tx_hash || trade.txHash) {
    payload.tx_hash = trade.tx_hash || trade.txHash;
  }
  if (trade.pair_contract || trade.pairContract) {
    payload.pair_contract = trade.pair_contract || trade.pairContract;
  }
  if (trade.signer) {
    payload.signer = trade.signer;
  }

  // direction + router flag
  if (trade.direction) {
    payload.direction = trade.direction; // 'buy' | 'sell' | 'provide' | 'withdraw'
  }
  if (typeof trade.is_router === "boolean") {
    payload.is_router = trade.is_router;
  }

  // denoms
  if (trade.offer_denom || trade.offerDenom) {
    payload.offer_denom = trade.offer_denom || trade.offerDenom;
  }
  if (trade.ask_denom || trade.askDenom) {
    payload.ask_denom = trade.ask_denom || trade.askDenom;
  }

  // base (raw) amounts as strings
  if (trade.offer_amount_base != null || trade.offerAmountBase != null) {
    payload.offer_amount_base = String(
      trade.offer_amount_base != null ? trade.offer_amount_base : trade.offerAmountBase
    );
  }
  if (trade.ask_amount_base != null || trade.askAmountBase != null) {
    payload.ask_amount_base = String(
      trade.ask_amount_base != null ? trade.ask_amount_base : trade.askAmountBase
    );
  }
  if (trade.return_amount_base != null || trade.returnAmountBase != null) {
    payload.return_amount_base = String(
      trade.return_amount_base != null ? trade.return_amount_base : trade.returnAmountBase
    );
  }

  // human amounts as numbers
  if (trade.offer_amount != null || trade.offerAmount != null) {
    const n = Number(
      trade.offer_amount != null ? trade.offer_amount : trade.offerAmount
    );
    if (Number.isFinite(n)) payload.offer_amount = n;
  }
  if (trade.ask_amount != null || trade.askAmount != null) {
    const n = Number(
      trade.ask_amount != null ? trade.ask_amount : trade.askAmount
    );
    if (Number.isFinite(n)) payload.ask_amount = n;
  }
  if (trade.return_amount != null || trade.returnAmount != null) {
    const n = Number(
      trade.return_amount != null ? trade.return_amount : trade.returnAmount
    );
    if (Number.isFinite(n)) payload.return_amount = n;
  }

  // optional precomputed zig leg (if caller sends it)
  if (trade.zigLegAmount != null) {
    const zl = Number(trade.zigLegAmount);
    if (Number.isFinite(zl)) payload.zigLegAmount = zl;
  }

  // ────────────────────────────────────────────────
  // Enrich with token stats from Redis (if present)
  // ────────────────────────────────────────────────
  if (payload.token_id) {
    try {
      const redis = (0, redis_js_1.getRedis)();
      const key   = `token:${payload.token_id}:stats`;
      const stats = await redis.hgetall(key);

      if (stats && Object.keys(stats).length > 0) {
        // These keys come from jobs/token-redis-stats.js
        // circ, priceZig, priceUsd, mcapZig, mcapUsd, exponent, ts

        if (stats.circ != null && stats.circ !== "") {
          payload.circ = Number(stats.circ);
        }
        if (stats.priceZig != null && stats.priceZig !== "") {
          payload.priceZig = Number(stats.priceZig);
        }
        if (stats.priceUsd != null && stats.priceUsd !== "") {
          payload.priceUsd = Number(stats.priceUsd);
        }
        if (stats.mcapZig != null && stats.mcapZig !== "") {
          payload.mcapZig = Number(stats.mcapZig);
        }
        if (stats.mcapUsd != null && stats.mcapUsd !== "") {
          payload.mcapUsd = Number(stats.mcapUsd);
        }
        if (stats.exponent != null && stats.exponent !== "") {
          payload.exponent = Number(stats.exponent);
        }
        if (stats.ts != null && stats.ts !== "") {
          payload.stats_ts = stats.ts;
        }
      }
    } catch (e) {
      (0, log_js_1.warn)("[redis publish trade] stats enrich failed", e.message);
    }
  }

  // ────────────────────────────────────────────────
  // Derive price/value + class
  //
  //  - priceNative  ≈ trade.price       (ZIG per token)
  //  - valueNative  ≈ vol_zig           (trade size in ZIG)
  //  - zigLegAmount ≈ vol_zig           (explicit for classification)
  //  - valueUsd     ≈ valueNative * zigUsd
  //                  where zigUsd = priceUsd / priceZig
  //
  //  Class thresholds (by zigLegAmount):
  //    zigLegAmount >= 10,000      → "whale"
  //    1,000 <= zigLegAmount < 10,000 → "shark"
  //    < 1,000                     → "shrimp"
  // ────────────────────────────────────────────────
  try {
    const priceNative =
      payload.price != null ? Number(payload.price) : null;

    const vol =
      payload.vol_zig != null ? Number(payload.vol_zig) : 0;

    let valueNative = null;
    let valueUsd    = null;
    let zigLeg      = null;

    if (Number.isFinite(vol) && vol > 0) {
      valueNative = vol;
      zigLeg      = vol; // ZIG leg == volume in ZIG
    }

    // Need both priceZig (token in ZIG) and priceUsd (token in USD)
    if (
      valueNative != null &&
      payload.priceZig != null &&
      payload.priceUsd != null &&
      Number.isFinite(payload.priceZig) &&
      Number.isFinite(payload.priceUsd) &&
      payload.priceZig > 0
    ) {
      // zigUsd = priceUsd / priceZig
      const zigUsd = payload.priceUsd / payload.priceZig;
      valueUsd = valueNative * zigUsd;
    }

    // attach derived fields if valid
    if (priceNative != null && Number.isFinite(priceNative)) {
      payload.priceNative = priceNative;
    }

    if (valueNative != null && Number.isFinite(valueNative)) {
      payload.valueNative = valueNative;
    }

    if (zigLeg != null && Number.isFinite(zigLeg)) {
      payload.zigLegAmount = zigLeg;
    }

    if (valueUsd != null && Number.isFinite(valueUsd)) {
      payload.valueUsd = valueUsd;
    }

    // classification by ZIG size (zigLegAmount)
    const zigForClass =
      payload.zigLegAmount != null
        ? Number(payload.zigLegAmount)
        : zigLeg != null
        ? zigLeg
        : 0;

    if (!Number.isFinite(zigForClass) || zigForClass <= 0) {
      payload.class = "shrimp";
    } else if (zigForClass >= 10000) {
      payload.class = "whale";
    } else if (zigForClass >= 1000) {
      payload.class = "shark";
    } else {
      payload.class = "shrimp";
    }
  } catch (e) {
    (0, log_js_1.warn)("[redis publish trade] derived fields failed", e.message);
    // if anything goes wrong, don't crash; default a safe class
    if (!payload.class) payload.class = "shrimp";
  }

  // ────────────────────────────────────────────────
  // 1) Stream for consumers (e.g. redis-ohlcv)
  // ────────────────────────────────────────────────
  try {
    await (0, redis_js_1.xadd)(TRADE_STREAM, payload);
  } catch (e) {
    (0, log_js_1.warn)("[redis publish trade] xadd failed", e.message);
  }

  // ────────────────────────────────────────────────
  // 2) Pubsub for WS bridge (live trades)
  // ────────────────────────────────────────────────
  try {
    await (0, redis_js_1.publishJson)(TRADES_CHANNEL, payload);
  } catch (e) {
    (0, log_js_1.warn)(
      "[redis publish trade broadcast] publishJson failed",
      e.message
    );
  }
}

/**
 * Publish a finalized OHLCV candle via pubsub for WS listeners.
 */
async function publishOhlcvUpdate(candle) {
  try {
    await (0, redis_js_1.publishJson)(OHLCV_CHANNEL, candle);
  } catch (e) {
    (0, log_js_1.warn)("[redis publish ohlcv]", e.message);
  }
}

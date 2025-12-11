// @ts-nocheck
import { WebSocketServer, WebSocket } from 'ws';
import { newRedisSubscriber } from '../lib/redis.js';

/**
 * WebSocket streams:
 *  - ohlcv: sends snapshot.ohlcv (200 bars) + ohlcv.delta upserts.
 *           For tf>1m, the forming bucket is synthesized from 1m bars.
 *  - trades: sends snapshot.trades + trades.append. Live trades come from Redis pub/sub.
 *
 * Requires Node 18+ (global fetch). If older, install node-fetch and import it.
 */

/* ---------- helpers ---------- */

const TF_STEP: Record<string, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

const validTf = (x = '1m') =>
  TF_STEP[String(x).toLowerCase()] ? String(x).toLowerCase() : '1m';

const nowSec = () => Math.floor(Date.now() / 1000);
const floor = (t: number, step: number) => Math.floor(t / step) * step;
const toIso = (s: number) => new Date(s * 1000).toISOString();
const isObj = (v: any) => v && typeof v === 'object' && !Array.isArray(v);

const REDIS_OHLCV_CHANNEL =
  process.env.REDIS_OHLCV_CHANNEL || 'ohlcv:update';
const REDIS_TRADES_CHANNEL =
  process.env.REDIS_TRADES_CHANNEL || 'trades:update';

function send(ws: WebSocket, msg: any) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function safeParse(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

let NEXT_STREAM_ID = 1;
const newStreamId = () => `s${NEXT_STREAM_ID++}`;

// active streams for Redis push
const activeOhlcvStreams = new Set<{
  ws: WebSocket;
  streamId: string;
  stream: any;
}>();
const activeTradeStreams = new Set<{
  ws: WebSocket;
  streamId: string;
  stream: any;
}>();

function registerOhlcvStream(
  ws: WebSocket,
  streamId: string,
  stream: any,
) {
  activeOhlcvStreams.add({ ws, streamId, stream });
}
function unregisterOhlcvStream(streamId: string) {
  for (const entry of activeOhlcvStreams) {
    if (entry.streamId === streamId) {
      activeOhlcvStreams.delete(entry);
      break;
    }
  }
}
function unregisterOhlcvBySocket(ws: WebSocket) {
  for (const entry of Array.from(activeOhlcvStreams)) {
    if (entry.ws === ws) activeOhlcvStreams.delete(entry);
  }
}

function registerTradeStream(
  ws: WebSocket,
  streamId: string,
  stream: any,
) {
  activeTradeStreams.add({ ws, streamId, stream });
}
function unregisterTradeStream(streamId: string) {
  for (const entry of activeTradeStreams) {
    if (entry.streamId === streamId) {
      activeTradeStreams.delete(entry);
      break;
    }
  }
}
function unregisterTradesBySocket(ws: WebSocket) {
  for (const entry of Array.from(activeTradeStreams)) {
    if (entry.ws === ws) activeTradeStreams.delete(entry);
  }
}

/* ---------- numeric + trade helpers ---------- */

const toNumber = (v: any, fallback: number | null = null) => {
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

// Shrimp / shark / whale buckets, based on ZIG amount
const SHRIMP_MAX = 1000; // < 1000 ZIG
const SHARK_MAX = 10000; // 1k–10k ZIG, >10k = whale

function tradeClassFromZig(zigAmount: number | null | undefined) {
  const v = toNumber(zigAmount, 0) || 0;
  if (v > SHARK_MAX) return 'whale';
  if (v >= SHRIMP_MAX) return 'shark';
  return 'shrimp';
}

/**
 * Normalize whatever we get from Redis into a "REST-like" trade object
 * that matches your REST `/trades` responses as closely as possible.
 *
 * Expected keys (either camelCase or snake_case):
 *  - tokenId / token_id
 *  - txHash / tx_hash
 *  - time / ts / timestamp
 *  - pairContract / pair_contract
 *  - direction
 *  - is_router / isRouter
 *  - offerDenom / offer_denom
 *  - offerAmountBase / offer_amount_base
 *  - offerAmount / offer_amount
 *  - askDenom / ask_denom
 *  - askAmountBase / ask_amount_base
 *  - askAmount / ask_amount
 *  - returnAmountBase / return_amount_base
 *  - returnAmount / return_amount
 *  - priceNative / price_native / priceZig / price
 *  - priceUsd / price_usd
 *  - valueNative / value_native (ZIG)
 *  - valueUsd / value_usd
 *  - zigLegAmount
 */
function normalizeTradeFromRedis(raw: any) {
  if (!raw || typeof raw !== 'object') return null;

  const tokenId =
    raw.tokenId ??
    raw.token_id ??
    raw.token ??
    raw.id ??
    null;
  if (!tokenId) return null;

  const time =
    raw.time ??
    raw.ts ??
    raw.timestamp ??
    raw.block_time ??
    null;

  // try to find ZIG-sized value (valueNative / zigLegAmount / vol_zig)
  const zigAmount =
    toNumber(
      raw.zigLegAmount ??
        raw.valueNative ??
        raw.value_native ??
        raw.vol_zig ??
        raw.valueZig,
      0,
    ) || 0;

  const priceNative =
    toNumber(
      raw.priceNative ??
        raw.price_native ??
        raw.priceZig ??
        raw.price,
      null,
    );
  const priceUsd =
    toNumber(
      raw.priceUsd ?? raw.price_usd,
      null,
    );

  const valueNative =
    toNumber(
      raw.valueNative ??
        raw.value_native ??
        zigAmount,
      null,
    );
  const valueUsd =
    toNumber(
      raw.valueUsd ??
        raw.value_usd,
      null,
    );

  const offerAmount =
    toNumber(
      raw.offerAmount ??
        raw.offer_amount,
      null,
    );
  const askAmount =
    toNumber(
      raw.askAmount ??
        raw.ask_amount,
      null,
    );
  const returnAmount =
    toNumber(
      raw.returnAmount ??
        raw.return_amount,
      null,
    );

  const out = {
    // identification
    tokenId: String(tokenId),
    poolId:
      raw.poolId ??
      raw.pool_id ??
      undefined,
    txHash:
      raw.txHash ??
      raw.tx_hash ??
      undefined,

    // timestamps
    time: time || null,

    // pair & routing
    pairContract:
      raw.pairContract ??
      raw.pair_contract ??
      undefined,
    is_router:
      raw.is_router ??
      raw.isRouter ??
      false,

    // trade direction
    direction:
      raw.direction ??
      raw.side ??
      'buy',

    // offer / ask legs
    offerDenom:
      raw.offerDenom ??
      raw.offer_denom ??
      raw.offerAsset ??
      undefined,
    offerAmountBase:
      raw.offerAmountBase ??
      raw.offer_amount_base ??
      raw.offer_amount_raw ??
      null,
    offerAmount,

    askDenom:
      raw.askDenom ??
      raw.ask_denom ??
      raw.askAsset ??
      undefined,
    askAmountBase:
      raw.askAmountBase ??
      raw.ask_amount_base ??
      raw.ask_amount_raw ??
      null,
    askAmount,

    // return leg
    returnAmountBase:
      raw.returnAmountBase ??
      raw.return_amount_base ??
      null,
    returnAmount,

    // pricing & values
    priceNative,
    priceUsd,
    valueNative,
    valueUsd,
    zigLegAmount: zigAmount,

    // classification
    class: tradeClassFromZig(zigAmount),

    // pass-through extras (if publisher provides them)
    signer:
      raw.signer ??
      raw.trader ??
      raw.sender ??
      undefined,
  };

  return out;
}

/* ---------- resolve token via REST ---------- */

async function resolveToken(base: string, tokenKey: string) {
  try {
    const r = await fetch(
      `${base}/tokens/${encodeURIComponent(tokenKey)}`,
      { cache: 'no-store' },
    );
    if (r.ok) {
      const j = await r.json();
      if (j?.success !== false)
        return { tokenId: tokenKey };
    }
  } catch {}
  return { tokenId: tokenKey };
}

/* ---------- OHLCV stream ---------- */

class OhlcvStream {
  ws: WebSocket;
  id: string;
  tokenId: string;
  tf: string;
  step: number;
  mode: string;
  unit: string;
  priceSource: string;
  baseUrl: string;

  seq = 0;
  timer: NodeJS.Timeout | null = null;
  lockSec: number | null = null;

  constructor({
    ws,
    streamId,
    tokenId,
    tf = '1m',
    mode = 'price',
    unit = 'usd',
    priceSource = 'best',
    baseUrl,
  }) {
    this.ws = ws;
    this.id = streamId;
    this.tokenId = tokenId;
    this.tf = validTf(tf);
    this.step = TF_STEP[this.tf];
    this.mode = mode;
    this.unit = unit;
    this.priceSource = priceSource;
    this.baseUrl = baseUrl;
  }

  async fetchOhlcvRange(
    fromSec: number,
    toSec: number,
    tf = this.tf,
  ) {
    const url =
      `${this.baseUrl}/tokens/${encodeURIComponent(
        this.tokenId,
      )}/ohlcv` +
      `?tf=${tf}&from=${encodeURIComponent(
        toIso(fromSec),
      )}&to=${encodeURIComponent(
        toIso(toSec),
      )}` +
      `&mode=${this.mode}&unit=${this.unit}&priceSource=${this.priceSource}&fill=prev`;

    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok)
      throw new Error(`HTTP ${res.status} for ${url}`);

    const json = await res.json();
    const raw = Array.isArray(json?.data)
      ? json.data
      : [];
    return raw
      .map((b: any) => ({
        tsSec: Number(
          b.ts_sec ??
            b.ts ??
            b.time ??
            b.bucket_ts ??
            b.bucket ??
            Math.floor(
              Date.parse(
                String(b.ts || b.time),
              ) / 1000,
            ),
        ),
        open: Number(b.open),
        high: Number(b.high),
        low: Number(b.low),
        close: Number(b.close),
        volume: Number(
          b.volume ??
            b.volume_native ??
            0,
        ),
        trades: Number(
          b.trades ??
            b.trade_count ??
            0,
        ),
      }))
      .filter(
        (x: any) =>
          x.tsSec &&
          [x.open, x.high, x.low, x.close].every(
            Number.isFinite,
          ),
      )
      .sort(
        (a: any, b: any) =>
          a.tsSec - b.tsSec,
      );
  }

  async fetch1mRange(fromSec: number, toSec: number) {
    return this.fetchOhlcvRange(
      fromSec,
      toSec,
      '1m',
    );
  }

  aggregateFormingFrom1m(
    bucketStart: number,
    mins: any[],
  ) {
    if (!mins.length) return null;
    const open = mins[0].open;
    const highs = [
      open,
      ...mins.map((m) => m.high),
    ];
    const lows = [
      open,
      ...mins.map((m) => m.low),
    ];
    const close = mins.at(-1).close;
    const volume = mins.reduce(
      (s, m) => s + (m.volume || 0),
      0,
    );
    const trades = mins.reduce(
      (s, m) => s + (m.trades || 0),
      0,
    );
    return {
      tsSec: bucketStart,
      open,
      high: Math.max(...highs),
      low: Math.min(...lows),
      close,
      volume,
      trades,
    };
  }

  async snapshot() {
    const end = nowSec();
    const start =
      end - 200 * this.step;

    let data: any[] = [];
    try {
      data = await this.fetchOhlcvRange(
        start,
        end,
      );
    } catch (e: any) {
      console.error(
        `[ohlcv ${this.tokenId} ${this.tf}] snapshot fetch failed:`,
        e.message,
      );
      data = [];
    }

    const lastClosedStart =
      floor(end, this.step) - this.step;
    this.lockSec = lastClosedStart;

    this.seq += 1;
    send(this.ws, {
      type: 'snapshot.ohlcv',
      streamId: this.id,
      meta: {
        stepSec: this.step,
        priceSource: this.priceSource,
        lockSec: this.lockSec,
      },
      bars: data,
      seq: this.seq,
    });
    console.log(
      `[ohlcv ${this.tokenId} ${this.tf}] snapshot ${data.length} bars, lockSec=${this.lockSec}`,
    );
  }

  async tick() {
    // SAFETY: never poll for 1m – 1m is pure Redis push
    if (this.step === 60) return;

    try {
      const end = nowSec();
      const lastClosedStart =
        floor(end, this.step) - this.step;
      if (
        this.lockSec == null ||
        lastClosedStart > this.lockSec
      )
        this.lockSec = lastClosedStart;

      const tfTailFrom =
        end - 3 * this.step;
      let tfTail: any[] = [];
      try {
        tfTail = await this.fetchOhlcvRange(
          tfTailFrom,
          end,
        );
      } catch (e: any) {
        console.error(
          `[ohlcv ${this.tokenId} ${this.tf}] tick tf fetch failed:`,
          e.message,
        );
      }

      let forming = null;
      if (this.step > 60) {
        const bucketStart = floor(
          end,
          this.step,
        );
        const formingEnd = end - 1;
        try {
          const mins =
            await this.fetch1mRange(
              bucketStart,
              formingEnd,
            );
          forming =
            this.aggregateFormingFrom1m(
              bucketStart,
              mins,
            );
        } catch (e: any) {
          console.error(
            `[ohlcv ${this.tokenId} ${this.tf}] 1m forming fetch failed:`,
            e.message,
          );
        }
      }

      const upserts = [...tfTail];
      if (forming) {
        const i = upserts.findIndex(
          (b) =>
            b.tsSec ===
            forming.tsSec,
        );
        if (i >= 0)
          upserts[i] = forming;
        else upserts.push(forming);
      }

      if (upserts.length) {
        this.seq += 1;
        send(this.ws, {
          type: 'ohlcv.delta',
          streamId: this.id,
          upserts,
          lockSec: this.lockSec,
          seq: this.seq,
        });
      }
    } catch (e) {
      console.error(
        `[ohlcv ${this.tokenId} ${this.tf}] tick error:`,
        e,
      );
    } finally {
      const ms =
        900 + Math.floor(Math.random() * 400);
      if (this.timer)
        clearTimeout(this.timer);
      this.timer = setTimeout(
        () => this.tick(),
        ms,
      );
    }
  }

  async start() {
    try {
      console.log(
        `[ohlcv ${this.tokenId} ${this.tf}] start`,
      );
      await this.snapshot();
    } catch (e) {
      console.error(
        `[ohlcv ${this.tokenId} ${this.tf}] snapshot fatal:`,
        e,
      );
      const end = nowSec();
      const lastClosedStart =
        floor(end, this.step) - this.step;
      this.lockSec = lastClosedStart;
      this.seq += 1;
      send(this.ws, {
        type: 'snapshot.ohlcv',
        streamId: this.id,
        meta: {
          stepSec: this.step,
          priceSource: this.priceSource,
          lockSec: this.lockSec,
        },
        bars: [],
        seq: this.seq,
      });
    } finally {
      // only poll for tf>1m
      if (this.step > 60) {
        this.tick();
      }
    }
  }

  stop() {
    if (this.timer)
      clearTimeout(this.timer);
  }
}

/* ---------- Trades stream (snapshot via REST, live via Redis) ---------- */

class TradesStream {
  ws: WebSocket;
  id: string;
  tokenId: string;
  unit: string;
  baseUrl: string;
  seq = 0;

  constructor({
    ws,
    streamId,
    tokenId,
    unit = 'usd',
    baseUrl,
  }) {
    this.ws = ws;
    this.id = streamId;
    this.tokenId = tokenId;
    this.unit = unit;
    this.baseUrl = baseUrl;
  }

  async fetchRecent(
    limit = 200,
    startIso?: string,
    endIso?: string,
  ) {
    const qs = new URLSearchParams();
    qs.set('tokenId', this.tokenId);
    qs.set('unit', this.unit);
    qs.set('limit', String(limit));
    if (startIso) qs.set('startTime', startIso);
    if (endIso) qs.set('endTime', endIso);
    const url = `${this.baseUrl}/trades/recent?${qs.toString()}`;
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok)
      throw new Error(
        `HTTP ${r.status} for ${url}`,
      );
    const j = await r.json();
    const arr = Array.isArray(j?.data)
      ? j.data
      : [];
    // sort oldest → newest (same as OHLCV)
    arr.sort(
      (a: any, b: any) =>
        Date.parse(a.time) - Date.parse(b.time),
    );
    return arr;
  }

  async snapshot() {
    let items: any[] = [];
    try {
      const now = new Date();
      const past = new Date(
        now.getTime() -
          24 * 3600 * 1000,
      );
      items = await this.fetchRecent(
        200,
        past.toISOString(),
        now.toISOString(),
      );
    } catch (e: any) {
      console.error(
        `[trades ${this.tokenId}] snapshot failed:`,
        e.message,
      );
    }
    this.seq += 1;
    send(this.ws, {
      type: 'snapshot.trades',
      streamId: this.id,
      items,
      seq: this.seq,
    });
  }

  async start() {
    await this.snapshot(); // live updates come from Redis bridge
  }

  stop() {
    // nothing to clear for now
  }
}

/* ---------- Redis → WS bridges ---------- */

function startRedisOhlcvBridge() {
  const sub = newRedisSubscriber();
  sub.subscribe(
    REDIS_OHLCV_CHANNEL,
    (err) => {
      if (err)
        console.error(
          '[ws redis] subscribe error',
          err.message || err,
        );
      else
        console.log(
          '[ws redis] subscribed to',
          REDIS_OHLCV_CHANNEL,
        );
    },
  );
  sub.on('message', (_channel, raw) => {
    let c: any;
    try {
      c = JSON.parse(raw);
    } catch {
      return;
    }
    if (!c || !c.token_id || !c.bucket_start)
      return;
    const tsSec = Math.floor(
      Date.parse(c.bucket_start) /
        1000,
    );
    const upsert = {
      tsSec,
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
      volume: Number(
        c.volume_zig || 0,
      ),
      trades: Number(
        c.trade_count || 0,
      ),
    };
    for (const entry of activeOhlcvStreams) {
      const { ws, streamId, stream } = entry;
      if (
        ws.readyState !== WebSocket.OPEN
      )
        continue;
      if (
        String(stream.tokenId) !==
        String(c.token_id)
      )
        continue;
      if (stream.step !== 60) continue; // 1m only
      stream.seq += 1;
      send(ws, {
        type: 'ohlcv.delta',
        streamId,
        upserts: [upsert],
        lockSec:
          stream.lockSec ??
          floor(
            nowSec(),
            stream.step,
          ) - stream.step,
        seq: stream.seq,
      });
    }
  });
}

function startRedisTradesBridge() {
  const sub = newRedisSubscriber();
  sub.subscribe(REDIS_TRADES_CHANNEL, (err) => {
    if (err) console.error('[ws redis trades] subscribe error', err.message || err);
    else console.log('[ws redis trades] subscribed to', REDIS_TRADES_CHANNEL);
  });

  const classifyByZig = (zigAmount: number | null | undefined): string => {
    const v = typeof zigAmount === 'number' && Number.isFinite(zigAmount) ? zigAmount : 0;
    if (v >= 10_000) return 'whale';
    if (v >= 1_000) return 'shark';
    return 'shrimp';
  };

  sub.on('message', (_channel, raw) => {
    let t: any;
    try {
      t = JSON.parse(raw);
    } catch {
      return;
    }
    if (!t || !t.token_id) return;

    // Normalize + map into the frontend-friendly shape:
    const zigLeg =
      t.zigLegAmount != null
        ? Number(t.zigLegAmount)
        : t.vol_zig != null
        ? Number(t.vol_zig)
        : null;

    const item = {
      // identity
      tokenId: String(t.token_id ?? ''),
      poolId: t.pool_id != null ? String(t.pool_id) : null,

      // timestamp
      time: t.ts || t.time || new Date().toISOString(),

      // chain data
      txHash: t.tx_hash || t.txHash || '',
      pairContract: t.pair_contract || t.pairContract || '',
      signer: t.signer || '',
      direction: t.direction || 'buy',
      is_router: Boolean(t.is_router),

      // asset side info
      offerDenom: t.offer_denom || t.offerDenom || null,
      offerAmountBase:
        t.offer_amount_base != null ? String(t.offer_amount_base) : null,
      offerAmount:
        t.offer_amount != null ? Number(t.offer_amount) : null,

      askDenom: t.ask_denom || t.askDenom || null,
      askAmountBase:
        t.ask_amount_base != null ? String(t.ask_amount_base) : null,
      askAmount:
        t.ask_amount != null ? Number(t.ask_amount) : null,

      returnAmountBase:
        t.return_amount_base != null ? String(t.return_amount_base) : null,
      returnAmount:
        t.return_amount != null ? Number(t.return_amount) : null,

      // price / value
      priceNative:
        t.priceNative != null
          ? Number(t.priceNative)
          : t.price != null
          ? Number(t.price)
          : null,
      priceUsd:
        t.priceUsd != null ? Number(t.priceUsd) : null,
      valueNative:
        t.valueNative != null
          ? Number(t.valueNative)
          : zigLeg != null
          ? zigLeg
          : null,
      valueUsd:
        t.valueUsd != null ? Number(t.valueUsd) : null,
      zigLegAmount: zigLeg,

      // classification
      class: t.class || classifyByZig(zigLeg),
    };

    for (const entry of activeTradeStreams) {
      const { ws, streamId, stream } = entry;
      if (ws.readyState !== WebSocket.OPEN) continue;

      // Filter by token
      if (String(stream.tokenId) !== String(t.token_id)) continue;

      stream.seq += 1;
      send(ws, {
        type: 'trades.append',
        streamId,
        items: [item],
        seq: stream.seq,
      });
    }
  });
}

/* ---------- bootstrap ---------- */

export function startWS(
  httpServer: any,
  { path = '/ws' } = {},
) {
  const wss = new WebSocketServer({
    server: httpServer,
    path,
  });

  // start Redis bridges once
  startRedisOhlcvBridge();
  startRedisTradesBridge();

  wss.on(
    'connection',
    async (ws: WebSocket, req: any) => {
      const proto = String(
        req.headers['x-forwarded-proto'] ||
          '',
      ).toLowerCase();
      const scheme =
        proto === 'https'
          ? 'https'
          : 'http';
      const host =
        req.headers['x-forwarded-host'] ||
        req.headers.host;
      const baseUrl = `${scheme}://${host}`;

      console.log(
        '[ws] client connected from',
        req.socket.remoteAddress,
        'base=',
        baseUrl,
      );
      const streams = new Map<
        string,
        any
      >();

      send(ws, {
        type: 'hello',
        serverTime:
          new Date().toISOString(),
      });

      ws.on('message', async (raw: any) => {
        const msg = safeParse(
          String(raw),
        );
        if (!isObj(msg)) return;

        if (msg.type === 'ping') {
          send(ws, {
            type: 'pong',
            ts:
              msg.ts ||
              Date.now(),
          });
          return;
        }

        if (
          msg.type === 'subscribe' &&
          Array.isArray(msg.streams)
        ) {
          const ack: any[] = [];
          for (const spec of msg.streams) {
            if (!isObj(spec)) continue;
            const kind = String(
              spec.kind || '',
            ).toLowerCase();
            const tokenKey =
              spec.tokenId ||
              spec.token ||
              spec.id;
            if (!tokenKey) {
              send(ws, {
                type: 'error',
                error:
                  'missing tokenId',
              });
              continue;
            }

            let tokenRes;
            try {
              tokenRes =
                await resolveToken(
                  baseUrl,
                  tokenKey,
                );
            } catch (e) {
              console.error(
                '[ws] resolveToken failed:',
                e,
              );
              send(ws, {
                type: 'error',
                error:
                  'cannot resolve token: ' +
                  tokenKey,
              });
              continue;
            }

            const id = newStreamId();
            let inst: any = null;

            if (kind === 'ohlcv') {
              inst = new OhlcvStream({
                ws,
                streamId: id,
                tokenId:
                  tokenRes.tokenId,
                tf: spec.tf || '1m',
                mode:
                  spec.mode ||
                  'price',
                unit:
                  spec.unit ||
                  'usd',
                priceSource:
                  spec.priceSource ||
                  'best',
                baseUrl,
              });
              registerOhlcvStream(
                ws,
                id,
                inst,
              );
            } else if (
              kind === 'trades'
            ) {
              inst = new TradesStream({
                ws,
                streamId: id,
                tokenId:
                  tokenRes.tokenId,
                unit:
                  spec.unit ||
                  'usd',
                baseUrl,
              });
              registerTradeStream(
                ws,
                id,
                inst,
              );
            } else {
              send(ws, {
                type: 'error',
                error:
                  'unknown stream kind: ' +
                  kind,
              });
              continue;
            }

            streams.set(id, inst);
            ack.push({ id, kind });
            inst
              .start()
              .catch(
                (e: any) =>
                  console.error(
                    `[${kind}] start failed:`,
                    e,
                  ),
              );
          }
          send(ws, {
            type: 'subscribed',
            streams: ack,
          });
          return;
        }

        if (
          msg.type === 'unsubscribe' &&
          Array.isArray(msg.streamIds)
        ) {
          for (const id of msg.streamIds) {
            const inst =
              streams.get(id);
            if (inst) {
              inst.stop();
              streams.delete(id);
            }
            unregisterOhlcvStream(id);
            unregisterTradeStream(id);
          }
          send(ws, {
            type: 'unsubscribed',
            streamIds: msg.streamIds,
          });
          return;
        }
      });

      ws.on('error', (e: any) =>
        console.error(
          '[ws] socket error:',
          e?.message || e,
        ),
      );
      ws.on('close', () => {
        for (const [, inst] of streams)
          inst.stop();
        streams.clear();
        unregisterOhlcvBySocket(ws);
        unregisterTradesBySocket(ws);
        console.log(
          '[ws] client closed',
        );
      });
    },
  );

  console.log(`[ws] ready on ${path}`);
  return wss;
}

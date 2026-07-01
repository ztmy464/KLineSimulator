import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CandleCollection } from './CandleCollection.js'
import { generateTrades } from './TradeGenerator.js'
import { TradeReplayer } from './TradeReplayer.js'
import { getSupportedTimeframes } from '../shared/timeframes.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.KLINE_DEMO_API_PORT || 8788)
const HOST = process.env.KLINE_DEMO_API_HOST || '127.0.0.1'
const PRODUCT = 'DEMO-USDC'
const TRADE_FILE = join(__dirname, '..', 'data', 'trades.json')

const candleCollection = new CandleCollection()
const tradeReplayer = new TradeReplayer()
const sseClients = new Set()

getSupportedTimeframes().forEach(timeframe => {
  candleCollection.addProduct(PRODUCT, timeframe)
})

let currentTrades = []
let simulationStatus = {
  product: PRODUCT,
  running: false,
  startTime: null,
  createdAt: null,
  completeAt: null,
  config: null,
  tradeCount: 0,
  emittedTrades: 0
}

function sendJson (res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  })
  res.end(JSON.stringify(payload))
}

function createPayload (type, payload) {
  return JSON.stringify({ type, ...payload })
}

function broadcast (message) {
  const data = `data: ${JSON.stringify(message)}\n\n`
  sseClients.forEach(client => {
    if (
      client.product === message.product &&
      (message.type !== 'candle' || client.timeframe === null || client.timeframe === message.timeframe)
    ) {
      client.res.write(data)
    }
  })
}

function normalizeStartPayload (payload) {
  const startDelayMs = 3000
  const now = Date.now()
  return {
    product: PRODUCT,
    startTime: now + startDelayMs,
    durationMs: Number(payload.durationMs ?? 5 * 60 * 1000),
    intervalMode: payload.intervalMode === 'random' ? 'random' : 'fixed',
    fixedIntervalMs: Number(payload.fixedIntervalMs ?? 1000),
    randomMinIntervalMs: Number(payload.randomMinIntervalMs ?? 400),
    randomMaxIntervalMs: Number(payload.randomMaxIntervalMs ?? 1800),
    basePrice: Number(payload.basePrice ?? 2680),
    baseSize: Number(payload.baseSize ?? 220),
    volatility: Number(payload.volatility ?? 0.02),
    priceDecimals: Number(payload.priceDecimals ?? 2),
    sizeDecimals: Number(payload.sizeDecimals ?? 2)
  }
}

function readTradesFromDisk () {
  try {
    return JSON.parse(readFileSync(TRADE_FILE, 'utf8'))
  } catch {
    return []
  }
}

function startSimulation (settings) {
  tradeReplayer.stop()
  candleCollection.reset()
  getSupportedTimeframes().forEach(timeframe => {
    candleCollection.addProduct(PRODUCT, timeframe, settings.basePrice)
  })
  currentTrades = generateTrades(settings, TRADE_FILE)
  simulationStatus = {
    product: PRODUCT,
    running: true,
    startTime: settings.startTime,
    createdAt: Date.now(),
    completeAt: null,
    config: settings,
    tradeCount: currentTrades.length,
    emittedTrades: 0
  }

  tradeReplayer.start(currentTrades, {
    onTrade: (trade, emittedTrades) => {
      simulationStatus.emittedTrades = emittedTrades
      broadcast({ type: 'trade', product: PRODUCT, trade })
      candleCollection.SetSeriesPrice(trade.product, trade.price, trade.size, trade.timestamp)
    },
    onComplete: emittedTrades => {
      simulationStatus.running = false
      simulationStatus.completeAt = Date.now()
      simulationStatus.emittedTrades = emittedTrades
      broadcast({ type: 'simulationComplete', product: PRODUCT, emittedTrades })
    }
  })
}

function stopSimulation () {
  tradeReplayer.stop()
  simulationStatus.running = false
  simulationStatus.completeAt = Date.now()
}

candleCollection.on('open', payload => {
  broadcast({ type: 'candle', event: 'open', ...payload })
})

candleCollection.on('current', payload => {
  broadcast({ type: 'candle', event: 'current', ...payload })
})

candleCollection.on('close', payload => {
  broadcast({ type: 'candle', event: 'close', ...payload })
})

function parseBody (req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => {
      body += chunk
    })
    req.on('end', () => {
      if (body.length === 0) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(body))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {})
    return
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host}`)

  if (url.pathname === '/api/events') {
    const timeframe = url.searchParams.get('timeframe')
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    })
    res.write(`data: ${createPayload('connected', { product: PRODUCT, timeframe })}\n\n`)
    const client = { res, product: PRODUCT, timeframe }
    sseClients.add(client)
    req.on('close', () => {
      sseClients.delete(client)
    })
    return
  }

  if (url.pathname === '/api/simulation/status' && req.method === 'GET') {
    sendJson(res, 200, {
      ...simulationStatus,
      now: Date.now(),
      availableTimeframes: getSupportedTimeframes()
    })
    return
  }

  if (url.pathname === '/api/trades' && req.method === 'GET') {
    const trades = currentTrades.length > 0 ? currentTrades : readTradesFromDisk()
    sendJson(res, 200, trades)
    return
  }

  if (url.pathname === '/api/candles' && req.method === 'GET') {
    const product = url.searchParams.get('product') ?? PRODUCT
    const timeframe = url.searchParams.get('timeframe') ?? '1m'
    sendJson(res, 200, candleCollection.getCandles(product, timeframe))
    return
  }

  if (url.pathname === '/api/simulation/start' && req.method === 'POST') {
    try {
      const body = await parseBody(req)
      const settings = normalizeStartPayload(body)
      startSimulation(settings)
      sendJson(res, 200, {
        ok: true,
        status: simulationStatus
      })
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error.message })
    }
    return
  }

  if (url.pathname === '/api/simulation/stop' && req.method === 'POST') {
    stopSimulation()
    sendJson(res, 200, { ok: true, status: simulationStatus })
    return
  }

  sendJson(res, 404, { ok: false, error: 'Not found' })
})

server.listen(PORT, HOST, () => {
  console.log(`[demo-api] http://${HOST}:${PORT}`)
})

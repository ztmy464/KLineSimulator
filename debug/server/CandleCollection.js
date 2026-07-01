import { EventEmitter } from 'node:events'
import { getSupportedTimeframes, getTimeframe } from '../shared/timeframes.js'

function createSeriesKey (product, timeframe) {
  return `${product}:${timeframe}`
}

function cloneCandle (candle) {
  return candle === null ? null : { ...candle }
}

function normalizeInitialPrice (initialPrice) {
  if (initialPrice === null || initialPrice === undefined || initialPrice === '') {
    return null
  }
  const parsed = Number(initialPrice)
  return Number.isFinite(parsed) ? parsed : null
}

export class CandleCollection extends EventEmitter {
  constructor () {
    super()
    this._series = new Map()
  }

  addProduct (product, timeframe, initialPrice = null) {
    const key = createSeriesKey(product, timeframe)
    if (!this._series.has(key)) {
      this._series.set(key, {
        product,
        timeframe,
        intervalMs: getTimeframe(timeframe).ms,
        initialPrice: normalizeInitialPrice(initialPrice),
        lastClose: null,
        current: null,
        history: []
      })
      return
    }

    const series = this._series.get(key)
    const normalizedInitialPrice = normalizeInitialPrice(initialPrice)
    if (normalizedInitialPrice !== null) {
      series.initialPrice = normalizedInitialPrice
    }
  }

  reset () {
    this._series.forEach(series => {
      series.lastClose = null
      series.current = null
      series.history = []
    })
  }

  SetSeriesPrice (product, price, size, timestamp, timeframe) {
    const targetTimeframes = timeframe ? [timeframe] : getSupportedTimeframes()
    targetTimeframes.forEach(timeframeKey => {
      const key = createSeriesKey(product, timeframeKey)
      const series = this._series.get(key)
      if (!series) return
      this._updateSeries(series, Number(price), Number(size), Number(timestamp))
    })
  }

  getCandles (product, timeframe) {
    const series = this._series.get(createSeriesKey(product, timeframe))
    if (!series) return []
    return [...series.history, ...(series.current ? [series.current] : [])].map(cloneCandle)
  }

  _updateSeries (series, price, size, timestamp) {
    const bucketTime = Math.floor(timestamp / series.intervalMs) * series.intervalMs
    if (series.current === null) {
      series.current = this._createCandle(series, bucketTime, price, size)
      series.lastClose = series.current.close
      this.emit('open', this._createPayload(series, series.current))
      this.emit('current', this._createPayload(series, series.current))
      return
    }

    if (series.current.timestamp !== bucketTime) {
      this.emit('close', this._createPayload(series, series.current))
      series.lastClose = series.current.close
      series.history.push(series.current)
      series.current = this._createCandle(series, bucketTime, price, size)
      series.lastClose = series.current.close
      this.emit('open', this._createPayload(series, series.current))
      this.emit('current', this._createPayload(series, series.current))
      return
    }

    series.current.high = Math.max(series.current.high, price)
    series.current.low = Math.min(series.current.low, price)
    series.current.close = price
    series.current.volume += size
    series.lastClose = series.current.close
    this.emit('current', this._createPayload(series, series.current))
  }

  _createCandle (series, timestamp, price, size) {
    const open = series.lastClose ?? series.initialPrice ?? price
    return {
      product: series.product,
      timeframe: series.timeframe,
      timestamp,
      open,
      high: Math.max(open, price),
      low: Math.min(open, price),
      close: price,
      volume: size
    }
  }

  _createPayload (series, candle) {
    return {
      product: series.product,
      timeframe: series.timeframe,
      candle: cloneCandle(candle)
    }
  }
}

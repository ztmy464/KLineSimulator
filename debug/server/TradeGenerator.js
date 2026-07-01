import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

function roundNumber (value, decimals) {
  return Number(value.toFixed(decimals))
}

function randomBetween (min, max) {
  return min + Math.random() * (max - min)
}

function randomNormal () {
  let u = 0
  let v = 0
  while (u === 0) u = Math.random()
  while (v === 0) v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function getNextIntervalMs (settings) {
  if (settings.intervalMode === 'fixed') {
    return settings.fixedIntervalMs
  }
  return Math.round(randomBetween(settings.randomMinIntervalMs, settings.randomMaxIntervalMs))
}

export function generateTrades (settings, filePath) {
  const trades = []
  const endTime = settings.startTime + settings.durationMs
  let price = settings.basePrice
  let timestamp = settings.startTime
  let tradeIndex = 0

  while (timestamp <= endTime) {
    const drift = randomBetween(-settings.volatility, settings.volatility) * 0.06
    const shock = randomNormal() * settings.volatility * 0.18
    const jump = Math.random() < 0.04 ? randomNormal() * settings.volatility * 0.9 : 0
    price = Math.max(0.000001, price * (1 + drift + shock + jump))

    const size = Math.max(
      1,
      settings.baseSize * randomBetween(0.45, 1.7) * (1 + Math.abs(shock) * 10)
    )

    trades.push({
      id: `trade-${String(++tradeIndex).padStart(6, '0')}`,
      product: settings.product,
      timestamp,
      price: roundNumber(price, settings.priceDecimals),
      size: roundNumber(size, settings.sizeDecimals),
      side: Math.random() > 0.5 ? 'buy' : 'sell'
    })

    timestamp += getNextIntervalMs(settings)
  }

  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, JSON.stringify(trades, null, 2))

  return trades
}

export class TradeReplayer {
  constructor () {
    this._timeouts = []
    this._running = false
    this._emittedTrades = 0
  }

  start (trades, handlers) {
    this.stop()
    this._running = true
    this._emittedTrades = 0

    trades.forEach((trade, index) => {
      const delay = Math.max(0, trade.timestamp - Date.now())
      const timeoutId = setTimeout(() => {
        if (!this._running) return
        this._emittedTrades += 1
        handlers.onTrade?.(trade, this._emittedTrades)
        if (index === trades.length - 1) {
          this._running = false
          handlers.onComplete?.(this._emittedTrades)
        }
      }, delay)
      this._timeouts.push(timeoutId)
    })
  }

  stop () {
    this._timeouts.forEach(timeoutId => clearTimeout(timeoutId))
    this._timeouts = []
    this._running = false
  }

  isRunning () {
    return this._running
  }

  getEmittedTrades () {
    return this._emittedTrades
  }
}

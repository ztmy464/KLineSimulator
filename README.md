# KLineSimulator

KLineSimulator is a standalone K-line demo project focused on three things:

- simulated trade generation
- trade-to-OHLCV aggregation
- realtime chart playback and timeframe switching

It is used to verify how a stream of trades becomes candles across `5s / 30s / 1m / 5m / 1h`, and how those candles are rendered with volume below the main chart.

## What It Does

The simulator includes:

- a trade generator that creates mock `trades.json`
- a replay service that emits trades according to their own `timestamp`
- a small candle aggregator inspired by `Flippo24/candles` style API naming
- a chart demo built on `KLineChart`

Current candle rules:

- if a timeframe bucket has no trades, no candle is created
- the first candle with trades opens from the initial price
- every later candle with trades opens from the previous candle close
- `high / low / close / volume` are updated from trades inside the bucket

## Project Structure

```txt
debug/
  index.html                demo page
  main.js                   chart bootstrap and controls
  style.css                 demo styles
  k线图流程说明.md           short Chinese flow notes
  shared/
    timeframes.js           shared timeframe config
  server/
    server.js               HTTP + SSE demo API
    TradeGenerator.js       mock trade generation
    TradeReplayer.js        timestamp-based replay
    CandleCollection.js     OHLCV aggregation
  data/
    trades.json             generated mock trades
```

## Run

Install dependencies:

```bash
pnpm install
```

Start the chart page:

```bash
pnpm debug
```

Start the demo API:

```bash
pnpm demo:api
```

Default local addresses:

- chart page: `http://127.0.0.1:3007/`
- demo API: `http://127.0.0.1:8788/`

## Data Flow

```txt
Start Simulation
-> generate mock trades
-> delay 3s
-> replay each trade by trade.timestamp
-> aggregate into OHLCV candles
-> push candle updates by SSE
-> chart fetches history and updates in realtime
```

## Notes

- This project is for simulation and visualization, not production market data.
- The aggregation logic uses `trade.timestamp`, not local receive time.
- The chart supports fast testing of different replay intervals and timeframe windows.

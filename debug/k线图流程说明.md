# K 线图流程说明

这套模拟 K 线图 demo 只分 4 个核心部分：

1. `trade` 生成器  
文件: [TradeGenerator.js](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/server/TradeGenerator.js>)

2. `trade` replay 推送器  
文件: [TradeReplayer.js](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/server/TradeReplayer.js>)

3. OHLCV 聚合器  
文件: [CandleCollection.js](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/server/CandleCollection.js>)

4. KLineChart 前端展示  
文件: [main.js](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/main.js>)  
页面: [index.html](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/index.html>)

## 核心流程

```text
前端点击 Start Simulation
-> 后端生成 trades.json
-> 后端等待 startTime
-> 后端按 trade.timestamp 逐条 replay trade
-> 聚合器把逐笔 trade 聚合成 OHLCV
-> 后端推送 candle 更新
-> 前端 KLineChart 接收 OHLCV 并更新 K 线 + VOL
```

## 数据传输流程

### 1. 前端 -> 后端: 启动模拟

前端调用：

```http
POST /api/simulation/start
```

发送示例：

```json
{
  "durationMs": 300000,
  "basePrice": 2680,
  "baseSize": 220,
  "volatility": 0.02,
  "intervalMode": "fixed",
  "fixedIntervalMs": 1000,
  "randomMinIntervalMs": 400,
  "randomMaxIntervalMs": 1800
}
```

### 2. 后端生成 trade 数据

生成后的 `trade` 格式：

```json
{
  "id": "trade-000001",
  "product": "DEMO-USDC",
  "timestamp": 1782699000209,
  "price": 2668.93,
  "size": 270.09,
  "side": "buy"
}
```

关键字段：

- `timestamp`: 这笔 trade 的回放时间，单位毫秒
- `price`: 成交价
- `size`: 成交量

### 3. replay 推送 trade

后端按每条 `trade.timestamp` 调度推送：

```text
delay = trade.timestamp - Date.now()
```

推送时会同时：

1. 发出 `trade` 事件
2. 把 trade 喂给聚合器

### 4. 聚合成 OHLCV

聚合器输入的是逐笔 trade：

```json
{
  "timestamp": 1782699000209,
  "price": 2668.93,
  "size": 270.09
}
```

聚合后的 candle 格式：

```json
{
  "product": "DEMO-USDC",
  "timeframe": "1m",
  "timestamp": 1782699000000,
  "open": 2668.93,
  "high": 2674.98,
  "low": 2651.24,
  "close": 2674.98,
  "volume": 954.68
}
```

关键字段：

- `timestamp`: 当前 K 线桶起始时间
- `open / high / low / close`: K 线价格
- `volume`: 当前桶内所有 trade 的 `size` 累加

### 5. 后端 -> 前端: 推送 candle

后端通过 SSE 推送：

```json
{
  "type": "candle",
  "event": "current",
  "product": "DEMO-USDC",
  "timeframe": "1m",
  "candle": {
    "timestamp": 1782699000000,
    "open": 2668.93,
    "high": 2674.98,
    "low": 2651.24,
    "close": 2674.98,
    "volume": 954.68
  }
}
```

### 6. 前端 KLineChart 展示

前端获取历史 candles：

```http
GET /api/candles?product=DEMO-USDC&timeframe=1m
```

前端订阅实时更新：

```http
GET /api/events?product=DEMO-USDC&timeframe=1m
```

KLineChart 接收的数据核心格式就是：

```json
{
  "timestamp": 1782699000000,
  "open": 2668.93,
  "high": 2674.98,
  "low": 2651.24,
  "close": 2674.98,
  "volume": 954.68
}
```

## 关键点

1. replay 的推送时间由真实时钟驱动，但聚合分桶只使用 `trade.timestamp`
2. KLineChart 不接收原始 trade，只接收已经聚合好的 OHLCV
3. 当前支持的周期在 [timeframes.js](</C:/1_IDEA/web3 Tour/projects/works/pump frontend/KLineChart/debug/shared/timeframes.js>)：
   - `30s`
   - `1m`
   - `5m`
   - `1h`

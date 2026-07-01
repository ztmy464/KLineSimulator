export const TIMEFRAME_ITEMS = [
  { key: '5s', label: '5s', ms: 5 * 1000, period: { span: 5, type: 'second' } },
  { key: '30s', label: '30s', ms: 30 * 1000, period: { span: 30, type: 'second' } },
  { key: '1m', label: '1m', ms: 60 * 1000, period: { span: 1, type: 'minute' } },
  { key: '5m', label: '5m', ms: 5 * 60 * 1000, period: { span: 5, type: 'minute' } },
  { key: '1h', label: '1h', ms: 60 * 60 * 1000, period: { span: 1, type: 'hour' } }
]

const timeframeByKey = new Map(TIMEFRAME_ITEMS.map(item => [item.key, item]))

export function getTimeframe (key) {
  return timeframeByKey.get(key) ?? timeframeByKey.get('1m')
}

export function periodToTimeframeKey (period) {
  return (
    TIMEFRAME_ITEMS.find(item => item.period.span === period?.span && item.period.type === period?.type)?.key ??
    '1m'
  )
}

export function getSupportedTimeframes () {
  return TIMEFRAME_ITEMS.map(item => item.key)
}

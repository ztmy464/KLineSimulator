import { dispose, init } from '../src/index.ts'
import { TIMEFRAME_ITEMS, periodToTimeframeKey, getTimeframe } from './shared/timeframes.js'

const API_BASE_URL = 'http://127.0.0.1:8788'
const PRODUCT = 'DEMO-USDC'

const chartDom = document.getElementById('chart')
const startButton = document.getElementById('start-simulation')
const stopButton = document.getElementById('stop-simulation')
const openSettingsButton = document.getElementById('open-settings')
const closeSettingsButton = document.getElementById('close-settings')
const simulationStateEl = document.getElementById('simulation-state')
const simulationCountdownEl = document.getElementById('simulation-countdown')
const tradeProgressEl = document.getElementById('trade-progress')
const settingsModal = document.getElementById('settings-modal')
const settingsForm = document.getElementById('settings-form')

let chart = null
let activeTimeframeKey = '1m'
let statusTimer = null
let latestStatus = null

const settings = {
  durationMinutes: 5,
  basePrice: 2680,
  baseSize: 220,
  volatility: 0.02,
  intervalMode: 'fixed',
  fixedIntervalMs: 1000,
  randomMinIntervalMs: 400,
  randomMaxIntervalMs: 1800
}

function createDataLoader () {
  let eventSource = null

  return {
    getBars: async ({ period, callback }) => {
      const timeframe = periodToTimeframeKey(period)
      const response = await fetch(`${API_BASE_URL}/api/candles?product=${PRODUCT}&timeframe=${timeframe}`)
      const candles = await response.json()
      callback(candles, { forward: false, backward: false })
    },
    subscribeBar: ({ period, callback }) => {
      const timeframe = periodToTimeframeKey(period)
      if (eventSource !== null) {
        eventSource.close()
      }
      eventSource = new EventSource(`${API_BASE_URL}/api/events?product=${PRODUCT}&timeframe=${timeframe}`)
      eventSource.onmessage = event => {
        const message = JSON.parse(event.data)
        if (message.type === 'candle' && message.timeframe === timeframe) {
          callback(message.candle)
        }
      }
    },
    unsubscribeBar: () => {
      if (eventSource !== null) {
        eventSource.close()
        eventSource = null
      }
    }
  }
}

function setActivePeriodButton () {
  document.querySelectorAll('#period-switcher button').forEach(button => {
    button.classList.toggle('active', button.dataset.period === activeTimeframeKey)
  })
}

function mountChart () {
  if (chartDom === null) return
  dispose(chartDom)
  chart = init(chartDom, {
    layout: {
      basicParams: {
        paneMinHeight: 120,
        yAxisPosition: 'right'
      },
      panes: [
        {
          type: 'candle',
          content: ['MA'],
          options: { order: Number.MIN_SAFE_INTEGER }
        },
        {
          type: 'indicator',
          content: ['VOL'],
          options: { order: 10 }
        },
        { type: 'xAxis', options: { order: 9 } }
      ]
    }
  })

  chart.setSymbol({ ticker: PRODUCT, pricePrecision: 2, volumePrecision: 2 })
  chart.setStyles({
    grid: {
      horizontal: {
        color: 'rgba(255, 255, 255, 0.10)'
      },
      vertical: {
        color: 'rgba(255, 255, 255, 0.08)'
      }
    },
    candle: {
      tooltip: {
        title: {
          show: false
        }
      }
    },
    indicator: {
      tooltip: {
        showRule: 'none'
      }
    }
  })
  chart.setDataLoader(createDataLoader())
  chart.setPeriod(getTimeframe(activeTimeframeKey).period)
}

function switchPeriod (periodKey) {
  if (chart === null || activeTimeframeKey === periodKey) return
  activeTimeframeKey = periodKey
  setActivePeriodButton()
  chart.setPeriod(getTimeframe(periodKey).period)
}

function openSettingsModal () {
  document.body.classList.add('modal-open')
  settingsModal.classList.remove('hidden')
}

function closeSettingsModal () {
  document.body.classList.remove('modal-open')
  settingsModal.classList.add('hidden')
}

function syncSettingsForm () {
  settingsForm.elements.durationMinutes.value = settings.durationMinutes
  settingsForm.elements.basePrice.value = settings.basePrice
  settingsForm.elements.baseSize.value = settings.baseSize
  settingsForm.elements.volatility.value = settings.volatility
  settingsForm.elements.intervalMode.value = settings.intervalMode
  settingsForm.elements.fixedIntervalMs.value = settings.fixedIntervalMs
  settingsForm.elements.randomMinIntervalMs.value = settings.randomMinIntervalMs
  settingsForm.elements.randomMaxIntervalMs.value = settings.randomMaxIntervalMs
  updateIntervalModeVisibility(settings.intervalMode)
}

function updateIntervalModeVisibility (mode) {
  document.querySelectorAll('[data-mode="fixed"]').forEach(node => {
    node.classList.toggle('hidden', mode !== 'fixed')
  })
  document.querySelectorAll('[data-mode="random"]').forEach(node => {
    node.classList.toggle('hidden', mode !== 'random')
  })
}

function getCountdownText (status) {
  if (status?.running !== true || status.startTime === null) {
    return 'No pending start'
  }
  const diff = status.startTime - Date.now()
  if (diff <= 0) {
    return 'Replay in progress'
  }
  return `Starts in ${(diff / 1000).toFixed(1)}s`
}

function renderStatus (status) {
  latestStatus = status
  simulationStateEl.textContent = status.running ? 'Running' : 'Idle'
  simulationCountdownEl.textContent = getCountdownText(status)
  tradeProgressEl.textContent = `${status.emittedTrades} / ${status.tradeCount} trades`
}

async function fetchStatus () {
  const response = await fetch(`${API_BASE_URL}/api/simulation/status`)
  const status = await response.json()
  renderStatus(status)
}

async function startSimulation () {
  const payload = {
    durationMs: Number(settings.durationMinutes) * 60 * 1000,
    basePrice: Number(settings.basePrice),
    baseSize: Number(settings.baseSize),
    volatility: Number(settings.volatility),
    intervalMode: settings.intervalMode,
    fixedIntervalMs: Number(settings.fixedIntervalMs),
    randomMinIntervalMs: Number(settings.randomMinIntervalMs),
    randomMaxIntervalMs: Number(settings.randomMaxIntervalMs)
  }

  const response = await fetch(`${API_BASE_URL}/api/simulation/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  const result = await response.json()
  renderStatus(result.status)
  chart?.resetData()
}

async function stopSimulation () {
  const response = await fetch(`${API_BASE_URL}/api/simulation/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  })
  const result = await response.json()
  renderStatus(result.status)
}

function bindToolbar () {
  document.querySelectorAll('#period-switcher button').forEach(button => {
    button.addEventListener('click', () => {
      switchPeriod(button.dataset.period)
    })
  })

  startButton.addEventListener('click', () => {
    startSimulation().catch(error => {
      console.error('Failed to start simulation', error)
    })
  })

  stopButton.addEventListener('click', () => {
    stopSimulation().catch(error => {
      console.error('Failed to stop simulation', error)
    })
  })

  openSettingsButton.addEventListener('click', openSettingsModal)
  closeSettingsButton.addEventListener('click', closeSettingsModal)
  settingsModal.addEventListener('click', event => {
    if (event.target === settingsModal) {
      closeSettingsModal()
    }
  })

  settingsForm.elements.intervalMode.addEventListener('change', event => {
    updateIntervalModeVisibility(event.target.value)
  })

  settingsForm.addEventListener('submit', event => {
    event.preventDefault()
    settings.durationMinutes = Number(settingsForm.elements.durationMinutes.value)
    settings.basePrice = Number(settingsForm.elements.basePrice.value)
    settings.baseSize = Number(settingsForm.elements.baseSize.value)
    settings.volatility = Number(settingsForm.elements.volatility.value)
    settings.intervalMode = settingsForm.elements.intervalMode.value
    settings.fixedIntervalMs = Number(settingsForm.elements.fixedIntervalMs.value)
    settings.randomMinIntervalMs = Number(settingsForm.elements.randomMinIntervalMs.value)
    settings.randomMaxIntervalMs = Number(settingsForm.elements.randomMaxIntervalMs.value)
    closeSettingsModal()
  })

  setActivePeriodButton()
  syncSettingsForm()
}

function startStatusPolling () {
  if (statusTimer !== null) {
    window.clearInterval(statusTimer)
  }
  fetchStatus().catch(error => {
    console.error('Failed to fetch simulation status', error)
  })
  statusTimer = window.setInterval(() => {
    fetchStatus().catch(error => {
      console.error('Failed to fetch simulation status', error)
    })
    if (latestStatus !== null) {
      simulationCountdownEl.textContent = getCountdownText(latestStatus)
    }
  }, 1000)
}

window.addEventListener('beforeunload', () => {
  if (statusTimer !== null) {
    window.clearInterval(statusTimer)
  }
  if (chartDom !== null) {
    dispose(chartDom)
  }
})

bindToolbar()
mountChart()
startStatusPolling()

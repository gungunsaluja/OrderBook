'use strict'

const ExchangeNode = require('./Node')

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : undefined
const GRAPE = process.env.GRAPE || 'http://127.0.0.1:30001'
const INTERVAL = process.env.INTERVAL ? parseInt(process.env.INTERVAL, 10) : 2000

const node = new ExchangeNode({ grapeUrl: GRAPE, port: PORT })

function randomOrder () {
  const type = Math.random() > 0.5 ? 'buy' : 'sell'
  const price = Math.floor(90 + Math.random() * 21) // 90-110
  const quantity = Math.floor(1 + Math.random() * 10) // 1-10
  return { type, price, quantity }
}

function printBook () {
  const snap = node.getBookSnapshot()
  console.log(`\n[Node ${node.id}] --- Order Book ---`)
  console.log('  BIDS (buy):')
  if (snap.bids.length === 0) console.log('    (empty)')
  snap.bids.slice(0, 5).forEach(b => {
    console.log(`    ${b.quantity}@${b.price} [${b.id.slice(0, 8)}]`)
  })
  console.log('  ASKS (sell):')
  if (snap.asks.length === 0) console.log('    (empty)')
  snap.asks.slice(0, 5).forEach(a => {
    console.log(`    ${a.quantity}@${a.price} [${a.id.slice(0, 8)}]`)
  })
  console.log('')
}

// Wait for DHT registration before submitting orders
setTimeout(() => {
  console.log(`[Node ${node.id}] Starting order submission (every ${INTERVAL}ms)...\n`)

  setInterval(() => {
    const order = randomOrder()
    node.submitOrder(order)
    printBook()
  }, INTERVAL)
}, 2000)

process.on('SIGINT', () => {
  console.log(`\n[Node ${node.id}] Shutting down...`)
  node.stop()
  process.exit(0)
})

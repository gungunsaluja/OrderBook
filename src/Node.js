'use strict'

const { PeerRPCServer, PeerRPCClient } = require('grenache-nodejs-http')
const Link = require('grenache-nodejs-link')
const { v4: uuidv4 } = require('uuid')
const OrderBook = require('./OrderBook')
const OrderMatcher = require('./OrderMatcher')

const SERVICE_NAME = 'orderbook_service'
const SEEN_ORDER_TTL_MS = 5 * 60 * 1000

class ExchangeNode {
  constructor ({ grapeUrl, port }) {
    this.id = uuidv4().slice(0, 8)
    this.port = port || 1024 + Math.floor(Math.random() * 1000)
    this.orderBook = new OrderBook()
    this.matcher = new OrderMatcher()
    this.seenOrders = new Map()

    this.link = new Link({ grape: grapeUrl || 'http://127.0.0.1:30001' })
    this.link.start()

    this.server = new PeerRPCServer(this.link, { timeout: 300000 })
    this.server.init()

    this.service = this.server.transport('server')
    this.service.listen(this.port)
    this.service.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`[Node ${this.id}] Port ${this.port} already in use. Set a different PORT env var.`)
        process.exit(1)
      }
      console.error(`[Node ${this.id}] Server error:`, err.message)
    })

    this.client = new PeerRPCClient(this.link, {})
    this.client.init()

    this._setupRequestHandler()
    this._startAnnouncing()
    this._startSeenOrdersEviction()

    console.log(`[Node ${this.id}] Started on port ${this.port}`)
  }

  submitOrder ({ type, price, quantity }) {
    const order = {
      id: uuidv4(),
      type,
      price,
      quantity,
      clientId: this.id,
      timestamp: Date.now()
    }

    console.log(`[Node ${this.id}] Submitting order: ${order.type} ${order.quantity}@${order.price} (${order.id.slice(0, 8)})`)

    this._markSeen(order.id)

    const { fills, remainder } = this.matcher.match(order, this.orderBook)

    if (fills.length > 0) {
      console.log(`[Node ${this.id}] Filled ${fills.length} trade(s):`)
      fills.forEach(f => {
        console.log(`  ${f.quantity}@${f.price}`)
      })
    }

    if (remainder) {
      this.orderBook.addOrder(remainder)
      console.log(`[Node ${this.id}] Remainder added to book: ${remainder.quantity}@${remainder.price}`)
    }


    if (remainder) {
      this._broadcast(remainder)
    }

    return { fills, remainder }
  }

  _setupRequestHandler () {
    this.service.on('request', (rid, key, payload, handler) => {
      if (key !== SERVICE_NAME) {
        handler.reply(null, { ok: false, reason: 'unknown service' })
        return
      }

      const order = payload

      if (this._hasSeen(order.id)) {
        handler.reply(null, { ok: true, duplicate: true })
        return
      }

      this._markSeen(order.id)

      console.log(`[Node ${this.id}] Received order from peer: ${order.type} ${order.quantity}@${order.price} (${order.id.slice(0, 8)})`)

      const { fills, remainder } = this.matcher.match(order, this.orderBook)

      if (fills.length > 0) {
        console.log(`[Node ${this.id}] Matched ${fills.length} trade(s) from peer order:`)
        fills.forEach(f => {
          console.log(`  ${f.quantity}@${f.price}`)
        })
      }

      if (remainder) {
        this.orderBook.addOrder(remainder)
      }

      handler.reply(null, { ok: true, fills: fills.length })
    })
  }

  _hasSeen (id) {
    const exp = this.seenOrders.get(id)
    if (exp === undefined) return false
    if (Date.now() > exp) {
      this.seenOrders.delete(id)
      return false
    }
    return true
  }

  _markSeen (id) {
    this.seenOrders.set(id, Date.now() + SEEN_ORDER_TTL_MS)
  }

  _startAnnouncing () {
    this._announceInterval = setInterval(() => {
      this.link.announce(SERVICE_NAME, this.service.port, {})
    }, 1000)
  }

  _startSeenOrdersEviction () {
    // Sweep expired entries every minute to keep the map bounded
    this._evictionInterval = setInterval(() => {
      const now = Date.now()
      for (const [id, exp] of this.seenOrders) {
        if (now > exp) this.seenOrders.delete(id)
      }
    }, 60 * 1000)
  }

  _broadcast (order) {
    this.client.map(SERVICE_NAME, order, { timeout: 5000 }, (err, results) => {
      if (err) {
        if (err.message && err.message.includes('ERR_GRAPE_LOOKUP_EMPTY')) {
          return // no other peers yet
        }
        console.error(`[Node ${this.id}] Broadcast error:`, err.message)
        return
      }
      const acks = (results || []).filter(r => r && r.ok && !r.duplicate)
      if (acks.length > 0) {
        console.log(`[Node ${this.id}] Order broadcast acknowledged by ${acks.length} peer(s)`)
      }
    })
  }

  getBookSnapshot () {
    return this.orderBook.getSnapshot()
  }

  stop () {
    clearInterval(this._announceInterval)
    clearInterval(this._evictionInterval)
    try { this.service.close() } catch (_) {}
    this.link.stop()
  }
}

module.exports = ExchangeNode
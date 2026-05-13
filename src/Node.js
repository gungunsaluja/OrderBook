'use strict'

const { PeerRPCServer, PeerRPCClient } = require('grenache-nodejs-http')
const Link = require('grenache-nodejs-link')
const { v4: uuidv4 } = require('uuid')
const OrderBook = require('./OrderBook')
const OrderMatcher = require('./OrderMatcher')

const SERVICE_NAME = 'orderbook_service'

class ExchangeNode {
  constructor ({ grapeUrl, port }) {
    this.id = uuidv4().slice(0, 8)
    this.port = port || 1024 + Math.floor(Math.random() * 1000)
    this.orderBook = new OrderBook()
    this.matcher = new OrderMatcher()
    this.seenOrders = new Set()

    this.link = new Link({ grape: grapeUrl || 'http://127.0.0.1:30001' })
    this.link.start()

    this.server = new PeerRPCServer(this.link, { timeout: 300000 })
    this.server.init()

    this.service = this.server.transport('server')
    this.service.listen(this.port)

    this.client = new PeerRPCClient(this.link, {})
    this.client.init()

    this._setupRequestHandler()
    this._startAnnouncing()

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

    this.seenOrders.add(order.id)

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

    this._broadcast(order)

    return { fills, remainder }
  }

  _setupRequestHandler () {
    this.service.on('request', (rid, key, payload, handler) => {
      if (key !== SERVICE_NAME) {
        handler.reply(null, { ok: false, reason: 'unknown service' })
        return
      }

      const order = payload

      if (this.seenOrders.has(order.id)) {
        handler.reply(null, { ok: true, duplicate: true })
        return
      }

      this.seenOrders.add(order.id)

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

  _startAnnouncing () {
    this._announceInterval = setInterval(() => {
      this.link.announce(SERVICE_NAME, this.service.port, {})
    }, 1000)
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
    this.link.stop()
  }
}

module.exports = ExchangeNode

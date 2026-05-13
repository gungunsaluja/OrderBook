'use strict'

class OrderBook {
  constructor () {
    this.bids = [] // buy orders, sorted descending by price (best bid first)
    this.asks = [] // sell orders, sorted ascending by price (best ask first)
  }

  addOrder (order) {
    if (order.type === 'buy') {
      this._insertSorted(this.bids, order, (a, b) => {
        if (b.price !== a.price) return b.price - a.price
        return a.timestamp - b.timestamp
      })
    } else {
      this._insertSorted(this.asks, order, (a, b) => {
        if (a.price !== b.price) return a.price - b.price
        return a.timestamp - b.timestamp
      })
    }
  }

  removeOrder (id) {
    this.bids = this.bids.filter(o => o.id !== id)
    this.asks = this.asks.filter(o => o.id !== id)
  }

  getBestBid () {
    return this.bids[0] || null
  }

  getBestAsk () {
    return this.asks[0] || null
  }

  getSnapshot () {
    return {
      bids: this.bids.map(o => ({ id: o.id, price: o.price, quantity: o.quantity })),
      asks: this.asks.map(o => ({ id: o.id, price: o.price, quantity: o.quantity }))
    }
  }

  _insertSorted (arr, order, comparator) {
    let lo = 0
    let hi = arr.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (comparator(arr[mid], order) <= 0) {
        lo = mid + 1
      } else {
        hi = mid
      }
    }
    arr.splice(lo, 0, order)
  }
}

module.exports = OrderBook

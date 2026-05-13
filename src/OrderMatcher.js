'use strict'

class OrderMatcher {
  /**
   * Attempts to match an incoming order against the orderbook.
   * Returns { fills, remainder } where remainder is null if fully filled.
   */
  match (incomingOrder, orderBook) {
    const fills = []
    let remaining = { ...incomingOrder }

    if (remaining.type === 'buy') {
      while (remaining.quantity > 0 && orderBook.asks.length > 0) {
        const bestAsk = orderBook.asks[0]
        if (bestAsk.price > remaining.price) break

        const fillQty = Math.min(remaining.quantity, bestAsk.quantity)
        fills.push({
          buyOrderId: remaining.id,
          sellOrderId: bestAsk.id,
          price: bestAsk.price,
          quantity: fillQty
        })

        remaining.quantity -= fillQty
        bestAsk.quantity -= fillQty

        if (bestAsk.quantity <= 0) {
          orderBook.asks.shift()
        }
      }
    } else {
      while (remaining.quantity > 0 && orderBook.bids.length > 0) {
        const bestBid = orderBook.bids[0]
        if (bestBid.price < remaining.price) break

        const fillQty = Math.min(remaining.quantity, bestBid.quantity)
        fills.push({
          buyOrderId: bestBid.id,
          sellOrderId: remaining.id,
          price: bestBid.price,
          quantity: fillQty
        })

        remaining.quantity -= fillQty
        bestBid.quantity -= fillQty

        if (bestBid.quantity <= 0) {
          orderBook.bids.shift()
        }
      }
    }

    const remainder = remaining.quantity > 0 ? remaining : null
    return { fills, remainder }
  }
}

module.exports = OrderMatcher

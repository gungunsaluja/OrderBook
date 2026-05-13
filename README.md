# Distributed P2P Exchange

A simplified distributed exchange built with Node.js and Grenache. Each client runs its own orderbook instance, submits orders locally, and propagates them to all peers via the Grenache DHT network.

## Prerequisites

- Node.js v16+
- npm

## Setup

### 1. Install Grenache Grape globally

```bash
npm i -g grenache-grape
```

### 2. Boot two Grape DHT nodes (in separate terminals)

```bash
grape --dp 20001 --aph 30001 --bn '127.0.0.1:20002'
grape --dp 20002 --aph 40001 --bn '127.0.0.1:20001'
```

### 3. Install project dependencies

```bash
npm install
```

## Running

Open multiple terminals and start a client in each one. Each client is an independent exchange node with its own orderbook:

```bash
# Terminal 1
node src/client.js

# Terminal 2
PORT=2050 node src/client.js

# Terminal 3
PORT=3050 node src/client.js
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | random (1024-2023) | Port for the RPC server |
| `GRAPE` | `http://127.0.0.1:30001` | Grape node URL to connect to |
| `INTERVAL` | `2000` | Milliseconds between order submissions |

## Architecture

- **OrderBook** — Maintains sorted bid (buy, descending price) and ask (sell, ascending price) arrays with price-time priority.
- **OrderMatcher** — Walks the opposite side of the book for incoming orders, fills at the best available price, supports partial fills.
- **ExchangeNode** — Wraps Grenache RPC server + client. Announces on the DHT, handles incoming peer orders with deduplication, broadcasts local orders via `peer.map`.
- **client.js** — Entry point that creates a node and submits random orders periodically.

### Order Flow

1. Client submits a buy/sell order locally
2. The order is matched against the local orderbook (fills logged, remainder added to book)
3. The order is broadcast to all peers via Grenache `map` RPC
4. Each peer deduplicates by order ID, matches against its own book, and stores any remainder

## Known Limitations

| Limitation | Potential Fix |
|---|---|
| No global ordering — each node matches independently, books can diverge | Central sequencer or CRDT-based orderbook |
| `peer.map` fan-out can cause duplicate fills across nodes | Designate a leader per order or use a consensus round |
| No persistence — restart loses all state | Redis / LevelDB snapshot |
| No authentication — any node can forge orders | Sign orders with node keypair |
| Race conditions on simultaneous cross-matching orders | Lock-step matching with a distributed lock or single-writer model |

## License

MIT

// docs/specs/orders R5, R6 (S8): the orders store keeps a tick on screen while it saves, whatever order the
// server's answers arrive in. Realtime can report the change before the RPC itself answers.
import './helpers.js'
import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'

const DAY = '2026-12-04'
globalThis.location = /** @type {Location} */ ({ hash: `#/?date=${DAY}`, pathname: '/' })
const { OrdersStore } = await import('../src/orders/store.js')

const at = `${DAY}T00:15:00Z`
const row = (delivered) => ({ id: 'o1', customer_name: 'Honey', delivery_date: DAY, delivered, delivered_at: null,
  created_at: at, order_lines: [{ id: 'l1', op: 'add', quantity: 5, requested_quantity: 5, message: '', placed_at: at }] })

/** A backend whose RPC answers only when the test says so; the server state is `server.delivered`. */
function fakeBackend() {
  const server = { delivered: false, answer: () => {} }
  const backend = /** @type {any} */ ({
    listOrders: async () => [row(server.delivered)],
    rpc: () => new Promise((resolve) => { server.answer = () => resolve(null) }),
    onOrdersChange: () => () => {},
  })
  return { server, backend }
}

describe('a background refresh while a tick is saving (R4.3, R6.5)', () => {
  beforeEach(() => localStorage.clear())

  it('Given a tick the server has not confirmed yet, When Realtime triggers a refresh first, Then the order never shows unticked', async () => {
    const { server, backend } = fakeBackend()
    const store = new OrdersStore(backend)
    store.online = true
    await store.load() // the day is on screen, and in the cache, unticked
    /** @type {boolean[]} */
    const shown = []
    store.addEventListener('change', () => shown.push(store.list[0].delivered))

    const tick = store.toggle('o1')
    server.delivered = true // committed: Realtime reports it before the RPC's own answer arrives
    await store.load(false)
    server.answer()
    await tick

    assert.deepEqual(shown.filter((d) => !d), [], `shown: ${shown}`)
    assert.equal(store.list[0].delivered, true)
  })

  it('Given the day is on screen, When a background refresh fails, Then the list stays and no error shows', async () => {
    const { backend } = fakeBackend()
    const store = new OrdersStore(backend)
    await store.load()
    backend.listOrders = async () => { throw new Error('offline') }
    await store.load(false)
    assert.equal(store.error, null)
    assert.equal(store.list.length, 1)
  })

  it('Given a day that failed to load with nothing cached, When a background refresh fails too, Then the error and Retry stay; once one succeeds, Then the day shows', async () => {
    const { backend } = fakeBackend()
    const listOrders = backend.listOrders
    backend.listOrders = async () => { throw new Error('offline') }
    const store = new OrdersStore(backend)
    await store.load()
    assert.equal(store.error, 'orders.loadFailed')
    await store.load(false) // the tab came back, still offline
    assert.equal(store.error, 'orders.loadFailed')
    backend.listOrders = listOrders
    await store.load(false)
    assert.equal(store.error, null)
    assert.equal(store.list.length, 1)
  })
})

import { describe } from 'vitest'
import { fullHandTest } from './playout.testkit'

describe('full hand', () => fullHandTest('two', 'medium', 4))

// A remote caller gets its own unmodified public data. No current tab, no review log, no writes.
import { Desk } from '../desk.js'
import { readActions } from '../site-actions.js'
export function registerActions(actions) {
  for (const action of readActions(new Desk(), true)) actions.register(action)
}

import { callSiteBucket, type Caller } from './model'

// A resolved handwritten chain records each wrapper declaration and its nested
// invocation in traversal order. The last invocation is the transport location.
export function manualLocation(caller: Caller) {
  if (callSiteBucket(caller) !== 'manual') return
  const location = caller.via.at(-1) ?? caller.location
  return { location, id: location.path + ':' + location.line }
}

import raw from '@/generated/openapi-history.json?raw'
import type { Archive } from './history'
export const archive: Archive = JSON.parse(raw)

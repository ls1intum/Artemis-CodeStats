import {
  callSiteBucket,
  type Caller,
  type Snapshot,
  type SourceLocation,
} from './model'
import { actionFor } from './plan'

export function traceGroups(callers: Caller[]) {
  const byLine = new Map<string, { location: SourceLocation; count: number }>()
  for (const c of callers) {
    if (callSiteBucket(c) !== 'unresolved') continue
    const location = c.via.at(-1) ?? c.location
    const key = location.path + ':' + location.line
    const g = byLine.get(key) ?? { location, count: 0 }
    g.count++
    byLine.set(key, g)
  }
  return [...byLine.values()].sort(
    (a, b) =>
      b.count - a.count || a.location.path.localeCompare(b.location.path),
  )
}

type Review = {
  title: string
  description: string
  locations: SourceLocation[]
  ids: string[]
  modules: string[]
}
const presentation =
  'GET /api/assessment/courses/{courseId}/presentation-assessments'
const handlers = new Map([
  [presentation + '/assessors', 'searchPresentationAssessors'],
  [presentation + '/{assessmentId}/rubric', 'getPresentationRubric'],
  [
    presentation + '/{assessmentId}/instances/{instanceId}/ratings',
    'getPresentationRubricRatings',
  ],
])

// Each note is conditional on the evidence it explains. Source-specific interpretations
// also require the collector's exact file digest, so edits withdraw the annotation.
export function reviewedCases(snapshot: Snapshot, moduleId?: string) {
  const reviews: Review[] = []
  const ops = new Map(snapshot.operations.map((o) => [o.id, o]))
  const pending = snapshot.callers.filter(
    (c) => callSiteBucket(c) === 'unresolved',
  )
  const checked = (path: string) => snapshot.reviewedSources?.includes(path)
  const gaps = snapshot.operations.filter(
    (o) =>
      handlers.has(o.id) &&
      o.adoption.state === 'manual' &&
      o.generatedTransport.state === 'missing' &&
      actionFor(o, snapshot.applicationScan) === 'inspect' &&
      o.variants.some((v) =>
        v.handler.symbol?.endsWith(
          '.PresentationAssessmentResource.' + handlers.get(o.id),
        ),
      ),
  )
  if (gaps.length)
    reviews.push({
      title: 'Presentation assessments',
      modules: ['assessment'],
      ids: gaps.map((o) => o.id),
      locations: [],
      description:
        'These GET handlers have handwritten callers. Their package is scanned, but the committed application contract and generated client omit them. Compare the raw specification with the published one before expanding the scan.',
    })
  const builders = new Map<
    string,
    { ids: Set<string>; location: SourceLocation }
  >()
  for (const c of pending) {
    if (c.review?.kind !== 'helper') continue
    const { operationId, helper } = c.review
    if (
      !checked(helper.path) ||
      ops.get(operationId)?.adoption.state !== 'incomplete-analysis'
    )
      continue
    const group = builders.get(helper.path) ?? {
      ids: new Set<string>(),
      location: helper,
    }
    group.ids.add(operationId)
    builders.set(helper.path, group)
  }
  for (const [path, g] of builders) {
    const home = path.endsWith('/course-home.service.ts')
    if (!home && !path.endsWith('/exercise-variant-group.service.ts')) continue
    reviews.push({
      title: home ? 'Course home requests' : 'Exercise variant groups',
      description: home
        ? 'The private URL builder inserts a numeric course ID. Check the optional date and paging parameters when switching these calls.'
        : 'The private URL builder inserts the course ID. The service also converts dates in both directions. Preserve that conversion when switching callers.',
      modules: [home ? 'course' : 'exercise'],
      ids: [...g.ids].sort(),
      locations: [g.location],
    })
  }
  const anchors = traceGroups(pending)
  const notes = [
    {
      path: 'communication/service/course-conversations.service.ts',
      line: 283,
      modules: ['communication'],
      ids: [
        'GET /api/communication/courses/{courseId}/conversations',
        'GET /api/communication/courses/{courseId}/unread-messages',
      ],
      title: 'Conversation retries',
      description:
        'The retry helper invokes a callback. Both underlying requests already have matched web callers. Review this wrapper once before counting any additional work.',
    },
    {
      path: 'communication/service/post.service.ts',
      line: 92,
      modules: ['communication', 'plagiarism'],
      ids: [
        'GET /api/communication/courses/{courseId}/messages',
        'GET /api/plagiarism/courses/{courseId}/posts',
      ],
      title: 'Posts and messages',
      description:
        'The conversation filter selects between two server owners. Confirm both paths before replacing this shared GET.',
    },
    {
      path: 'atlas/shared/services/course-competency.service.ts',
      line: 83,
      modules: ['atlas'],
      ids: ['GET /api/atlas/courses/{courseId}/course-competencies'],
      title: 'Course competencies',
      description:
        'The conditional suffix only changes the filter query parameter. Both branches use the same path. Preserve the optional filter.',
    },
  ]
  for (const n of notes) {
    const path = 'src/main/webapp/app/' + n.path
    const line = anchors.find(
      (g) => g.location.path === path && g.location.line === n.line,
    )
    if (!line || !checked(path) || !n.ids.every((id) => ops.has(id))) continue
    if (
      n.line === 283 &&
      !n.ids.every((id) => ops.get(id)?.adoption.state === 'manual')
    )
      continue
    reviews.push({
      ...n,
      locations: [line.location],
      title: n.title + ' · ' + line.count + ' traces',
    })
  }
  const identity =
    'DELETE /api/tutorialgroup/courses/{courseId}/tutorial-groups/{tutorialGroupId}/deregister/{studentLogin}'
  const handler = snapshot.diagnostics.find(
    (d) =>
      d.stage === 'server' &&
      d.reason.includes('Constants.LOGIN_REGEX') &&
      d.evidence?.some((l) =>
        l.symbol?.endsWith('TutorialGroupResource.deregisterStudent'),
      ),
  )?.evidence?.[0]
  const method = snapshot.generatedMethods.find(
    (m) =>
      m.symbol === 'TutorialGroupApi.deregisterStudent' &&
      m.identities?.some(
        (i) =>
          i.method + ' ' + i.path === identity &&
          i.specification.state === 'present',
      ),
  )
  const caller = pending.find(
    (c) =>
      c.transport === 'generated' &&
      method &&
      c.generatedMethodId === method.id,
  )
  if (
    !ops.has(identity) &&
    handler &&
    checked(handler.path) &&
    caller &&
    method
  )
    reviews.push({
      title: 'Tutorial group deregistration',
      description:
        'The generated client and specification agree. The controller builds the student login constraint from a constant. The inventory cannot parse that constraint, so this route stays outside the totals.',
      locations: [caller.location, method.location, handler],
      modules: ['tutorialgroup'],
      ids: [],
    })
  return reviews.filter((r) => !moduleId || r.modules.includes(moduleId))
}

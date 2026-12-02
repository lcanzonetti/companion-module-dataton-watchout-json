/**
 * Countdown handling for WATCHOUT 7 Marker cues with "Count Down" / "Count Up" enabled.
 *
 * Data source: the `timelineCountdowns` event of the /v2/sse stream.
 * Behaviour observed in a capture from a real Director (2026-12-01):
 *  - sent about 10 times per second while at least one timeline is running;
 *  - every message is the FULL list of active countdowns on all timelines (not a diff),
 *    and an empty array means that nothing is counting;
 *  - entry: { timelineId, timelineName, cueId, cueName, delta, status };
 *  - delta (ms): negative = time left until the marker, positive = time since the marker;
 *  - status is lower case ('pre' and 'reached' observed). Dataton's docs list
 *    Pre, Last10, Last5, Reached, so the value is normalised case-insensitively;
 *  - a Count Up marker shows up as status 'reached' with a growing positive delta;
 *  - a paused timeline stays in the list with a frozen delta; a stopped one is removed.
 *
 * State kept on the instance:
 *  - instance.countdowns:     { [timelineId]: entry } the one countdown shown per timeline
 *  - instance.countdownCues:  { ['timelineId/cueId']: entry } every active countdown, for per-cue variables
 *  - instance.countdownVarCache: last value sent for each countdown-related variable, so that the
 *    10 Hz stream only reaches Companion when the displayed text actually changes (about once a second).
 *    The same change detection drives the 'timelineCountdownValue' feedback re-check.
 */

const PHASES = ['pre', 'last10', 'last5', 'reached']

/**
 * Normalises Watchout's status to one of PHASES.
 * If the status is missing or unknown (e.g. a different spelling in another WO7 build), the phase is
 * derived from delta with the thresholds the names imply (10 s and 5 s before the marker).
 * @param {*} status - status as received ('pre', 'Last10', ...)
 * @param {number} delta - ms relative to the marker
 * @returns {string} 'pre' | 'last10' | 'last5' | 'reached'
 */
function normalizePhase(status, delta) {
	const s = typeof status === 'string' ? status.toLowerCase().replace(/[^a-z0-9]/g, '') : ''
	if (PHASES.includes(s)) return s
	if (delta >= 0) return 'reached'
	if (delta > -5000) return 'last5'
	if (delta > -10000) return 'last10'
	return 'pre'
}

/**
 * Formats a countdown delta for display.
 * Before the marker the remaining time is rounded UP, like a countdown clock, so the display reads
 * -0:01 during the last second and 0:00 exactly when the marker is reached.
 * After the marker (count up / overrun) the elapsed time is rounded DOWN, like a stopwatch.
 * @param {number} delta - ms relative to the marker
 * @returns {string} e.g. '-1:59', '0:07', '1:02:03'
 */
function formatCountdown(delta) {
	if (typeof delta !== 'number' || !isFinite(delta)) return ''
	const negative = delta < 0
	const totalSeconds = negative ? Math.ceil(-delta / 1000) : Math.floor(delta / 1000)
	const hours = Math.floor(totalSeconds / 3600)
	const minutes = Math.floor((totalSeconds % 3600) / 60)
	const seconds = totalSeconds % 60
	const pad = (n) => n.toString().padStart(2, '0')
	const body = hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
	return negative ? `-${body}` : body
}

/**
 * Chooses which countdown to show when a timeline has more than one.
 * A countdown still running towards its marker wins over one already reached, and among those
 * the one closest to its marker wins. If all are reached, the most recently reached one wins.
 * (Only one countdown per timeline was present in the capture, so this rule is a design choice.)
 * @param {Array<Object>} entries - normalised entries of one timeline
 * @returns {Object|undefined}
 */
function pickActive(entries) {
	let best
	for (const e of entries) {
		if (!best) {
			best = e
			continue
		}
		const pending = e.phase !== 'reached'
		const bestPending = best.phase !== 'reached'
		if (pending !== bestPending) {
			if (pending) best = e
		} else if (pending ? e.delta > best.delta : e.delta < best.delta) {
			best = e
		}
	}
	return best
}

/** Variable ids, kept in one place so variables.js, presets and HELP stay consistent. */
const timelineVarId = (timelineId) => `timeline_${timelineId}_countdown`
const timelinePhaseVarId = (timelineId) => `timeline_${timelineId}_countdown_status`
const cueVarId = (timelineId, cueId) => `timeline_${timelineId}_cue_${cueId}`

/**
 * Name of a cue as known from the show, used to restore the per-cue variable when its countdown ends.
 * Per-cue variables are only defined for named cues (see variables.js).
 * @returns {string|undefined}
 */
function cueName(instance, timelineId, cueId) {
	const cue = instance.show?.timelines?.[timelineId]?.cues?.[cueId]
	return cue && cue.name ? cue.name : undefined
}

/**
 * Current values of all countdown-related variables for the timelines in the show,
 * plus the per-cue variables of cues that are counting right now.
 * Used by variables.js so the 10 s show poll writes the live countdown instead of overwriting it.
 * @param {Object} instance - module instance
 * @returns {Object} variableId -> value
 */
function getCountdownVariableValues(instance) {
	const values = {}
	const timelines = instance.show?.timelines || {}
	for (const id of Object.keys(timelines)) {
		const active = instance.countdowns[id]
		values[timelineVarId(id)] = active ? formatCountdown(active.delta) : ''
		values[timelinePhaseVarId(id)] = active ? active.phase : ''
	}
	for (const entry of Object.values(instance.countdownCues)) {
		if (cueName(instance, entry.timelineId, entry.cueId) !== undefined) {
			values[cueVarId(entry.timelineId, entry.cueId)] = formatCountdown(entry.delta)
		}
	}
	return values
}

/**
 * Processes one `timelineCountdowns` message (or [] to clear everything).
 * Updates state, sends only the variables whose displayed value changed, and re-checks the
 * countdown feedback only when a timeline's phase changed (or a countdown appeared/disappeared).
 * @param {Object} instance - module instance
 * @param {Array<Object>} list - value of the event
 */
function updateCountdowns(instance, list) {
	const byTimeline = {}
	const byCue = {}
	for (const c of Array.isArray(list) ? list : []) {
		if (!c || c.timelineId === undefined || c.timelineId === null || typeof c.delta !== 'number') continue
		const entry = {
			timelineId: String(c.timelineId),
			cueId: String(c.cueId),
			delta: c.delta,
			phase: normalizePhase(c.status, c.delta),
		}
		if (!byTimeline[entry.timelineId]) byTimeline[entry.timelineId] = []
		byTimeline[entry.timelineId].push(entry)
		byCue[`${entry.timelineId}/${entry.cueId}`] = entry
	}

	const active = {}
	for (const id of Object.keys(byTimeline)) active[id] = pickActive(byTimeline[id])

	const previousActive = instance.countdowns
	const previousCues = instance.countdownCues
	instance.countdowns = active
	instance.countdownCues = byCue

	const values = {}
	let phaseChanged = false
	for (const id of new Set([...Object.keys(previousActive), ...Object.keys(active)])) {
		const now = active[id]
		values[timelineVarId(id)] = now ? formatCountdown(now.delta) : ''
		values[timelinePhaseVarId(id)] = now ? now.phase : ''
		if ((previousActive[id] && previousActive[id].phase) !== (now && now.phase)) phaseChanged = true
	}
	for (const key of new Set([...Object.keys(previousCues), ...Object.keys(byCue)])) {
		const entry = byCue[key] || previousCues[key]
		const name = cueName(instance, entry.timelineId, entry.cueId)
		if (name === undefined) continue // no per-cue variable is defined for unnamed cues
		// While counting show the time, afterwards go back to the cue name (as before countdowns existed)
		values[cueVarId(entry.timelineId, entry.cueId)] = byCue[key] ? formatCountdown(entry.delta) : name
	}

	const changed = {}
	let timeChanged = false
	for (const [id, value] of Object.entries(values)) {
		if (instance.countdownVarCache[id] !== value) {
			changed[id] = value
			instance.countdownVarCache[id] = value
			if (id.endsWith('_countdown')) timeChanged = true
		}
	}
	if (Object.keys(changed).length > 0) instance.setVariableValues(changed)
	if (phaseChanged) instance.checkFeedbacks('timelineCountdownColors')
	// The value feedback shows the same text as timeline_<id>_countdown: re-check it only when that
	// text changes (about once a second), not on every 10 Hz message.
	if (timeChanged) instance.checkFeedbacks('timelineCountdownValue')
}

module.exports = {
	PHASES,
	normalizePhase,
	formatCountdown,
	pickActive,
	updateCountdowns,
	getCountdownVariableValues,
	timelineVarId,
	timelinePhaseVarId,
}

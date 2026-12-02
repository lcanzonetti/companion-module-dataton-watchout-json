const { InstanceBase, Regex, runEntrypoint, InstanceStatus } = require('@companion-module/base')
const UpgradeScripts = require('./upgrades.js')
const { EventSource } = require('eventsource')
const { getActions } = require('./actions')
const { getPresets } = require('./presets')
const UpdateFeedbacks = require('./feedbacks.js')
const { createVariableDefinitions, setDynamicVariables } = require('./variables.js')
const { updateCountdowns } = require('./countdowns.js')

/**
 * Main module instance for the Companion Watchout integration.
 * Handles initialization, API communication, SSE, polling, and state management.
 * @class
 * @extends InstanceBase
 */
class ModuleInstance extends InstanceBase {
	/**
	 * @constructor
	 * @param {*} internal - Internal instance object from Companion
	 */
	constructor(internal) {
		super(internal)

		// Initialize properties with default values
		this.show = { timelines: {}, hosts: {} }
		this.snapshots = { presets: {} }
		this.cueSets = {}
		this.baseUrl = ''
		this.sseUrl = ''
		this.playbackStatus = []
		// True once the first playbackState message of the current SSE connection has arrived.
		// Watchout sends the state of ALL timelines in that first message, then only the ones that change.
		this.playbackSnapshotReceived = false
		this.mediaPresetsActive = []
		// Countdown state (see countdowns.js)
		this.countdowns = {}
		this.countdownCues = {}
		this.countdownVarCache = {}
		// Fingerprint of the show structure the action/feedback/preset definitions were last built from
		this.structureSignature = null
		this.CHOICES_TIMELINES = []
		this.CHOICES_CUES = []
		this.CHOICES_SNAPSHOTS = []
		this.CHOICES_CUESETS = []
		this.pollingShowInfo = null
		this.apiReachable = false
		this.initRequestId = 0
		this.connected = false
		this.es = null
	}
	/**
	 * Main function to setup the SSE stream and this.parser.
	 * Reads the SSE stream and feeds data to the parser.
	 * @async
	 * @param {string} url - The SSE endpoint URL.
	 * @returns {Promise<void>}
	 */
	readSSEStream = (url) => {
		this.log('debug', `Starting SSE stream: ${url}`)

		// Close existing connection
		if (this.es) {
			this.es.close()
			this.es = null
		}

		try {
			const eventSource = new EventSource(url)
			this.es = eventSource

			eventSource.onopen = () => {
				if (this.es !== eventSource) return

				this.log('debug', 'SSE connection opened')
				this.connected = true
				// A new connection starts with a full state message again
				this.playbackSnapshotReceived = false
				this.updateStatus(InstanceStatus.Ok, 'Connected via SSE')
			}

			eventSource.onmessage = (event) => {
				if (this.es !== eventSource) return
				this.onParse({ type: 'event', data: event.data })
			}

			eventSource.onerror = (err) => {
				if (this.es !== eventSource) return

				const message = err.message || 'Connection failed'
				const readyState = eventSource.readyState
				const wasConnected = this.connected

				this.connected = false
				this.playbackSnapshotReceived = false

				// Countdowns only arrive through SSE: without it the last values would freeze on the buttons
				updateCountdowns(this, [])

				if (readyState === EventSource.CONNECTING) {
					this.log(wasConnected ? 'warn' : 'debug', `SSE reconnecting: ${message}`)

					if (this.apiReachable) {
						this.updateStatus(InstanceStatus.Ok, 'Connected (SSE reconnecting)')
					} else {
						this.updateStatus(InstanceStatus.Connecting, 'SSE reconnecting...')
					}
					return
				}

				this.log('error', `SSE error: ${message}`)
				this.es = null

				if (this.apiReachable) {
					this.updateStatus(InstanceStatus.Ok, 'Connected (polling only)')
				} else {
					this.updateStatus(InstanceStatus.ConnectionFailure, 'SSE connection closed')
				}
			}
		} catch (error) {
			this.log('error', `Failed to create SSE connection: ${error.message}`)
			this.updateStatus(InstanceStatus.UnknownError, 'SSE Setup Failed')
		}
	}

	/**
	 * Checks if an object is empty (has no keys).
	 * @param {Object} obj - The object to check.
	 * @returns {boolean} True if the object is empty, false otherwise.
	 */
	isObjEmpty(obj) {
		return Object.keys(obj).length === 0
	}

	/**
	 * Fast conversion of milliseconds to time format (hh:mm:ss or mm:ss)
	 * @param {number} ms - Milliseconds to convert
	 * @returns {string} Formatted time string
	 */
	msToTime(ms) {
		const isNegative = ms < 0
		const absMs = Math.abs(ms)
		const totalSeconds = Math.floor(absMs / 1000)
		const hours = Math.floor(totalSeconds / 3600)
		const minutes = Math.floor((totalSeconds % 3600) / 60)
		const seconds = totalSeconds % 60

		let timeStr
		if (hours > 0) {
			timeStr = `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
		} else {
			timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`
		}

		return isNegative ? `-${timeStr}` : timeStr
	}

	/**
	 * Initialization of the module.
	 * Sets up API URLs, loads show info, and starts SSE and polling.
	 * @param {*} config - Module configuration object.
	 * @returns {Promise<void>}
	 */
	async init(config) {
		const initRequestId = ++this.initRequestId

		this.config = config
		this.updateStatus(InstanceStatus.Connecting, 'Initializing...')

		if (!this.config.host || this.config.host.trim() === '') {
			this.updateStatus(InstanceStatus.BadConfig, 'No host configured')
			return
		}

		this.baseUrl = `http://${this.config.host}:3019/v0`
		this.sseUrl = `http://${this.config.host}:3019/v2/sse`

		// Get base show info to load timelines
		createVariableDefinitions(this) // export variable definitions

		this.updateStatus(InstanceStatus.Connecting, 'Ready to connect...')

		this.getShowInfo()
			.then(() => {
				if (this.initRequestId !== initRequestId) {
					this.log('debug', 'Discarding stale initialization result')
					return
				}

				this.log('debug', 'Show info loaded successfully')
				this.refreshDefinitions(true)
				this.updateVariables()

				// Now that we have the show info, we can start the SSE stream
				this.readSSEStream(this.sseUrl)

				// Start polling for show info updates (timeline structure changes)
				this.startPollingShowInfo()
				this.updateStatus(InstanceStatus.Ok, 'Connected')
			})
			.catch((e) => {
				if (this.initRequestId !== initRequestId) {
					this.log('debug', `Ignoring stale initialization error: ${e.message}`)
					return
				}

				this.log('error', `Error while getting showInfo: ${e.message}`)
				this.updateStatus(InstanceStatus.UnknownError, `Connection failed: ${e.message}`)
			})
	}

	/**
	 * Get a readable stream from a SSE endpoint.
	 * @async
	 * @param {string} url - The SSE endpoint URL.
	 * @returns {Promise<ReadableStream>} The response body as a readable stream.
	 * @throws {Error} If the fetch request fails.
	 */
	getReadableStream = async (url) => {
		const response = await fetch(url)
		if (!response.ok) {
			throw new Error(`HTTP error! status: ${response.status}`)
		}
		return response.body // ReadableStream
	}

	/**
	 * Updates the local playbackStatus array with timelines from the given array.
	 * @param {Array<Object>} timelines - Array of timeline objects to update.
	 */
	updateTimelinesFromArray(timelines) {
		timelines.forEach((timeline) => {
			const timelineIndex = this.playbackStatus.findIndex((t) => t.id === timeline.id)
			if (timelineIndex > -1) {
				this.playbackStatus[timelineIndex] = timeline
			} else {
				this.playbackStatus.push(timeline)
			}
		})
	}

	/**
	 * Playback status of a timeline: 'run', 'pause' or 'stop', or undefined if not known.
	 *
	 * Watchout's /v2/sse stream sends the state of every timeline once when the connection opens,
	 * then only the timelines whose state changes. A timeline created after that first message
	 * therefore never appears until it is played. If it exists in the show but not in the state
	 * received since the connection opened, it cannot have changed state, so it is stopped.
	 * Without the first full message (SSE down), its state stays unknown.
	 * @param {string} timelineId - Watchout timeline ID
	 * @returns {string|undefined}
	 */
	getTimelineStatus(timelineId) {
		const timeline = this.playbackStatus.find((t) => t.id === timelineId)
		if (timeline && timeline.playbackStatus !== undefined && timeline.playbackStatus !== null) {
			return timeline.playbackStatus.toString()
		}
		if (this.playbackSnapshotReceived && this.show && this.show.timelines && this.show.timelines[timelineId]) {
			return 'stop'
		}
		return undefined
	}

	/**
	 * Handles SSE parse events.
	 * Updates state and variables based on event kind.
	 * @param {*} event - The SSE event object.
	 */
	onParse = (event) => {
		if (event.type !== 'event') {
			return
		}

		try {
			const collectedData = JSON.parse(event.data)
			switch (collectedData.kind) {
				case 'timelineCountdowns':
					// Full list of active countdowns, about 10x per second, e.g.
					// [{"timelineId":"12","timelineName":"DEMO Vibes","cueId":"5","cueName":null,"delta":-16475,"status":"pre"}]
					updateCountdowns(this, collectedData.value)
					break

				case 'playbackState':
					// update heartbeat variable
					if (collectedData.value && collectedData.value.clockTime) {
						const date = new Date(collectedData.value.clockTime)
						this.setVariableValues({
							heartbeat: date.toString(),
						})
					}

					if (collectedData.value && collectedData.value.timelines) {
						this.updateTimelinesFromArray(collectedData.value.timelines)
						this.playbackSnapshotReceived = true
						this.checkFeedbacks('timeLineState', 'timelineStateColors')
					}
					break

				case 'reconnect-interval':
					this.log('debug', `Reconnect interval: ${JSON.stringify(collectedData)}`)
					break

				case 'showRevision':
					this.log('debug', `Show revision: ${collectedData.value?.revision || 'unknown'}`)
					break

				case 'inputs':
					this.log('debug', 'Inputs updated')
					break

				case 'cueVisibility':
					this.log('debug', 'Cue visibility changed')
					break

				case 'mediaPresetsChange':
					this.log('debug', 'Media presets changed')
					break

				case 'mediaPresetsActive':
					if (collectedData.value) {
						this.mediaPresetsActive = collectedData.value
						this.log('debug', `Media presets active: ${JSON.stringify(this.mediaPresetsActive)}`)
						this.checkFeedbacks('mediaPresetActive')
					}
					break

				default:
					this.log('debug', `Unhandled SSE event kind: ${collectedData.kind}`)
					break
			}
		} catch (error) {
			this.log('error', `Failed to parse SSE event: ${error.message}`)
		}
	}

	/**
	 * Starts polling the show info at a regular interval.
	 * @returns {void}
	 */
	async startPollingShowInfo() {
		if (this.pollingShowInfo !== undefined) clearInterval(this.pollingShowInfo)

		this.pollingShowInfo = setInterval(async () => {
			try {
				const previousCueSets = JSON.stringify(this.cueSets)
				await this.getShowInfo()

				if (!this.connected && !this.es && this.sseUrl) {
					this.log('debug', 'Retrying SSE connection after successful API poll')
					this.readSSEStream(this.sseUrl)
				}

				// Rebuild actions, feedbacks and presets only when the show structure changed
				// (timelines/cues added, removed or renamed, cue sets, media presets).
				// Before, feedbacks were never rebuilt here, so their dropdowns kept the
				// timeline list from connection start until the connection was restarted.
				if (this.refreshDefinitions(false)) {
					this.log('info', 'Show structure changed: actions, feedbacks and presets updated')
					// Forget the state of deleted timelines (Watchout reuses IDs), and re-evaluate the
					// state feedbacks: new timelines are now known to the show, so they resolve to 'stop'.
					this.playbackStatus = this.playbackStatus.filter((t) => this.show.timelines[t.id] !== undefined)
					this.checkFeedbacks('timeLineState', 'timelineStateColors')
				}
				this.updateVariables()

				// The cue set state is only read by this poll (it is not in the SSE stream)
				if (JSON.stringify(this.cueSets) !== previousCueSets) {
					this.checkFeedbacks('cueSetActive')
				}
			} catch (error) {
				this.log('debug', `Polling show info failed: ${error.message}`)
			}
		}, 10000) // Poll every 10 seconds instead of 5 to reduce load
	}

	/**
	 * Get the timeline state from the API and update local state.
	 * @async
	 * @returns {Promise<void>}
	 */
	getTimeLineState = async () => {
		try {
			const response = await fetch(`${this.baseUrl}/state`, { method: 'GET' })
			let resultData = await response.json()
			this.updateTimelinesFromArray(resultData.value.timelines)
			let clockTime = resultData.clockTime
			let date = new Date(clockTime) // create Date object
			this.setVariableValues({
				heartbeat: date.toString(),
			})
			this.checkFeedbacks('timeLineState', 'timelineStateColors')
		} catch (e) {
			this.log('error', `API heartbeat Request failed (${e.message})`)
			this.updateStatus(InstanceStatus.UnknownError, e.code)
		}
	}

	/**
	 * Get the show info from the API and update local state.
	 * @async
	 * @returns {Promise<void>}
	 */
	getShowInfo = async () => {
		try {
			const response = await fetch(`${this.baseUrl}/show`, { method: 'GET' })

			if (!response.ok) {
				throw new Error(`HTTP ${response.status}: ${response.statusText}`)
			}

			const resultData = await response.json()
			this.apiReachable = true

			// Validate response structure
			if (!resultData.show || !resultData.show.timelines) {
				throw new Error('Invalid response structure from show endpoint')
			}
			// console.log('Show info received:', JSON.stringify(resultData))
			this.show = resultData.show
			this.snapshots = resultData.mediaPresets || { presets: {} }

			// // Log timeline data structure for debugging
			// if (this.show.timelines) {
			// 	this.log('info', 'Timeline data received from Watchout:')
			// 	this.log('info', JSON.stringify(this.show.timelines, null, 2))
			// }

			// Set variables safely
			this.setVariableValues({
				director: this.show.hosts?.director || 'Unknown',
				asset_manager: this.show.hosts?.asset_manager || 'Unknown',
				show_name: resultData.showName || 'Unknown',
			})

			// Get cue sets
			try {
				const response2 = await fetch(`${this.baseUrl}/cue-group-state/by-name`, { method: 'GET' })
				if (response2.ok) {
					const resultData2 = await response2.json()
					this.cueSets = resultData2 || {}
				} else {
					this.log('warn', `Cue groups not available: ${response2.statusText}`)
					this.cueSets = {}
				}
			} catch (cueError) {
				this.log('warn', `Failed to get cue groups: ${cueError.message}`)
				this.cueSets = {}
			}
		} catch (e) {
			this.apiReachable = false
			this.log('error', `API ShowInfo Request failed: ${e.message}`)
			this.updateStatus(InstanceStatus.UnknownError, `Show info failed: ${e.message}`)
			throw e
		}
	}

	/**
	 * Called when the module is destroyed.
	 * Cleans up SSE connection and polling intervals.
	 * @async
	 * @returns {Promise<void>}
	 */
	async destroy() {
		this.log('debug', 'Destroying module')
		this.initRequestId++

		// Clean up SSE connection
		if (this.es) {
			this.es.close()
			this.es = null
		}

		// Clean up polling interval
		if (this.pollingShowInfo) {
			clearInterval(this.pollingShowInfo)
			this.pollingShowInfo = null
		}

		this.connected = false
	}

	/**
	 * Called when the module configuration is updated.
	 * Resets connections and reloads show info.
	 * @async
	 * @param {*} config - The updated configuration object.
	 * @returns {Promise<void>}
	 */
	async configUpdated(config) {
		this.log('debug', `Config updated: ${JSON.stringify(config)}`)
		this.initRequestId++
		this.config = config

		// Clean up existing connections
		if (this.es) {
			this.es.close()
			this.es = null
		}

		if (this.pollingShowInfo) {
			clearInterval(this.pollingShowInfo)
			this.pollingShowInfo = null
		}

		// Reset connection state
		this.connected = false
		updateCountdowns(this, [])

		// Re-initialize with new config
		await this.init(config)
	}

	/**
	 * Returns the configuration fields for the web config UI.
	 * @returns {Array<Object>} Array of config field definitions.
	 */
	getConfigFields() {
		return [
			{
				type: 'static-text',
				id: 'info',
				width: 12,
				label: 'Input Variables',
				value:
					'To use the Send Input actions, you must set the Key field in the variable properties in Watchout Producer.',
			},
			{
				type: 'textinput',
				id: 'host',
				label: 'Director IP',
				width: 8,
				regex: Regex.IP,
			},
			{
				type: 'checkbox',
				id: 'sortTimelines',
				label: 'Sort timelines on name',
				width: 8,
				default: false,
			},
			{
				type: 'dropdown',
				id: 'defaultToggleBehavior',
				label: 'Default toggle behavior',
				width: 8,
				default: 'play',
				choices: [
					{ id: 'play', label: 'Play (default when timeline is stopped)' },
					{ id: 'pause', label: 'Pause (default when timeline is stopped)' },
				],
			},
		]
	}

	/**
	 * Get sorted timelines based on configuration
	 * @returns {Array} Array of timeline objects with id and name properties
	 */
	getSortedTimelines() {
		const timelines = []

		// Collect all timelines
		if (this.show && this.show.timelines && typeof this.show.timelines === 'object') {
			for (const key in this.show.timelines) {
				if (Object.hasOwnProperty.call(this.show.timelines, key)) {
					const timeline = this.show.timelines[key]
					if (timeline && timeline.name) {
						timelines.push({ id: key, name: timeline.name, data: timeline })
					}
				}
			}
		}

		// Sort based on configuration
		if (this.config.sortTimelines) {
			// Sort by name when config enabled
			timelines.sort((a, b) => a.name.localeCompare(b.name))
		} else {
			// Default: Sort by ID to preserve Watchout's order
			timelines.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
		}

		return timelines
	}

	/**
	 * Fingerprint of everything the action, feedback and preset definitions are built from:
	 * timelines (in display order, which also reflects the "sort on name" option), their cues,
	 * cue set names and media presets. Runtime state (playback, active cue set variant) is
	 * deliberately left out, so it does not trigger rebuilds.
	 * @returns {string}
	 */
	getStructureSignature() {
		return JSON.stringify({
			timelines: this.getSortedTimelines().map((t) => [t.id, t.name, t.data.cues || null]),
			cueSets: Object.keys(this.cueSets || {}).sort(),
			mediaPresets: (this.snapshots && this.snapshots.presets) || null,
		})
	}

	/**
	 * Rebuilds action, feedback and preset definitions if the show structure changed since the last build.
	 * Order matters: updateActions() fills the CHOICES_* lists that the feedback dropdowns use.
	 * @param {boolean} force - rebuild even if nothing changed (connection start / config change)
	 * @returns {boolean} true if the definitions were rebuilt
	 */
	refreshDefinitions(force) {
		const signature = this.getStructureSignature()
		if (!force && signature === this.structureSignature) return false
		this.structureSignature = signature
		this.updateActions()
		this.updateFeedbacks()
		this.updatePresets()
		return true
	}

	/**
	 * Updates the action definitions for the module.
	 * @returns {void}
	 */
	updateActions() {
		this.setActionDefinitions(getActions(this))
	}

	/**
	 * Updates the preset definitions for the module.
	 * @returns {void}
	 */
	updatePresets() {
		this.setPresetDefinitions(getPresets(this))
	}

	/**
	 * Updates the feedback definitions for the module.
	 * @returns {void}
	 */
	updateFeedbacks() {
		UpdateFeedbacks(this)
	}

	/**
	 * Updates the variable definitions and values for the module.
	 * @returns {void}
	 */
	updateVariables() {
		setDynamicVariables(this)
	}
}

runEntrypoint(ModuleInstance, UpgradeScripts)

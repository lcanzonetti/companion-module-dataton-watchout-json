const { combineRgb } = require('@companion-module/base')

/**
 * Default colours for the combined timeline state feedback.
 * They match the colours already used by this module's timeline presets
 * (green = running, yellow = paused, blue = stopped), so buttons built with the
 * new feedback look the same as the ones built with the old boolean feedbacks.
 * Note: the WO6 module used red for "stopped"; change the default here if you prefer that.
 * Exported (see bottom of file) so presets.js uses the same values instead of repeating them.
 */
const TIMELINE_STATE_COLORS = {
	run: { fg: combineRgb(255, 255, 255), bg: combineRgb(0, 204, 0) },
	pause: { fg: combineRgb(0, 0, 0), bg: combineRgb(255, 255, 0) },
	stop: { fg: combineRgb(255, 255, 255), bg: combineRgb(0, 0, 204) },
}

/**
 * Looks up the last known playback status of a timeline.
 * Watchout 7 reports the status as a string: 'run', 'pause' or 'stop'.
 * @param {Object} instance - The module instance object.
 * @param {string} timelineId - The Watchout timeline ID.
 * @returns {string|undefined} The status, or undefined if no state has been received for this timeline yet.
 */
const getTimelineStatus = (instance, timelineId) => {
	if (!Array.isArray(instance.playbackStatus)) return undefined
	const timeline = instance.playbackStatus.find((t) => t.id === timelineId)
	return timeline && timeline.playbackStatus !== undefined ? timeline.playbackStatus.toString() : undefined
}

/**
 * Defines feedbacks for the Companion Watchout module.
 * @param {Object} instance - The module instance object.
 */
module.exports = async function (instance) {
	/**
	 * Sets feedback definitions for timeline state, cue set state, and (optionally) media preset state.
	 */
	instance.setFeedbackDefinitions({
		timeLineState: {
			name: 'Timeline State',
			type: 'boolean',
			label: 'Timeline State',
			defaultStyle: {
				bgcolor: combineRgb(0, 255, 0),
				color: combineRgb(0, 0, 0),
			},
			options: [
				{
					type: 'dropdown',
					label: 'Timeline',
					id: 'timeline',
					default:
						instance.CHOICES_TIMELINES && instance.CHOICES_TIMELINES.length > 0
							? instance.CHOICES_TIMELINES[0].id
							: '0',
					choices: instance.CHOICES_TIMELINES || [],
				},
				{
					type: 'dropdown',
					label: 'Status',
					id: 'playbackStatus',
					default: 'stop',
					choices: [
						{ id: 'stop', label: 'Stop' },
						{ id: 'run', label: 'Play' },
						{ id: 'pause', label: 'Pause' },
					],
				},
			],
			/**
			 * Callback to determine if the timeline state feedback should be active.
			 * @param {Object} feedback - The feedback object containing options.
			 * @returns {boolean} True if the timeline matches the selected status, false otherwise.
			 */
			callback: (feedback) => {
				return getTimelineStatus(instance, feedback.options.timeline) === feedback.options.playbackStatus
			},
		},
		/**
		 * Combined timeline state feedback (WO6 "Task status" style).
		 *
		 * Unlike `timeLineState` (boolean: one instance per state, style set by Companion),
		 * this is an 'advanced' feedback: the callback itself returns the style to apply,
		 * so a single instance can colour the button differently for run / pause / stop.
		 *
		 * The boolean feedback is kept as is, because:
		 *  - existing buttons and triggers reference it (changing its type would break them);
		 *  - only boolean feedbacks can be used as conditions in triggers and get Companion's "Invert" option.
		 */
		timelineStateColors: {
			type: 'advanced',
			name: 'Timeline State: Play/Pause/Stop colors',
			description: 'Change the button colors according to the timeline state (one feedback for all states)',
			options: [
				{
					type: 'dropdown',
					label: 'Timeline',
					id: 'timeline',
					default:
						instance.CHOICES_TIMELINES && instance.CHOICES_TIMELINES.length > 0
							? instance.CHOICES_TIMELINES[0].id
							: '0',
					choices: instance.CHOICES_TIMELINES || [],
				},
				{
					type: 'colorpicker',
					label: 'Play: foreground color',
					id: 'runfg',
					default: TIMELINE_STATE_COLORS.run.fg,
				},
				{
					type: 'colorpicker',
					label: 'Play: background color',
					id: 'runbg',
					default: TIMELINE_STATE_COLORS.run.bg,
				},
				{
					type: 'colorpicker',
					label: 'Pause: foreground color',
					id: 'pausefg',
					default: TIMELINE_STATE_COLORS.pause.fg,
				},
				{
					type: 'colorpicker',
					label: 'Pause: background color',
					id: 'pausebg',
					default: TIMELINE_STATE_COLORS.pause.bg,
				},
				{
					// Lets the button fall back to its own base style when the timeline is stopped,
					// which is what most "Play" / "Toggle" buttons want.
					// Unticking it only hides the Stop color pickers: their values stay stored on purpose,
					// so ticking it again restores the colors the user had chosen.
					type: 'checkbox',
					label: 'Change colors when stopped',
					id: 'styleStop',
					default: true,
				},
				{
					type: 'colorpicker',
					label: 'Stop: foreground color',
					id: 'stopfg',
					default: TIMELINE_STATE_COLORS.stop.fg,
					// isVisible is serialised and run in the Companion UI: it must not reference anything outside its arguments.
					isVisible: (options) => !!options.styleStop,
				},
				{
					type: 'colorpicker',
					label: 'Stop: background color',
					id: 'stopbg',
					default: TIMELINE_STATE_COLORS.stop.bg,
					isVisible: (options) => !!options.styleStop,
				},
			],
			/**
			 * Returns the style for the current state of the selected timeline.
			 * An empty object means "no change": the button keeps its base style.
			 * @param {Object} feedback - The feedback object containing options.
			 * @returns {Object} Partial button style.
			 */
			callback: (feedback) => {
				const opt = feedback.options
				switch (getTimelineStatus(instance, opt.timeline)) {
					case 'run':
						return { color: opt.runfg, bgcolor: opt.runbg }
					case 'pause':
						return { color: opt.pausefg, bgcolor: opt.pausebg }
					case 'stop':
						return opt.styleStop ? { color: opt.stopfg, bgcolor: opt.stopbg } : {}
					default:
						// No state received yet for this timeline (or unknown value): leave the button untouched.
						return {}
				}
			},
		},
		cueSetActive: {
			name: 'Cue Set State',
			type: 'boolean',
			label: 'Cue Set State',
			defaultStyle: {
				bgcolor: combineRgb(0, 255, 0),
				color: combineRgb(0, 0, 0),
			},
			options: [
				{
					type: 'dropdown',
					label: 'Cue Set',
					id: 'cueSet',
					default:
						instance.CHOICES_CUE_SETS && instance.CHOICES_CUE_SETS.length > 0 ? instance.CHOICES_CUE_SETS[0].id : '',
					choices: instance.CHOICES_CUE_SETS || [],
				},
				{
					type: 'textinput',
					label: 'Variant Name',
					id: 'variant_name',
					default: '',
					tooltip: 'The name of the variant to be used',
				},
			],
			/**
			 * Callback to determine if the cue set state feedback should be active.
			 * @param {Object} feedback - The feedback object containing options.
			 * @returns {boolean} True if the cue set and variant name match, false otherwise.
			 */
			callback: (feedback) => {
				if (instance.cueSets) {
					// instance.cueSets is an object like { "Winter": "2", "Summer": "1" }
					const variant = instance.cueSets[feedback.options.cueSet]
					return variant !== undefined && variant.toString() === feedback.options.variant_name
				} else {
					return false
				}
			},
		},
		// mediaPresetActive: {
		// 	name: 'Media Preset State',
		// 	type: 'boolean',
		// 	label: 'Media Preset State',
		// 	defaultStyle: {
		// 		bgcolor: combineRgb(0, 255, 0),
		// 		color: combineRgb(0, 0, 0),
		// 	},
		// 	options: [
		// 		{
		// 			type: 'dropdown',
		// 			label: 'Media Preset',
		// 			id: 'mediaPreset',
		// 			default: '0',
		// 			choices: instance.CHOICES_SNAPSHOTS,
		// 		},
		// 	],
		// 	/**
		// 	 * Callback to determine if the media preset state feedback should be active.
		// 	 * @param {Object} feedback - The feedback object containing options.
		// 	 * @returns {boolean} True if the media preset is active, false otherwise.
		// 	 */
		// 	callback: (feedback) => {
		// 		if (instance.mediaPresetsActive) {
		// 			return instance.mediaPresetsActive.some((preset) => {
		// 				return preset === feedback.options.mediaPreset
		// 			})
		// 		} else {
		// 			return false
		// 		}
		// 	},
		// },
	})
}

// Shared with presets.js so preset buttons use the same default colors as the feedback.
module.exports.TIMELINE_STATE_COLORS = TIMELINE_STATE_COLORS

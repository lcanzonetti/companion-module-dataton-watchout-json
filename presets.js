const { combineRgb } = require('@companion-module/base')
const { TIMELINE_STATE_COLORS, COUNTDOWN_PHASE_COLORS } = require('./feedbacks.js')

/**
 * Generates preset button definitions for the Companion Watchout module.
 * Presets include timeline controls, snapshot controls, and utility actions.
 * @param {Object} instance - The module instance object.
 * @returns {Object} presets - The preset definitions object.
 */
const getPresets = (instance) => {
	/** @type {Object} */
	const presets = {}

	/**
	 * Preset: Jump to Cue
	 */
	presets[`jump_to_cue`] = {
		type: 'button',
		category: 'Navigation',
		name: `Jump to Cue`,
		style: {
			text: `Jump to Cue`,
			size: 'auto',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'jump_to_cue',
						options: {
							cue: '',
							state: 'play',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Jump to Time
	 */
	presets[`jump_to_time`] = {
		type: 'button',
		category: 'Navigation',
		name: `Jump to Time`,
		style: {
			text: `Jump to Time`,
			size: 'auto',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'jump_to_time',
						options: {
							timeline: '0',
							time: '0',
							state: 'pause',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Send Input Value
	 */
	presets[`send_input`] = {
		type: 'button',
		category: 'Inputs',
		name: `Send Input Value`,
		style: {
			text: `Send Input`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'send_inputs',
						options: {
							input_key: '',
							input_value: 0,
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Send Multiple Inputs
	 */
	presets[`send_multiple_inputs`] = {
		type: 'button',
		category: 'Inputs',
		name: `Send Multiple Inputs`,
		style: {
			text: `Send Multiple\\nInputs`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'send_multiple_inputs',
						options: {
							inputs_json: '[{"key": "InputName", "value": 0.5}]',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Load Show from JSON
	 */
	presets[`load_show_json`] = {
		type: 'button',
		category: 'Show Management',
		name: `Load Show JSON`,
		style: {
			text: `Load Show\\nfrom JSON`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'load_show_json',
						options: {
							show_json: '{}',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Load Show from File
	 */
	presets[`load_show_file`] = {
		type: 'button',
		category: 'Show Management',
		name: `Load Show File`,
		style: {
			text: `Load Show\\nfrom File`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'load_show_file',
						options: {
							show_file_path: '',
							show_name: '',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Set Multiple Cue Groups
	 */
	presets[`set_multiple_cue_groups`] = {
		type: 'button',
		category: 'Cue Sets',
		name: `Set Multiple Cue Groups`,
		style: {
			text: `Set Multiple\\nCue Groups`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'set_multiple_cue_groups',
						options: {
							cue_groups_json: '{"GroupName1": "VariantName1"}',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Shutdown node
	 */
	presets[`shutdown`] = {
		type: 'button',
		category: 'MISC',
		name: `Shutdown_node`,
		style: {
			text: `Shutdown node`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [],
				up: [],
				2000: {
					// Execute the actions after 2s while the button is held or only after it is released
					options: { runWhileHeld: true },
					actions: [
						{
							actionId: 'shutdown_node',
							options: {
								ip: '',
							},
						},
					],
				},
			},
		],
		feedbacks: [],
	}

	// Timeline control presets for each timeline (in sorted order)
	const sortedTimelines = instance.getSortedTimelines()
	// instance.log('info', `Creating presets for ${sortedTimelines.length} timelines in order: ${sortedTimelines.map(t => `${t.id}:"${t.name}"`).join(', ')}`)
	
	sortedTimelines.forEach((timeline, index) => {
		const key = timeline.id
		const sortIndex = String(index + 1).padStart(3, '0') // 001, 002, 003, etc.
		// instance.log('debug', `Creating presets for timeline: ID=${key}, Name="${timeline.name}", Sort=${sortIndex}`)

		/**
		 * Feedback shared by the Play, Pause, Toggle and Stop presets: the combined timeline state
		 * feedback with its default colors from feedbacks.js (green = running, yellow = paused,
		 * red = stopped), so every timeline button shows the state the same way.
		 * A function, so each preset gets its own copy of the options.
		 */
		const timelineStateFeedbacks = () => [
			{
				feedbackId: 'timelineStateColors',
				options: {
					timeline: key,
					runfg: TIMELINE_STATE_COLORS.run.fg,
					runbg: TIMELINE_STATE_COLORS.run.bg,
					pausefg: TIMELINE_STATE_COLORS.pause.fg,
					pausebg: TIMELINE_STATE_COLORS.pause.bg,
					styleStop: true,
					stopfg: TIMELINE_STATE_COLORS.stop.fg,
					stopbg: TIMELINE_STATE_COLORS.stop.bg,
				},
			},
		]
		
		/**
		 * Preset: Play timeline
		 */
		presets[`${sortIndex}_timeline_play_id${key}`] = {
			type: 'button',
			category: 'Play',
			name: `Play timeline`,
			style: {
				text: `$(watchout-json:${key})`,
				size: '14px',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'timeline_action',
							options: {
								timeline: key,
								action: 'play',
							},
						},
					],
					up: [],
				},
			],
			feedbacks: timelineStateFeedbacks(),
		}
		/**
		 * Preset: Pause timeline
		 */
		presets[`${sortIndex}_timeline_pause_id${key}`] = {
			type: 'button',
			category: 'Pause',
			name: `Pause timeline`,
			style: {
				text: `$(watchout-json:${key})`,
				size: '14px',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'timeline_action',
							options: {
								timeline: key,
								action: 'pause',
							},
						},
					],
					up: [],
				},
			],
			feedbacks: timelineStateFeedbacks(),
		}
		/**
		 * Preset: Toggle timeline
		 */
		presets[`${sortIndex}_timeline_toggle_id${key}`] = {
			type: 'button',
			category: 'Toggle',
			name: `Toggle timeline`,
			style: {
				text: `$(watchout-json:${key})`,
				size: '14px',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'timeline_toggle',
							options: {
								timeline: key,
							},
						},
					],
					up: [],
				},
			],
			feedbacks: timelineStateFeedbacks(),
		}
		/**
		 * Preset: Stop timeline
		 */
		presets[`${sortIndex}_timeline_stop_id${key}`] = {
			type: 'button',
			category: 'Stop',
			name: `Stop timeline`,
			style: {
				text: `$(watchout-json:${key})`,
				size: '14px',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'timeline_action',
							options: {
								timeline: key,
								action: 'stop',
							},
						},
					],
					up: [],
				},
			],
			feedbacks: timelineStateFeedbacks(),
	}
		/**
		 * Preset: Countdown display (no action)
		 * Shows the timeline name and its Count Down / Count Up marker time; colors follow the phase.
		 */
		const countdownOptions = { timeline: key }
		for (const [phase, c] of Object.entries(COUNTDOWN_PHASE_COLORS)) {
			countdownOptions[`style_${phase}`] = c.enabled
			countdownOptions[`${phase}fg`] = c.fg
			countdownOptions[`${phase}bg`] = c.bg
		}
		presets[`${sortIndex}_timeline_countdown_id${key}`] = {
			type: 'button',
			category: 'Countdown',
			name: `Timeline countdown`,
			style: {
				text: `$(watchout-json:${key})\\n$(watchout-json:timeline_${key}_countdown)`,
				size: '14px',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 0),
			},
			steps: [{ down: [], up: [] }],
			feedbacks: [{ feedbackId: 'timelineCountdownColors', options: countdownOptions }],
		}
})

	/**
	 * Preset: Set Cue Group Variant
	 */
	presets[`set_cue_group`] = {
		type: 'button',
		category: 'Cue Sets',
		name: `Set Cue Group Variant`,
		style: {
			text: `Set Cue Group\\nVariant`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(0, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'set_group_state_by_name',
						options: {
							cue_group: '',
							variant_name: '',
						},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	/**
	 * Preset: Reset All Cue Groups
	 */
	presets[`reset_cue_groups`] = {
		type: 'button',
		category: 'Cue Sets',
		name: `Reset All Cue Groups`,
		style: {
			text: `Reset All\\nCue Groups`,
			size: '14px',
			color: combineRgb(255, 255, 255),
			bgcolor: combineRgb(204, 0, 0),
		},
		steps: [
			{
				down: [
					{
						actionId: 'reset_all_cue_groups_by_name',
						options: {},
					},
				],
				up: [],
			},
		],
		feedbacks: [],
	}

	// Snapshot toggle presets for each snapshot
	if (instance.snapshots && instance.snapshots.presets && typeof instance.snapshots.presets === 'object') {
		for (const key in instance.snapshots.presets) {
			if (Object.hasOwnProperty.call(instance.snapshots.presets, key)) {
				const snapshot = instance.snapshots.presets[key]
				if (!snapshot || !snapshot.name) continue

				/**
				 * Preset: Toggle snapshot
				 */
				presets[`snapshot_toggle_control_id${key}`] = {
					type: 'button',
					category: 'Media Presets',
					name: `Toggle snapshot`,
					style: {
						text: `Toggle Snapshot $(watchout-json:${key})`,
						size: '14px',
						color: combineRgb(255, 255, 255),
						bgcolor: combineRgb(0, 0, 0),
					},
					steps: [
						{
							down: [
								{
									actionId: 'snapshot_single',
									options: {
										snapshot: key,
									},
								},
							],
							up: [],
						},
					],
					feedbacks: [
						{
							feedbackId: 'mediaPresetActive',
							options: {
								mediaPreset: key,
							},
							style: {
								color: combineRgb(255, 255, 255),
								bgcolor: combineRgb(0, 204, 0),
							},
						},
					],
				}
			}
		}
		return presets
	}
}

module.exports = { getPresets }

# Companion module for Dataton Watchout 7

This module connects to Dataton Watchout 7 Director via HTTP API and Server-Sent Events (SSE) to provide real-time control and feedback for timeline management, cue control, input management, and show loading.

Because Watchout 7 works with ID's, it is possible to use the same buttons in different shows, the timeline names will update on your buttons, because the ID's are re-used by Watchout.

## Configuration

- **IP address**: The IP address of the Watchout Director
- **Port**: The HTTP API port (default: 3019)
- **Sort timelines on name**: When enabled, timeline dropdowns are sorted alphabetically by name. When disabled (default), they are sorted by ID preserving Watchout's native order.
- **Default toggle behavior**: Choose the default action for timeline toggle when timeline is stopped. Options are "Play" (default) or "Pause".

## Connection Method

The module uses a **dual update system**:

- **Real-time updates (SSE)**: Instant feedback for playback states, input changes, and media presets
- **Periodic polling (30s)**: Detects timeline structure changes, new cues, and show updates

## Actions

### Timeline Control

- **Timeline Action**: Play, pause, or stop a specific timeline
- **Timeline Toggle**: Toggle between play and pause for a timeline (smart detection of current state)
- **Only play timeline if**: Conditional playback - play a timeline only if it's in a specific state
- **Only play timeline if other timeline condition is met**: Play timeline A when timeline B is in a specific state

### Timeline Navigation

- **Jump to Time**: Jump to a specific time (in milliseconds) with play or pause state
- **Jump to Cue**: Jump to a specific cue with play or pause state

### Input Management

- **Send Input Value**: Send a single value to a show input/variable (supports interpolation duration)
- **Send Multiple Inputs**: Send multiple input values at once using JSON format (supports interpolation duration per item)
  - Format: `[{"key": "InputName", "value": 0.5, "duration": 1000}]`

> **Important**: For inputs to work via the HTTP API, you must manually set the **Key** field in the variable properties in Watchout Producer. The API matches on the Key property, not the Name.

### Show Management

- **Load Show from JSON**: Load a complete show from JSON data
- **Load Show from File**: Load a show from a .watch file path on the Watchout system
  - Supports optional show name parameter
- **Show information**: Manually refresh timeline and show information

### Cue Set Control

- **Set group state by with variant**: Set a single cue group to a specific variant. The variant name accepts variables, e.g. `$(dataentry:entry_last)`
- **Set Multiple Cue Groups**: Set multiple cue group variants simultaneously using JSON
  - Format: `{"GroupName1": "VariantName1", "GroupName2": "VariantName2"}`
- **Reset all cue groups by Name**: Reset all cue groups to their default state

### Node Management

- **Shutdown node**: Shutdown a Watchout node by IP address (variables allowed)
- **Restart Services**: Restart services on a Watchout node by IP address (variables allowed)

## Variables

The module provides dynamic variables that update automatically:

- **$(companion-module-name:director)**: Name of the Watchout Director
- **$(companion-module-name:asset_manager)**: Name of the Asset Manager
- **$(companion-module-name:heartbeat)**: Last reply from Watchout
- **$(companion-module-name:show_name)**: show_name
- **$(companion-module-name:TIMELINE_ID)**: Name of each timeline
- **$(companion-module-name:timeline_TIMELINE_ID_cue_CUE_ID)**: Defined for named cues. Shows the cue name; while the cue is a running countdown, shows its time instead.
- **$(companion-module-name:timeline_TIMELINE_ID_countdown)**: Countdown of the timeline's Marker cue with _Count Down_ or _Count Up_ enabled. Works for unnamed markers too. Before the marker it shows the remaining time with a minus sign (`-1:59`, reaching `0:00` exactly at the marker); after the marker, or for Count Up, it shows the elapsed time (`0:07`). Empty when nothing is counting (timeline stopped, or the connection to Watchout is lost). A paused timeline keeps showing its frozen time.
- **$(companion-module-name:timeline_TIMELINE_ID_countdown_status)**: Countdown phase as reported by Watchout: `pre`, `last10`, `last5`, `reached` (Count Up markers are always `reached`), or empty.

If a timeline has more than one countdown active at the same time, the timeline variables show the one closest to its marker; a countdown not yet reached wins over one already reached.

Variables update in real-time via SSE and are refreshed every 10 seconds via polling to catch structural changes.

## Feedbacks

### Timeline Status

- **Timeline State: Play/Pause/Stop colors**: One feedback for all states. Pick the foreground/background color for Play, Pause and Stop; the button changes accordingly. Untick _Change colors when stopped_ to keep the button's own style while the timeline is stopped. Until Watchout has reported a state for the timeline, the button keeps its own style.
- **Timeline State**: Boolean feedback, true when the timeline is in the selected state (Stop, Play or Pause). Needs one instance per state, but supports _Invert_ and can be used as a condition in Triggers.

### Timeline Countdown

- **Timeline Countdown: phase colors**: One feedback for all countdown phases of a timeline: _Counting down (more than 10 s)_, _Last 10 s_, _Last 5 s_, _Reached / counting up_. Each phase has its own on/off checkbox and colors. By default only the last 10 s (orange) and last 5 s (red) change the button. Put `$(companion-module-name:timeline_TIMELINE_ID_countdown)` in the button text to show the time; the **Countdown** presets do both.

- **Timeline Countdown: time (value, for layered buttons)**: Returns the countdown time of the selected timeline (same text as the `timeline_TIMELINE_ID_countdown` variable, empty when nothing is counting). Requires Companion 5.1 or later. Use it to show the countdown in a second text element, so the button keeps its own label (e.g. "OPENING VIDEO") in the main text:
  1. In the button editor, **Style** tab, click the **+** (_Add element_) above the element list and choose **Text**. Position and size it where the countdown should appear (e.g. bottom of the button).
  2. In the **Feedbacks** tab ("Here you can use feedbacks to override properties of the elements you have setup"), add **Timeline Countdown: time** from this connection, pick the timeline, and point it at the **text** of the new text element.

### Cue Set Status

- **Cue Set Active**: Indicates if a specific cue group variant is active

All feedbacks update in real-time via the SSE connection for instant visual feedback.

## Presets

The module includes comprehensive presets organized by category:

### Basic Category

- **Update timeline info**: Manual refresh of show information

### Timeline Control (Per Timeline)

- **Play [Timeline Name]**: Play button
- **Pause [Timeline Name]**: Pause button
- **Stop [Timeline Name]**: Stop button
- **Toggle [Timeline Name]**: Smart play/pause toggle
- **Countdown [Timeline Name]**: Display only (no action): timeline name plus countdown time, colored by countdown phase

Play, Pause, Stop and Toggle buttons all use the **Timeline State: Play/Pause/Stop colors** feedback with its default colors: green while running, yellow while paused, red while stopped. They show only the timeline name (no icons), so the action is told apart by where you place the button.

### Show Management

- **Send Input Value**: Template for sending single input values
- **Send Multiple Inputs**: Template for sending multiple inputs via JSON
- **Load Show from JSON**: Template for loading shows from JSON data
- **Load Show from File**: Template for loading shows from file paths

### Cue Sets

- **Set Cue Group Variant**: Template for setting single cue group variants
- **Set Multiple Cue Groups**: Template for setting multiple cue groups via JSON
- **Reset All Cue Groups**: Reset all cue groups to default

### Node Management

- **Shutdown Node**: Template for node shutdown
- **Restart Services**: Template for service restart

### Timeline Navigation (Per Timeline with Cues)

- **Jump to [Cue Name]**: Direct cue navigation buttons

All presets are generated dynamically based on your show structure and update automatically when timelines or cues change.

## Advanced Features

### Input System Integration

The module supports Watchout's input system for dynamic show control:

- Send real-time values to show variables
- Batch input updates for synchronized changes
- Variable parsing support for dynamic values

### Show Loading Automation

Automate show loading workflows:

- Load shows from JSON data for backup/restore
- Load shows from file paths for playlist automation
- Automatic refresh of module state after show changes

### Enhanced Cue Set Control

Advanced cue set management:

- Single and batch cue group updates
- JSON-based configuration for complex setups
- Real-time feedback for cue set states

### Conditional Timeline Control

Smart timeline automation:

- Conditional playback based on timeline states
- Cross-timeline dependencies
- State-aware toggle operations

## Limitations

- The module requires Watchout 7 with HTTP API enabled (port 3019)
- SSE connection provides real-time updates but polling is still needed for structural changes
- Cue information is read-only (names, times, states cannot be modified via API)
- Node management requires direct IP access to individual nodes (port 3017)
- Input management requires appropriate input variables to be defined in the Watchout show

## Troubleshooting

- **No timeline updates**: Check if both HTTP API (port 3019) and SSE are accessible
- **Missing cues**: Cues only appear if they have valid names and start times in Watchout
- **Connection issues**: Verify IP address, port accessibility, and Watchout Director is running
- **Input errors**: Ensure input keys match exactly with show variable names
- **Show loading failures**: Verify file paths are accessible from the Watchout Director system

For detailed API documentation, refer to the [Watchout 7 External Protocol Documentation](https://docs.dataton.com/watchout-7/external_protocol/external_protocol.html).

> > Be aware this module is tested on Watchout version 7.5.1 Older versions might not work correctly because of newer API

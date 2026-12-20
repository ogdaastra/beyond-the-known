import {
  discoveryId,
  insightId,
  SYSTEM_ORDER,
  type DiscoveryService,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import './field-goals.css';

// Interim field prompts keyed to existing authored sites. No objective pins or
// saved cursor. Importing an earlier checkpoint can move the question backwards.
const approach = [
  ['basin_silent_craft', 'Scan the craft on the east side of the landing terrace.'],
  ['basin_split_blade_arches', 'Scan the tall split stones downhill to the north.'],
  ['basin_dry_channels', 'Inspect the channels below the split stones.'],
  ['basin_subterranean_hum', 'Listen near the centre of the basin, east of the pools.'],
  ['basin_radial_tide_pools', 'Watch the water in the shallows to the west.'],
  ['basin_chime_shell_echo', 'Listen along the north shore beyond the shallows.'],
  ['basin_uncorroded_alloy', 'Scan the exposed joint north of the shells.'],
  ['basin_coastal_glyphs', 'Read the marks on the northwest shore.'],
] as const;
const crossing = [
  ['basin_sealed_aperture', 'Try the three controls beside the coastal markings.'],
  ['ruins_submerged_ribs', 'Follow the lit crossing west and north. Scan below the far end.'],
  ['ruins_acoustic_flutes', 'Listen east of the first submerged arches.'],
  ['ruins_submerged_alloy_seam', 'Scan the joint on the western edge of the terrace.'],
  ['ruins_liquid_wave_glyphs', 'Read the carving on the east side of the lower shelf.'],
  ['ruins_deep_signal_clarity', 'Listen at the centre of the lower shelf.'],
  ['ruins_flooded_sluice_gate', 'Examine the controls at the western drop.'],
] as const;
export function nextGoal(d: Pick<DiscoveryService, 'isRecorded' | 'hasInsight'>) {
  const missing = ([id]: readonly [string, string]) => !d.isRecorded(discoveryId(id));
  const first = approach.find(missing);
  if (first) return first;
  if (!d.hasInsight(insightId('ins_harmonic_grammar')) && missing(crossing[0]))
    return [
      'compare_shore',
      'Compare the coastal marks with the split stones in your journal.',
    ] as const;
  const second = crossing.find(missing);
  if (second) return second;
  return d.hasInsight(insightId('ins_rev1_downward_instrument'))
    ? (['return_survey', 'Revisit the shore and check your annotated field notes.'] as const)
    : ([
        'compare_regions',
        'Compare the structures above and below water in your journal.',
      ] as const);
}

export function fieldGoals(root: HTMLElement): GameSystem {
  const off: Unsubscribe[] = [];
  const panel = document.createElement('aside');
  panel.className = 'field-goal';
  panel.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  label.textContent = 'Field question';
  const line = document.createElement('span');
  panel.append(label, line);
  return {
    id: 'field-goals',
    order: SYSTEM_ORDER.discovery,
    init({ bus, discovery }) {
      root.append(panel);
      const refresh = (restored = false) => {
        const [id, text] = nextGoal(discovery);
        if (!restored && id === panel.dataset['goal']) return;
        panel.dataset['goal'] = id;
        line.textContent = text;
        bus.emit('goal:changed', { id, text, restored });
      };
      off.push(
        bus.on('engine:ready', () => {
          refresh(true);
        }),
        bus.on('save:loaded', () => {
          refresh(true);
        }),
        bus.on('discovery:recorded', () => {
          refresh();
        }),
        bus.on('insight:earned', () => {
          refresh();
        }),
      );
    },
    dispose() {
      for (const stop of off.splice(0)) stop();
      panel.remove();
    },
  };
}

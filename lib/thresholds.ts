// The scale/change/stop thresholds from the Slide 3 strategy, keyed by campaign_id,
// so the chatbot can check live numbers against the actual plan rather than
// inventing a verdict each time. Edit these if the strategy changes.

export type Threshold = {
  campaign_id: string;
  bet_name: string;
  max_cpa: number | null; // stop/flag if cost_per_attendee exceeds this
  min_show_up: number | null; // flag if show_up_rate falls below this
  note: string;
};

export const THRESHOLDS: Threshold[] = [
  { campaign_id: 'C04', bet_name: 'College Partnership Expansion', max_cpa: 95, min_show_up: 0.85, note: 'Scale if signing pace holds; stop adding new colleges if cost/attendee exceeds ₹95 for 2 straight weeks.' },
  { campaign_id: 'C05', bet_name: 'Referral Squad 2.0', max_cpa: 85, min_show_up: 0.8, note: 'Watch viral coefficient (referral chains per 100 attendees) — redesign incentive if under 0.08 after 2 weeks.' },
  { campaign_id: 'C06', bet_name: 'Organic/SEO Content Engine', max_cpa: 75, min_show_up: 0.8, note: 'Scale cadence if organic sessions grow 15%+/week; stop extra spend if flat for 3 weeks.' },
  { campaign_id: 'C07', bet_name: 'Hyperlocal Community Captains', max_cpa: 115, min_show_up: 0.8, note: 'Cut captains averaging under 5 attendees in 3 weeks; reassign their budget to top performers.' },
  { campaign_id: 'C01', bet_name: 'Campus Ambassadors (hold)', max_cpa: 130, min_show_up: 0.75, note: 'Stop expanding if CAC exceeds ₹130 for 2 straight weeks — this channel is capped, not a growth bet.' },
  { campaign_id: 'C02', bet_name: 'Paid Social (deprioritized)', max_cpa: null, min_show_up: null, note: 'Explicitly cut 50-100% — historically 4x the best channel\'s CAC (₹274/attendee) with the worst show-up rate (59%).' },
  { campaign_id: 'C03', bet_name: 'Creator Partners (rejected)', max_cpa: null, min_show_up: null, note: 'Explicitly rejected and defunded — worst CAC (₹337) and worst show-up (60%) of all 7 channels.' }
];

export function thresholdFor(campaign_id: string) {
  return THRESHOLDS.find((t) => t.campaign_id === campaign_id) ?? null;
}

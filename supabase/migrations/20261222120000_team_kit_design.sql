-- =====================================================================
-- The Scout V2 · 0020 · Team kit design
-- =====================================================================
-- * teams.secondary_color and teams.kit_pattern: the team's second colour
--   and how it is laid over primary_color on the shirt and badge. Edited by
--   the team's managers, like primary_color (same policy). Every existing
--   team is 'plain', which draws exactly as before.
-- Pattern names match PATTERNS in src/ui/kit.ts.
-- Additive only.
-- =====================================================================

alter table v2.teams
  add column if not exists secondary_color text not null default '#ffffff'
    constraint teams_secondary_color_check check (private.is_hex_color(secondary_color)),
  add column if not exists kit_pattern text not null default 'plain'
    constraint teams_kit_pattern_check check (kit_pattern in (
      'plain', 'stripes', 'pinstripes', 'hoops', 'halves', 'quarters', 'sash', 'band', 'centre', 'checks'
    ));
grant update (secondary_color, kit_pattern) on v2.teams to authenticated;

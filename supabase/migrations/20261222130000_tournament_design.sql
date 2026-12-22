-- =====================================================================
-- The Scout V2 · 0021 · Tournament design
-- =====================================================================
-- * competition_editions.secondary_color and .kit_pattern: a second colour
--   and pattern for the tournament's banner, the same choices teams have
--   (0020). Edited by its organisers (existing update policy). Every existing
--   tournament is 'plain', which draws exactly as before.
-- Additive only.
-- =====================================================================

alter table v2.competition_editions
  add column if not exists secondary_color text not null default '#ffffff'
    constraint competition_editions_secondary_color_check check (private.is_hex_color(secondary_color)),
  add column if not exists kit_pattern text not null default 'plain'
    constraint competition_editions_kit_pattern_check check (kit_pattern in (
      'plain', 'stripes', 'pinstripes', 'hoops', 'halves', 'quarters', 'sash', 'band', 'centre', 'checks'
    ));
grant update (secondary_color, kit_pattern) on v2.competition_editions to authenticated;

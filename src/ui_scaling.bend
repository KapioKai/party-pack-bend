# src/ui_scaling.bend — Pure Bend 2 large-group scaling rules (up to 32 players) & Slide Sabotage Roman column tiers
import Base
import ./util.bend as U

# Scaling mode IDs: 0 = brackets, 1 = teams, 2 = audience
def scaling_mode_id(mode: String) -> U32:
  +m = String.to_lower(String.trim(mode))
  U.pick_u32(String.eq(m, "teams"), 1,
    U.pick_u32(String.eq(m, "audience"), 2, 0))

def scaling_mode_from_id(id: U32) -> String:
  match id:
    case 0: "brackets"
    case 1: "teams"
    case 2: "audience"
    case _: "brackets"

def normalize_scaling_mode(mode: String, fallback: String) -> String:
  +m = String.to_lower(String.trim(mode))
  is_b = String.eq(m, "brackets")
  is_t = String.eq(m, "teams")
  is_a = String.eq(m, "audience")
  U.pick_str(is_b, "brackets",
    U.pick_str(is_t, "teams",
      U.pick_str(is_a, "audience", fallback)))

# Snaps any team count to 2, 4, or 6
def clamp_team_count(+n: U32) -> U32:
  U.pick_u32(U32.is_ge(n, 5), 6,
    U.pick_u32(U32.is_ge(n, 3), 4, 2))

# Recommends balanced team count for player_count: <=10 -> 2, <=20 -> 4, >20 -> 6
def recommended_team_count(+player_count: U32) -> U32:
  U.pick_u32(U32.is_le(player_count, 10), 2,
    U.pick_u32(U32.is_le(player_count, 20), 4, 6))

# Round-robin team assignment in [0, clamp_team_count(team_count))
def assign_team(player_index: U32, team_count: U32) -> U32:
  U32.mod(player_index, clamp_team_count(team_count))

# Exact balanced team size (quotient + remainder distribution)
def team_size_in_bounds(+player_count: U32, +tc: U32, +team_idx: U32) -> U32:
  +q = U32.div(player_count, tc)
  +r = U32.mod(player_count, tc)
  U32.add(q, U.pick_u32(U32.is_lt(team_idx, r), 1, 0))

def team_size(+player_count: U32, team_count: U32, +team_idx: U32) -> U32:
  +tc = clamp_team_count(team_count)
  U.if_lazy(U32, U32.is_ge(team_idx, tc),
    _ => 0,
    _ => team_size_in_bounds(player_count, tc, team_idx))

# Returns 0 iff audience mode (2) and player_index >= 8, else 1
def is_active_cast(+player_index: U32, +mode_id: U32) -> U32:
  is_aud = Bool.and(U32.is_eq(mode_id, 2), U32.is_ge(player_index, 8))
  U.pick_u32(is_aud, 0, 1)

# Caps active cast at 8 in audience mode (2)
def active_cast_count(+player_count: U32, +mode_id: U32) -> U32:
  capped = Bool.and(U32.is_eq(mode_id, 2), U32.is_gt(player_count, 8))
  U.pick_u32(capped, 8, player_count)

def audience_count(+player_count: U32, +mode_id: U32) -> U32:
  U.u32_sub_sat(player_count, active_cast_count(player_count, mode_id))

# Suggest large-group controls iff player_count >= 9 and still on brackets (0)
def suggest_large_group(+player_count: U32, +mode_id: U32) -> U32:
  hit = Bool.and(U32.is_ge(player_count, 9), U32.is_eq(mode_id, 0))
  U.pick_u32(hit, 1, 0)

# Slide Sabotage live Roman column height clamp (0..140)
def clamp_column_height(+h: U32) -> U32:
  U.u32_min(h, 140)

# Column tiers: 0=Cracked(<20), 1=Marble(<45), 2=Laurel(<70), 3=Golden(<90), 4=Olympian(<=100), 5=OffTheCharts(>100)
def slide_column_tier(+height: U32) -> U32:
  U.pick_u32(U32.is_lt(height, 20), 0,
    U.pick_u32(U32.is_lt(height, 45), 1,
      U.pick_u32(U32.is_lt(height, 70), 2,
        U.pick_u32(U32.is_lt(height, 90), 3,
          U.pick_u32(U32.is_le(height, 100), 4, 5)))))

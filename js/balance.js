'use strict';
/* ============================================================
   Balance table — per-skill damage multipliers.
   Generated from the headless DPS benchmark (see tools/bench.js).
   Scales every damage coefficient a skill returns, so zones,
   projectiles, DoTs and minion damage all follow.
   ============================================================ */
const BAL = {w_whirl:0.47, w_slam:1.54, w_cleave:0.71, w_shock:1.4, w_bash:2.5, w_jav:0.81, w_hook:2.5, w_scythe:0.79, w_spear:0.42, w_exec:0.34, w_rend:0.58, w_stomp:1.16, w_banner:1.77, w_axes:0.65, w_quake:2.5, w_barrier:1.47, w_titan:2.5, r_multi:1.62, r_seek:1.29, r_poison:0.27, r_boom:0.78, r_rain:0.51, r_turret:0.7, r_snipe:0.73, r_explo:0.44, r_twin:0.55, r_incend:1.03, r_ballista:1.07, r_thorn:0.29, r_cloud:0.25, r_trap:2.16, r_cripple:2.5, r_frag:1.11, r_barrage:2.5, r_hawk:0.99, r_hail:1.38, r_volley:1.89, r_spiral:2.5, r_wolf:0.48, m_fire:0.25, m_missile:1.94, m_nova:2.5, m_wall:0.42, m_chain:1.01, m_blizz:0.99, m_frost:0.76, m_strike:0.69, m_static:2.5, m_meteor:0.25, m_combust:1.05, m_spike:1.15, m_tower:0.96, m_orb:1.13, m_forb:1.12, m_well:1.46, m_inferno:1.73, m_barrage:1.95, m_ftotem:0.85, m_apoc:2.5, n_skel:0.45, n_mage:0.85, n_spear:1.31, n_hound:0.36, n_nova:2.5, n_darts:0.39, n_wither:0.43, n_desec:0.27, n_chain:1.15, n_cage:1.63, n_skull:1.53, n_siphon:2.5, n_army:0.79, n_totem:1.07, n_golem:0.84, n_souls:1.29, n_scream:2.5, n_dnova:0.66, p_smite:0.32, p_blade:0.48, p_cons:0.62, p_lance:0.55, p_judge:0.56, p_nova:0.99, p_zeal:0.83, p_hammer:0.71, p_blind:2.5, p_chains:2.5, p_wrath:0.43, p_hamm:2.5, p_orbs:2.5, p_fury:2.5, p_sanct:1.82, p_solar:1.67, a_step:1.04, a_shuri:0.94, a_fan:1.98, a_venom:0.42, a_garrote:0.86, a_back:0.56, a_cal:0.74, a_spike:0.35, a_flurry:0.83, a_rico:0.99, a_clones:0.75, a_powder:2.5, a_whirl:2.45, a_dagger:0.59, a_assassinate:1.93, a_plague:0.38, a_rain:0.66, a_cuts:1.78};
(function applyBalance() {
  const scale = (q, f) => {
    for (const k of ['coef', 'aoeCoef', 'corpse']) if (typeof q[k] === 'number') q[k] *= f;
    if (q.pulse && typeof q.pulse.coef === 'number') q.pulse.coef *= f;
    if (q.land && typeof q.land.coef === 'number') q.land.coef *= f;
    return q;
  };
  for (const id in BAL) {
    const sk = SK[id]; if (!sk) continue;
    const p0 = sk.p, f = BAL[id];
    sk.p = r => scale(p0(r), f);
  }
})();

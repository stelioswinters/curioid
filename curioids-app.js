
    // =========================================================================
    // 1. EXPANDED FULL-BODY CURIOIDS ROSTER (100 ORIGINAL CREATURES)
    // =========================================================================
    const CREATURES = [
      // Tier 1 (20)
      { id: "c01", name: "Zippelpoodle", tier: 1, atk: 3, hp: 3, tags: ["Beast"], text: "Start: +1 ATK to ally behind.", ab: { when: "start", kind: "buff_behind", val: 1 } },
      { id: "c02", name: "Gloopstrider", tier: 1, atk: 2, hp: 5, tags: ["Beast", "Guardian"], text: "End Turn: +1/+1 if 5G+ unspent.", ab: { when: "end", kind: "self_rich", val: 1 } },
      { id: "c03", name: "Bzzthumper", tier: 1, atk: 2, hp: 4, tags: ["Venom", "Mystic"], text: "Faint: Apply 2 Poison to front enemy.", ab: { when: "faint", kind: "poison_front", val: 2 } },
      { id: "c04", name: "Clackersnap", tier: 1, atk: 2, hp: 5, tags: ["Guardian"], text: "Start: Gain Melon perk if none.", ab: { when: "start", kind: "self_melon", val: 1 } },
      { id: "c05", name: "Slimecurl", tier: 1, atk: 2, hp: 4, tags: ["Mystic"], text: "Faint: Give +2 HP to random ally.", ab: { when: "faint", kind: "buff_hp_random", val: 2 } },
      { id: "c06", name: "Klikkgrunt", tier: 1, atk: 3, hp: 3, tags: ["Tech"], text: "Buy: Give +1 ATK to 1 Tech ally.", ab: { when: "buy", kind: "buff_tag_atk", tag: "Tech", val: 1 } },
      { id: "c07", name: "Flitterfang", tier: 1, atk: 3, hp: 2, tags: ["Beast", "Venom"], text: "Start: Deal 2 dmg to front enemy.", ab: { when: "start", kind: "dmg_front", val: 2 } },
      { id: "c08", name: "Jinxwhisker", tier: 1, atk: 3, hp: 3, tags: ["Beast"], text: "End Turn: +1 ATK if ally ahead.", ab: { when: "end", kind: "cat_ahead", val: 1 } },
      { id: "c09", name: "Wigglebelly", tier: 1, atk: 2, hp: 4, tags: ["Beast", "Mystic"], text: "Start: Give +1 HP to ally ahead.", ab: { when: "start", kind: "buff_ahead_hp", val: 1 } },
      { id: "c10", name: "Puffplume", tier: 1, atk: 3, hp: 3, tags: ["Mystic"], text: "Faint: Give +1 ATK to random ally.", ab: { when: "faint", kind: "buff_atk_random", val: 1 } },
      { id: "c11", name: "Stinkcloud", tier: 1, atk: 2, hp: 4, tags: ["Venom"], text: "Start: Apply 1 Poison to front enemy.", ab: { when: "start", kind: "poison_front", val: 1 } },
      { id: "c12", name: "Wobblefin", tier: 1, atk: 3, hp: 3, tags: ["Tech", "Beast"], text: "Buy: Gain +1 HP self.", ab: { when: "buy", kind: "self_hp_buy", val: 1 } },
      { id: "c13", name: "Buzzjabber", tier: 1, atk: 3, hp: 3, tags: ["Beast", "Venom"], text: "Faint: Deal 1 dmg to front enemy.", ab: { when: "faint", kind: "dmg_front", val: 1 } },
      { id: "c14", name: "Spottypop", tier: 1, atk: 2, hp: 4, tags: ["Mystic", "Guardian"], text: "End Turn: +1 HP to ally behind.", ab: { when: "end", kind: "buff_behind_hp", val: 1 } },
      { id: "c15", name: "Boingtail", tier: 1, atk: 3, hp: 3, tags: ["Beast"], text: "Start: +1 ATK to ally behind.", ab: { when: "start", kind: "buff_behind", val: 1 } },
      { id: "c16", name: "Nuttygear", tier: 1, atk: 3, hp: 3, tags: ["Tech"], text: "Buy: Give +1 ATK to random ally.", ab: { when: "buy", kind: "buff_atk_random_buy", val: 1 } },
      { id: "c17", name: "Droptail", tier: 1, atk: 3, hp: 3, tags: ["Venom"], text: "Faint: Apply 1 Poison to front enemy.", ab: { when: "faint", kind: "poison_front", val: 1 } },
      { id: "c18", name: "Guppyspark", tier: 1, atk: 2, hp: 4, tags: ["Mystic"], text: "Start: Give +1 HP to random ally.", ab: { when: "start", kind: "buff_hp_random_start", val: 1 } },
      { id: "c19", name: "Snorgleworm", tier: 1, atk: 2, hp: 4, tags: ["Beast", "Mystic"], text: "Faint: Give +1/+1 to random ally.", ab: { when: "faint", kind: "buff_both_random", val: 1 } },
      { id: "c20", name: "Doodlebug", tier: 1, atk: 3, hp: 4, tags: ["Tech", "Guardian"], text: "End Turn: +1 HP if 3G+ unspent.", ab: { when: "end", kind: "rich_hp_3", val: 1 } },

      // Tier 2 (18)
      { id: "c21", name: "Kinkfang", tier: 2, atk: 4, hp: 4, tags: ["Venom"], text: "Start: Deal 2 dmg to front & 1 Poison.", ab: { when: "start", kind: "dmg_poison_front", val: 2 } },
      { id: "c22", name: "Hootyblock", tier: 2, atk: 3, hp: 5, tags: ["Mystic", "Guardian"], text: "End Turn: Give +1/+1 to lowest-HP ally.", ab: { when: "end", kind: "buff_lowest", val: 1 } },
      { id: "c23", name: "Pinchbot", tier: 2, atk: 4, hp: 5, tags: ["Tech", "Guardian"], text: "Faint: Summon a 2/2 Scrapshrimp.", ab: { when: "faint", kind: "summon_shrimp", val: 2 } },
      { id: "c24", name: "Flutterspec", tier: 2, atk: 3, hp: 5, tags: ["Mystic"], text: "Start: Give +1 ATK to all allies.", ab: { when: "start", kind: "buff_all_atk", val: 1 } },
      { id: "c25", name: "Stabtail", tier: 2, atk: 5, hp: 4, tags: ["Venom", "Beast"], text: "Before Attack: +2 ATK if target poisoned.", ab: { when: "before_atk", kind: "poison_atk", val: 2 } },
      { id: "c26", name: "Zapmutt", tier: 2, atk: 5, hp: 4, tags: ["Tech", "Beast"], text: "End Turn: Gain +1/+1 permanently.", ab: { when: "end", kind: "self_stats", val: 1 } },
      { id: "c27", name: "Prickleball", tier: 2, atk: 3, hp: 6, tags: ["Mystic", "Venom"], text: "End Turn: Give +1/+1 to ally ahead.", ab: { when: "end", kind: "buff_ahead", val: 1 } },
      { id: "c28", name: "Humpdumper", tier: 2, atk: 4, hp: 6, tags: ["Beast", "Guardian"], text: "Start: Gain +2 HP self.", ab: { when: "start", kind: "self_hp", val: 2 } },
      { id: "c29", name: "Waddleice", tier: 2, atk: 4, hp: 5, tags: ["Guardian", "Mystic"], text: "Hurt: Gain +1 ATK self.", ab: { when: "hurt", kind: "hurt_atk", val: 1 } },
      { id: "c30", name: "Bloonpike", tier: 2, atk: 3, hp: 6, tags: ["Venom", "Guardian"], text: "Hurt: Deal 2 dmg to attacker.", ab: { when: "hurt", kind: "thorns", val: 2 } },
      { id: "c31", name: "Snoozehang", tier: 2, atk: 3, hp: 7, tags: ["Mystic", "Guardian"], text: "End Turn: Gain +1 HP permanently.", ab: { when: "end", kind: "self_hp_only", val: 1 } },
      { id: "c32", name: "Crowbarcomb", tier: 2, atk: 5, hp: 4, tags: ["Beast", "Tech"], text: "Start: +2 ATK if in front slot.", ab: { when: "start", kind: "front_atk", val: 2 } },
      { id: "c33", name: "Spotdash", tier: 2, atk: 5, hp: 4, tags: ["Beast"], text: "Before Attack: Deal 1 dmg to front foe.", ab: { when: "before_atk", kind: "poke_front", val: 1 } },
      { id: "c34", name: "Longneckglide", tier: 2, atk: 4, hp: 5, tags: ["Mystic"], text: "Start: Give +1/+1 to ally behind.", ab: { when: "start", kind: "buff_behind_both", val: 1 } },
      { id: "c35", name: "Zingsting", tier: 2, atk: 4, hp: 4, tags: ["Venom"], text: "Start: Apply 2 Poison to front enemy.", ab: { when: "start", kind: "poison_front", val: 2 } },
      { id: "c36", name: "Grubdig", tier: 2, atk: 5, hp: 5, tags: ["Beast", "Guardian"], text: "Hurt: Deal 2 dmg to attacker.", ab: { when: "hurt", kind: "thorns", val: 2 } },
      { id: "c37", name: "Bloopfin", tier: 2, atk: 4, hp: 5, tags: ["Tech", "Mystic"], text: "Start: Give +1 ATK to ally ahead.", ab: { when: "start", kind: "buff_ahead_atk", val: 1 } },
      { id: "c38", name: "Scuttleshell", tier: 2, atk: 4, hp: 4, tags: ["Tech", "Venom"], text: "Faint: Deal 2 dmg to random enemy.", ab: { when: "faint", kind: "dmg_random", val: 2 } },

      // Tier 3 (18)
      { id: "c39", name: "Hexcrow", tier: 3, atk: 6, hp: 5, tags: ["Venom", "Mystic"], text: "Faint: Reduce strongest foe's ATK by 3.", ab: { when: "faint", kind: "debuff_atk", val: 3 } },
      { id: "c40", name: "Finchomper", tier: 3, atk: 7, hp: 5, tags: ["Tech", "Beast"], text: "Start: Deal 3 dmg to random enemy.", ab: { when: "start", kind: "dmg_random", val: 3 } },
      { id: "c41", name: "Toxnewt", tier: 3, atk: 6, hp: 6, tags: ["Venom", "Tech"], text: "Start: Apply 3 Poison to ALL enemies.", ab: { when: "start", kind: "poison_all", val: 3 } },
      { id: "c42", name: "Gallopblaze", tier: 3, atk: 7, hp: 7, tags: ["Beast"], text: "End Turn: Gain +2/+1 permanently.", ab: { when: "end", kind: "self_atk_hp", val: 2 } },
      { id: "c43", name: "Talonbolt", tier: 3, atk: 7, hp: 6, tags: ["Beast", "Tech"], text: "Before Attack: Deal 2 dmg to 2nd foe.", ab: { when: "before_atk", kind: "snipe_second", val: 2 } },
      { id: "c44", name: "Pinkstilt", tier: 3, atk: 6, hp: 7, tags: ["Mystic"], text: "Faint: Give +2/+2 to ally behind.", ab: { when: "faint", kind: "buff_behind_both", val: 2 } },
      { id: "c45", name: "Pouchspring", tier: 3, atk: 7, hp: 6, tags: ["Beast", "Guardian"], text: "Before Attack: Gain +2 ATK once.", ab: { when: "before_atk", kind: "leap_atk", val: 2 } },
      { id: "c46", name: "Sandtank", tier: 3, atk: 6, hp: 8, tags: ["Tech", "Guardian"], text: "End Turn: Gain +1/+2 permanently.", ab: { when: "end", kind: "self_hp_heavy", val: 2 } },
      { id: "c47", name: "Squawkflare", tier: 3, atk: 6, hp: 6, tags: ["Mystic", "Tech"], text: "Start: Give +2 ATK to random ally.", ab: { when: "start", kind: "buff_atk_random_start", val: 2 } },
      { id: "c48", name: "Howlpack", tier: 3, atk: 7, hp: 6, tags: ["Beast"], text: "Start: +2 ATK to ally behind.", ab: { when: "start", kind: "buff_behind", val: 2 } },
      { id: "c49", name: "Cougarlash", tier: 3, atk: 7, hp: 6, tags: ["Beast", "Tech"], text: "Before Attack: Deal 2 dmg to front foe.", ab: { when: "before_atk", kind: "poke_front", val: 2 } },
      { id: "c50", name: "Gobbleguard", tier: 3, atk: 6, hp: 8, tags: ["Guardian"], text: "Start: Gain +3 HP self.", ab: { when: "start", kind: "self_hp", val: 3 } },
      { id: "c51", name: "Fluffspit", tier: 3, atk: 6, hp: 7, tags: ["Mystic", "Guardian"], text: "End Turn: Give +1/+1 to lowest-HP ally.", ab: { when: "end", kind: "buff_lowest", val: 1 } },
      { id: "c52", name: "Curlhorn", tier: 3, atk: 7, hp: 7, tags: ["Beast", "Guardian"], text: "Start: +2 ATK if in front slot.", ab: { when: "start", kind: "front_atk", val: 2 } },
      { id: "c53", name: "Woollycoil", tier: 3, atk: 6, hp: 8, tags: ["Mystic", "Guardian"], text: "End Turn: Gain +1 HP permanently.", ab: { when: "end", kind: "self_hp_only", val: 1 } },
      { id: "c54", name: "Craggoat", tier: 3, atk: 7, hp: 7, tags: ["Beast"], text: "Before Attack: Gain +2 ATK once.", ab: { when: "before_atk", kind: "leap_atk", val: 2 } },
      { id: "c55", name: "Snoutplow", tier: 3, atk: 6, hp: 8, tags: ["Beast", "Guardian"], text: "Start: Gain +2 HP self.", ab: { when: "start", kind: "self_hp", val: 2 } },
      { id: "c56", name: "Moomoose", tier: 3, atk: 6, hp: 8, tags: ["Guardian"], text: "End Turn: Give +1 HP to lowest-HP ally.", ab: { when: "end", kind: "buff_lowest_hp_only", val: 2 } },

      // Tier 4 (18)
      { id: "c57", name: "Wyrmclock", tier: 4, atk: 8, hp: 8, tags: ["Mystic", "Beast"], text: "Start: Give +2/+2 to all allies.", ab: { when: "start", kind: "buff_all_both", val: 2 } },
      { id: "c58", name: "Snapgator", tier: 4, atk: 9, hp: 9, tags: ["Tech", "Guardian"], text: "End Turn: Gain +2/+2 permanently.", ab: { when: "end", kind: "self_stats", val: 2 } },
      { id: "c59", name: "Tentacleoom", tier: 4, atk: 8, hp: 8, tags: ["Venom", "Mystic"], text: "Faint: Apply 4 Poison to ALL enemies.", ab: { when: "faint", kind: "poison_all", val: 4 } },
      { id: "c60", name: "Fanflare", tier: 4, atk: 8, hp: 8, tags: ["Mystic", "Guardian"], text: "Start: Deal 3 dmg to front & +2 ATK self.", ab: { when: "start", kind: "dmg_front_buff_self", val: 3 } },
      { id: "c61", name: "Stomprex", tier: 4, atk: 9, hp: 10, tags: ["Beast", "Guardian"], text: "Hurt: Deal 4 dmg to attacker.", ab: { when: "hurt", kind: "thorns", val: 4 } },
      { id: "c62", name: "Spoutleviathan", tier: 4, atk: 8, hp: 10, tags: ["Tech", "Guardian"], text: "Start: Deal 4 dmg to random enemy.", ab: { when: "start", kind: "dmg_random", val: 4 } },
      { id: "c63", name: "Inkjetter", tier: 4, atk: 8, hp: 9, tags: ["Venom", "Guardian"], text: "Start: Apply 2 Poison to front & 2nd foe.", ab: { when: "start", kind: "poison_two", val: 2 } },
      { id: "c64", name: "Antlerstar", tier: 4, atk: 9, hp: 8, tags: ["Mystic", "Beast"], text: "End Turn: Give +2/+2 to ally ahead.", ab: { when: "end", kind: "buff_ahead", val: 2 } },
      { id: "c65", name: "Longneckgiga", tier: 4, atk: 8, hp: 11, tags: ["Beast", "Mystic"], text: "End Turn: Give +1/+2 to lowest-HP ally.", ab: { when: "end", kind: "buff_lowest_hp", val: 2 } },
      { id: "c66", name: "Abyssspout", tier: 4, atk: 9, hp: 11, tags: ["Tech", "Guardian"], text: "Start: Deal 4 dmg to random enemy.", ab: { when: "start", kind: "dmg_random", val: 4 } },
      { id: "c67", name: "Stripefang", tier: 4, atk: 10, hp: 8, tags: ["Beast", "Venom"], text: "Before Attack: Deal 2 dmg to 2nd foe.", ab: { when: "before_atk", kind: "snipe_second", val: 2 } },
      { id: "c68", name: "Manequake", tier: 4, atk: 9, hp: 9, tags: ["Beast", "Guardian"], text: "End Turn: Gain +2/+2 permanently.", ab: { when: "end", kind: "self_stats", val: 2 } },
      { id: "c69", name: "Hornbull", tier: 4, atk: 8, hp: 11, tags: ["Guardian"], text: "Hurt: Deal 4 dmg to attacker.", ab: { when: "hurt", kind: "thorns", val: 4 } },
      { id: "c70", name: "Swampmauler", tier: 4, atk: 8, hp: 10, tags: ["Beast", "Guardian"], text: "Start: +2 ATK per Guardian ally.", ab: { when: "start", kind: "guardian_atk", val: 2 } },
      { id: "c71", name: "Cinderwyrm", tier: 4, atk: 10, hp: 8, tags: ["Mystic", "Venom"], text: "Faint: Apply 4 Poison to ALL enemies.", ab: { when: "faint", kind: "poison_all", val: 4 } },
      { id: "c72", name: "Barkhowler", tier: 4, atk: 9, hp: 9, tags: ["Beast", "Tech"], text: "Start: Give +2/+2 to all allies.", ab: { when: "start", kind: "buff_all_both", val: 2 } },
      { id: "c73", name: "Mireclamper", tier: 4, atk: 9, hp: 10, tags: ["Tech", "Guardian"], text: "Start: Deal 3 dmg to front & +2 ATK self.", ab: { when: "start", kind: "dmg_front_buff_self", val: 3 } },
      { id: "c74", name: "Venomfin", tier: 4, atk: 9, hp: 9, tags: ["Venom", "Mystic"], text: "Start: Apply 2 Poison to front & 2nd foe.", ab: { when: "start", kind: "poison_two", val: 2 } },

      // Tier 1 additions (7) - strange hatchlings and field companions.
      { id: "c75", name: "Glimmergait", tier: 1, atk: 2, hp: 4, tags: ["Mystic", "Beast"], text: "Start: Give +1 HP to the ally ahead.", ab: { when: "start", kind: "buff_ahead_hp", val: 1 } },
      { id: "c76", name: "Mossmote", tier: 1, atk: 2, hp: 5, tags: ["Guardian", "Mystic"], text: "End Turn: Gain +1 HP permanently.", ab: { when: "end", kind: "self_hp_only", val: 1 } },
      { id: "c77", name: "Voltweevil", tier: 1, atk: 3, hp: 3, tags: ["Tech"], text: "Buy: Give +1 ATK to a random ally.", ab: { when: "buy", kind: "buff_atk_random_buy", val: 1 } },
      { id: "c78", name: "Noodlewink", tier: 1, atk: 3, hp: 3, tags: ["Beast", "Mystic"], text: "Start: Give +1 ATK to the ally behind.", ab: { when: "start", kind: "buff_behind", val: 1 } },
      { id: "c79", name: "Prismuck", tier: 1, atk: 2, hp: 4, tags: ["Venom", "Mystic"], text: "Start: Apply 1 Poison to the front enemy.", ab: { when: "start", kind: "poison_front", val: 1 } },
      { id: "c80", name: "Crankle", tier: 1, atk: 2, hp: 5, tags: ["Tech", "Guardian"], text: "Start: Gain Melon perk if none.", ab: { when: "start", kind: "self_melon", val: 1 } },
      { id: "c81", name: "Pebblepup", tier: 1, atk: 3, hp: 3, tags: ["Beast"], text: "Faint: Give +1 HP to a random ally.", ab: { when: "faint", kind: "buff_hp_random", val: 1 } },

      // Tier 2 additions (7) - adaptive and disruptive mid-run units.
      { id: "c82", name: "Siltwhistle", tier: 2, atk: 4, hp: 5, tags: ["Mystic", "Guardian"], text: "End Turn: Give +1/+1 to the lowest-HP ally.", ab: { when: "end", kind: "buff_lowest", val: 1 } },
      { id: "c83", name: "Gasketgull", tier: 2, atk: 4, hp: 4, tags: ["Tech", "Beast"], text: "Start: Deal 2 damage to a random enemy.", ab: { when: "start", kind: "dmg_random", val: 2 } },
      { id: "c84", name: "Velcroach", tier: 2, atk: 4, hp: 5, tags: ["Tech", "Venom"], text: "Faint: Deal 2 damage to the front enemy.", ab: { when: "faint", kind: "dmg_front", val: 2 } },
      { id: "c85", name: "Lumenlurk", tier: 2, atk: 4, hp: 4, tags: ["Mystic", "Venom"], text: "Start: Apply 2 Poison to the front enemy.", ab: { when: "start", kind: "poison_front", val: 2 } },
      { id: "c86", name: "Tatterhorn", tier: 2, atk: 5, hp: 5, tags: ["Beast", "Guardian"], text: "Before Attack: Gain +2 ATK once.", ab: { when: "before_atk", kind: "leap_atk", val: 2 } },
      { id: "c87", name: "Glitchmole", tier: 2, atk: 4, hp: 5, tags: ["Tech", "Guardian"], text: "End Turn: Gain +1/+1 permanently.", ab: { when: "end", kind: "self_stats", val: 1 } },
      { id: "c88", name: "Dreadling", tier: 2, atk: 4, hp: 4, tags: ["Venom", "Mystic"], text: "Faint: Apply 2 Poison to all enemies.", ab: { when: "faint", kind: "poison_all", val: 2 } },

      // Tier 3 additions (6) - unusual specialists with team-shaping abilities.
      { id: "c89", name: "Orbitshell", tier: 3, atk: 6, hp: 7, tags: ["Mystic", "Guardian"], text: "Start: Give +2 ATK to all allies.", ab: { when: "start", kind: "buff_all_atk", val: 2 } },
      { id: "c90", name: "Rattlejaw", tier: 3, atk: 7, hp: 6, tags: ["Beast", "Venom"], text: "Before Attack: Deal 2 damage to the front foe.", ab: { when: "before_atk", kind: "poke_front", val: 2 } },
      { id: "c91", name: "Cablesprout", tier: 3, atk: 6, hp: 7, tags: ["Tech", "Mystic"], text: "End Turn: Give +1/+1 to the ally ahead.", ab: { when: "end", kind: "buff_ahead", val: 1 } },
      { id: "c92", name: "Glassmantis", tier: 3, atk: 7, hp: 6, tags: ["Venom", "Tech"], text: "Start: Apply 2 Poison to the front and second enemy.", ab: { when: "start", kind: "poison_two", val: 2 } },
      { id: "c93", name: "Boulderwisp", tier: 3, atk: 6, hp: 8, tags: ["Guardian"], text: "Start: Gain +3 HP.", ab: { when: "start", kind: "self_hp", val: 3 } },
      { id: "c94", name: "Kitewretch", tier: 3, atk: 7, hp: 6, tags: ["Beast", "Mystic"], text: "Faint: Give +2/+2 to the ally behind.", ab: { when: "faint", kind: "buff_behind_both", val: 2 } },

      // Tier 4 additions (6) - late-run anomalies.
      { id: "c95", name: "Nullcolossus", tier: 4, atk: 8, hp: 10, tags: ["Tech", "Guardian"], text: "Start: Give +2/+2 to all allies.", ab: { when: "start", kind: "buff_all_both", val: 2 } },
      { id: "c96", name: "Starmaw", tier: 4, atk: 9, hp: 8, tags: ["Mystic", "Venom"], text: "Faint: Apply 4 Poison to all enemies.", ab: { when: "faint", kind: "poison_all", val: 4 } },
      { id: "c97", name: "Thundertusk", tier: 4, atk: 8, hp: 11, tags: ["Beast", "Guardian"], text: "Hurt: Deal 4 damage back to the attacker.", ab: { when: "hurt", kind: "thorns", val: 4 } },
      { id: "c98", name: "Chronovex", tier: 4, atk: 10, hp: 8, tags: ["Tech", "Mystic"], text: "End Turn: Gain +2/+2 permanently.", ab: { when: "end", kind: "self_stats", val: 2 } },
      { id: "c99", name: "Abyssalith", tier: 4, atk: 9, hp: 9, tags: ["Venom", "Mystic"], text: "Start: Deal 4 damage to a random enemy.", ab: { when: "start", kind: "dmg_random", val: 4 } },
      { id: "c100", name: "Paladream", tier: 4, atk: 8, hp: 11, tags: ["Mystic", "Guardian"], text: "Start: Give +2/+2 to the ally behind.", ab: { when: "start", kind: "buff_behind_both", val: 2 } }
    ];

    const CREATURE_BY_ID = new Map(CREATURES.map(c => [c.id, c]));
    // Milestones are derived from the existing permanent creature collection. Their
    // claim records live in this arena save; the parent website remains the sole owner
    // of the 100 egg-task ledger.
    const COLLECTION_MILESTONES = Object.freeze([
      { id: "discovery-25", threshold: 25, title: "Field Cartographer", description: "Register 25 different Curioids.", encounterId: "glassroot-warden" },
      { id: "discovery-50", threshold: 50, title: "Signal Interpreter", description: "Register half of the Curioid roster.", encounterId: "mireglass-choir" },
      { id: "discovery-75", threshold: 75, title: "Rift Naturalist", description: "Document 75 different Curioids.", encounterId: "circuit-crown" },
      { id: "discovery-100", threshold: 100, title: "The Complete Index", description: "Discover all 100 Curioids.", encounterId: "abyssal-monarch" }
    ]);
    const RARE_ENCOUNTERS = Object.freeze([
      { id: "glassroot-warden", threshold: 25, name: "Glassroot Warden", title: "The Rootbound Sentinel", description: "A defensive formation guarding the first strange signal.", personality: "ward", units: [{cid:"c93",copies:2,perk:"garlic"},{cid:"c81",copies:1},{cid:"c91",copies:1},{cid:"c75",copies:1}] },
      { id: "mireglass-choir", threshold: 50, name: "Mireglass Choir", title: "Voices Beneath the Fen", description: "Poison specialists that punish teams which cannot finish a fight quickly.", personality: "mire", units: [{cid:"c71",copies:2,perk:"garlic"},{cid:"c92",copies:1},{cid:"c88",copies:1},{cid:"c85",copies:1},{cid:"c63",copies:1}] },
      { id: "circuit-crown", threshold: 75, name: "Circuit Crown", title: "The Unstable Relay", description: "A linked Tech formation built around escalating team buffs.", personality: "weave", units: [{cid:"c95",copies:2,perk:"garlic"},{cid:"c98",copies:1},{cid:"c89",copies:1},{cid:"c72",copies:1},{cid:"c77",copies:1}] },
      { id: "abyssal-monarch", threshold: 100, name: "Abyssal Monarch", title: "The Last Uncatalogued", description: "A final mixed formation of late-tier anomalies.", personality: "redline", units: [{cid:"c99",copies:2,perk:"garlic"},{cid:"c96",copies:1},{cid:"c100",copies:1},{cid:"c72",copies:1},{cid:"c68",copies:1}] }
    ]);
    const COLLECTION_MILESTONE_IDS = new Set(COLLECTION_MILESTONES.map(item => item.id));
    const RARE_ENCOUNTER_IDS = new Set(RARE_ENCOUNTERS.map(item => item.id));
    const SPECIAL_CREATURES = {
      bee: { id: "bee", name: "Honeybee", tier: 1, atk: 2, hp: 2, tags: ["Beast", "Mystic"], palette: 46 },
      shrimp: { id: "shrimp", name: "Scrapshrimp", tier: 1, atk: 2, hp: 2, tags: ["Tech", "Guardian"], palette: 188 }
    };

    const FOODS = [
      { id: "apple", name: "Apple", emoji: "🍎", tier: 1, cost: 2, kind: "stat", atk: 1, hp: 1, perk: null, desc: "+1 ATK, +1 HP to 1 Curioid" },
      { id: "honey", name: "Honey", emoji: "🍯", tier: 1, cost: 2, kind: "perk", atk: 0, hp: 0, perk: "honey", desc: "Perk: Summon a 2/2 Honeybee on faint" },
      { id: "garlic", name: "Garlic", emoji: "🧄", tier: 2, cost: 2, kind: "perk", atk: 0, hp: 0, perk: "garlic", desc: "Perk: Take 2 less dmg from hits" },
      { id: "cupcake", name: "Cupcake", emoji: "🧁", tier: 2, cost: 2, kind: "temp_stat", atk: 3, hp: 3, perk: null, desc: "+3/+3 until end of battle" },
      { id: "melon", name: "Melon", emoji: "🍈", tier: 3, cost: 3, kind: "perk", atk: 0, hp: 0, perk: "melon", desc: "Perk: Block 15 dmg once in battle" },
      { id: "pear", name: "Pear", emoji: "🍐", tier: 3, cost: 3, kind: "stat", atk: 2, hp: 2, perk: null, desc: "+2 ATK, +2 HP to 1 Curioid" }
    ];

    const FOOD_BY_ID = new Map(FOODS.map(f => [f.id, f]));

    // Tactical profiles rotate every two rounds. They change composition priorities,
    // not hidden combat stats, so higher difficulty comes from decisions rather than cheating.
    const ENEMY_PERSONALITIES = Object.freeze([
      { id: "redline", name: "The Redline", icon: "⚔️", description: "Aggressive burst damage", tags: ["Beast", "Tech"], kinds: ["dmg_front", "dmg_front_buff_self", "dmg_random", "poke_front", "snipe_second", "leap_atk", "front_atk"], frontKinds: ["dmg_front", "dmg_front_buff_self", "poke_front", "leap_atk", "front_atk", "thorns"], rearKinds: ["snipe_second", "dmg_random", "buff_behind", "buff_ahead_atk"], frontTags: ["Beast"], rearTags: ["Tech"] },
      { id: "mire", name: "Mire Oracle", icon: "☠️", description: "Poison pressure and attrition", tags: ["Venom", "Mystic"], kinds: ["poison_front", "poison_all", "poison_two", "dmg_poison_front", "poison_atk", "debuff_atk"], frontKinds: ["poison_front", "dmg_poison_front", "poison_atk", "thorns"], rearKinds: ["poison_all", "poison_two", "debuff_atk", "buff_tag_atk", "buff_all_atk"], frontTags: ["Guardian"], rearTags: ["Venom", "Mystic"] },
      { id: "ward", name: "Stone Choir", icon: "🛡️", description: "Guardians, durability and sustain", tags: ["Guardian", "Mystic"], kinds: ["self_melon", "self_hp", "self_hp_only", "self_hp_heavy", "buff_hp_random_start", "buff_lowest", "buff_lowest_hp", "buff_lowest_hp_only", "buff_all_both"], frontKinds: ["self_melon", "self_hp", "self_hp_only", "self_hp_heavy", "thorns"], rearKinds: ["buff_hp_random_start", "buff_lowest", "buff_lowest_hp", "buff_lowest_hp_only", "buff_all_both", "buff_behind_hp"], frontTags: ["Guardian"], rearTags: ["Mystic"] },
      { id: "weave", name: "Circuit Bloom", icon: "✦", description: "Team buffs and linked synergies", tags: ["Tech", "Beast"], kinds: ["buff_all_atk", "buff_all_both", "buff_behind", "buff_behind_hp", "buff_ahead", "buff_ahead_atk", "buff_ahead_hp", "buff_atk_random_start", "buff_tag_atk", "buff_both_random"], frontKinds: ["dmg_front", "dmg_front_buff_self", "leap_atk", "front_atk", "self_stats", "self_atk_hp"], rearKinds: ["buff_all_atk", "buff_all_both", "buff_behind", "buff_behind_hp", "buff_ahead", "buff_ahead_atk", "buff_ahead_hp", "buff_atk_random_start", "buff_tag_atk", "buff_both_random"], frontTags: ["Beast"], rearTags: ["Tech", "Mystic"] }
    ]);
    function getEnemyPersonality(roundNum = state?.round || 1) {
      const round = Math.max(1, Math.trunc(Number(roundNum) || 1));
      return ENEMY_PERSONALITIES[Math.floor((round - 1) / 2) % ENEMY_PERSONALITIES.length];
    }
    function findEnemyPersonality(id) {
      return ENEMY_PERSONALITIES.find(item => item.id === id) || null;
    }

    const QUESTS = [
      { id: "q1", clue: "??? - \"Reach the bottom of the Abyssal Trench.\"", bias: 2 },
      { id: "q2", clue: "??? - \"Feed the clicker 10 times.\"", bias: 1 },
      { id: "q3", clue: "??? - \"Run a calculation in the Math Widget.\"", bias: 2 },
      { id: "q4", clue: "??? - \"Type 'egg' on your keyboard.\"", bias: 3 },
      { id: "q5", clue: "??? - \"Hover over the bottom-right radar for 3s.\"", bias: 2 },
      { id: "q6", clue: "??? - \"Switch browser tabs and come back.\"", bias: 3 },
      { id: "q7", clue: "??? - \"Click rapidly 6 times in 1.5s.\"", bias: 2 },
      { id: "q8", clue: "??? - \"Toggle light/dark theme.\"", bias: 1 },
      { id: "q9", clue: "??? - \"Stay active on the site for 35s.\"", bias: 3 },
      { id: "q10", clue: "??? - \"Post a message in the Note Stream.\"", bias: 2 },
      { id: "q11", clue: "??? - \"Click Ping Signal.\"", bias: 1 },
      { id: "q12", clue: "??? - \"Unlock at least 6 mysteries.\"", bias: 4 },
      { id: "q13", clue: "??? - \"Open the 20-Pool Builder tab.\"", bias: 2 },
      { id: "q14", clue: "??? - \"Roll the shop or inspect the Mystery List.\"", bias: 2 },
      { id: "q15", clue: "??? - Explore the Operating Systems district.", bias: 1, site: { kind: "category", id: "operating-systems" } },
      { id: "q16", clue: "??? - Enter ADMINISTRATIVE CREATIVE ENVIRONMENT and inspect its Directorate.", bias: 2, site: { kind: "project", id: "aura-synthesis" } },
      { id: "q17", clue: "??? - Descend into Sovereign Photographic Editor.", bias: 2, site: { kind: "project", id: "umbra-os" } },
      { id: "q18", clue: "??? - Open Cognitive Field's Cognitive Field.", bias: 3, site: { kind: "project", id: "aether-os" } },
      { id: "q19", clue: "??? - Visit the Sandbox OS workshop.", bias: 2, site: { kind: "project", id: "sandbox-os" } },
      { id: "q20", clue: "??? - Enter the Digital Art district.", bias: 1, site: { kind: "category", id: "digital-art" } },
      { id: "q21", clue: "??? - Explore the Sound & Motion district.", bias: 2, site: { kind: "category", id: "sound-motion" } },
      { id: "q22", clue: "??? - Explore the Stories district.", bias: 2, site: { kind: "category", id: "strange-archives" } },
      { id: "q23", clue: "??? - Explore the Web Experiments district.", bias: 1, site: { kind: "category", id: "web-experiments" } },
      { id: "q24", clue: "??? - Explore the Applications & Tools district.", bias: 2, site: { kind: "category", id: "creative-tools" } },
      { id: "q25", clue: "??? - Create or generate something in a project.", bias: 2, site: { kind: "stat", id: "creates", min: 1 } },
      { id: "q26", clue: "??? - Save or export something from a project.", bias: 3, site: { kind: "stat", id: "exports", min: 1 } },
      { id: "q27", clue: "??? - Search the CURIOID catalogue.", bias: 1, site: { kind: "stat", id: "searches", min: 1 } },
      { id: "q28", clue: "??? - Touch or draw on a creative canvas.", bias: 2, site: { kind: "stat", id: "canvas", min: 1 } },
      { id: "q29", clue: "??? - Visit six different project rooms.", bias: 3, site: { kind: "projects", min: 6 } },
      { id: "q30", clue: "??? - Explore all seven CURIOID districts.", bias: 4, site: { kind: "categories", min: 7 } },
      { id: "q31", clue: "??? - Submit a form in any CURIOID project.", bias: 1, site: { kind: "stat", id: "forms", min: 1 } },
      { id: "q32", clue: "??? - Import a local file into a creative project.", bias: 3, site: { kind: "stat", id: "imports", min: 1 } },
      { id: "q33", clue: "??? - Perform ten different project actions.", bias: 2, site: { kind: "stat", id: "actions", min: 10 } },
      { id: "q34", clue: "??? - Visit ten different project rooms.", bias: 4, site: { kind: "projects", min: 10 } },
      { id: "q35", clue: "??? - Explore the Tiny Games district itself.", bias: 1, site: { kind: "category", id: "tiny-games" } },
      { id: "q36", clue: "??? - Boot the Uncatalogued Desktop in Doors98.", bias: 2, site: { kind: "project", id: "dead-interface" } },
      { id: "q37", clue: "??? - Visit THE RECIPE FOUNDRY and inspect its food laboratory.", bias: 2, site: { kind: "project", id: "food-alchemy" } },
      { id: "q38", clue: "??? - Enter the Chambers of Echoes sound world.", bias: 3, site: { kind: "project", id: "echonoise-os" } }
    ];

    const STORAGE_KEY = "curioids_save_v4";
    // Five independent creature offers make the first decision a real draft,
    // while the two food offers remain a separate tactical shelf.
    const CURIOID_SHOP_UNIT_SLOTS = 5;

    function curioidShopOfferCount(round) {
      const currentRound = Math.max(1, Math.trunc(Number(round) || 1));
      return currentRound >= 9 ? 5 : currentRound >= 5 ? 4 : 3;
    }

    function defaultState() {
      const starters = ["c01", "c02", "c03", "c04", "c05", "c06", "c07", "c08", "c09", "c10", "c11", "c12"];
      return {
        unlocked: [...starters],
        pool: [...starters],
        completedQuests: [],
        pendingRewards: [],
        activeReward: null,
        fieldSurveyProgress: 0,
        fieldSurveys: 0,
        luckyShard: 0,
        claimedCollectionMilestones: [],
        completedRareEncounters: [],
        queuedRareEncounter: null,
        enemyPersonality: "redline",
        eggDust: 0,
        gold: 10,
        trophies: 0,
        lives: 5,
        round: 1,
        gameOver: false,
        victory: false,
        board: [null, null, null, null, null],
        nextEnemy: null,
        shopUnits: [],
        shopFoods: [],
        activeSeconds: 0,
        feedCount: 0,
        keyBuffer: "",
        clickTimes: [],
        hoverStart: null
      };
    }

    let stateStorageRaw = null;
    let stateStorageObservedRaw = null;
    let stateStorageReadOnly = false;
    let stateStorageReason = "";
    let stateStorageNoticeShown = false;
    let stateStorageRecoveryExported = false;
    let stateSaveSuppressed = false;
    let stateSaveQueue = Promise.resolve();

    let state = loadState();
    let selectedIdx = null;
    let battling = false;
    let compactLog = false;

    function curioidNormalizeStoredState(parsed, base) {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return base;
      const boundedInt = (value, fallback, min, max) => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.trunc(number))) : fallback;
      };
      const boundedNumber = (value, fallback, min, max) => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
      };
      const uniqueIds = (value, registry, limit) => Array.isArray(value)
        ? [...new Set(value.filter(id => typeof id === "string" && registry.has(id)))].slice(0, limit)
        : [];
      const safePerk = value => ["honey", "garlic", "melon"].includes(value) ? value : null;
      const safeUnit = value => {
        if (!value || typeof value !== "object" || !CREATURE_BY_ID.has(value.cid)) return null;
        return {
          cid: value.cid,
          copies: boundedInt(value.copies, 1, 1, 6),
          bonusAtk: boundedInt(value.bonusAtk, 0, 0, 500),
          bonusHp: boundedInt(value.bonusHp, 0, 0, 500),
          tempAtk: boundedInt(value.tempAtk, 0, -100, 100),
          tempHp: boundedInt(value.tempHp, 0, -100, 100),
          perk: safePerk(value.perk)
        };
      };
      const unlocked = uniqueIds(parsed.unlocked, CREATURE_BY_ID, CREATURES.length);
      const unlockedIds = new Set(unlocked.length ? unlocked : base.unlocked);
      const pool = uniqueIds(parsed.pool, CREATURE_BY_ID, 20).filter(id => unlockedIds.has(id));
      const board = Array.isArray(parsed.board) && parsed.board.length === 5
        ? parsed.board.map(safeUnit)
        : base.board;
      const safeEnemy = value => {
        if (!value || typeof value !== "object" || !CREATURE_BY_ID.has(value.cid)) return null;
        return {
          ...safeUnit(value),
          perk: safePerk(value.perk)
        };
      };
      const questIds = new Set(QUESTS.map(item => item.id));
      const safeReward = value => {
        if (!value || typeof value !== "object" || !(questIds.has(value.qid) || value.qid === "survey")) return null;
        const result = { qid: value.qid, biasTier: boundedInt(value.biasTier, 1, 1, 4) };
        if (typeof value.hatchedCreatureId === "string" && CREATURE_BY_ID.has(value.hatchedCreatureId)) result.hatchedCreatureId = value.hatchedCreatureId;
        return result;
      };
      const pendingRewards = Array.isArray(parsed.pendingRewards)
        ? parsed.pendingRewards.map(safeReward).filter(Boolean).slice(0, 32)
        : base.pendingRewards;
      const activeReward = safeReward(parsed.activeReward);
      const nextEnemy = Array.isArray(parsed.nextEnemy)
        ? parsed.nextEnemy.slice(0, 5).map(safeEnemy).filter(Boolean)
        : base.nextEnemy;
      const rawShopUnits = Array.isArray(parsed.shopUnits) ? parsed.shopUnits : null;
      const shopUnits = rawShopUnits
        ? Array.from({ length: CURIOID_SHOP_UNIT_SLOTS }, (_, index) => {
            const item = rawShopUnits[index];
            return item && typeof item === "object" && CREATURE_BY_ID.has(item.cid)
              ? { cid: item.cid, frozen: item.frozen === true }
              : null;
          })
        : base.shopUnits;
      // v1.535 saves had three recruit slots. Preserve each current offer and
      // freeze flag. If the saved round has since unlocked a wider market, add
      // only those newly available offers while at least one old offer remains.
      // Fully purchased shops receive no retroactive extra purchases.
      const legacyShopHasStock = rawShopUnits && rawShopUnits.some(item => item && typeof item === "object" && CREATURE_BY_ID.has(item.cid));
      if (rawShopUnits && rawShopUnits.length === 3 && legacyShopHasStock && parsed.gameOver !== true && parsed.victory !== true) {
        const currentRound = Math.max(1, Math.trunc(Number(parsed.round) || 1));
        const targetSlots = curioidShopOfferCount(currentRound);
        const trophies = boundedInt(parsed.trophies, 0, 0, 10);
        const maxTier = trophies >= 7 ? 4 : trophies >= 4 ? 3 : trophies >= 2 ? 2 : 1;
        const shopIds = pool.length ? pool : [...unlockedIds];
        const candidates = shopIds.map(id => CREATURE_BY_ID.get(id)).filter(creature => creature && creature.tier <= maxTier);
        const source = candidates.length ? candidates : CREATURES.filter(creature => creature.tier <= maxTier);
        for (let index = 3; index < targetSlots; index += 1) {
          const recruit = chooseShopItem(source);
          shopUnits[index] = recruit ? { cid: recruit.id, frozen: false } : null;
        }
      }
      const shopFoods = Array.isArray(parsed.shopFoods)
        ? Array.from({ length: 2 }, (_, index) => {
            const item = parsed.shopFoods[index];
            return item && typeof item === "object" && FOOD_BY_ID.has(item.id)
              ? { id: item.id, frozen: item.frozen === true }
              : null;
          })
        : base.shopFoods;
      return {
        ...base,
        unlocked: unlockedIds.size ? [...unlockedIds] : base.unlocked,
        pool: pool.length ? pool : base.pool,
        completedQuests: uniqueIds(parsed.completedQuests, questIds, QUESTS.length),
        pendingRewards,
        activeReward,
        fieldSurveyProgress: boundedInt(parsed.fieldSurveyProgress, 0, 0, 2),
        fieldSurveys: boundedInt(parsed.fieldSurveys, 0, 0, 1000000),
        luckyShard: boundedInt(parsed.luckyShard, 0, 0, 99),
        claimedCollectionMilestones: uniqueIds(parsed.claimedCollectionMilestones, COLLECTION_MILESTONE_IDS, COLLECTION_MILESTONES.length),
        completedRareEncounters: uniqueIds(parsed.completedRareEncounters, RARE_ENCOUNTER_IDS, RARE_ENCOUNTERS.length),
        queuedRareEncounter: RARE_ENCOUNTER_IDS.has(parsed.queuedRareEncounter) ? parsed.queuedRareEncounter : null,
        enemyPersonality: findEnemyPersonality(parsed.enemyPersonality)?.id || getEnemyPersonality(boundedInt(parsed.round, base.round, 1, 1000)).id,
        eggDust: boundedInt(parsed.eggDust, 0, 0, 1000),
        gold: boundedInt(parsed.gold, base.gold, 0, 9999),
        trophies: boundedInt(parsed.trophies, 0, 0, 10),
        lives: boundedInt(parsed.lives, base.lives, 0, 5),
        round: boundedInt(parsed.round, base.round, 1, 1000),
        gameOver: parsed.gameOver === true,
        victory: parsed.victory === true,
        board,
        nextEnemy,
        shopUnits,
        shopFoods,
        activeSeconds: boundedInt(parsed.activeSeconds, 0, 0, 10000000),
        feedCount: boundedInt(parsed.feedCount, 0, 0, 10000000),
        keyBuffer: typeof parsed.keyBuffer === "string" ? parsed.keyBuffer.slice(-40) : "",
        clickTimes: Array.isArray(parsed.clickTimes) ? parsed.clickTimes.map(value => boundedNumber(value, NaN, 0, 1e15)).filter(Number.isFinite).slice(-8) : [],
        hoverStart: parsed.hoverStart == null ? null : boundedNumber(parsed.hoverStart, null, 0, 1e15)
      };
    }

    const EGG_COLLECTION_STORAGE_KEY = "curioid-egg-collection-v1";
    function readExternalCreatureIds() {
      const ids = new Set();
      try {
        const raw = localStorage.getItem(EGG_COLLECTION_STORAGE_KEY);
        if (!raw || raw.length > 32768) return ids;
        const saved = JSON.parse(raw);
        if (saved && [1, 2].includes(saved.version) && Array.isArray(saved.creatures)) {
          saved.creatures.forEach(id => { if (typeof id === "string" && CREATURE_BY_ID.has(id)) ids.add(id); });
        }
      } catch { /* Site collection is optional; keep the local arena save playable. */ }
      return ids;
    }
    function readExternalEggDust() {
      try {
        const raw = localStorage.getItem(EGG_COLLECTION_STORAGE_KEY);
        if (!raw || raw.length > 32768) return 0;
        const saved = JSON.parse(raw);
        return saved && [1, 2].includes(saved.version) && Number.isSafeInteger(saved.dust) ? Math.max(0, Math.min(1000, saved.dust)) : 0;
      } catch { return 0; }
    }
    function mergeExternalCollection(savedState) {
      const merged = new Set(savedState.unlocked);
      readExternalCreatureIds().forEach(id => merged.add(id));
      savedState.unlocked = [...merged].filter(id => CREATURE_BY_ID.has(id)).slice(0, CREATURES.length);
      savedState.eggDust = Math.max(savedState.eggDust || 0, readExternalEggDust());
      savedState.pool = (savedState.pool || []).filter(id => savedState.unlocked.includes(id)).slice(0, 20);
      const queued = RARE_ENCOUNTERS.find(item => item.id === savedState.queuedRareEncounter);
      if (queued && (savedState.unlocked.length < queued.threshold || (savedState.completedRareEncounters || []).includes(queued.id))) savedState.queuedRareEncounter = null;
      return savedState;
    }
    async function curioidsCommitArenaState(storage, locks, expectedRaw, serialized) {
      if (!locks || typeof locks.request !== "function") {
        throw new Error("This browser cannot safely coordinate arena saves across tabs.");
      }
      return locks.request("curioids:arena-save:v1", { mode: "exclusive" }, () => {
        const current = storage.getItem(STORAGE_KEY);
        if (current !== expectedRaw) {
          const error = new Error("The arena save changed in another tab. The newer saved run was preserved; reload before continuing.");
          error.code = "CURIOIDS_SAVE_CONFLICT";
          error.currentRaw = current;
          throw error;
        }
        try {
          storage.setItem(STORAGE_KEY, serialized);
        } catch (writeError) {
          let after;
          try { after = storage.getItem(STORAGE_KEY); }
          catch (readError) {
            throw new Error(`Arena save outcome is uncertain because read-back failed: ${readError?.message || "storage unavailable"}.`);
          }
          if (after === serialized) return serialized;
          if (after !== expectedRaw) {
            const conflict = new Error("The arena save changed during an unsuccessful write. The newer record was preserved.");
            conflict.code = "CURIOIDS_SAVE_CONFLICT";
            conflict.currentRaw = after;
            throw conflict;
          }
          throw writeError;
        }
        if (storage.getItem(STORAGE_KEY) !== serialized) {
          const error = new Error("Arena save failed read-back verification.");
          error.code = "CURIOIDS_SAVE_VERIFY";
          error.currentRaw = storage.getItem(STORAGE_KEY);
          throw error;
        }
        return serialized;
      });
    }

    function loadState() {
      const base = defaultState();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        stateStorageRaw = raw;
        stateStorageObservedRaw = raw;
        if (raw === null) return mergeExternalCollection(base);
        if (raw.length > 262144) throw new Error("The saved arena exceeds its 256 KB safety limit.");
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("The saved arena has an invalid top-level structure.");
        }
        return mergeExternalCollection(curioidNormalizeStoredState(parsed, base));
      } catch (error) {
        stateStorageReadOnly = true;
        stateStorageReason = String(error?.message || "The original arena save could not be read.").slice(0, 180);
        stateStorageObservedRaw = typeof stateStorageRaw === "string" ? stateStorageRaw : null;
        return mergeExternalCollection(base);
      }
    }

    function saveState() {
      if (stateSaveSuppressed) return Promise.resolve(true);
      if (stateStorageReadOnly) return Promise.resolve(false);
      let serialized;
      try { serialized = JSON.stringify(state); }
      catch (error) {
        stateStorageReadOnly = true;
        stateStorageReason = `The current arena state could not be serialized: ${String(error?.message || error).slice(0, 120)}`;
        return Promise.resolve(false);
      }
      const task = stateSaveQueue.then(async () => {
        if (stateStorageReadOnly) return false;
        try {
          await curioidsCommitArenaState(localStorage, navigator.locks, stateStorageRaw, serialized);
          stateStorageRaw = serialized;
          stateStorageObservedRaw = serialized;
          return true;
        } catch (error) {
          let current;
          try { current = localStorage.getItem(STORAGE_KEY); }
          catch (_) { current = undefined; }
          if (current === serialized) {
            stateStorageRaw = serialized;
            stateStorageObservedRaw = serialized;
            return true;
          }
          stateStorageObservedRaw = current;
          stateStorageReadOnly = true;
          stateStorageReason = String(error?.message || "The arena save could not be verified.").slice(0, 180);
          if (!stateStorageNoticeShown) {
            stateStorageNoticeShown = true;
            toast(`ARENA SAVE PAUSED / ${stateStorageReason} Export a recovery copy before closing this page.`);
          }
          return false;
        }
      });
      stateSaveQueue = task.then(() => undefined, () => undefined);
      return task;
    }

    function getShopTier() {
      if (state.trophies >= 7) return 4;
      if (state.trophies >= 4) return 3;
      if (state.trophies >= 2) return 2;
      return 1;
    }

    function getLevel(copies) {
      if (copies >= 6) return 3;
      if (copies >= 3) return 2;
      return 1;
    }

    function scaleVal(base, lv) {
      if (lv === 3) return Math.max(1, Math.round(base * 2.3));
      if (lv === 2) return Math.max(1, Math.round(base * 1.55));
      return base;
    }

    function effStats(u) {
      const c = CREATURE_BY_ID.get(u.cid);
      const lv = getLevel(u.copies);
      const lvBonus = lv === 3 ? 5 : lv === 2 ? 2 : 0;
      return {
        atk: c.atk + (u.bonusAtk || 0) + lvBonus,
        hp: c.hp + (u.bonusHp || 0) + lvBonus,
        lv
      };
    }

    // Sound is opt-in, local Web Audio only, and never starts until a player gesture.
    const AUDIO_STORAGE_KEY = "curioids_audio_v1";
    let audioEnabled = false;
    let audioVolume = 0.45;
    let battleReplaySpeed = 1;
    let audioContext = null;
    let audioMaster = null;
    let battleFx = [];
    let skipBattleAnimation = false;

    const CURIOIDS_AUDIO_DEFAULTS = Object.freeze({ enabled: false, volume: 0.45, replaySpeed: 1 });
    let audioSettingsReadOnly = false;
    let audioSettingsReason = "";

    function curioidsParseAudioSettings(raw) {
      if (raw === null) return { ...CURIOIDS_AUDIO_DEFAULTS };
      if (typeof raw !== "string" || raw.length > 2048) throw new Error("Saved audio preferences exceed their size limit.");
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Saved audio preferences have an invalid structure.");
      const enabled = saved.enabled === undefined ? false : saved.enabled;
      const volume = saved.volume === undefined ? 0.45 : saved.volume;
      const replaySpeed = saved.replaySpeed === undefined ? 1 : saved.replaySpeed;
      if (typeof enabled !== "boolean" || !Number.isFinite(volume) || volume < 0 || volume > 1 || ![1, 2, 4].includes(replaySpeed)) {
        throw new Error("Saved audio preferences contain invalid values.");
      }
      return { enabled, volume, replaySpeed };
    }

    async function curioidsMutateAudioSettings(storage, locks, field, value) {
      if (!Object.prototype.hasOwnProperty.call(CURIOIDS_AUDIO_DEFAULTS, field)) throw new TypeError("Unknown Curioids audio preference.");
      if (field === "enabled" && typeof value !== "boolean") throw new TypeError("Sound enabled must be boolean.");
      if (field === "volume" && (!Number.isFinite(value) || value < 0 || value > 1)) throw new TypeError("Sound volume must be between zero and one.");
      if (field === "replaySpeed" && ![1, 2, 4].includes(value)) throw new TypeError("Replay speed is not supported.");
      if (!locks || typeof locks.request !== "function") throw new Error("This browser cannot safely coordinate audio preferences across tabs.");
      return locks.request("curioids:audio-preferences:v1", { mode: "exclusive" }, () => {
        const current = curioidsParseAudioSettings(storage.getItem(AUDIO_STORAGE_KEY));
        const next = { ...current, [field]: value };
        const serialized = JSON.stringify(next);
        try { storage.setItem(AUDIO_STORAGE_KEY, serialized); }
        catch (writeError) {
          let after;
          try { after = storage.getItem(AUDIO_STORAGE_KEY); }
          catch (readError) { throw new Error(`Audio preference save outcome is uncertain: ${readError?.message || "read-back failed"}.`); }
          if (after !== serialized) throw writeError;
        }
        if (storage.getItem(AUDIO_STORAGE_KEY) !== serialized) throw new Error("Audio preferences failed read-back verification.");
        return next;
      });
    }

    function applyAudioSettings(saved) {
      audioEnabled = saved.enabled;
      audioVolume = saved.volume;
      battleReplaySpeed = saved.replaySpeed;
      if (audioMaster && audioContext) audioMaster.gain.setTargetAtTime(audioEnabled ? audioVolume : 0, audioContext.currentTime, .025);
      updateAudioControls();
    }

    function loadAudioSettings() {
      try { applyAudioSettings(curioidsParseAudioSettings(localStorage.getItem(AUDIO_STORAGE_KEY))); }
      catch (error) {
        audioSettingsReadOnly = true;
        audioSettingsReason = String(error?.message || error).slice(0, 150);
      }
    }

    async function saveAudioSettings(field) {
      if (audioSettingsReadOnly) {
        toast(`AUDIO SETTINGS READ-ONLY / ${audioSettingsReason} The original preference record was preserved.`);
        return false;
      }
      const value = field === "enabled" ? audioEnabled : field === "volume" ? audioVolume : field === "replaySpeed" ? battleReplaySpeed : undefined;
      try {
        await curioidsMutateAudioSettings(localStorage, navigator.locks, field, value);
        return true;
      } catch (error) {
        audioSettingsReadOnly = true;
        audioSettingsReason = String(error?.message || error).slice(0, 150);
        toast(`AUDIO SETTINGS NOT SAVED / ${audioSettingsReason}`);
        return false;
      }
    }

    function updateAudioControls() {
      const toggle = document.getElementById("sound-toggle");
      const slider = document.getElementById("sound-volume");
      const output = document.getElementById("sound-volume-value");
      if (toggle) {
        toggle.textContent = audioEnabled ? "🔊 Sound On" : "🔇 Sound Off";
        toggle.setAttribute("aria-pressed", String(audioEnabled));
      }
      if (slider) slider.value = String(Math.round(audioVolume * 100));
      if (output) output.textContent = `${Math.round(audioVolume * 100)}%`;
    }

    function getAudioGraph() {
      if (!audioEnabled) return null;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        if (!audioContext) {
          audioContext = new AudioCtor();
          audioMaster = audioContext.createGain();
          audioMaster.gain.value = audioVolume;
          audioMaster.connect(audioContext.destination);
        }
        if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
        if (audioMaster) audioMaster.gain.setTargetAtTime(audioVolume, audioContext.currentTime, .025);
        return audioContext;
      } catch { return null; }
    }

    function playSfx(kind = "ui", strength = 1) {
      const context = getAudioGraph();
      if (!context || !audioMaster || audioVolume <= 0 || document.hidden) return;
      const now = context.currentTime;
      const recipes = {
        ui: [440, 560, .055, "sine", .18],
        purchase: [520, 880, .17, "triangle", .35],
        roll: [300, 620, .12, "sine", .24],
        hit: [180, 68, .14, "square", .31],
        critical: [240, 52, .23, "sawtooth", .42],
        poison: [380, 145, .19, "triangle", .22],
        faint: [210, 72, .3, "sine", .34],
        hatch: [420, 1040, .36, "triangle", .38],
        win: [540, 980, .42, "sine", .3],
        lose: [260, 110, .4, "triangle", .26]
      };
      const [startHz, endHz, duration, wave, loudness] = recipes[kind] || recipes.ui;
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(startHz, now);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, endHz), now + duration);
        gain.gain.setValueAtTime(.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0001, audioVolume * loudness * Math.max(.2, Math.min(1.5, strength))), now + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
        oscillator.connect(gain);
        gain.connect(audioMaster);
        oscillator.start(now);
        oscillator.stop(now + duration + .025);
      } catch { /* Unsupported audio must not affect gameplay. */ }
    }

    function recordBattleFx(event) {
      if (battleFx.length < 120) battleFx.push(event);
    }

    function escapeGameText(value) {
      return String(value ?? "").replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[char]));
    }

    // Battle logs can include mutable saved/import-derived strings. Parse only
    // the tiny formatting allowlist into DOM nodes; never feed log data to an
    // HTML parser. Unsupported tags and attributes remain ordinary text.
    function safeBattleLogNodes(value) {
      const source = String(value ?? "").replace(/&amp;/gi, "&");
      const tagPattern = /<\/?(b|strong|em|i)\b[^>]*>/gi;
      const fragment = document.createDocumentFragment();
      const parents = [fragment];
      const stack = [];
      let cursor = 0;
      let match;
      const appendText = text => {
        if (text) parents[parents.length - 1].appendChild(document.createTextNode(text));
      };
      while ((match = tagPattern.exec(source))) {
        appendText(source.slice(cursor, match.index));
        const rawTag = match[0];
        const tag = match[1].toLowerCase();
        const normalizedTag = rawTag.toLowerCase();
        const plainOpen = normalizedTag === `<${tag}>`;
        const plainClose = normalizedTag === `</${tag}>`;
        const fixedColorOpen = tag === "b" && /^<b\s+style=(["'])color:var\(--(?:good|bad)\)\1>$/i.test(rawTag);
        if (plainOpen || fixedColorOpen) {
          const element = document.createElement(tag);
          parents[parents.length - 1].appendChild(element);
          parents.push(element);
          stack.push(tag);
        } else if (plainClose && stack[stack.length - 1] === tag) {
          stack.pop();
          parents.pop();
        } else {
          appendText(rawTag);
        }
        cursor = tagPattern.lastIndex;
      }
      appendText(source.slice(cursor));
      return fragment;
    }

    loadAudioSettings();

    function toast(msg) {
      const box = document.getElementById("toast-container");
      const d = document.createElement("div");
      d.className = "toast";
      d.textContent = msg;
      box.appendChild(d);
      setTimeout(() => d.remove(), 3400);
    }

    if (stateStorageReadOnly) {
      toast(`ARENA SAVE READ-ONLY / ${stateStorageReason} The original stored bytes were not replaced. Export a recovery copy before continuing.`);
    }

    function logLine(html, important = false) {
      if (compactLog && !important) return;
      const box = document.getElementById("battle-log");
      const div = document.createElement("div");
      div.className = "log-entry";
      div.appendChild(safeBattleLogNodes(html));
      box.prepend(div);
    }

    // =========================================================================
    // 2. SHOP, FREEZE & ECONOMY
    // =========================================================================
    function chooseShopItem(items, lucky = false) {
      if (!items.length) return null;
      if (!lucky) return items[Math.floor(Math.random() * items.length)];
      const weights = items.map(item => Math.max(1, Number(item.tier) || 1) ** 2.35);
      const total = weights.reduce((sum, value) => sum + value, 0);
      let roll = Math.random() * total;
      for (let index = 0; index < items.length; index++) {
        roll -= weights[index];
        if (roll <= 0) return items[index];
      }
      return items[items.length - 1];
    }

    function rollShop(free = false, internalBattleRefresh = false, lucky = false) {
      if ((battling && !internalBattleRefresh) || state.gameOver || state.victory) return;
      if (!free) {
        if (state.gold < 1) return toast("Need 1G to roll.");
        state.gold -= 1;
        unlockQuest("q14");
      }

      const maxTier = getShopTier();
      const poolCreatures = (state.pool.length ? state.pool : state.unlocked)
        .map(id => CREATURE_BY_ID.get(id))
        .filter(c => c && c.tier <= maxTier);
      const fallback = CREATURES.filter(c => c.tier <= maxTier);
      const src = poolCreatures.length ? poolCreatures : fallback;

      const nextUnits = [];
      const activeUnitOffers = curioidShopOfferCount(state.round);
      for (let i = 0; i < CURIOID_SHOP_UNIT_SLOTS; i++) {
        if (i >= activeUnitOffers) {
          nextUnits.push(null);
        } else if (state.shopUnits[i] && state.shopUnits[i].frozen) {
          nextUnits.push(state.shopUnits[i]);
        } else {
          const pick = chooseShopItem(src, lucky);
          nextUnits.push({ cid: pick.id, frozen: false });
        }
      }

      const availFoods = FOODS.filter(f => f.tier <= maxTier);
      const nextFoods = [];
      for (let i = 0; i < 2; i++) {
        if (state.shopFoods[i] && state.shopFoods[i].frozen) {
          nextFoods.push(state.shopFoods[i]);
        } else {
          // Keep the food shelf varied when enough unlocked choices exist. Frozen
          // duplicates remain untouched; a newly rolled slot avoids those offers.
          const alreadyShown = new Set(nextFoods.map(item => item && item.id));
          const diversePool = availFoods.filter(food => !alreadyShown.has(food.id));
          const candidates = diversePool.length ? diversePool : availFoods;
          const f = chooseShopItem(candidates, lucky);
          nextFoods.push({ id: f.id, frozen: false });
        }
      }

      state.shopUnits = nextUnits;
      state.shopFoods = nextFoods;
      saveState();
      renderAll();
    }

    function toggleFreezeUnit(idx) {
      if (!state.shopUnits[idx]) return;
      state.shopUnits[idx].frozen = !state.shopUnits[idx].frozen;
      saveState();
      renderShop();
    }

    function toggleFreezeFood(idx) {
      if (!state.shopFoods[idx]) return;
      state.shopFoods[idx].frozen = !state.shopFoods[idx].frozen;
      saveState();
      renderShop();
    }

    function buyUnit(idx) {
      if (battling || state.gameOver || state.victory) return;
      const item = state.shopUnits[idx];
      if (!item) return;
      if (state.gold < 3) return toast("Need 3G to buy.");

      const c = CREATURE_BY_ID.get(item.cid);
      const mergeIdx = state.board.findIndex(u => u && u.cid === item.cid && u.copies < 6);

      if (mergeIdx !== -1) {
        state.gold -= 3;
        const target = state.board[mergeIdx];
        const prevLv = getLevel(target.copies);
        target.copies += 1;
        target.bonusAtk += 1;
        target.bonusHp += 1;
        const newLv = getLevel(target.copies);
        selectedIdx = mergeIdx;
        if (newLv > prevLv) { toast(`⭐ ${c.name} leveled up to Lv.${newLv}!`); playSfx("hatch", .65); }
        else { toast(`🧬 ${c.name} merged · ${Math.min(6,target.copies)}/6 copies.`); playSfx("purchase", .75); }
      } else {
        const emptyIdx = state.board.findIndex(u => u === null);
        if (emptyIdx === -1) return toast("Board full (max 5 Curioids). Sell one first.");
        state.gold -= 3;
        state.board[emptyIdx] = {
          cid: item.cid,
          copies: 1,
          bonusAtk: 0,
          bonusHp: 0,
          tempAtk: 0,
          tempHp: 0,
          perk: null
        };
        selectedIdx = emptyIdx;
        playSfx("purchase", .8);
      }

      state.board.forEach(u => {
        if (!u) return;
        const uc = CREATURE_BY_ID.get(u.cid);
        if (uc.ab.when === "buy") {
          const v = scaleVal(uc.ab.val, getLevel(u.copies));
          if (uc.ab.kind === "buff_tag_atk") {
            const matches = state.board.filter(a => a && CREATURE_BY_ID.get(a.cid).tags.includes(uc.ab.tag));
            if (matches.length) {
              const pick = matches[Math.floor(Math.random() * matches.length)];
              pick.bonusAtk += v;
            }
          } else if (uc.ab.kind === "self_hp_buy") {
            u.bonusHp += v;
          } else if (uc.ab.kind === "buff_atk_random_buy") {
            const allies = state.board.filter(Boolean);
            if (allies.length) allies[Math.floor(Math.random() * allies.length)].bonusAtk += v;
          }
        }
      });

      state.shopUnits[idx] = null;
      saveState();
      renderAll();
    }

    function buyFood(idx) {
      if (battling || state.gameOver || state.victory) return;
      const slot = state.shopFoods[idx];
      if (!slot) return;
      const food = FOOD_BY_ID.get(slot.id);
      if (state.gold < food.cost) return toast(`Need ${food.cost}G.`);

      const targetIdx = (selectedIdx !== null && state.board[selectedIdx])
        ? selectedIdx
        : state.board.findIndex(u => u !== null);
      if (targetIdx === -1) return toast("Place a Curioid on your team first.");

      const unit = state.board[targetIdx];
      state.gold -= food.cost;

      if (food.kind === "stat") {
        unit.bonusAtk += food.atk;
        unit.bonusHp += food.hp;
      } else if (food.kind === "temp_stat") {
        unit.tempAtk = (unit.tempAtk || 0) + food.atk;
        unit.tempHp = (unit.tempHp || 0) + food.hp;
      } else if (food.kind === "perk") {
        unit.perk = food.perk;
      }

      state.shopFoods[idx] = null;
      toast(`${food.emoji} ${food.name} equipped to ${CREATURE_BY_ID.get(unit.cid).name}!`);
      playSfx("purchase", .65);
      saveState();
      renderAll();
    }

    function sellSelected() {
      if (battling || selectedIdx === null) return;
      const u = state.board[selectedIdx];
      if (!u) return;
      const lv = getLevel(u.copies);
      const refund = lv === 3 ? 3 : lv === 2 ? 2 : 1;
      state.gold += refund;
      state.board[selectedIdx] = null;
      selectedIdx = null;
      saveState();
      renderAll();
      toast(`Sold for +${refund}G.`);
    }

    // =========================================================================
    // 3. SYNERGIES & COMBAT LOOP
    // =========================================================================
    function getSynergies(lineup) {
      const counts = { Beast: 0, Tech: 0, Mystic: 0, Venom: 0, Guardian: 0 };
      const seen = new Set();
      for (const u of lineup) {
        if (!u || seen.has(u.cid)) continue;
        seen.add(u.cid);
        const c = CREATURE_BY_ID.get(u.cid);
        if (!c) continue;
        c.tags.forEach(t => { if (counts[t] !== undefined) counts[t]++; });
      }
      return {
        beast: { count: counts.Beast, tier: counts.Beast >= 5 ? 3 : counts.Beast >= 3 ? 2 : counts.Beast >= 2 ? 1 : 0 },
        tech: { count: counts.Tech, tier: counts.Tech >= 5 ? 3 : counts.Tech >= 3 ? 2 : counts.Tech >= 2 ? 1 : 0 },
        mystic: { count: counts.Mystic, tier: counts.Mystic >= 5 ? 3 : counts.Mystic >= 3 ? 2 : counts.Mystic >= 2 ? 1 : 0 },
        venom: { count: counts.Venom, tier: counts.Venom >= 4 ? 3 : counts.Venom >= 3 ? 2 : counts.Venom >= 2 ? 1 : 0 },
        guardian: { count: counts.Guardian, tier: counts.Guardian >= 4 ? 3 : counts.Guardian >= 3 ? 2 : counts.Guardian >= 2 ? 1 : 0 }
      };
    }

    function enemyCandidateScore(creature, selected, playerTeam, roundNum, personality = getEnemyPersonality(roundNum)) {
      const chosen = selected.filter(Boolean);
      const player = (playerTeam || []).filter(Boolean);
      const tagCounts = Object.create(null);
      const playerTags = Object.create(null);
      chosen.forEach(unit => (CREATURE_BY_ID.get(unit.cid)?.tags || []).forEach(tag => tagCounts[tag] = (tagCounts[tag] || 0) + 1));
      player.forEach(unit => (CREATURE_BY_ID.get(unit.cid)?.tags || []).forEach(tag => playerTags[tag] = (playerTags[tag] || 0) + 1));
      const front = player[0] ? CREATURE_BY_ID.get(player[0].cid) : null;
      const frontStats = player[0] ? effStats(player[0]) : { atk: 0, hp: 0 };
      const maxHp = player.reduce((max, unit) => Math.max(max, effStats(unit).hp), 0);
      const maxAtk = player.reduce((max, unit) => Math.max(max, effStats(unit).atk), 0);
      const kind = creature.ab.kind;
      const position = chosen.length;
      const enemySize = Math.min(5, 2 + Math.floor(roundNum / 2));
      const rearStart = Math.max(1, enemySize - 2);
      const isFront = position === 0;
      const isRear = position >= rearStart;
      let score = 1 + (creature.tier / 14) + Math.random() * .45;

      // Give the lineup a readable shape: a profile chooses front-line roles first,
      // then fills the back with its support/pressure roles. The roster has no stat buffs.
      if (isFront) {
        if (personality?.frontKinds?.includes(kind)) score += 1.05;
        if (personality?.rearKinds?.includes(kind)) score -= .35;
        if (creature.tags.some(tag => personality?.frontTags?.includes(tag))) score += .45;
      } else if (isRear) {
        if (personality?.rearKinds?.includes(kind)) score += .95;
        if (creature.tags.some(tag => personality?.rearTags?.includes(tag))) score += .35;
      }

      // Build real trait synergies rather than rolling five unrelated creatures.
      for (const tag of creature.tags) score += Math.min(1.25, (tagCounts[tag] || 0) * .42);
      if (chosen.some(unit => unit.cid === creature.id)) score -= .32;

      // Profiles change what the opponent values. This only changes selection weights;
      // all combat stats remain visible and follow the same rules as the player's.
      if (personality?.kinds?.includes(kind)) score += 1.15;
      for (const tag of creature.tags) {
        if (personality?.tags?.includes(tag)) score += .55;
        if (personality?.tags?.includes(tag) && (tagCounts[tag] || 0) > 0) score += .28;
      }
      if (personality?.id === "redline" && chosen.length < 2 && creature.atk >= creature.hp) score += .45;
      if (personality?.id === "mire" && player.length >= 3 && ["poison_all", "poison_two", "dmg_random"].includes(kind)) score += .65;
      if (personality?.id === "ward" && chosen.length >= 2 && ["buff_all_both", "buff_lowest", "buff_lowest_hp"].includes(kind)) score += .6;
      if (personality?.id === "weave" && chosen.length >= 2 && creature.tags.some(tag => (tagCounts[tag] || 0) >= 1)) score += .6;

      // Read the visible player formation and choose sensible counters.
      if (maxHp >= 9 && (kind === 'poison_all' || kind === 'poison_front' || kind === 'poison_two' || kind === 'dmg_poison_front')) score += 2.0;
      if (player.length >= 3 && (kind === 'poison_all' || kind === 'dmg_random' || kind === 'buff_all_both')) score += 1.35;
      if (frontStats.atk >= 8 && (creature.ab.when === 'hurt' || kind === 'debuff_atk' || kind === 'dmg_front_buff_self')) score += 1.65;
      if (frontStats.hp >= 10 && (kind === 'poison_front' || kind === 'poison_all' || kind === 'poison_two')) score += 1.5;
      if ((playerTags.Beast || 0) >= 3 && (kind === 'dmg_random' || kind === 'poison_all' || kind === 'snipe_second')) score += .8;
      if ((playerTags.Tech || 0) >= 3 && (kind === 'poison_all' || kind === 'debuff_atk')) score += .75;
      if ((playerTags.Venom || 0) >= 3 && creature.tags.includes('Guardian')) score += .85;
      if (front && creature.ab.when === 'hurt' && maxAtk >= 7) score += .85;
      if (roundNum <= 3 && creature.tier >= 4) score -= .45;
      return Math.max(.12, score);
    }

    function chooseEnemyCreature(pool, selected, playerTeam, roundNum, personality = getEnemyPersonality(roundNum)) {
      if (!pool.length) return CREATURES[0];
      const weighted = pool.map(creature => ({ creature, weight: enemyCandidateScore(creature, selected, playerTeam, roundNum, personality) }));
      const total = weighted.reduce((sum, item) => sum + item.weight, 0);
      let roll = Math.random() * total;
      for (const item of weighted) {
        roll -= item.weight;
        if (roll <= 0) return item.creature;
      }
      return weighted[weighted.length - 1].creature;
    }

    function generateEnemyLineupForRound(roundNum) {
      const count = Math.min(5, 2 + Math.floor(roundNum / 2));
      const maxTier = Math.min(4, 1 + Math.floor(roundNum / 3));
      const pool = CREATURES.filter(c => c.tier <= maxTier);
      const personality = getEnemyPersonality(roundNum);
      state.enemyPersonality = personality.id;
      const out = [];
      // Ease into late-game pressure: avoid stacking a full stat point every round
      // on top of extra enemy bodies and an early triple-copy lead unit.
      const enemyStatBonus = Math.floor(Math.max(0, roundNum - 2) * 0.68);
      for (let i = 0; i < count; i++) {
        const c = chooseEnemyCreature(pool, out, state.board, roundNum, personality);
        const copies = roundNum >= 8 && i === 0 ? 3 : roundNum >= 5 && i === 0 ? 2 : 1;
        out.push({
          cid: c.id,
          copies,
          bonusAtk: enemyStatBonus,
          bonusHp: enemyStatBonus,
          tempAtk: 0,
          tempHp: 0,
          perk: i === 0 && roundNum >= 5 ? "garlic" : null
        });
      }
      return out;
    }

    function buildRareEncounterLineup(encounter) {
      if (!encounter || !Array.isArray(encounter.units)) return [];
      const roundScale = Math.floor(Math.max(0, state.round - 1) / 3);
      return encounter.units.slice(0, 5).filter(unit => CREATURE_BY_ID.has(unit.cid)).map(unit => ({
        cid: unit.cid,
        copies: Math.max(1, Math.min(6, Number(unit.copies) || 1)),
        bonusAtk: Math.max(0, Number(unit.bonusAtk) || roundScale),
        bonusHp: Math.max(0, Number(unit.bonusHp) || roundScale),
        tempAtk: 0,
        tempHp: 0,
        perk: ["honey", "garlic", "melon"].includes(unit.perk) ? unit.perk : null
      }));
    }

    function ensureEnemyLineup() {
      const queued = RARE_ENCOUNTERS.find(item => item.id === state.queuedRareEncounter);
      if (queued) {
        state.nextEnemy = buildRareEncounterLineup(queued);
        state.enemyPersonality = queued.personality;
        saveState();
      } else if (!Array.isArray(state.nextEnemy) || state.nextEnemy.length === 0) {
        state.nextEnemy = generateEnemyLineupForRound(state.round);
        saveState();
      } else if (!findEnemyPersonality(state.enemyPersonality)) {
        state.enemyPersonality = getEnemyPersonality(state.round).id;
        saveState();
      }
      return state.nextEnemy;
    }

    function toFighter(u, side) {
      const c = CREATURE_BY_ID.get(u.cid);
      const st = effStats(u);
      const atk = Math.max(1, st.atk + (u.tempAtk || 0));
      const hp = Math.max(1, st.hp + (u.tempHp || 0));
      return {
        side,
        cid: c.id,
        name: c.name,
        tags: [...c.tags],
        ab: c.ab,
        lv: st.lv,
        atk,
        hp,
        maxHp: hp,
        perk: u.perk,
        melonUsed: false,
        leaped: false,
        poison: 0
      };
    }

    function hurtUnit(target, dmg, attacker, logs) {
      if (!target || target.hp <= 0 || dmg <= 0) return;
      let finalDmg = dmg;
      if (target.perk === "garlic") {
        finalDmg = Math.max(1, finalDmg - 2);
      }
      if (target.perk === "melon" && !target.melonUsed && finalDmg >= 15) {
        finalDmg = 0;
        target.melonUsed = true;
        target.perk = null;
        logs.push({ text: `🍈 ${target.name}'s Melon blocks the heavy blow!`, imp: true });
      }
      target.hp -= finalDmg;
      recordBattleFx({
        kind: finalDmg === 0 ? "block" : "hit",
        attacker: attacker ? { cid: attacker.cid, name: attacker.name, side: attacker.side } : null,
        target: { cid: target.cid, name: target.name, side: target.side },
        damage: finalDmg,
        remainingHp: Math.max(0, target.hp),
        critical: finalDmg >= 10
      });
      logs.push({ text: `${attacker ? attacker.name : "Effect"} → ${target.name} for <b>${finalDmg}</b> dmg (${Math.max(0, target.hp)} HP).`, imp: false });

      if (target.hp > 0 && target.ab.when === "hurt") {
        const v = scaleVal(target.ab.val || 1, target.lv);
        if (target.ab.kind === "thorns" && attacker && attacker.hp > 0) {
          attacker.hp -= v;
          logs.push({ text: `🛡️ ${target.name} Hurt trigger deals <b>${v}</b> back to ${attacker.name}.`, imp: false });
        } else if (target.ab.kind === "hurt_atk") {
          target.atk += v;
          logs.push({ text: `✦ ${target.name} gains +${v} ATK from taking a hit.`, imp: false });
        }
      }
    }

    function processFaints(teamA, teamB, logs) {
      let loop = true;
      while (loop) {
        loop = false;
        for (const [own, opp] of [[teamA, teamB], [teamB, teamA]]) {
          for (let i = own.length - 1; i >= 0; i--) {
            const u = own[i];
            if (u.hp <= 0) {
              loop = true;
              recordBattleFx({ kind: "faint", unit: { cid: u.cid, name: u.name, side: u.side }, remainingHp: 0 });
              own.splice(i, 1);
              logs.push({ text: `💀 <b>${u.name}</b> fainted.`, imp: true });

              if (u.perk === "honey" && own.length < 5) {
                own.push({
                  side: u.side, cid: "bee", name: "Honeybee",
                  tags: ["Beast"], ab: { when: "none" }, lv: 1, atk: 2, hp: 2, maxHp: 2,
                  perk: null, melonUsed: false, leaped: false, poison: 0
                });
                recordBattleFx({ kind: "spawn", unit: { cid: "bee", name: "Honeybee", side: u.side } });
                logs.push({ text: `🍯 Honey summons a 2/2 Honeybee (✣)!`, imp: true });
              }

              const v = scaleVal(u.ab.val || 1, u.lv);
              if (u.ab.when === "faint") {
                if (u.ab.kind === "dmg_random" && opp.length) {
                  hurtUnit(opp[Math.floor(Math.random() * opp.length)], v, u, logs);
                } else if (u.ab.kind === "dmg_front" && opp.length) {
                  hurtUnit(opp[0], v, u, logs);
                } else if (u.ab.kind === "buff_hp_random" && own.length) {
                  const ally = own[Math.floor(Math.random() * own.length)];
                  ally.hp += v; ally.maxHp += v;
                  logs.push({ text: `💧 ${u.name} gives +${v} HP to ${ally.name}.`, imp: false });
                } else if (u.ab.kind === "buff_atk_random" && own.length) {
                  const ally = own[Math.floor(Math.random() * own.length)];
                  ally.atk += v;
                  logs.push({ text: `✧ ${u.name} gives +${v} ATK to ${ally.name}.`, imp: false });
                } else if (u.ab.kind === "buff_both_random" && own.length) {
                  const ally = own[Math.floor(Math.random() * own.length)];
                  ally.atk += v; ally.hp += v; ally.maxHp += v;
                  logs.push({ text: `∿ ${u.name} gives +${v}/+${v} to ${ally.name}.`, imp: false });
                } else if (u.ab.kind === "poison_front" && opp.length) {
                  opp[0].poison += v;
                  logs.push({ text: `☠️ ${u.name} applies ${v} Poison to ${opp[0].name}.`, imp: false });
                } else if (u.ab.kind === "summon_shrimp" && own.length < 5) {
                  own.push({
                    side: u.side, cid: "shrimp", name: "Scrapshrimp",
                    tags: ["Tech"], ab: { when: "none" }, lv: 1, atk: v, hp: v, maxHp: v,
                    perk: null, melonUsed: false, leaped: false, poison: 0
                  });
                  recordBattleFx({ kind: "spawn", unit: { cid: "shrimp", name: "Scrapshrimp", side: u.side } });
                  logs.push({ text: `⚙ ${u.name} summons a ${v}/${v} Scrapshrimp (⌁).`, imp: true });
                } else if (u.ab.kind === "buff_behind_both") {
                  if (i < own.length) {
                    own[i].atk += v; own[i].hp += v; own[i].maxHp += v;
                    logs.push({ text: `${u.name} gives +${v}/+${v} to ${own[i].name}.`, imp: false });
                  }
                } else if (u.ab.kind === "debuff_atk" && opp.length) {
                  let top = opp[0];
                  for (const f of opp) if (f.atk > top.atk) top = f;
                  top.atk = Math.max(1, top.atk - v);
                  logs.push({ text: `◆ ${u.name} lowers ${top.name}'s ATK by ${v}.`, imp: false });
                } else if (u.ab.kind === "poison_all") {
                  opp.forEach(f => { f.poison += v; });
                  logs.push({ text: `${u.name} applies ${v} Poison to ALL enemies!`, imp: true });
                }
              }
            }
          }
        }
      }
    }

    function runEndOfTurn() {
      const logs = [];
      state.board.forEach((u, idx) => {
        if (!u) return;
        const c = CREATURE_BY_ID.get(u.cid);
        const lv = getLevel(u.copies);
        const v = scaleVal(c.ab.val || 1, lv);
        if (c.ab.when !== "end") return;

        if (c.ab.kind === "self_rich" && state.gold >= 5) {
          u.bonusAtk += v; u.bonusHp += v;
          logs.push({ text: `◇ ${c.name} gains +${v}/+${v} (5G+ unspent).`, imp: false });
        } else if (c.ab.kind === "rich_hp_3" && state.gold >= 3) {
          u.bonusHp += v;
          logs.push({ text: `▦ ${c.name} gains +${v} HP (3G+ unspent).`, imp: false });
        } else if (c.ab.kind === "cat_ahead" && idx > 0 && state.board[idx - 1]) {
          u.bonusAtk += v;
          logs.push({ text: `✧ ${c.name} gains +${v} ATK (ally ahead).`, imp: false });
        } else if (c.ab.kind === "buff_behind_hp" && idx + 1 < state.board.length && state.board[idx + 1]) {
          state.board[idx + 1].bonusHp += v;
          logs.push({ text: `✣ ${c.name} gives +${v} HP to ally behind.`, imp: false });
        } else if (c.ab.kind === "self_stats") {
          u.bonusAtk += v; u.bonusHp += v;
          logs.push({ text: `📈 ${c.name} gains +${v}/+${v} permanently.`, imp: false });
        } else if (c.ab.kind === "self_hp_only") {
          u.bonusHp += v;
          logs.push({ text: `◉ ${c.name} gains +${v} HP permanently.`, imp: false });
        } else if (c.ab.kind === "self_hp_heavy") {
          u.bonusAtk += 1; u.bonusHp += v;
          logs.push({ text: `⬡ ${c.name} gains +1/+${v} permanently.`, imp: false });
        } else if (c.ab.kind === "self_atk_hp") {
          u.bonusAtk += v; u.bonusHp += 1;
          logs.push({ text: `◈ ${c.name} gains +${v}/+1 permanently.`, imp: false });
        } else if (c.ab.kind === "buff_ahead" && idx > 0 && state.board[idx - 1]) {
          state.board[idx - 1].bonusAtk += v;
          state.board[idx - 1].bonusHp += v;
          logs.push({ text: `${c.name} buffs ally ahead +${v}/+${v}.`, imp: false });
        } else if (c.ab.kind === "buff_lowest") {
          const units = state.board.filter(Boolean);
          if (units.length) {
            units.sort((a, b) => effStats(a).hp - effStats(b).hp);
            units[0].bonusAtk += v; units[0].bonusHp += v;
            logs.push({ text: `${c.name} buffs lowest-HP ally +${v}/+${v}.`, imp: false });
          }
        } else if (c.ab.kind === "buff_lowest_hp") {
          const units = state.board.filter(Boolean);
          if (units.length) {
            units.sort((a, b) => effStats(a).hp - effStats(b).hp);
            units[0].bonusAtk += 1; units[0].bonusHp += v;
            logs.push({ text: `✹ ${c.name} buffs lowest-HP ally +1/+${v}.`, imp: false });
          }
        } else if (c.ab.kind === "buff_lowest_hp_only") {
          const units = state.board.filter(Boolean);
          if (units.length) {
            units.sort((a, b) => effStats(a).hp - effStats(b).hp);
            units[0].bonusHp += v;
            logs.push({ text: `◌ ${c.name} buffs lowest-HP ally +${v} HP.`, imp: false });
          }
        }
      });
      return logs;
    }

    function battleReplayUnitNode(unit, stateClass = "", badge = null) {
      const wrapper = document.createElement("div");
      if (!unit) {
        wrapper.className = `fx-creature player ${stateClass}`.trim();
        const art = document.createElement("div"); art.className = "body-figure";
        const name = document.createElement("strong"); name.textContent = "Field effect";
        const detail = document.createElement("small"); detail.textContent = "Ability trigger";
        wrapper.append(art, name, detail);
      } else {
        const creature = CREATURE_BY_ID.get(unit.cid) || SPECIAL_CREATURES[unit.cid] || null;
        const side = unit.side === "enemy" ? "enemy" : "player";
        wrapper.className = `fx-creature ${side} ${stateClass}`.trim();
        const art = document.createElement("div"); art.className = "body-figure";
        if (creature) art.appendChild(creatureSpriteElement(creature));
        else art.textContent = "✦";
        const name = document.createElement("strong"); name.textContent = String(unit.name || creature?.name || "Curioid");
        const detail = document.createElement("small"); detail.textContent = side === "enemy" ? "OPPONENT" : "YOUR TEAM";
        wrapper.append(art, name, detail);
      }
      if (badge) {
        const badgeNode = document.createElement("span");
        badgeNode.className = `fx-damage ${badge.className || ""}`.trim();
        badgeNode.textContent = badge.text;
        wrapper.appendChild(badgeNode);
      }
      return wrapper;
    }

    function battleReplayNode(event, index, total) {
      const target = event?.target || event?.unit || null;
      const attacker = event?.attacker || null;
      const kind = String(event?.kind || "");
      const isSpawn = kind === "spawn";
      const isAnticipation = kind === "anticipate";
      const spawned = event?.unit || null;
      const leftUnit = isSpawn
        ? (spawned?.side === "player" ? spawned : null)
        : (attacker?.side === "player" || target?.side === "enemy") ? attacker || { name: "FIELD EFFECT", side: "player" } : target;
      const rightUnit = isSpawn
        ? (spawned?.side === "enemy" ? spawned : null)
        : (attacker?.side === "enemy" || target?.side === "player") ? attacker || { name: "FIELD EFFECT", side: "enemy" } : target;
      const isHit = ["hit", "poison", "block"].includes(kind);
      const leftClass = isSpawn && spawned?.side === "player" ? "entering"
        : isAnticipation && attacker?.side === "player" ? "anticipating"
        : isAnticipation && target?.side === "player" ? "bracing"
        : kind === "faint" && target?.side === "player" ? "fading"
        : isHit && target?.side === "player" ? `taking-hit ${event?.critical ? "critical-hit" : ""}`
        : kind === "hit" && attacker?.side === "player" ? "attacking" : "";
      const rightClass = isSpawn && spawned?.side === "enemy" ? "entering"
        : isAnticipation && attacker?.side === "enemy" ? "anticipating"
        : isAnticipation && target?.side === "enemy" ? "bracing"
        : kind === "faint" && target?.side === "enemy" ? "fading"
        : isHit && target?.side === "enemy" ? `taking-hit ${event?.critical ? "critical-hit" : ""}`
        : kind === "hit" && attacker?.side === "enemy" ? "attacking" : "";
      const parsedDamage = Number(event?.damage);
      const safeDamage = Number.isFinite(parsedDamage) ? Math.max(0, Math.min(1000000, Math.trunc(parsedDamage))) : 0;
      const badge = isHit ? {
        className: kind === "block" ? "blocked" : kind === "poison" ? "poison" : "",
        text: kind === "block" ? "BLOCKED" : kind === "poison" ? `☠ −${safeDamage}` : `−${safeDamage}`
      } : null;
      let label;
      if (isSpawn) label = `${spawned?.name || "A summoned Curioid"} joins the field!`;
      else if (isAnticipation) label = `${attacker?.name || "A Curioid"} lines up an attack on ${target?.name || "its target"}.`;
      else if (kind === "faint") label = `${target?.name} is out!`;
      else if (kind === "poison") label = `${target?.name} is damaged by poison.`;
      else if (kind === "block") label = `${target?.name} blocks the blow.`;
      else label = `${attacker?.name || "Field effect"} hits ${target?.name} for ${safeDamage}.`;

      const root = document.createElement("div");
      const head = document.createElement("div"); head.className = "battle-stage-head";
      const title = document.createElement("span"); title.textContent = "⚡ BATTLE REPLAY";
      const step = document.createElement("span"); step.className = "battle-stage-step"; step.textContent = `${Math.min(index + 1, total)} / ${total}`;
      head.append(title, step);
      const duel = document.createElement("div"); duel.className = "battle-stage-duel";
      duel.appendChild(battleReplayUnitNode(leftUnit, leftClass, isHit && target?.side === "player" ? badge : null));
      const versus = document.createElement("div"); versus.className = "fx-versus"; versus.textContent = "VS";
      duel.appendChild(versus);
      duel.appendChild(battleReplayUnitNode(rightUnit, rightClass, isHit && target?.side === "enemy" ? badge : null));
      const caption = document.createElement("p"); caption.className = "fx-caption"; caption.setAttribute("aria-live", "polite"); caption.textContent = label;
      root.append(head, duel, caption);
      return root;
    }

    async function animateBattleReplay(events, roundPlayed, outcome) {
      const stage = document.getElementById("battle-stage");
      const content = document.getElementById("battle-stage-content");
      if (!stage || !content || !events.length) return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      const sequence = events.slice(0, 34);
      const remainder = events.length - sequence.length;
      skipBattleAnimation = false;
      stage.hidden = false;
      stage.classList.toggle("is-reduced", reduced);
      stage.classList.remove("is-heavy");
      stage.setAttribute("aria-label", `Round ${roundPlayed} animated battle replay`);
      const wait = ms => new Promise(resolve => setTimeout(resolve, Math.max(24, Math.round(ms / battleReplaySpeed))));
      if (reduced) {
        const hits = events.filter(item => item.kind === "hit" || item.kind === "poison").length;
        const faints = events.filter(item => item.kind === "faint").length;
        const headline = outcome === "win" ? "🏆 VICTORY" : outcome === "loss" ? "💔 DEFEAT" : "🤝 DRAW";
        const roundSummary = document.createElement("p");
        roundSummary.className = "fx-caption";
        roundSummary.textContent = `ROUND ${roundPlayed} · ${headline}`;
        const eventSummary = document.createElement("p");
        eventSummary.className = "fx-caption";
        eventSummary.textContent = `${hits} impact events · ${faints} creatures fainted`;
        content.replaceChildren(roundSummary, eventSummary);
        await wait(900);
        stage.hidden = true;
        content.replaceChildren();
        stage.classList.remove("is-heavy", "is-reduced");
        return;
      }
      for (let index = 0; index < sequence.length; index++) {
        if (skipBattleAnimation) break;
        const item = sequence[index];
        content.replaceChildren(battleReplayNode(item, index, sequence.length));
        stage.classList.toggle("is-heavy", item.critical === true || item.kind === "faint");
        void content.offsetWidth;
        if (item.kind === "faint") playSfx("faint");
        else if (item.kind === "poison") playSfx("poison");
        else if (item.kind === "spawn") playSfx("hatch", .45);
        else if (item.kind === "hit" || item.kind === "block") playSfx(item.critical ? "critical" : "hit", item.critical ? 1.1 : .8);
        if (!reduced) await wait(item.kind === "faint" ? 310 : item.kind === "anticipate" ? 115 : item.kind === "spawn" ? 180 : 205);
      }
      if (remainder > 0 && !skipBattleAnimation) {
        const more = document.createElement("p");
        more.className = "fx-caption";
        more.textContent = `+ ${remainder} more combat events resolved`;
        content.appendChild(more);
      }
      const outcomeText = outcome === "win" ? "🏆 VICTORY - your team held the field" : outcome === "loss" ? "💔 DEFEAT - the enemy broke through" : "🤝 DRAW - both teams fell";
      if (!skipBattleAnimation) {
        const summary = document.createElement("p");
        summary.className = "fx-caption";
        summary.textContent = `ROUND ${roundPlayed} · ${outcomeText}`;
        content.appendChild(summary);
        if (!reduced) await wait(460);
      }
      stage.hidden = true;
      content.replaceChildren();
      stage.classList.remove("is-heavy", "is-reduced");
    }

    async function endTurnAndBattle() {
      if (battling || state.gameOver || state.victory) return;
      if (!state.board.some(Boolean)) return toast("Add at least 1 Curioid to your team.");

      battling = true;
      const previousOutcome = document.getElementById("round-outcome");
      if (previousOutcome) previousOutcome.hidden = true;
      battleFx = [];
      const roundPlayed = state.round;
      const rareEncounterId = state.queuedRareEncounter;
      document.getElementById("btn-end-turn").disabled = true;

      const logs = [{ text: `<b>=== Round ${state.round} End Turn &amp; Battle ===</b>`, imp: true }];
      logs.push(...runEndOfTurn());

      const enemyRaw = ensureEnemyLineup();
      const pSyn = getSynergies(state.board);
      const eSyn = getSynergies(enemyRaw);
      const playerStartingCount = state.board.filter(Boolean).length;
      const enemyStartingCount = enemyRaw.length;
      const pTeam = state.board.filter(Boolean).map(u => toFighter(u, "player"));
      const eTeam = enemyRaw.map(u => toFighter(u, "enemy"));

      renderEnemyBoard(eTeam);

      const startQueue = [
        ...pTeam.filter(u => u.ab.when === "start").map(u => ({ u, own: pTeam, opp: eTeam })),
        ...eTeam.filter(u => u.ab.when === "start").map(u => ({ u, own: eTeam, opp: pTeam }))
      ].sort((a, b) => (b.u.atk - a.u.atk) || (Math.random() - 0.5));

      for (const item of startQueue) {
        const { u, own, opp } = item;
        if (u.hp <= 0) continue;
        const v = scaleVal(u.ab.val || 1, u.lv);
        const k = u.ab.kind;
        if (k === "buff_behind") {
          const idx = own.indexOf(u);
          if (idx + 1 < own.length) {
            own[idx + 1].atk += v;
            logs.push({ text: `✨ ${u.name} gives +${v} ATK to ${own[idx + 1].name}.`, imp: false });
          }
        } else if (k === "buff_behind_both") {
          const idx = own.indexOf(u);
          if (idx + 1 < own.length) {
            own[idx + 1].atk += v;
            own[idx + 1].hp += v;
            own[idx + 1].maxHp += v;
            logs.push({ text: `✧ ${u.name} gives +${v}/+${v} to ${own[idx + 1].name}.`, imp: false });
          }
        } else if (k === "buff_ahead_hp") {
          const idx = own.indexOf(u);
          if (idx > 0) {
            own[idx - 1].hp += v; own[idx - 1].maxHp += v;
            logs.push({ text: `✧ ${u.name} gives +${v} HP to ${own[idx - 1].name}.`, imp: false });
          }
        } else if (k === "buff_ahead_atk") {
          const idx = own.indexOf(u);
          if (idx > 0) {
            own[idx - 1].atk += v;
            logs.push({ text: `◉ ${u.name} gives +${v} ATK to ${own[idx - 1].name}.`, imp: false });
          }
        } else if (k === "buff_hp_random_start" && own.length) {
          const ally = own[Math.floor(Math.random() * own.length)];
          ally.hp += v; ally.maxHp += v;
          logs.push({ text: `∿ ${u.name} gives +${v} HP to ${ally.name}.`, imp: false });
        } else if (k === "front_atk") {
          if (own[0] === u) {
            u.atk += v;
            logs.push({ text: `${u.name} gains +${v} ATK in front.`, imp: false });
          }
        } else if (k === "buff_atk_random_start" && own.length) {
          const ally = own[Math.floor(Math.random() * own.length)];
          ally.atk += v;
          logs.push({ text: `✦ ${u.name} gives +${v} ATK to ${ally.name}.`, imp: false });
        } else if (k === "self_hp") {
          u.hp += v; u.maxHp += v;
          logs.push({ text: `${u.name} gains +${v} HP.`, imp: false });
        } else if (k === "self_melon" && !u.perk) {
          u.perk = "melon";
          logs.push({ text: `🦀 ${u.name} equips Melon.`, imp: false });
        } else if (k === "dmg_front" && opp.length) {
          hurtUnit(opp[0], v, u, logs);
        } else if (k === "dmg_poison_front" && opp.length) {
          hurtUnit(opp[0], v, u, logs);
          if (opp[0] && opp[0].hp > 0) opp[0].poison += 1;
        } else if (k === "poison_front" && opp.length) {
          opp[0].poison += v;
          logs.push({ text: `${u.name} applies ${v} Poison to ${opp[0].name}.`, imp: false });
        } else if (k === "buff_all_atk") {
          own.forEach(a => { a.atk += v; });
          logs.push({ text: `🦋 ${u.name} gives +${v} ATK to all allies.`, imp: false });
        } else if (k === "buff_all_both") {
          own.forEach(a => { a.atk += v; a.hp += v; a.maxHp += v; });
          logs.push({ text: `${u.name} gives +${v}/+${v} to all allies.`, imp: false });
        } else if (k === "dmg_random" && opp.length) {
          hurtUnit(opp[Math.floor(Math.random() * opp.length)], v, u, logs);
        } else if (k === "poison_all") {
          opp.forEach(f => { f.poison += v; });
          logs.push({ text: `🦎 ${u.name} applies ${v} Poison to all foes.`, imp: true });
        } else if (k === "guardian_atk") {
          const gCount = own.filter(a => a.tags.includes("Guardian")).length;
          u.atk += gCount * v;
          logs.push({ text: `${u.name} gains +${gCount * v} ATK.`, imp: false });
        } else if (k === "dmg_front_buff_self" && opp.length) {
          hurtUnit(opp[0], v, u, logs);
          u.atk += 2;
        } else if (k === "poison_two") {
          [opp[0], opp[1]].filter(Boolean).forEach(f => { f.poison += v; });
        }
      }

      if (pSyn.beast.tier > 0) {
        const [a, h] = pSyn.beast.tier === 3 ? [4, 3] : pSyn.beast.tier === 2 ? [3, 2] : [1, 1];
        pTeam.forEach(u => { if (u.tags.includes("Beast")) { u.atk += a; u.hp += h; u.maxHp += h; } });
      }
      if (pSyn.tech.tier > 0 && eTeam.length) {
        const tDmg = pSyn.tech.tier === 3 ? 8 : pSyn.tech.tier === 2 ? 5 : 2;
        hurtUnit(eTeam[0], tDmg, null, logs);
      }
      if (pSyn.mystic.tier > 0 && pTeam.length) {
        const heal = pSyn.mystic.tier === 3 ? 9 : pSyn.mystic.tier === 2 ? 6 : 3;
        pTeam[0].hp = Math.min(pTeam[0].maxHp, pTeam[0].hp + heal);
      }
      if (pSyn.guardian.tier >= 2 && pTeam.length) {
        const gHp = pSyn.guardian.tier === 3 ? 5 : 2;
        pTeam[0].hp += gHp; pTeam[0].maxHp += gHp;
      }

      processFaints(pTeam, eTeam, logs);

      let clashCount = 0;
      while (pTeam.length > 0 && eTeam.length > 0 && clashCount < 60) {
        clashCount++;
        for (const t of [pTeam, eTeam]) {
          for (const u of t) {
            if (u.poison > 0 && u.hp > 0) {
              u.hp -= u.poison;
              recordBattleFx({ kind: "poison", attacker: null, target: { cid: u.cid, name: u.name, side: u.side }, damage: u.poison, remainingHp: Math.max(0, u.hp) });
              logs.push({ text: `☠️ ${u.name} takes ${u.poison} Poison.`, imp: false });
            }
          }
        }
        processFaints(pTeam, eTeam, logs);
        if (!pTeam.length || !eTeam.length) break;

        const pFront = pTeam[0];
        const eFront = eTeam[0];

        if (pFront.ab.when === "before_atk") {
          const v = scaleVal(pFront.ab.val, pFront.lv);
          if (pFront.ab.kind === "poison_atk" && eFront.poison > 0) pFront.atk += v;
          if (pFront.ab.kind === "snipe_second" && eTeam[1]) hurtUnit(eTeam[1], v, pFront, logs);
          if (pFront.ab.kind === "poke_front") hurtUnit(eFront, v, pFront, logs);
          if (pFront.ab.kind === "leap_atk" && !pFront.leaped) { pFront.leaped = true; pFront.atk += v; }
        }
        if (eFront.ab.when === "before_atk") {
          const v = scaleVal(eFront.ab.val, eFront.lv);
          if (eFront.ab.kind === "poison_atk" && pFront.poison > 0) eFront.atk += v;
          if (eFront.ab.kind === "snipe_second" && pTeam[1]) hurtUnit(pTeam[1], v, eFront, logs);
          if (eFront.ab.kind === "poke_front") hurtUnit(pFront, v, eFront, logs);
          if (eFront.ab.kind === "leap_atk" && !eFront.leaped) { eFront.leaped = true; eFront.atk += v; }
        }

        if (pSyn.venom.tier > 0) eFront.poison += pSyn.venom.tier === 3 ? 6 : pSyn.venom.tier === 2 ? 4 : 2;
        if (eSyn.venom.tier > 0) pFront.poison += eSyn.venom.tier === 3 ? 6 : eSyn.venom.tier === 2 ? 4 : 2;

        const pAtk = pFront.atk;
        const eAtk = eFront.atk;
        if (pFront.hp > 0 && eFront.hp > 0) {
          recordBattleFx({ kind: "anticipate", attacker: { cid: pFront.cid, name: pFront.name, side: pFront.side }, target: { cid: eFront.cid, name: eFront.name, side: eFront.side } });
          recordBattleFx({ kind: "anticipate", attacker: { cid: eFront.cid, name: eFront.name, side: eFront.side }, target: { cid: pFront.cid, name: pFront.name, side: pFront.side } });
          hurtUnit(eFront, pAtk, pFront, logs);
          hurtUnit(pFront, eAtk, eFront, logs);
        }

        processFaints(pTeam, eTeam, logs);
      }

      state.board.forEach(u => {
        if (!u) return;
        u.tempAtk = 0;
        u.tempHp = 0;
      });

      state.round += 1;
      state.gold = 10;
      state.nextEnemy = null;
      state.enemyPersonality = getEnemyPersonality(state.round).id;

      let battleOutcome = "draw";
      if (pTeam.length > 0 && eTeam.length === 0) {
        battleOutcome = "win";
        state.trophies += 1;
        logs.push({ text: `🏆 <b style="color:var(--good)">Win! Earned Trophy #${state.trophies}.</b>`, imp: true });
        if (state.trophies >= 10) {
          state.victory = true;
          toast("🎉 10 Trophies! You won the Curioids run!");
        }
      } else if (eTeam.length > 0 && pTeam.length === 0) {
        battleOutcome = "loss";
        state.lives -= 1;
        logs.push({ text: `💔 <b style="color:var(--bad)">Loss! Lost 1 ❤️.</b>`, imp: true });
        if (state.lives <= 0) {
          state.lives = 0;
          state.gameOver = true;
          toast("💀 0 Lives left! Start a New Run.");
        }
      } else {
        logs.push({ text: `🤝 <b>Draw!</b>`, imp: true });
      }

      recordRareEncounterResult(rareEncounterId, battleOutcome, logs);

      if (!state.gameOver && !state.victory) {
        state.nextEnemy = generateEnemyLineupForRound(state.round);
        state.shopUnits = state.shopUnits.map(x => (x && x.frozen ? x : null));
        state.shopFoods = state.shopFoods.map(x => (x && x.frozen ? x : null));
        rollShop(true, true);
      }

      for (let i = logs.length - 1; i >= 0; i--) logLine(logs[i].text, logs[i].imp);

      // Commit the result and Field Survey before replay presentation. Closing the
      // tab during a long animation must not discard progress from a resolved battle.
      recordFieldSurvey();
      saveState();
      await animateBattleReplay(battleFx, roundPlayed, battleOutcome);
      playSfx(battleOutcome === "win" ? "win" : battleOutcome === "loss" ? "lose" : "ui");
      battling = false;
      document.getElementById("btn-end-turn").disabled = false;
      renderAll();
      renderRoundOutcome(battleOutcome, roundPlayed, playerStartingCount, pTeam.length, enemyStartingCount, eTeam.length);
    }

    function renderRoundOutcome(outcome, roundPlayed, playerStart, playerLeft, enemyStart, enemyLeft) {
      const panel = document.getElementById("round-outcome");
      if (!panel) return;
      const config = outcome === "win"
        ? { icon: "🏆", title: "Victory! The field is yours.", copy: "Your team held the line and earned another trophy.", className: "is-win" }
        : outcome === "loss"
          ? { icon: "💔", title: "Defeat. Regroup and adapt.", copy: "The opposing formation pushed through. Your next draft can answer it.", className: "is-loss" }
          : { icon: "🤝", title: "A draw. Nobody left standing.", copy: "Both formations fell. Try a different frontline or support pairing.", className: "is-draw" };
      panel.classList.remove("is-win","is-loss","is-draw");
      panel.classList.add(config.className);
      document.getElementById("round-outcome-kicker").textContent = `ROUND ${roundPlayed} · BATTLE REPORT`;
      document.getElementById("round-outcome-title").textContent = `${config.icon} ${config.title}`;
      document.getElementById("round-outcome-copy").textContent = config.copy;
      const statsHost = document.getElementById("round-outcome-stats");
      const statsFragment = document.createDocumentFragment();
      [
        [String(playerLeft), "YOUR SURVIVORS"],
        [String(enemyLeft), "FOE SURVIVORS"],
        [String(playerStart - playerLeft), "ALLIES LOST"],
        [String(enemyStart - enemyLeft), "FOES LOST"]
      ].forEach(([value, label]) => {
        const stat = document.createElement("div");
        stat.className = "outcome-stat";
        const number = document.createElement("strong");
        number.textContent = value;
        const caption = document.createElement("small");
        caption.textContent = label;
        stat.append(number, caption);
        statsFragment.appendChild(stat);
      });
      statsHost.replaceChildren(statsFragment);
      panel.hidden = false;
    }

    // =========================================================================
    // 4. PERMANENT COLLECTION IS SHARED WITH THE SITE-WIDE EGG HUNT
    // Legacy quest fields remain readable for old saves, but no longer award
    // creatures. The parent site owns egg discovery; this page owns the arena.
    // =========================================================================
    function collectionDiscoveryCount() {
      return new Set((state.unlocked || []).filter(id => CREATURE_BY_ID.has(id))).size;
    }

    function claimCollectionMilestone(milestoneId) {
      const milestone = COLLECTION_MILESTONES.find(item => item.id === milestoneId);
      if (!milestone) return false;
      if ((state.claimedCollectionMilestones || []).includes(milestone.id)) return false;
      if (collectionDiscoveryCount() < milestone.threshold) return false;
      if ((state.luckyShard || 0) >= 99) {
        toast("Your Lucky Shard reserve is full. Spend a shard before claiming this milestone.");
        return false;
      }
      state.claimedCollectionMilestones = [...(state.claimedCollectionMilestones || []), milestone.id];
      state.luckyShard = Math.min(99, (state.luckyShard || 0) + 1);
      saveState();
      renderAll();
      playSfx("hatch", .7);
      toast(`🏅 ${milestone.title} claimed · +1 Lucky Shard.`);
      return true;
    }

    function queueRareEncounter(encounterId) {
      if (battling || state.gameOver || state.victory) return toast("Rare encounters are available between active runs.");
      if (!state.board.some(Boolean)) return toast("Add at least 1 Curioid to your team before queuing a rare encounter.");
      const encounter = RARE_ENCOUNTERS.find(item => item.id === encounterId);
      if (!encounter) return false;
      if (collectionDiscoveryCount() < encounter.threshold) return toast(`Discover ${encounter.threshold} Curioids to unlock this encounter.`);
      if ((state.completedRareEncounters || []).includes(encounter.id)) return toast("This rare encounter is already cleared in your collection record.");
      if (state.queuedRareEncounter === encounter.id) {
        state.queuedRareEncounter = null;
        state.nextEnemy = null;
        state.enemyPersonality = getEnemyPersonality(state.round).id;
        ensureEnemyLineup();
        saveState();
        renderAll();
        toast("Rare encounter cancelled. Your regular arena opponent is restored.");
        return true;
      }
      state.queuedRareEncounter = encounter.id;
      state.nextEnemy = buildRareEncounterLineup(encounter);
      state.enemyPersonality = encounter.personality;
      saveState();
      renderAll();
      toast(`⚠️ ${encounter.name} queued for your next battle.`);
      return true;
    }

    function recordRareEncounterResult(encounterId, outcome, logs = []) {
      if (!encounterId) return false;
      const encounter = RARE_ENCOUNTERS.find(item => item.id === encounterId);
      state.queuedRareEncounter = null;
      state.nextEnemy = null;
      if (!encounter) return false;
      if (outcome === "win" && !(state.completedRareEncounters || []).includes(encounter.id)) {
        state.completedRareEncounters = [...(state.completedRareEncounters || []), encounter.id];
        const before = state.luckyShard || 0;
        state.luckyShard = Math.min(99, before + 2);
        const reward = state.luckyShard - before;
        logs.push({ text: `🌠 <b>${encounter.name} cleared!</b> ${reward ? `Earned ${reward} Lucky Shards.` : "Lucky Shard reserve is full; the clear was recorded."}`, imp: true });
        toast(`🌠 ${encounter.name} cleared! ${reward ? `+${reward} Lucky Shards.` : "Clear recorded; shard reserve is full."}`);
      } else if (outcome !== "win") {
        logs.push({ text: `⚠️ ${encounter.name} remains unresolved. Its discovery unlock is kept; you can challenge it again.`, imp: true });
      }
      saveState();
      return true;
    }

    function renderCollectionResearch(count = collectionDiscoveryCount()) {
      const countLabel = document.getElementById("research-discovery-count");
      const milestoneGrid = document.getElementById("collection-milestones");
      const encounterGrid = document.getElementById("rare-encounters");
      if (!milestoneGrid || !encounterGrid) return;
      if (countLabel) countLabel.textContent = `${count} / ${CREATURES.length}`;
      milestoneGrid.replaceChildren();
      encounterGrid.replaceChildren();
      for (const milestone of COLLECTION_MILESTONES) {
        const claimed = (state.claimedCollectionMilestones || []).includes(milestone.id);
        const ready = count >= milestone.threshold;
        const card = document.createElement("article");
        card.className = `research-card ${claimed ? "is-done" : ready ? "is-ready" : ""}`;
        const top = document.createElement("div"); top.className = "research-card-top";
        const title = document.createElement("strong"); title.textContent = milestone.title;
        const badge = document.createElement("span"); badge.className = "pill"; badge.textContent = `${milestone.threshold} Curioids`;
        top.append(title, badge);
        const desc = document.createElement("p"); desc.textContent = milestone.description;
        const progress = document.createElement("span"); progress.className = "research-progress"; progress.textContent = `${Math.min(count, milestone.threshold)} / ${milestone.threshold} discovered`;
        const button = document.createElement("button"); button.type = "button"; button.dataset.claimMilestone = milestone.id;
        button.disabled = claimed || !ready || (state.luckyShard || 0) >= 99;
        button.textContent = claimed ? "✓ Milestone claimed" : !ready ? `🔒 ${milestone.threshold - count} more discoveries` : (state.luckyShard || 0) >= 99 ? "Shard reserve full (99)" : "Claim +1 Lucky Shard";
        card.append(top, desc, progress, button); milestoneGrid.append(card);
      }
      for (const encounter of RARE_ENCOUNTERS) {
        const unlocked = count >= encounter.threshold;
        const completed = (state.completedRareEncounters || []).includes(encounter.id);
        const queued = state.queuedRareEncounter === encounter.id;
        const anotherQueued = Boolean(state.queuedRareEncounter && !queued);
        const card = document.createElement("article");
        card.className = `research-card ${completed ? "is-done" : unlocked ? "is-ready" : ""}`;
        const top = document.createElement("div"); top.className = "research-card-top";
        const title = document.createElement("strong"); title.textContent = encounter.name;
        const badge = document.createElement("span"); badge.className = "pill"; badge.textContent = `🔎 ${encounter.threshold}+`;
        top.append(title, badge);
        const desc = document.createElement("p"); desc.textContent = encounter.description;
        const progress = document.createElement("span"); progress.className = "research-progress";
        progress.textContent = completed ? "First victory recorded" : unlocked ? "Optional battle · 2 Shards on first victory" : `${Math.max(0, encounter.threshold - count)} more discoveries to unlock`;
        const button = document.createElement("button"); button.type = "button"; button.dataset.rareEncounter = encounter.id;
        button.disabled = !unlocked || completed || (!queued && anotherQueued) || battling || state.gameOver || state.victory;
        button.textContent = completed ? "✓ Encounter cleared" : queued ? "Cancel queued encounter" : !unlocked ? "🔒 Locked encounter" : anotherQueued ? "Another encounter is queued" : "⚔️ Challenge next battle";
        card.append(top, desc, progress, button); encounterGrid.append(card);
      }
    }

    function recordFieldSurvey() {
      state.fieldSurveyProgress = Math.max(0, Math.min(2, Number(state.fieldSurveyProgress) || 0)) + 1;
      let completed = false;
      if (state.fieldSurveyProgress >= 3) {
        state.fieldSurveyProgress = 0;
        state.fieldSurveys = Math.min(1000000, (state.fieldSurveys || 0) + 1);
        const before = state.luckyShard || 0;
        state.luckyShard = Math.min(99, before + 1);
        completed = true;
        playSfx("hatch", .85);
        toast(state.luckyShard > before ? `🧭 Field Survey complete! You earned 1 Lucky Shard (${state.luckyShard}).` : "🧭 Field Survey complete! Your Lucky Shard reserve is full (99). Your survey total increased.");
      } else {
        toast(`🧭 Field notes recorded · ${state.fieldSurveyProgress}/3 battles toward a Lucky Shard.`);
      }
      saveState();
      renderHud();
      renderFieldSurvey();
      return completed;
    }
    // Legacy quest calls remain no-ops: the main website owns all 100 one-time egg tasks.
    function unlockQuest() { return false; }

    function addCollectedCreature(creatureId) {
      if (typeof creatureId !== "string" || !CREATURE_BY_ID.has(creatureId)) return false;
      if (state.unlocked.includes(creatureId)) return false;
      state.unlocked.push(creatureId);
      saveState();
      renderAll();
      const creature = CREATURE_BY_ID.get(creatureId);
      toast(`🥚 NEW CURIOID REGISTERED · ${creature.name} · Add it to your 20-Pool when ready.`);
      return true;
    }
    function addEggDust(amount = 1) {
      const value = Math.max(0, Math.min(1000, Math.trunc(Number(amount) || 0)));
      if (!value) return false;
      state.eggDust = Math.min(1000, (state.eggDust || 0) + value);
      saveState(); renderAll();
      toast(`✨ ${value} EGG DUST COLLECTED · ${state.eggDust} TOTAL`);
      return true;
    }

    function connectEggCollectionBridge() {
      window.addEventListener("message", event => {
        if (window.parent === window || event.source !== window.parent || event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || data.channel !== "CURIOID_EGG_HUNT" || data.type !== "collection-update") return;
        if (data.rewardType === "dust") addEggDust(data.amount || 1);
        else addCollectedCreature(data.creatureId);
      });
      window.addEventListener("storage", event => {
        if (event.key !== EGG_COLLECTION_STORAGE_KEY || !event.newValue) return;
        try {
          const value = JSON.parse(event.newValue);
          if (!value || ![1, 2, 3].includes(value.version) || !Array.isArray(value.creatures)) return;
          value.creatures.forEach(addCollectedCreature);
          const dust = Number.isSafeInteger(value.dust) ? Math.max(0, Math.min(1000, value.dust)) : 0;
          if (dust > (state.eggDust || 0)) { state.eggDust = dust; saveState(); renderAll(); }
        } catch { /* Ignore damaged cross-tab collection records. */ }
      });
    }

    // Procedural local creature art: no image URLs, emoji glyphs, fonts or remote assets.
    function creatureSpriteSVG(creature, options = {}) {
      const id = String(creature?.id || "unknown").replace(/[^a-z0-9_-]/gi, "");
      let seed = 0; for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
      const tier = Math.max(1, Math.min(4, Number(creature?.tier) || 1));
      const hue = (seed * 7 + (creature?.palette || 0) + tier * 41) % 360;
      const hue2 = (hue + 132 + (seed % 63)) % 360;
      const hue3 = (hue + 225) % 360;
      const palettes = [
        [hue, hue2, hue3],
        [(hue + 180) % 360, (hue2 + 180) % 360, (hue3 + 180) % 360],
        [(hue + 278) % 360, (hue2 + 278) % 360, (hue3 + 278) % 360],
        [(hue + 42) % 360, (hue2 + 42) % 360, (hue3 + 42) % 360]
      ];
      const palette = palettes[(seed >>> 5) % palettes.length];
      const [mainHue, trimHue, glowHue] = palette;
      const mode = ["PRISMATIC", "INVERTED", "ULTRAVIOLET", "TOXIC", "CHROMATIC", "AFTERIMAGE"][(seed >>> 9) % 6];
      const body = [
        "<path d='M31 43Q22 34 28 25Q32 17 48 20Q66 17 72 30Q79 44 67 60Q58 70 43 65Q27 62 31 43Z'/>",
        "<path d='M28 43Q21 28 36 23Q48 13 62 25Q78 36 67 56Q61 70 45 66Q28 63 28 43Z'/>",
        "<path d='M27 44Q25 28 42 24Q55 16 69 30Q78 43 67 59Q56 72 40 64Q28 59 27 44Z'/>",
        "<path d='M30 40Q24 25 40 21Q54 17 68 27Q80 40 69 56Q61 68 45 66Q31 62 30 40Z'/>",
        "<path d='M28 42Q18 32 31 23Q45 15 61 24Q79 34 70 52Q64 69 47 67Q30 64 28 42Z'/>",
        "<path d='M32 43Q22 31 34 22Q47 15 64 24Q78 34 70 53Q63 68 47 66Q33 63 32 43Z'/>",
        "<path d='M26 43Q23 30 37 23Q51 15 66 28Q79 42 68 57Q55 70 40 64Q27 59 26 43Z'/>",
        "<path d='M30 43Q18 34 31 24Q43 14 61 22Q79 31 72 51Q65 70 47 66Q32 63 30 43Z'/>"
      ][seed % 8];
      const headX = 50 + ((seed >>> 3) % 11 - 5);
      const headY = 19 + ((seed >>> 7) % 5);
      const legs = (seed >>> 15) % 3;
      const antenna = (seed >>> 18) % 4;
      const tail = (seed >>> 21) % 4;
      const markings = (seed >>> 24) % 4;
      const legPath = legs === 0
        ? "<path d='M36 57L31 70L25 72M43 62L42 76L37 78M60 62L62 76L68 77M68 56L77 68L82 67'/>"
        : legs === 1
          ? "<path d='M35 55L25 66L19 64M42 63L38 77L32 78M59 63L63 77L69 78M68 54L79 63L85 60'/>"
          : "<path d='M35 57L29 70L22 70M43 63L43 78L36 80M59 63L57 78L64 80M68 56L76 69L83 68'/>";
      const antennaPath = [
        "<path d='M42 23Q34 10 29 13M58 22Q66 8 72 12'/><circle cx='29' cy='13' r='3'/><circle cx='72' cy='12' r='3'/>",
        "<path d='M43 22Q38 8 42 5M57 22Q65 7 61 4'/><path d='M38 5L46 5M57 4L65 4'/>",
        "<path d='M42 22Q28 17 25 8M58 22Q72 17 75 8'/><path d='M22 8L27 5L29 11M71 11L73 5L78 8'/>",
        "<path d='M44 21L39 8L47 3M56 21L61 8L53 3'/><circle cx='47' cy='3' r='2'/><circle cx='53' cy='3' r='2'/>",
      ][antenna];
      const tailPath = [
        "<path d='M68 53Q83 51 86 39Q91 31 84 27' fill='none' stroke-width='6' stroke-linecap='round'/><circle cx='84' cy='26' r='4'/>",
        "<path d='M67 55Q83 61 87 72L80 77L73 70Z'/>",
        "<path d='M31 53Q18 52 15 42Q12 35 19 31' fill='none' stroke-width='5' stroke-linecap='round'/><path d='M16 28L20 34L12 35Z'/>",
        "<path d='M66 54Q82 55 88 47Q91 43 87 39Q80 34 76 41' fill='none' stroke-width='5' stroke-linecap='round'/>",
      ][tail];
      const marks = [
        "<path d='M36 34L43 29M42 49L50 44M58 39L66 34' stroke-width='3' stroke-linecap='round'/>",
        "<circle cx='39' cy='43' r='3'/><circle cx='61' cy='48' r='4'/><circle cx='53' cy='31' r='2.5'/>",
        "<path d='M35 38Q49 47 66 36M38 54Q50 61 63 52' fill='none' stroke-width='2.5'/>",
        "<path d='M48 27L54 36L48 45L56 53' fill='none' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>",
      ][markings];
      const wing = (seed >>> 27) % 3;
      const wings = wing === 0 ? "<path d='M31 39Q13 21 13 38Q13 50 31 52Z' opacity='.82'/><path d='M69 39Q87 21 87 38Q87 50 69 52Z' opacity='.82'/>" : wing === 1 ? "<path d='M33 38Q12 25 18 49Q25 58 36 49Z' opacity='.68'/><path d='M67 38Q88 25 82 49Q75 58 64 49Z' opacity='.68'/>" : "";
      const hidden = "";
      const label = String(creature?.name || "Unknown Curioid").replace(/[&<>\"]/g, "");
      const grad = `curioid-grad-${id || "unknown"}`;
      const bodyPath = body;
      const motion = seed % 8;
      const idleDuration = [3.35, 4.15, 3.05, 4.6, 3.7, 2.9, 4.35, 3.55][motion];
      const idleDelay = -(((seed >>> 4) % 18) / 10);
      const appendageDelay = -(((seed >>> 12) % 22) / 10);
      const blinkDelay = -(((seed >>> 10) % 48) / 10);
      const eyeGroupStyle = `animation-delay:${blinkDelay}s`;
      return `<svg class="curioid-sprite curioid-mode-${mode.toLowerCase()} ${options.silhouette ? "curioid-silhouette" : ""}" data-motion="${motion}" data-species="${id}" style="--idle-duration:${idleDuration}s;--idle-delay:${idleDelay}s;--appendage-delay:${appendageDelay}s" viewBox="0 0 100 88" role="img" aria-label="${label}, a full-body ${mode.toLowerCase()} Curioid" xmlns="http://www.w3.org/2000/svg" ${hidden}>
        <defs><linearGradient id='${grad}' x1='0' y1='0' x2='1' y2='1'><stop stop-color='hsl(${mainHue} 92% 78%)'/><stop offset='.48' stop-color='hsl(${trimHue} 83% 58%)'/><stop offset='1' stop-color='hsl(${glowHue} 85% 38%)'/></linearGradient><radialGradient id='${grad}-shine'><stop stop-color='#fff' stop-opacity='.88'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs>
        <ellipse cx='50' cy='79' rx='25' ry='5' fill='#050914' opacity='.28'/>
        <g stroke='hsl(${trimHue} 90% 24%)' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round' fill='none'>${legPath}</g>
        <g class='curioid-wings' fill='url(#${grad})' stroke='hsl(${trimHue} 90% 24%)' stroke-width='2.2' stroke-linejoin='round'>${wings}</g>
        <g class='curioid-tail' fill='url(#${grad})' stroke='hsl(${trimHue} 90% 24%)' stroke-width='2.2' stroke-linejoin='round'>${tailPath.replaceAll("stroke-width='6'", "stroke-width='6'")}</g>
        <g fill='url(#${grad})' stroke='hsl(${trimHue} 90% 24%)' stroke-width='2.4' stroke-linejoin='round'>${bodyPath}</g>
        <path d='M34 34Q39 21 51 22Q64 22 68 36Q57 29 47 32Q39 34 34 34Z' fill='url(#${grad}-shine)' opacity='.88'/>
        <g class='curioid-antennae' fill='none' stroke='hsl(${trimHue} 95% 24%)' stroke-width='2.5' stroke-linecap='round'>${antennaPath}</g>
        <g fill='hsl(${trimHue} 95% 20%)' stroke='hsl(${glowHue} 90% 85%)' stroke-width='1.5'>${marks}</g>
        <path d='M${headX-13} ${headY+7}Q${headX-13} ${headY-10} ${headX} ${headY-11}Q${headX+15} ${headY-10} ${headX+13} ${headY+8}Q${headX+8} ${headY+21} ${headX-3} ${headY+19}Q${headX-15} ${headY+16} ${headX-13} ${headY+7}Z' fill='url(#${grad})' stroke='hsl(${trimHue} 90% 24%)' stroke-width='2.5'/>
        <g class='curioid-eyes' style='${eyeGroupStyle}'><ellipse cx='${headX-5}' cy='${headY+5}' rx='3.3' ry='4.2' fill='#f7fbff'/><ellipse cx='${headX+5}' cy='${headY+5}' rx='3.3' ry='4.2' fill='#f7fbff'/>
        <circle cx='${headX-4.4}' cy='${headY+5.8}' r='1.9' fill='#15192b'/><circle cx='${headX+5.6}' cy='${headY+5.8}' r='1.9' fill='#15192b'/></g>
        <path d='M${headX-3} ${headY+13}Q${headX} ${headY+16} ${headX+4} ${headY+13}' fill='none' stroke='hsl(${trimHue} 90% 20%)' stroke-width='1.8' stroke-linecap='round'/>
        <path d='M32 75L27 78M43 78L39 81M61 78L65 81M76 72L81 74' stroke='hsl(${glowHue} 90% 83%)' stroke-width='2.5' stroke-linecap='round'/>
        <circle cx='50' cy='51' r='2.2' fill='#fff' opacity='.8'/>
      </svg>`;
    }

    // SVG art is generated only by creatureSpriteSVG from fixed path fragments
    // and bounded numeric palette values. Parse it as SVG XML, then enforce an
    // element/attribute allowlist before importing it into the live document.
    // Cache only validated nodes; the bounded cache avoids reparsing the same
    // 100-creature art during frequent shop/board/collection redraws.
    const CURIOID_SAFE_SVG_NS = "http://www.w3.org/2000/svg";
    const CURIOID_SAFE_SVG_ELEMENTS = new Set(["svg", "defs", "lineargradient", "radialgradient", "stop", "ellipse", "g", "path", "circle"]);
    const CURIOID_SAFE_SVG_ATTRIBUTES = new Set([
      "class", "data-motion", "data-species", "style", "viewBox", "role", "aria-label", "xmlns", "id",
      "x1", "y1", "x2", "y2", "offset", "stop-color", "stop-opacity", "cx", "cy", "rx", "ry",
      "fill", "opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "d", "r"
    ]);
    const CURIOID_SPRITE_NODE_CACHE = new Map();
    const CURIOID_SPRITE_NODE_CACHE_LIMIT = 256;

    function creatureSpriteElement(creature, options = {}) {
      const fallback = () => {
        const glyph = document.createElement("span");
        glyph.className = "curioid-sprite-fallback";
        glyph.setAttribute("aria-hidden", "true");
        glyph.textContent = "✦";
        return glyph;
      };
      if (typeof DOMParser !== "function" || typeof document.importNode !== "function") return fallback();
      const safeId = String(creature?.id || "unknown").replace(/[^a-z0-9_-]/gi, "");
      const cacheKey = `${safeId}:${options.silhouette ? "silhouette" : "full"}`;
      const cached = CURIOID_SPRITE_NODE_CACHE.get(cacheKey);
      if (cached) return document.importNode(cached, true);
      try {
        const parsed = new DOMParser().parseFromString(creatureSpriteSVG(creature, options), "image/svg+xml");
        const root = parsed.documentElement;
        if (!root || root.localName !== "svg" || root.namespaceURI !== CURIOID_SAFE_SVG_NS || parsed.querySelector("parsererror")) return fallback();
        const nodes = [root, ...root.querySelectorAll("*")];
        for (const node of nodes) {
          if (node.namespaceURI !== CURIOID_SAFE_SVG_NS || !CURIOID_SAFE_SVG_ELEMENTS.has(node.localName.toLowerCase())) return fallback();
          for (const attribute of [...node.attributes]) {
            const name = attribute.name;
            const value = attribute.value;
            if (!CURIOID_SAFE_SVG_ATTRIBUTES.has(name) || /^on/i.test(name)) return fallback();
            if (name === "xmlns" && value !== CURIOID_SAFE_SVG_NS) return fallback();
            if (name === "style" && !/^(?:--idle-duration:\d+(?:\.\d+)?s;--idle-delay:-?\d+(?:\.\d+)?s;--appendage-delay:-?\d+(?:\.\d+)?s|animation-delay:-?\d+(?:\.\d+)?s)$/.test(value)) return fallback();
            if (name === "d" && !/^[A-Za-z0-9.,\- ]+$/.test(value)) return fallback();
            if ((name === "fill" || name === "stroke") && /url\(/i.test(value) && !/^url\(#curioid-grad-[a-z0-9_-]+(?:-shine)?\)$/i.test(value)) return fallback();
            if (name === "id" && !/^curioid-grad-[a-z0-9_-]+(?:-shine)?$/i.test(value)) return fallback();
            if (name === "data-motion" && !/^[0-7]$/.test(value)) return fallback();
            if (name === "data-species" && !/^[a-z0-9_-]*$/i.test(value)) return fallback();
            if (name === "aria-label" && /[<>]/.test(value)) return fallback();
            if (/javascript:|https?:|data:/i.test(value) && name !== "xmlns") return fallback();
          }
        }
        const imported = document.importNode(root, true);
        if (CURIOID_SPRITE_NODE_CACHE.size >= CURIOID_SPRITE_NODE_CACHE_LIMIT) {
          const oldestKey = CURIOID_SPRITE_NODE_CACHE.keys().next().value;
          if (oldestKey !== undefined) CURIOID_SPRITE_NODE_CACHE.delete(oldestKey);
        }
        CURIOID_SPRITE_NODE_CACHE.set(cacheKey, document.importNode(imported, true));
        return imported;
      } catch (_) {
        return fallback();
      }
    }

    // Arena backups contain only this game's local run/roster save. The site-wide
    // one-time egg task ledger is intentionally not exported or overwritten here.
    function exportArenaSave() {
      try {
        const recoveryRawLimit = 524288;
        const storageRecovery = stateStorageReadOnly ? {
          reason: stateStorageReason,
          originalRaw: typeof stateStorageRaw === "string" && stateStorageRaw.length <= recoveryRawLimit ? stateStorageRaw : null,
          observedRaw: typeof stateStorageObservedRaw === "string" && stateStorageObservedRaw !== stateStorageRaw && stateStorageObservedRaw.length <= recoveryRawLimit ? stateStorageObservedRaw : null,
          originalRawOmitted: typeof stateStorageRaw === "string" && stateStorageRaw.length > recoveryRawLimit,
          observedRawOmitted: typeof stateStorageObservedRaw === "string" && stateStorageObservedRaw !== stateStorageRaw && stateStorageObservedRaw.length > recoveryRawLimit
        } : null;
        const payload = { format: "curioids-arena-save", version: 1, exportedAt: new Date().toISOString(), state, storageRecovery };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        if (stateStorageReadOnly && storageRecovery && !storageRecovery.originalRawOmitted && !storageRecovery.observedRawOmitted && stateStorageRaw !== undefined) {
          stateStorageRecoveryExported = true;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `curioids-arena-save-${new Date().toISOString().slice(0, 10)}.json`;
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast(stateStorageReadOnly
          ? (stateStorageRecoveryExported ? "⬇️ Arena recovery export includes the preserved original storage bytes. Keep it somewhere safe before importing over this record." : "⬇️ Arena state exported, but the original stored record was too large or could not be read and was not fully included. Do not overwrite browser storage yet.")
          : "⬇️ Arena save exported. Keep the JSON file somewhere safe.");
        return true;
      } catch {
        toast("Could not export the arena save in this browser.");
        return false;
      }
    }

    async function importArenaSave(file) {
      if (battling) return toast("Finish or skip the current battle before importing a save.");
      if (!file || !Number.isFinite(file.size) || file.size > 1572864) return toast("Save file is too large. Arena backups with recovery material must be 1.5 MB or smaller.");
      const fileName = String(file.name || "");
      const fileType = String(file.type || "").trim().toLowerCase();
      const jsonMime = !fileType || ["application/json", "text/json", "application/octet-stream"].includes(fileType);
      if (!/\.json$/i.test(fileName) || !jsonMime) return toast("Choose a .json arena backup with a JSON-compatible file type.");
      // Keep the native prompt inside the file-selection user gesture. Awaiting File.text() first can expire transient activation and suppress the confirmation in some browsers.
      if (!confirm("Import this arena save? Your current arena run will be replaced. Your website egg-hunt record will remain untouched.")) return;
      try {
        const raw = await file.text();
        if (raw.length > 1572864) throw new Error("The save file exceeds the 1.5 MB safety limit.");
        const payload = JSON.parse(raw);
        const incoming = payload?.format === "curioids-arena-save" && payload.version === 1 ? payload.state : payload;
        if (!incoming || typeof incoming !== "object" || Array.isArray(incoming) || !Array.isArray(incoming.unlocked)) throw new Error("This is not a compatible Curioids arena save.");
        if (stateStorageReadOnly && !stateStorageRecoveryExported) throw new Error("The current arena storage is read-only. Export a complete recovery copy containing the original bytes before importing over it.");
        const previousState = state;
        const expectedRaw = stateStorageReadOnly ? stateStorageObservedRaw : stateStorageRaw;
        const restored = curioidNormalizeStoredState(incoming, defaultState());
        state = mergeExternalCollection(restored);
        selectedIdx = null;
        stateSaveSuppressed = true;
        try {
          if (!Array.isArray(state.shopUnits) || state.shopUnits.length === 0) rollShop(true);
          else ensureEnemyLineup();
        } finally { stateSaveSuppressed = false; }
        try {
          const serialized = JSON.stringify(state);
          await curioidsCommitArenaState(localStorage, navigator.locks, expectedRaw, serialized);
          stateStorageRaw = serialized;
          stateStorageObservedRaw = serialized;
          stateStorageReadOnly = false;
          stateStorageReason = "";
          stateStorageNoticeShown = false;
          stateStorageRecoveryExported = false;
        } catch (commitError) {
          state = previousState;
          try { stateStorageObservedRaw = localStorage.getItem(STORAGE_KEY); } catch (_) { stateStorageObservedRaw = undefined; }
          stateStorageReadOnly = true;
          stateStorageReason = String(commitError?.message || commitError).slice(0, 180);
          renderAll();
          throw new Error(`The imported arena could not be committed: ${stateStorageReason}`);
        }
        renderAll();
        toast("⬆️ Arena save restored and verified. The website's permanent egg-hunt record was preserved.");
      } catch (error) {
        toast(`Import failed: ${String(error?.message || "invalid save").slice(0, 150)}`);
      }
    }

    // =========================================================================
    // 5. RENDERING
    // =========================================================================
    function renderArenaDashboard() {
      const team = state.board.filter(Boolean);
      const totalPower = team.reduce((sum, unit) => { const stats = effStats(unit); return sum + stats.atk + stats.hp + (unit.tempAtk || 0) + (unit.tempHp || 0); }, 0);
      const synergies = getSynergies(state.board);
      const active = Object.values(synergies).filter(item => item.tier > 0).length;
      const round = Math.max(1, Number(state.round) || 1);
      const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
      set("arena-round-kicker", `ROUND ${String(round).padStart(2,"0")} · PREP PHASE`);
      set("arena-round-title", state.victory ? "The Oddity League is yours." : state.gameOver ? "The run has ended. The collection remains." : team.length >= 5 ? "Your formation is ready for the next clash." : team.length ? "Shape the lineup. Find the combination." : "Build a team worth remembering.");
      set("arena-round-hint", state.victory ? "Start a new run when you are ready to draft again." : state.gameOver ? "Start a New Run to return to the market with your permanent discoveries intact." : `Choose from ${curioidShopOfferCount(state.round)} random recruits, combine duplicates, equip food and arrange your frontline.`);
      set("arena-market-tier", `MARKET TIER ${getShopTier()}`);
      set("arena-phase-status", battling ? "BATTLE IN PROGRESS" : state.gameOver ? "RUN COMPLETE" : state.victory ? "LEAGUE CHAMPION" : "READY TO PLAN");
      set("arena-team-count", `${team.length} / 5`);
      set("arena-team-power", String(totalPower));
      set("arena-active-traits", `${active} / 5`);
      const end = document.getElementById("btn-end-turn");
      if (end) { end.disabled = battling || state.gameOver || state.victory || team.length === 0; end.textContent = `⚔️ Fight · Round ${round}`; }
    }

    function renderHud() {
      const biomeRound = Math.max(1, Math.trunc(Number(state.round) || 1));
      document.body.dataset.biome = biomeRound < 4 ? "meadow" : biomeRound < 7 ? "sunset" : "moonlit";
      document.getElementById("hud-gold").textContent = `🪙 ${state.gold}G`;
      document.getElementById("hud-trophies").textContent = `🏆 ${state.trophies}/10`;
      document.getElementById("hud-lives").textContent = `❤️ ${state.lives}`;
      document.getElementById("hud-tier").textContent = `🏪 Shop Tier ${getShopTier()}`;
      document.getElementById("hud-pool").textContent = `🧬 Pool: ${state.pool.length}/20`;
      document.getElementById("hud-collection").textContent = `🥚 Collection: ${state.unlocked.length}/100${state.eggDust ? ` · ✨ Dust: ${state.eggDust}` : ""}`;
      const shardCounter = document.getElementById("hud-shards");
      if (shardCounter) shardCounter.textContent = `✨ ${state.luckyShard || 0} Shards`;
      document.getElementById("btn-new-run").style.display = (state.gameOver || state.victory) ? "inline-block" : "none";
      renderArenaDashboard();
    }

    function renderFieldSurvey() {
      const progress = Math.max(0, Math.min(2, Number(state.fieldSurveyProgress) || 0));
      const bar = document.getElementById("field-survey-progress");
      const fill = document.getElementById("field-survey-progress-fill");
      const status = document.getElementById("field-survey-status");
      const title = document.getElementById("field-survey-title");
      const button = document.getElementById("btn-lucky-roll");
      if (bar) bar.setAttribute("aria-valuenow", String(progress));
      if (fill) fill.style.width = `${progress / 3 * 100}%`;
      if (status) status.textContent = `${progress} / 3 battles · ${state.fieldSurveys || 0} surveys completed · ${state.luckyShard || 0} Lucky Shards`;
      if (title) title.textContent = progress ? `Survey ${Math.min(999999, (state.fieldSurveys || 0) + 1)} · ${3 - progress} ${3 - progress === 1 ? "battle" : "battles"} to go` : "Field notes ready for a new survey";
      const rerollable = state.shopUnits.some(item => !item || item.frozen !== true) || state.shopFoods.some(item => !item || item.frozen !== true);
      if (button) {
        button.disabled = battling || state.gameOver || state.victory || (state.luckyShard || 0) < 1 || !rerollable;
        button.textContent = `✨ Lucky Roll · 1 Shard (${state.luckyShard || 0})`;
        button.title = (state.luckyShard || 0) < 1 ? "Complete 3 battles to earn a Lucky Shard." : !rerollable ? "All shop items are frozen; unfreeze an item to use a Lucky Roll." : "Refresh every unfrozen shop slot for free, with better odds of higher tiers.";
      }
    }

    function performLuckyRoll() {
      if (battling || state.gameOver || state.victory) return;
      if ((state.luckyShard || 0) < 1) return toast("Complete 3 battles to earn a Lucky Shard.");
      const rerollable = state.shopUnits.some(item => !item || item.frozen !== true) || state.shopFoods.some(item => !item || item.frozen !== true);
      if (!rerollable) return toast("Unfreeze at least one shop item before using a Lucky Roll.");
      state.luckyShard -= 1;
      rollShop(true, false, true);
      playSfx("roll", 1.15);
      toast("✨ Lucky Roll! Unfrozen slots have improved higher-tier odds.");
    }

    function renderSynergies() {
      const s = getSynergies(state.board);
      const defs = [
        { key: "beast", name: "Beast", icon: "🐾", steps: [2, 3, 5], effect: ["Beast allies gain +1/+1 in battle.", "Beast allies gain +3/+2 in battle.", "Beast allies gain +4/+3 in battle."] },
        { key: "tech", name: "Tech", icon: "⚙️", steps: [2, 3, 5], effect: ["Deal 2 damage to the enemy front.", "Deal 5 damage to the enemy front.", "Deal 8 damage to the enemy front."] },
        { key: "mystic", name: "Mystic", icon: "✨", steps: [2, 3, 5], effect: ["Heal your front ally by 3.", "Heal your front ally by 6.", "Heal your front ally by 9."] },
        { key: "venom", name: "Venom", icon: "☠️", steps: [2, 3, 4], effect: ["Your front applies 2 Poison on each clash.", "Your front applies 4 Poison on each clash.", "Your front applies 6 Poison on each clash."] },
        { key: "guardian", name: "Guardian", icon: "🛡️", steps: [2, 3, 4], effect: ["Your front gains +2 max HP.", "Your front gains +2 max HP.", "Your front gains +5 max HP."] }
      ];
      const bar = document.getElementById("synergy-bar");
      if (!bar) return;
      const fragment = document.createDocumentFragment();
      defs.forEach(def => {
        const data = s[def.key];
        const next = def.steps.find(value => data.count < value);
        const nextText = next ? `${Math.max(0, next - data.count)} to ${next}` : "MAX";
        const active = data.tier > 0;
        const description = active ? def.effect[data.tier - 1] : `Unlock at ${def.steps[0]} ${def.name} allies. ${def.effect[0]}`;
        const chip = document.createElement("div");
        chip.className = `syn-chip ${active ? "active" : ""}`.trim();
        chip.title = description;
        chip.setAttribute("aria-label", `${def.name}: ${data.count} allies. ${description}`);
        const name = document.createElement("span");
        name.textContent = `${def.icon} ${def.name}`;
        const count = document.createElement("span");
        count.className = "syn-count";
        count.textContent = `${data.count} · ${nextText}`;
        chip.append(name, count);
        if (active) {
          const tier = document.createElement("b");
          tier.textContent = `★${data.tier}`;
          chip.appendChild(tier);
        }
        fragment.appendChild(chip);
      });
      bar.replaceChildren(fragment);
    }

    function perkIcon(perk) {
      if (perk === "honey") return "🍯";
      if (perk === "garlic") return "🧄";
      if (perk === "melon") return "🍈";
      return "";
    }

    function renderPlayerBoard() {
      const el = document.getElementById("player-board");
      el.replaceChildren();
      state.board.forEach((u, idx) => {
        const slot = document.createElement("div");
        slot.className = `slot ${idx === 0 ? "front-slot" : ""} ${u ? "occupied" : ""} ${selectedIdx === idx ? "selected-slot food-target" : ""}`;
        slot.dataset.slotIndex = String(idx);
        slot.setAttribute("role", "button");
        slot.tabIndex = 0;
        slot.draggable = Boolean(u) && !battling;
        slot.setAttribute("aria-pressed", String(selectedIdx === idx));
        const position = document.createElement("span");
        position.className = "slot-position";
        position.textContent = idx === 0 ? "FRONTLINE" : idx === 4 ? "REAR" : `SLOT ${idx + 1}`;
        slot.appendChild(position);
        if (u) {
          const c = CREATURE_BY_ID.get(u.cid);
          const st = effStats(u);
          const level = getLevel(u.copies);
          const copies = Math.min(6, Math.max(1, Number(u.copies) || 1));
          const statAtk = st.atk + (u.tempAtk || 0);
          const statHp = st.hp + (u.tempHp || 0);
          slot.setAttribute("aria-label", `Team slot ${idx + 1}: ${c.name}, ${statAtk} attack, ${statHp} health, level ${level}, ${copies} of 6 copies. Press Enter to select; use left and right arrows to move.`);
          slot.title = `${c.name} · ${c.text || "No special ability"}`;
          if (u.perk) {
            const perk = document.createElement("span"); perk.className = "perk-tag"; perk.textContent = perkIcon(u.perk);
            slot.appendChild(perk);
          }
          const stars = document.createElement("div"); stars.className = "stars"; stars.textContent = "★".repeat(st.lv); slot.appendChild(stars);
          const art = document.createElement("div"); art.className = "body-figure"; art.appendChild(creatureSpriteElement(c)); slot.appendChild(art);
          const name = document.createElement("div"); name.className = "unit-name"; name.textContent = c.name; slot.appendChild(name);
          const stats = document.createElement("div"); stats.className = "stats-line";
          const attack = document.createElement("span"); attack.className = "atk-badge"; attack.textContent = `⚔️${statAtk}`;
          const health = document.createElement("span"); health.className = "hp-badge"; health.textContent = `❤️${statHp}`;
          stats.append(attack, health); slot.appendChild(stats);
          const ability = document.createElement("div"); ability.className = "unit-ability"; ability.textContent = c.text || "A curious little companion."; slot.appendChild(ability);
          const meter = document.createElement("div"); meter.className = "unit-stack-meter"; meter.setAttribute("aria-label", `${copies} of 6 merge copies`);
          for (let copy = 0; copy < 6; copy += 1) {
            const pip = document.createElement("i");
            if (copy < copies) pip.className = "filled";
            meter.appendChild(pip);
          }
          slot.appendChild(meter);
        } else {
          slot.setAttribute("aria-label", `Team slot ${idx + 1}: empty. Drop or recruit a Curioid here.`);
          const empty = document.createElement("span"); empty.className = "muted";
          empty.style.margin = "auto"; empty.style.display = "grid"; empty.style.gap = "6px"; empty.style.justifyItems = "center";
          const plus = document.createElement("b"); plus.textContent = "＋"; plus.style.fontSize = "1.45rem"; plus.style.opacity = ".45";
          const label = document.createElement("span"); label.textContent = "Open slot";
          empty.append(plus, label); slot.appendChild(empty);
        }

        slot.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); slot.click(); return; }
          if (u && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            const target = idx + (event.key === "ArrowLeft" ? -1 : 1);
            if (target < 0 || target >= state.board.length || battling) return;
            const temp = state.board[target];
            state.board[target] = state.board[idx];
            state.board[idx] = temp;
            selectedIdx = target;
            saveState(); renderAll();
            el.querySelector(`[data-slot-index="${target}"]`)?.focus({preventScroll:true});
          }
        });
        slot.addEventListener("click", () => {
          if (battling) return;
          if (selectedIdx === null) {
            if (u) selectedIdx = idx;
          } else if (selectedIdx === idx) {
            selectedIdx = null;
          } else {
            const tmp = state.board[selectedIdx];
            state.board[selectedIdx] = state.board[idx];
            state.board[idx] = tmp;
            selectedIdx = idx;
            saveState();
          }
          renderAll();
          el.querySelector(`[data-slot-index="${idx}"]`)?.focus({ preventScroll: true });
        });
        slot.addEventListener("dragstart", event => {
          if (!u || battling) { event.preventDefault(); return; }
          event.dataTransfer?.setData("text/plain", String(idx));
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
          slot.classList.add("is-dragging");
        });
        slot.addEventListener("dragend", () => el.querySelectorAll(".slot").forEach(item => item.classList.remove("is-dragging","drop-target")));
        slot.addEventListener("dragover", event => { if (!battling) { event.preventDefault(); slot.classList.add("drop-target"); if (event.dataTransfer) event.dataTransfer.dropEffect = "move"; } });
        slot.addEventListener("dragleave", () => slot.classList.remove("drop-target"));
        slot.addEventListener("drop", event => {
          event.preventDefault(); slot.classList.remove("drop-target");
          if (battling) return;
          const from = Number(event.dataTransfer?.getData("text/plain"));
          if (!Number.isInteger(from) || from < 0 || from >= state.board.length || from === idx || !state.board[from]) return;
          [state.board[from], state.board[idx]] = [state.board[idx], state.board[from]];
          selectedIdx = idx; saveState(); renderAll();
          el.querySelector(`[data-slot-index="${idx}"]`)?.focus({preventScroll:true});
        });
        el.appendChild(slot);
      });

      const sellBtn = document.getElementById("btn-sell");
      if (selectedIdx !== null && state.board[selectedIdx]) {
        const lv = getLevel(state.board[selectedIdx].copies);
        sellBtn.disabled = battling;
        sellBtn.textContent = `💰 Sell (+${lv === 3 ? 3 : lv === 2 ? 2 : 1}G)`;
      } else {
        sellBtn.disabled = true;
        sellBtn.textContent = "💰 Sell Selected";
      }
      const guidance = document.getElementById("team-guidance");
      if (guidance) guidance.textContent = selectedIdx !== null && state.board[selectedIdx]
        ? `Food target: ${CREATURE_BY_ID.get(state.board[selectedIdx].cid).name}. Tap another ally to retarget, or drag / use ← → to change formation.`
        : "Select an ally to target food. Drag allies to rearrange their formation, or use ← / → when a slot is focused.";
    }

    function renderEnemyBoard(fighters = null) {
      const el = document.getElementById("enemy-board");
      el.replaceChildren();
      const list = fighters || ensureEnemyLineup();
      const personality = findEnemyPersonality(state.enemyPersonality) || getEnemyPersonality(state.round);
      const rareEncounter = RARE_ENCOUNTERS.find(item => item.id === state.queuedRareEncounter);
      const strategy = document.getElementById("enemy-strategy");
      if (strategy) {
        const frontline = list.find(Boolean);
        const frontlineCreature = frontline ? (CREATURE_BY_ID.get(frontline.cid) || SPECIAL_CREATURES[frontline.cid]) : null;
        const intent = frontlineCreature?.text ? ` Front intent: ${frontlineCreature.name} - ${frontlineCreature.text}` : " No frontline intent yet.";
        strategy.textContent = rareEncounter
          ? `🌠 RARE FIELD ENCOUNTER · ${rareEncounter.name} · ${rareEncounter.title}.${intent}`
          : `${personality.icon} ${personality.name} · ${personality.description}.${intent}`;
      }
      const scoutTitle = document.getElementById("enemy-scout-title");
      const scoutCopy = document.getElementById("enemy-scout-copy");
      const scoutPower = document.getElementById("enemy-scout-power");
      if (scoutTitle && scoutCopy && scoutPower) {
        const enemyPower = list.filter(Boolean).reduce((sum, unit) => {
          const stats = unit.atk !== undefined && unit.hp !== undefined ? { atk: unit.atk, hp: unit.hp } : effStats(unit);
          return sum + Math.max(0, stats.atk) + Math.max(0, stats.hp);
        }, 0);
        const playerPower = state.board.filter(Boolean).reduce((sum, unit) => { const stats = effStats(unit); return sum + stats.atk + stats.hp; }, 0);
        const frontUnit = list.find(Boolean);
        const frontCreature = frontUnit ? (CREATURE_BY_ID.get(frontUnit.cid) || SPECIAL_CREATURES[frontUnit.cid]) : null;
        const frontName = frontCreature?.name || frontUnit?.name || "unknown frontline";
        const advice = rareEncounter
          ? "Rare encounter: read the frontline ability, then keep your best counter in the first slot."
          : personality.id === "redline" ? "Counter idea: a durable Guardian frontline plus Mystic healing can blunt early burst."
          : personality.id === "mire" ? "Counter idea: use a sturdy front ally and enough attack to end clashes before poison stacks."
          : personality.id === "ward" ? "Counter idea: Venom adds pressure over repeated clashes; Tech can damage the front before combat."
          : "Counter idea: Tech can pressure the frontline early; protect your support units behind durable allies.";
        scoutTitle.textContent = `SCOUT REPORT · ${list.filter(Boolean).length} FOES · FRONT: ${frontName.toUpperCase()}`;
        scoutCopy.textContent = `Team power ${playerPower} vs opponent ${enemyPower} (ATK + HP estimate). ${advice}`;
        scoutPower.textContent = `${enemyPower} POWER`;
      }
      for (let i = 0; i < 5; i++) {
        const f = list[i];
        const slot = document.createElement("div");
        slot.className = `slot enemy-slot ${i === 0 ? "front-slot" : ""} ${f ? "occupied" : ""}`;
        if (f) {
          const c = CREATURE_BY_ID.get(f.cid) || SPECIAL_CREATURES[f.cid] || { id: f.cid || "enemy", name: f.name || "Curioid", tier: 1, tags: [] };
          const name = String(f.name || c.name || "Curioid");
          const atk = f.atk !== undefined ? f.atk : effStats(f).atk;
          const hp = f.hp !== undefined ? Math.max(0, f.hp) : effStats(f).hp;
          if (f.perk) {
            const perk = document.createElement("span"); perk.className = "perk-tag"; perk.textContent = perkIcon(f.perk);
            slot.appendChild(perk);
          }
          const stars = document.createElement("div"); stars.className = "stars"; stars.textContent = Number.isFinite(Number(f.lv)) ? "★".repeat(Math.max(0, Math.min(3, Math.trunc(Number(f.lv))))) : "";
          const art = document.createElement("div"); art.className = "body-figure"; art.appendChild(creatureSpriteElement(c));
          const title = document.createElement("div"); title.className = "unit-name"; title.textContent = name;
          const stats = document.createElement("div"); stats.className = "stats-line";
          const attack = document.createElement("span"); attack.className = "atk-badge"; attack.textContent = `⚔️${atk}`;
          const health = document.createElement("span"); health.className = "hp-badge"; health.textContent = `❤️${hp}`;
          stats.append(attack, health);
          const poison = Number(f.poison);
          if (Number.isFinite(poison) && poison > 0) {
            const poisonNode = document.createElement("span"); poisonNode.className = "poison-badge"; poisonNode.textContent = `☠️${Math.min(1000000, Math.trunc(poison))}`;
            stats.appendChild(poisonNode);
          }
          const ability = document.createElement("div"); ability.className = "unit-ability"; ability.textContent = c.text || "A summoned ally";
          slot.append(stars, art, title, stats, ability);
        } else {
          const empty = document.createElement("span"); empty.className = "muted"; empty.style.margin = "auto"; empty.textContent = " - ";
          slot.appendChild(empty);
        }
        el.appendChild(slot);
      }
    }

    function getMarketAdvice() {
      const team = state.board.filter(Boolean);
      const offers = state.shopUnits.map(slot => slot ? CREATURE_BY_ID.get(slot.cid) : null).filter(Boolean);
      if (!team.length) return "Start your formation: recruit a Curioid for 3G. Your first ally becomes the automatic target for food until you select another.";
      const duplicate = offers.find(creature => team.some(unit => unit.cid === creature.id && unit.copies < 6));
      if (duplicate) {
        const target = team.find(unit => unit.cid === duplicate.id && unit.copies < 6);
        return `Merge opportunity: ${duplicate.name} is already on your team (${target.copies}/6 copies). Another recruit adds stats and moves it toward a ★ level-up.`;
      }
      if (team.length >= 5) return "Your formation is full. Sell an ally for coins, or look for a duplicate to merge without using another slot.";
      const tags = Object.create(null);
      team.forEach(unit => (CREATURE_BY_ID.get(unit.cid)?.tags || []).forEach(tag => tags[tag] = (tags[tag] || 0) + 1));
      const bestTag = Object.entries(tags).sort((a,b)=>b[1]-a[1])[0];
      const matching = bestTag && offers.find(creature => creature.tags.includes(bestTag[0]));
      if (matching) return `Your ${bestTag[0]} line is taking shape (${bestTag[1]} ally). ${matching.name} can deepen that trait and help unlock its battle bonus.`;
      if (selectedIdx !== null && state.board[selectedIdx]) return `Food target locked: ${CREATURE_BY_ID.get(state.board[selectedIdx].cid).name}. Compare permanent stats, temporary battle boosts and defensive perks before spending.`;
      return "Scout's tip: traits activate at 2 allies, strengthen at 3, and peak at 4–5. A balanced frontline plus a useful backline ability often beats raw stats.";
    }

    function renderShop() {
      const grid = document.getElementById("shop-grid");
      if (!grid) return;
      grid.replaceChildren();
      const make = (tag, className = "", text = undefined) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = String(text);
        return node;
      };
      const actionButton = (className, label, action, index, details = {}) => {
        const button = make("button", className, label);
        button.type = "button";
        button.dataset.shopAction = action;
        button.dataset.shopIndex = String(index);
        if (details.disabled) button.disabled = true;
        if (details.title) button.title = details.title;
        if (details.ariaLabel) button.setAttribute("aria-label", details.ariaLabel);
        return button;
      };
      const makeShelf = (title, subtitle, icon, className = "") => {
        const shelf = make("section", `shop-shelf ${className}`.trim());
        const head = make("div", "shop-shelf-head");
        const label = make("div", "shop-shelf-title");
        label.append(make("span", "", icon), make("span", "", title), make("small", "", subtitle));
        const slots = make("span", "muted", "Frozen offers stay for the next refresh");
        head.append(label, slots);
        const cards = make("div", "shop-shelf-grid");
        shelf.append(head, cards); grid.appendChild(shelf);
        return cards;
      };
      const activeUnitOffers = curioidShopOfferCount(state.round);
      const unitGrid = makeShelf("Choose your team", `${activeUnitOffers} random recruits · 3G each`, "🧬");
      unitGrid.classList.add(`recruit-slots-${activeUnitOffers}`);
      unitGrid.setAttribute("aria-label", `${activeUnitOffers} random Curioid recruits. Choose the creatures you want on your team.`);
      const foodGrid = makeShelf("Food & field gear", "2–3G · choose your target", "🍎", "food-shelf");

      state.shopUnits.slice(0, activeUnitOffers).forEach((slot, idx) => {
        const card = make("article");
        if (!slot) {
          card.className = "shop-card is-empty";
          card.append(make("span", "muted", "✓ Offer recruited"), make("strong", "", "Next refresh brings a new Curioid"));
          unitGrid.appendChild(card); return;
        }
        const c = CREATURE_BY_ID.get(slot.cid);
        if (!c) return;
        const onboard = state.board.find(unit => unit && unit.cid === c.id && unit.copies < 6);
        const copies = onboard ? Math.min(6, onboard.copies) : 0;
        const hasRoom = Boolean(onboard) || state.board.some(unit => unit === null);
        const canBuy = state.gold >= 3 && hasRoom && !battling && !state.gameOver && !state.victory;
        const currentStats = onboard ? effStats(onboard) : null;
        const projectedStats = onboard ? effStats({ ...onboard, copies: Math.min(6, onboard.copies + 1), bonusAtk: (onboard.bonusAtk || 0) + 1, bonusHp: (onboard.bonusHp || 0) + 1 }) : null;
        const projectedLevel = onboard ? getLevel(Math.min(6, onboard.copies + 1)) : 1;
        const levelUpReady = Boolean(onboard && projectedLevel > currentStats.lv);
        const copiesToLevel = onboard ? (onboard.copies < 3 ? 3 - onboard.copies : onboard.copies < 6 ? 6 - onboard.copies : 0) : 2;
        card.className = `shop-card shop-card-creature ${slot.frozen ? "frozen" : ""} ${onboard ? "is-merge" : ""}`.trim();
        card.dataset.tier = String(c.tier);

        const main = make("div", "shop-card-main");
        const top = make("div", "shop-card-top");
        top.append(make("span", `shop-tier-label tier-${c.tier}`, `✦ TIER ${c.tier}`), make("span", "shop-price", "🪙 3G"));
        const art = make("div", "shop-card-art");
        const body = make("div", "body-figure"); body.appendChild(creatureSpriteElement(c)); art.appendChild(body);
        const titleRow = make("div", "shop-card-title-row");
        titleRow.append(make("div", "unit-name", c.name), make("span", "shop-merge-label", onboard ? "MERGE +1" : "NEW"));
        const stats = make("div", "shop-card-stats");
        stats.append(make("span", "shop-stat atk-badge", `⚔ ${c.atk} ATK`), make("span", "shop-stat hp-badge", `♥ ${c.hp} HP`));
        const projection = make("div", "shop-card-projection");
        if (onboard) {
          projection.append(make("strong", "", "AFTER MERGE"));
          projection.append(make("span", "projection-up", `⚔ ${currentStats.atk} → ${projectedStats.atk}`));
          projection.append(make("span", "projection-up", `♥ ${currentStats.hp} → ${projectedStats.hp}`));
          projection.append(make("span", "projection-level", levelUpReady ? `★ LEVEL ${projectedLevel}!` : `${copiesToLevel} more to level`));
        } else {
          projection.append(make("strong", "", "RECRUIT PREVIEW"), make("span", "", `New teammate · ${c.atk} ATK / ${c.hp} HP`));
        }
        const tags = make("div", "shop-tags");
        c.tags.forEach(tag => tags.appendChild(make("span", "shop-tag", tag)));
        const ability = make("div", "shop-card-ability");
        ability.append(make("strong", "", "ABILITY"), document.createTextNode(` · ${c.text || "No special ability"}`));
        const merge = make("div", "merge-progress");
        const mergeHead = make("div", "merge-progress-head");
        mergeHead.append(
          make("span", "", onboard ? `On team · ${copies}/6 copies` : "Merge track · starts on recruit"),
          make("span", "", onboard ? `${Math.max(0, 6 - copies)} to max` : "Lv.1 → Lv.2 → Lv.3")
        );
        const pips = make("div", "merge-pips");
        for (let copy = 0; copy < 6; copy += 1) pips.appendChild(make("i", copy < copies ? "filled" : ""));
        merge.append(mergeHead, pips);
        main.append(top, art, titleRow, stats, projection, tags, ability, merge);

        const actions = make("div", "shop-card-actions");
        const buyTitle = !hasRoom ? "Team full: sell an ally or recruit a duplicate" : state.gold < 3 ? "Need 3G to recruit" : "Recruit this Curioid for 3G";
        const buyLabel = onboard ? "Merge · 3G" : canBuy ? "Recruit · 3G" : !hasRoom ? "Team full" : "Need 3G";
        actions.appendChild(actionButton("btn-primary shop-buy", buyLabel, "buy-unit", idx, { disabled: !canBuy, title: buyTitle }));
        const freezeLabel = slot.frozen ? "❄✓" : "❄";
        actions.appendChild(actionButton(`btn-freeze ${slot.frozen ? "frozen" : ""}`.trim(), freezeLabel, "freeze-unit", idx, {
          ariaLabel: `${slot.frozen ? "Unfreeze" : "Freeze"} ${c.name} offer`,
          title: slot.frozen ? "Unfreeze offer" : "Keep this offer next round"
        }));
        card.append(main, actions);
        unitGrid.appendChild(card);
      });

      const targetIdx = (selectedIdx !== null && state.board[selectedIdx]) ? selectedIdx : state.board.findIndex(unit => unit !== null);
      const targetUnit = targetIdx >= 0 ? state.board[targetIdx] : null;
      const targetName = targetUnit ? CREATURE_BY_ID.get(targetUnit.cid)?.name || "selected ally" : "No ally yet";
      state.shopFoods.forEach((slot, idx) => {
        const card = make("article");
        if (!slot) {
          card.className = "shop-card shop-food-card is-empty";
          card.append(make("span", "muted", "✓ Used"), make("strong", "", "Food consumed"));
          foodGrid.appendChild(card); return;
        }
        const food = FOOD_BY_ID.get(slot.id);
        if (!food) return;
        const targetStats = targetUnit ? effStats(targetUnit) : null;
        const effectPreview = !targetUnit ? "Needs a teammate" : food.kind === "stat"
          ? `Target becomes ${targetStats.atk + food.atk} ATK / ${targetStats.hp + food.hp} HP`
          : food.kind === "temp_stat" ? `Battle only · +${food.atk} ATK / +${food.hp} HP`
          : `Adds ${food.perk === "honey" ? "Honey summon" : food.perk === "garlic" ? "damage reduction" : "one-hit shield"} perk`;
        const canBuy = Boolean(targetUnit) && state.gold >= food.cost && !battling && !state.gameOver && !state.victory;
        card.className = `shop-card shop-food-card ${slot.frozen ? "frozen" : ""}`.trim();
        card.dataset.tier = String(food.tier);
        const main = make("div", "shop-card-main");
        const top = make("div", "shop-card-top");
        top.append(make("span", `shop-tier-label tier-${food.tier}`, `✦ TIER ${food.tier}`), make("span", "shop-price", `🪙 ${food.cost}G`));
        const art = make("div", "shop-card-art"); art.setAttribute("role", "img"); art.setAttribute("aria-label", `${food.name} food item`); art.textContent = food.emoji || "🥫";
        const titleRow = make("div", "shop-card-title-row"); titleRow.appendChild(make("div", "unit-name", food.name));
        const ability = make("div", "shop-card-ability", food.desc);
        const preview = make("div", "food-effect-preview"); preview.append(make("strong", "", "EFFECT PREVIEW"), make("span", "", effectPreview));
        const target = make("div", "shop-food-target", `TARGET · ${targetName}${selectedIdx === null ? " (front ally by default)" : " (selected)"}`);
        main.append(top, art, titleRow, ability, preview, target);
        const actions = make("div", "shop-card-actions");
        const buyTitle = !targetUnit ? "Recruit a Curioid first" : state.gold < food.cost ? `Need ${food.cost}G` : `Apply ${food.name} to ${targetName}`;
        const buyLabel = canBuy ? `Give to target · ${food.cost}G` : !targetUnit ? "No target" : `Need ${food.cost}G`;
        actions.appendChild(actionButton("btn-gold shop-buy", buyLabel, "buy-food", idx, { disabled: !canBuy, title: buyTitle }));
        actions.appendChild(actionButton(`btn-freeze ${slot.frozen ? "frozen" : ""}`.trim(), slot.frozen ? "❄✓" : "❄", "freeze-food", idx, {
          ariaLabel: `${slot.frozen ? "Unfreeze" : "Freeze"} ${food.name} offer`,
          title: slot.frozen ? "Unfreeze offer" : "Keep this food next round"
        }));
        card.append(main, actions);
        foodGrid.appendChild(card);
      });

      const advisor = document.getElementById("shop-advisor");
      if (advisor) {
        const icon = make("span", "advisor-icon", "✦");
        const advice = make("span", "", getMarketAdvice());
        advisor.replaceChildren(icon, advice);
      }
      const roll = document.getElementById("btn-roll");
      if (roll) { roll.disabled = battling || state.gameOver || state.victory || state.gold < 1; roll.title = state.gold < 1 ? "Need 1G to refresh the market" : "Refresh all unfrozen offers for 1G"; }
    }

    function renderRoster() {
      const grid = document.getElementById("roster-grid");
      if (!grid) return;
      document.getElementById("pool-count-label").textContent = `${state.pool.length} / 20`;
      const q = (document.getElementById("roster-search")?.value || "").trim().toLowerCase();
      const tierFilter = document.getElementById("roster-tier")?.value || "all";
      const statusFilter = document.getElementById("roster-status")?.value || "all";
      const filtered = CREATURES.filter(c => {
        const unlocked = state.unlocked.includes(c.id);
        const inPool = state.pool.includes(c.id);
        if (!unlocked && (q || tierFilter !== "all")) return false;
        if (statusFilter === "unlocked" && !unlocked) return false;
        if (statusFilter === "in-pool" && !inPool) return false;
        if (q && !`${c.name} ${c.tags.join(" ")} ${c.text}`.toLowerCase().includes(q)) return false;
        return true;
      });
      grid.replaceChildren();
      filtered.forEach(c => {
        const unlocked = state.unlocked.includes(c.id);
        const inPool = state.pool.includes(c.id);
        const card = document.createElement("div");
        card.className = `creature-card ${!unlocked ? "locked" : ""} ${inPool ? "in-pool" : ""}`.trim();
        const content = document.createElement("div");
        const row = document.createElement("div"); row.className = "row"; row.style.justifyContent = "space-between";
        const art = document.createElement("span"); art.className = "body-figure creature-mini"; art.appendChild(creatureSpriteElement(c, { silhouette: !unlocked }));
        const tier = document.createElement("span");
        if (unlocked) { tier.className = `tier-${c.tier}`; tier.style.fontSize = "0.75rem"; tier.style.fontWeight = "800"; tier.textContent = `Tier ${c.tier}`; }
        else { tier.className = "muted"; tier.textContent = "UNKNOWN"; }
        row.append(art, tier);
        const name = document.createElement("strong"); name.textContent = unlocked ? c.name : "Unknown Curioid";
        const stats = document.createElement("div"); stats.className = "muted"; stats.style.fontSize = "0.77rem";
        stats.textContent = unlocked ? `⚔️${c.atk} ❤️${c.hp} • ${c.tags.join("/")}` : "??? • ??? • ???";
        const detail = document.createElement("div"); detail.className = "muted"; detail.style.fontSize = "0.77rem"; detail.style.marginTop = "4px";
        detail.textContent = unlocked ? c.text : "Find a shaking egg somewhere around CURIOID.";
        content.append(row, name, stats, detail); card.appendChild(content);
        if (unlocked) {
          const btn = document.createElement("button");
          btn.textContent = inPool ? "✓ In 20-Pool" : "+ Add to Pool";
          btn.className = inPool ? "btn-primary" : "";
          btn.addEventListener("click", () => {
            if (inPool) state.pool = state.pool.filter(id => id !== c.id);
            else { if (state.pool.length >= 20) return toast("Pool max is 20 Curioids."); state.pool.push(c.id); }
            saveState(); renderAll();
          });
          card.appendChild(btn);
        }
        grid.appendChild(card);
      });
    }

    function renderCollection() {
      const owned = new Set(state.unlocked);
      const count = owned.size;
      const progress = document.getElementById("collection-progress");
      const bar = document.getElementById("collection-progress-bar");
      const grid = document.getElementById("collection-grid");
      if (!grid) return;
      if (progress) progress.textContent = `${count} / ${CREATURES.length} discovered`;
      if (bar) bar.style.width = `${Math.min(100, count / CREATURES.length * 100)}%`;
      renderCollectionResearch(count);
      grid.replaceChildren();
      CREATURES.forEach(creature => {
        const unlocked = owned.has(creature.id);
        const card = document.createElement("article");
        card.className = `quest-card collection-card ${unlocked ? "done" : ""}`;
        const art = document.createElement("div"); art.className = "collection-art"; art.appendChild(creatureSpriteElement(creature, { silhouette: !unlocked }));
        const heading = document.createElement("strong"); heading.textContent = unlocked ? creature.name : "Undiscovered Curioid";
        const detail = document.createElement("span"); detail.className = "muted"; detail.textContent = unlocked ? `Tier ${creature.tier} · ${creature.tags.join(" / ")} · ${creature.atk} ATK / ${creature.hp} HP` : "Hidden somewhere in CURIOID · Find and click its egg";
        card.append(art, heading, detail); grid.appendChild(card);
      });
    }

    function renderAll() {
      renderHud();
      renderFieldSurvey();
      renderSynergies();
      renderPlayerBoard();
      if (!battling) renderEnemyBoard();
      renderShop();
      renderRoster();
      renderCollection();
      document.getElementById("feed-count").textContent = state.feedCount;
    }

    // =========================================================================
    // 6. EVENTS & MYSTERY TRIGGERS
    // =========================================================================
    document.getElementById("shop-grid").addEventListener("click", event => {
      const button = event.target.closest("[data-shop-action]");
      if (!button) return;
      const index = Number(button.dataset.shopIndex);
      if (!Number.isInteger(index) || index < 0 || index > 4) return;
      switch (button.dataset.shopAction) {
        case "buy-unit": if (index < state.shopUnits.length) buyUnit(index); break;
        case "freeze-unit": if (index < state.shopUnits.length) toggleFreezeUnit(index); break;
        case "buy-food": if (index < state.shopFoods.length) buyFood(index); break;
        case "freeze-food": if (index < state.shopFoods.length) toggleFreezeFood(index); break;
      }
    });

    const eggGuide=document.getElementById('egg-hunt-guide');
    const eggGuideClose=document.getElementById('egg-hunt-guide-close');
    try{
      if(localStorage.getItem('curioids-egg-hunt-guide-seen-v1')!=='1'){
        localStorage.setItem('curioids-egg-hunt-guide-seen-v1','1');
        requestAnimationFrame(()=>{if(eggGuide?.showModal)eggGuide.showModal();else if(eggGuide)eggGuide.setAttribute('open','');});
      }
    }catch(_){requestAnimationFrame(()=>{if(eggGuide?.showModal)eggGuide.showModal();});}
    eggGuideClose?.addEventListener('click',()=>{if(eggGuide?.open){if(eggGuide.close)eggGuide.close();else eggGuide.removeAttribute('open');}});

    const fullscreenButton = document.getElementById("fullscreen-toggle");
    const getEmbeddingFrame = () => {
      try { return window.parent !== window ? window.frameElement : null; }
      catch (_) { return null; }
    };
    const isEmbeddingFrameFullscreen = () => {
      try {
        const frame = getEmbeddingFrame();
        return Boolean(frame && window.parent.document.fullscreenElement === frame);
      } catch (_) { return false; }
    };
    function syncGameFullscreenButton() {
      if (fullscreenButton) fullscreenButton.textContent = (Boolean(document.fullscreenElement) || isEmbeddingFrameFullscreen()) ? "✕ Exit Fullscreen" : "⛶ Fullscreen";
    }
    fullscreenButton?.addEventListener("click", async () => {
      try {
        const frame = getEmbeddingFrame();
        if (isEmbeddingFrameFullscreen()) await window.parent.document.exitFullscreen();
        else if (document.fullscreenElement) await document.exitFullscreen();
        else if (frame && typeof frame.requestFullscreen === "function") await frame.requestFullscreen();
        else if (frame && typeof frame.webkitRequestFullscreen === "function") frame.webkitRequestFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch (error) { toast(`Fullscreen is not available here: ${error?.message||"use the browser fullscreen control"}`); }
      syncGameFullscreenButton();
    });
    document.addEventListener("fullscreenchange", syncGameFullscreenButton);
    try { window.parent.document.addEventListener("fullscreenchange", syncGameFullscreenButton); } catch (_) {}

    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
        if (btn.dataset.tab === "pool") unlockQuest("q13");
        if (btn.dataset.tab === "collection") renderCollection();
      });
    });

    document.getElementById("collection-research").addEventListener("click", event => {
      const claimButton = event.target.closest("[data-claim-milestone]");
      if (claimButton) { claimCollectionMilestone(claimButton.dataset.claimMilestone); return; }
      const encounterButton = event.target.closest("[data-rare-encounter]");
      if (encounterButton) queueRareEncounter(encounterButton.dataset.rareEncounter);
    });

    document.getElementById("roster-search").addEventListener("input", renderRoster);
    document.getElementById("roster-tier").addEventListener("change", renderRoster);
    document.getElementById("roster-status").addEventListener("change", renderRoster);

    document.getElementById("btn-compact-log").addEventListener("click", () => {
      compactLog = !compactLog;
      document.getElementById("btn-compact-log").textContent = compactLog ? "📜 Highlights Log" : "📜 Full Log";
      toast(compactLog ? "Showing key battle highlights." : "Showing full battle log.");
    });

    document.getElementById("btn-clear-log").addEventListener("click", () => {
      const log = document.getElementById("battle-log");
      const notice = document.createElement("div"); notice.className = "muted"; notice.textContent = "Log cleared.";
      log.replaceChildren(notice);
    });

    document.getElementById("theme-toggle").addEventListener("click", () => {
      document.body.classList.toggle("light-theme");
      unlockQuest("q8");
    });

    document.getElementById("reset-save").addEventListener("click", () => {
      if (battling) return toast("Finish or skip the current battle first.");
      if (!confirm("Reset arena progress? Your permanent creature collection will be kept.")) return;
      const permanentArenaMeta = {
        unlocked: [...state.unlocked],
        claimedCollectionMilestones: [...(state.claimedCollectionMilestones || [])],
        completedRareEncounters: [...(state.completedRareEncounters || [])]
      };
      state = mergeExternalCollection({ ...defaultState(), ...permanentArenaMeta });
      selectedIdx = null;
      rollShop(true);
      saveState();
      renderAll();
    });

    document.getElementById("btn-new-run").addEventListener("click", () => {
      if (battling) return;
      const keep = {
        unlocked: state.unlocked,
        pool: state.pool,
        completedQuests: state.completedQuests,
        fieldSurveyProgress: state.fieldSurveyProgress,
        fieldSurveys: state.fieldSurveys,
        luckyShard: state.luckyShard,
        claimedCollectionMilestones: [...(state.claimedCollectionMilestones || [])],
        completedRareEncounters: [...(state.completedRareEncounters || [])]
      };
      state = { ...defaultState(), ...keep };
      selectedIdx = null;
      rollShop(true);
      saveState();
      renderAll();
    });

    document.getElementById("btn-roll").addEventListener("click", () => rollShop(false));
    document.getElementById("btn-sell").addEventListener("click", sellSelected);
    document.getElementById("btn-end-turn").addEventListener("click", endTurnAndBattle);
    document.getElementById("sound-toggle").addEventListener("click", () => {
      audioEnabled = !audioEnabled;
      void saveAudioSettings("enabled");
      updateAudioControls();
      if (audioEnabled) playSfx("ui");
    });
    document.getElementById("sound-volume").addEventListener("input", event => {
      const next = Number(event.target.value);
      audioVolume = Number.isFinite(next) ? Math.max(0, Math.min(1, next / 100)) : .45;
      if (audioMaster && audioContext) audioMaster.gain.setTargetAtTime(audioEnabled ? audioVolume : 0, audioContext.currentTime, .025);
      updateAudioControls();
    });
    document.getElementById("sound-volume").addEventListener("change", () => { void saveAudioSettings("volume"); });
    document.getElementById("btn-skip-battle").addEventListener("click", () => { skipBattleAnimation = true; });
    document.getElementById("btn-dismiss-result").addEventListener("click", () => { document.getElementById("round-outcome").hidden = true; });
    document.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (button && !["sound-toggle", "btn-skip-battle"].includes(button.id)) playSfx("ui", .62);
    }, true);
    updateAudioControls();
    const replaySpeedButton = document.getElementById("btn-replay-speed");
    function updateReplaySpeedControl() {
      if (replaySpeedButton) replaySpeedButton.textContent = `⚡ Replay: ${battleReplaySpeed}×`;
    }
    replaySpeedButton?.addEventListener("click", () => {
      const speeds = [1, 2, 4];
      battleReplaySpeed = speeds[(speeds.indexOf(battleReplaySpeed) + 1) % speeds.length];
      void saveAudioSettings("replaySpeed");
      updateReplaySpeedControl();
      toast(`Battle replay speed set to ${battleReplaySpeed}×.`);
    });
    updateReplaySpeedControl();

    const onCurioidsStorage = event => {
      if (event.key === STORAGE_KEY || event.key === null) {
        const incoming = event.key === null ? null : event.newValue;
        if (incoming !== stateStorageRaw) {
          stateStorageObservedRaw = incoming;
          stateStorageReadOnly = true;
          stateStorageReason = "Another tab changed or cleared the arena save. This tab is paused to protect both copies; export a recovery file and reload.";
          if (!stateStorageNoticeShown) {
            stateStorageNoticeShown = true;
            toast(`ARENA SAVE PAUSED / ${stateStorageReason}`);
          }
        }
      }
      if (event.key === AUDIO_STORAGE_KEY) {
        try {
          const saved = curioidsParseAudioSettings(event.newValue);
          audioSettingsReadOnly = false;
          audioSettingsReason = "";
          applyAudioSettings(saved);
          updateReplaySpeedControl();
        } catch (error) {
          audioSettingsReadOnly = true;
          audioSettingsReason = String(error?.message || error).slice(0, 150);
          toast(`AUDIO SETTINGS READ-ONLY / ${audioSettingsReason}`);
        }
      }
    };
    window.addEventListener("storage", onCurioidsStorage);
    window.addEventListener("pagehide", event => {
      if (event.persisted) return;
      window.removeEventListener("storage", onCurioidsStorage);
      if (audioContext && audioContext.state !== "closed") audioContext.close().catch(() => {});
      audioContext = null;
      audioMaster = null;
      battleFx.length = 0;
    }, { once: true });

    document.getElementById("btn-lucky-roll").addEventListener("click", performLuckyRoll);

    document.getElementById("btn-export-save").addEventListener("click", exportArenaSave);
    const saveImportInput = document.getElementById("save-import-file");
    document.getElementById("btn-import-save").addEventListener("click", () => saveImportInput.click());
    saveImportInput.addEventListener("change", async () => {
      const file = saveImportInput.files?.[0];
      saveImportInput.value = "";
      if (file) await importArenaSave(file);
    });

    document.getElementById("btn-auto-pool").addEventListener("click", () => {
      state.pool = [...state.unlocked]
        .map(id => CREATURE_BY_ID.get(id))
        .filter(Boolean)
        .sort((a, b) => (b.tier * 10 + b.atk + b.hp) - (a.tier * 10 + a.atk + a.hp))
        .slice(0, 20)
        .map(c => c.id);
      saveState();
      renderAll();
      toast("Auto-filled top 20 Curioids into pool.");
    });

    document.getElementById("btn-feed").addEventListener("click", () => {
      state.feedCount += 1;
      saveState();
      renderHud();
      document.getElementById("feed-count").textContent = state.feedCount;
      if (state.feedCount >= 10) unlockQuest("q2");
    });

    document.getElementById("btn-ping").addEventListener("click", () => {
      toast("📡 Ping sent!");
      unlockQuest("q11");
    });

    document.getElementById("calc-form").addEventListener("submit", e => {
      e.preventDefault();
      const a = Number(document.getElementById("calc-a").value) || 0;
      const b = Number(document.getElementById("calc-b").value) || 0;
      document.getElementById("calc-result").textContent = `Result: ${a * b}`;
      unlockQuest("q3");
    });

    document.getElementById("note-form").addEventListener("submit", e => {
      e.preventDefault();
      const v = document.getElementById("note-input").value.trim();
      if (!v) return;
      document.getElementById("note-output").textContent = `Posted: "${v}"`;
      document.getElementById("note-input").value = "";
      unlockQuest("q10");
    });

    document.getElementById("btn-jump-bottom").addEventListener("click", () => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    });

    window.addEventListener("scroll", () => {
      if ((window.scrollY + window.innerHeight) / document.documentElement.scrollHeight >= 0.96) {
        unlockQuest("q1");
      }
    });

    window.addEventListener("click", () => {
      const now = Date.now();
      state.clickTimes = state.clickTimes.filter(t => now - t < 1500);
      state.clickTimes.push(now);
      if (state.clickTimes.length >= 6) {
        state.clickTimes = [];
        unlockQuest("q7");
      }
    });

    window.addEventListener("keydown", e => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedIdx !== null && state.board[selectedIdx]) {
        e.preventDefault();
        sellSelected();
        return;
      }
      state.keyBuffer = (state.keyBuffer + e.key.toLowerCase()).slice(-5);
      if (state.keyBuffer.endsWith("egg")) {
        state.keyBuffer = "";
        unlockQuest("q4");
      }
    });

    const radar = document.getElementById("corner-zone");
    radar.addEventListener("mouseenter", () => {
      state.hoverStart = Date.now();
      setTimeout(() => {
        if (state.hoverStart && Date.now() - state.hoverStart >= 2900) unlockQuest("q5");
      }, 3000);
    });
    radar.addEventListener("mouseleave", () => { state.hoverStart = null; });

    let leftTab = false;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) leftTab = true;
      else if (leftTab) { leftTab = false; unlockQuest("q6"); }
    });

    setInterval(() => {
      if (!document.hidden) {
        state.activeSeconds += 1;
        if (state.activeSeconds >= 35) unlockQuest("q9");
      }
    }, 1000);

    ensureEnemyLineup();
    if (!state.shopUnits || state.shopUnits.length === 0) rollShop(true);
    else renderAll();
    updateReplaySpeedControl();
    connectEggCollectionBridge();
    syncGameFullscreenButton();
  
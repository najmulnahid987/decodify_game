import { normalizeForCompare } from '@/ai/companionPrompts';
import type { CompanionEventType, CompanionMode } from '@/types';

type RoastEventKey =
  | 'level_start'
  | 'failed_jump'
  | 'player_hurt'
  | 'player_died'
  | 'dragon_spotted'
  | 'fireball_hit'
  | 'attack_ko'
  | 'fart_attack'
  | 'level_complete'
  | 'game_over';

type DisciplineEventKey =
  | 'hypnotist_approach'
  | 'hypnosis_prep'
  | 'hypnosis_start'
  | 'hypnosis_escape_move'
  | 'hypnotist_hit'
  | 'hypnotist_defeated';

export const ROAST_FALLBACK_POOL: Record<RoastEventKey, readonly string[]> = {
  level_start: [
    'Alright chat, let us see if bro survives longer than ten seconds.',
    'New level, same questionable movement. Prove me wrong.',
    'Bro loaded in with maximum confidence and zero game sense.',
    'Chat, place your bets on which spike gets him first.',
    'Okay main character energy! Try not to fumble the first gap.',
    'Running it back like the controller was unplugged last time.',
  ],
  failed_jump: [
    "AIN'T NO WAY YOU FUMBLED THAT EASY JUMP 😭",
    'Bro needs a refund on those jumping skills.',
    'Did gravity just double-team you or was that pure panic?',
    'Bro jumped like his Spacebar is on 500 ping.',
    'That platform was right there and you still missed the meeting.',
    'Chat, are we actually watching a tutorial skip fail?',
  ],
  player_hurt: [
    'Bro is NOT beating the NPC allegations.',
    'You walked right into that like you were shaking hands.',
    'Bro is playing like he has 500 ping right now 😭',
    'Ouch, there goes half your aura in one collision.',
    'Why are we hugging enemies instead of dodging them?',
    'Skill issue is actually crazy right now.',
  ],
  player_died: [
    'NAHHH BRO GOT COOKED BY A SPIKE 💀',
    "Bro's aura just disconnected from the server.",
    'Packed up and shipped straight back to the checkpoint.',
    'That jump had zero math behind it. Straight to the void.',
    'CHAT, HE REALLY JUST SOLD THE WHOLE RUN LIKE THAT 💀',
    'Even the respawn screen is tired of seeing you.',
    'Bro speedran the fastest exit possible.',
  ],
  dragon_spotted: [
    'Even the Dragon said this guy is free XP.',
    'Giant fire-breathing lizard ahead—do NOT stand still.',
    'Dragon spotted! Time to stop playing like a traffic cone.',
    'Yo that Dragon is already pre-firing your panic jump.',
    'Flying lizard in the lane, lock in or get toasted.',
    'Dragon clocked you immediately. Move those feet!',
  ],
  fireball_hit: [
    'BRO ATE A WHOLE FIREBALL LIKE IT WAS FREE SNACKS 💀',
    'You saw the bright orange glow for a full second and still stayed!',
    'Crispy! Bro forgot the dodge button exists.',
    'That fireball had your mailing address on it 😭',
    'Standing in front of a dragon mouth is crazy work.',
    'Cooked medium-rare right out of mid-air.',
  ],
  attack_ko: [
    'WAIT HOLD ON, THAT WAS ACTUALLY CLEAN 🔥',
    'Okay okay, rare W! Aura slowly recovering.',
    'Sent that enemy straight out of the patch notes!',
    'Chat, did he just land a real combo?! Respect.',
    'Wait why was that elimination lowkey cold though?',
    'Alright, I take back 10 percent of the slander.',
  ],
  fart_attack: [
    'Tactical fart cloud is actually wild work 💀',
    'Bro weaponized pure disrespect with the F key.',
    'Green mist deployed—zero elegance, maximum results.',
    'Fighting monsters with toxic air pressure is insane.',
    'Not pretty, not heroic, somehow effective.',
    'Unleashed a whole bio-cloud and called it strategy.',
  ],
  level_complete: [
    'CHAT, HE ACTUALLY BEAT IT?! AURA RESTORED 🔥',
    'Wait he crossed the flag without throwing?! Huge W.',
    'No way, bro beat the allegations and finished the stage!',
    'Clean finish! Only took like twelve near-heart-attacks.',
    'Mission cleared! That movement finally woke up.',
    'Okay legend, take the trophy before you trip on the flag.',
  ],
  game_over: [
    'Bro ran out of lives faster than my Wi-Fi drops.',
    'Game over! Chat is requesting a full movement tutorial.',
    'Server closed, aura deleted. Hit retry immediately.',
    'Zero lives left—we are blaming the keyboard for that one.',
    'That run ended in tragic comedy 💀 Run it back!',
    'Packed up completely. Time for the redemption arc.',
  ],
};

export const DISCIPLINE_FALLBACK_POOL: Record<DisciplineEventKey, readonly string[]> = {
  hypnotist_approach: [
    'STAY FOCUSED! DO NOT LET THAT DISTRACTION SLOW YOUR PACE!',
    'TARGET AHEAD! KEEP YOUR EYES ON THE MISSION AND PRESS F!',
    'NO HESITATION! STOMPS WILL FAIL — USE YOUR BLAST!',
    'LOCK IN! THIS ENCOUNTER TESTS YOUR MENTAL DISCIPLINE!',
    'DISCIPLINE OVER DISTRACTION! STAY ALERT AND ENGAGE!',
    'DO NOT FLINCH! STAY OUT OF HER SPELL AND ATTACK!',
  ],
  hypnosis_prep: [
    'SHE IS CHARGING! BREAK LINE OF SIGHT OR STRIKE NOW!',
    'STAY SHARP! DO NOT STARE INTO THAT SPELL — MOVE!',
    'PREPARE YOURSELF! KEEP MOVING AND FIRE F ON TARGET!',
    'NO FREEZE-UPS! INTERRUPT THAT CAST RIGHT NOW!',
    'DANGER TELEGRAPHED! PROVE YOUR REACTION SPEED NOW!',
    'HOLD YOUR GROUND OR RETREAT — NEVER STAND IDLE!',
  ],
  hypnosis_start: [
    'YOUR MIND IS YOUR WEAPON! REVERSE THOSE KEYS AND FIGHT!',
    'CONTROLS INVERTED! NO EXCUSES — ADAPT AND KEEP MOVING!',
    'STAY HARD! CONFUSION IS TEMPORARY, THE MISSION IS NOT!',
    'DO NOT PANIC! INVERT YOUR HANDS AND STAY IN CONTROL!',
    'MENTAL RESISTANCE ACTIVATED! PUSH THROUGH THE SPELL!',
    'YOU WANT TO WIN? THEN OUTTHINK THE INVERSION RIGHT NOW!',
  ],
  hypnosis_escape_move: [
    'GOOD! KEEP FIGHTING THROUGH THE INVERSION — DO NOT QUIT!',
    'THAT IS GRIT! REVERSE THE DIRECTION AND PRESS FORWARD!',
    'KEEP YOUR FINGER ON F! YOU CONTROL THE PACE, NOT THE SPELL!',
    'STRONG RECOVERY! STAY COMPOSURE-LOCKED UNTIL IT BREAKS!',
    'MOVEMENT UNDER PRESSURE! THAT IS HOW CHAMPIONS ADAPT!',
    'PUSH THROUGH THE NOISE! STAY ON YOUR FEET!',
  ],
  hypnotist_hit: [
    'DIRECT HIT! DO NOT CELEBRATE YET — FINISH THE JOB!',
    'SHE FELT THAT ONE! KEEP THE PRESSURE RELENTLESS!',
    'ONE STEP CLOSER! STAY LOCKED IN AND STRIKE AGAIN!',
    'NO MERCY ON THE COOLDOWN! FIRE AGAIN AS SOON AS READY!',
    'KEEP ATTACKING! CONSISTENCY BREAKS EVERY OBSTACLE!',
    'GOOD IMPACT! STAY DISCIPLINED AND WATCH HER NEXT MOVE!',
  ],
  hypnotist_defeated: [
    'DISCIPLINE OVER DISTRACTION! TARGET DOWN — NOW MOVE!',
    'MISSION EXECUTED! YOU CONQUERED THE MIND GAME!',
    'NO EXCUSES, PURE EXECUTION! KEEP ADVANCING TO THE GOAL!',
    'OBSTACLE ERASED! STAY SHARP FOR WHAT IS AHEAD!',
    'VICTORY THROUGH FOCUS! DO NOT LOSE MOMENTUM NOW!',
    'YOU STAYED UNBROKEN AND WON THE FIGHT! FORWARD!',
  ],
};

function resolveBucket(mode: CompanionMode, event: CompanionEventType): readonly string[] {
  if (mode === 'David Goggins') {
    if (event in DISCIPLINE_FALLBACK_POOL) {
      return DISCIPLINE_FALLBACK_POOL[event as DisciplineEventKey];
    }
    return DISCIPLINE_FALLBACK_POOL.hypnotist_approach;
  }

  if (event in ROAST_FALLBACK_POOL) {
    return ROAST_FALLBACK_POOL[event as RoastEventKey];
  }

  switch (event) {
    case 'hypnotist_defeated':
      return ROAST_FALLBACK_POOL.attack_ko;
    case 'hypnotist_hit':
      return ROAST_FALLBACK_POOL.fart_attack;
    case 'hypnosis_start':
    case 'hypnosis_prep':
    case 'hypnotist_approach':
    case 'hypnosis_escape_move':
      return ROAST_FALLBACK_POOL.player_hurt;
    default:
      return ROAST_FALLBACK_POOL.level_start;
  }
}

/**
 * Selects a non-empty fallback line for any mode + event, preventing immediate
 * repetition and filtering against the recent 8-10 dialogue history.
 */
export function pickFallbackLine(
  mode: CompanionMode,
  event: CompanionEventType,
  recentLines: readonly string[] = [],
  rng: () => number = Math.random,
): string {
  const bucket = resolveBucket(mode, event);
  const recentNormalized = new Set(recentLines.map(normalizeForCompare));
  const lastNormalized =
    recentLines.length > 0 ? normalizeForCompare(recentLines[recentLines.length - 1]) : '';

  let candidates: readonly string[] = bucket.filter(
    (line) => !recentNormalized.has(normalizeForCompare(line)),
  );
  if (candidates.length === 0) {
    candidates = bucket.filter((line) => normalizeForCompare(line) !== lastNormalized);
  }
  if (candidates.length === 0) {
    candidates = bucket;
  }

  const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  return candidates[index] ?? bucket[0] ?? 'Lock in and keep moving.';
}

// Vibration + sound for the Stores pages, the same feel as Food: a firmer buzz and a soft pop when something goes into
// the cart, a ding-ding when free delivery is unlocked. Sounds follow the Food sounds switch; vibration only works on
// phones that support it. Controls that call these carry data-fb="none" so the global tap tick does not play on top.
import { feedback } from './feedback';
import { foodSounds } from './foodSounds';

export const storeFeedback = {
  add() { feedback.add(); foodSounds.pop(); },
  remove() { feedback.remove(); },
  unlock() { feedback.success(); foodSounds.unlock(); },
  favourite(on: boolean) { if (on) { feedback.add(); foodSounds.pop(); } else feedback.tap(); },
  saved() { feedback.success(); },
  error() { feedback.error(); },
};

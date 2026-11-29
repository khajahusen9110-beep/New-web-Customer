/**
 * The ONE public number both the customer and the delivery partner dial. Sndmart connects the call to the other side
 * of the running order, so neither person ever sees the other's real number. Change it here only.
 */
export const MASKED_CALL_NUMBER = '+918064265041';

export const MASKED_CALL_HINT_EN = 'Call goes through Sndmart. Your number stays private. Call only while the order is running.';
export const MASKED_CALL_HINT_KN = 'ಕರೆ Sndmart ಮೂಲಕ ಹೋಗುತ್ತದೆ. ನಿಮ್ಮ ನಂಬರ್ ಖಾಸಗಿಯಾಗಿರುತ್ತದೆ. ಆರ್ಡರ್ ನಡೆಯುತ್ತಿರುವಾಗ ಮಾತ್ರ ಕರೆ ಮಾಡಿ.';
export const MASKED_CALL_CLOSED_EN = 'This order is finished, so calling is not available.';
export const MASKED_CALL_CLOSED_KN = 'ಈ ಆರ್ಡರ್ ಮುಗಿದಿದೆ, ಆದ್ದರಿಂದ ಕರೆ ಲಭ್ಯವಿಲ್ಲ.';

/** True while the order can still be talked about: not delivered, cancelled or rejected. */
export function isOrderCallable(status: string | null | undefined): boolean {
  return !['delivered', 'cancelled', 'rejected', 'refunded', 'failed', 'expired'].includes((status ?? '').toLowerCase());
}

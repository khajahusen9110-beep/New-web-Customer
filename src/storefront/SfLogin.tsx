import { useEffect, useState } from 'react';
import { Spinner } from '../components/ui';
import { Turnstile, TURNSTILE_SITE_KEY } from '../components/Turnstile';
import { createProfile, getProfile, sendPhoneOtp, verifyPhoneOtp } from '../lib/repository';
import { errorMessage, isValidPhoneNumber, toE164 } from '../lib/utils';
import { useSession } from '../store/session';
import { sellerWord, useStorefront } from './StorefrontApp';

/** Phone OTP sign-in for the hotel website. Uses the same Sndmart account as the app, without signing the app out. */
export default function SfLogin({ onDone }: { onDone: () => void }) {
  const sf = useStorefront();
  const [step, setStep] = useState<'phone' | 'otp' | 'name'>('phone');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [uid, setUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send() {
    if (!isValidPhoneNumber(mobile)) return setError('Please enter a valid 10-digit mobile number.');
    if (TURNSTILE_SITE_KEY && !captcha) return setError('Please complete the security check first.');
    setBusy(true);
    setError(null);
    try {
      await sendPhoneOtp(mobile, captcha);
      setStep('otp');
      setCooldown(30);
    } catch (e) {
      setError(errorMessage(e, 'Failed to send OTP.'));
    } finally {
      setBusy(false);
      if (TURNSTILE_SITE_KEY) setCaptchaReset((k) => k + 1);
    }
  }

  async function verify() {
    if (otp.length !== 6) return setError('Please enter the 6-digit OTP.');
    setBusy(true);
    setError(null);
    try {
      const data = await verifyPhoneOtp(mobile, otp);
      const user = data.user!;
      const phone = user.phone ? toE164(user.phone) : toE164(mobile);
      useSession.getState().saveSession({ userId: user.id, email: user.email ?? null, phone });
      const profile = await getProfile(user.id, true);
      if (!profile?.full_name?.trim()) {
        setUid(user.id);
        setStep('name');
      } else {
        useSession.getState().updateProfileInfo(profile);
        onDone();
      }
    } catch (e) {
      setError(errorMessage(e, 'OTP verification failed.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveName() {
    if (!name.trim()) return setError('Please enter your name.');
    setBusy(true);
    setError(null);
    try {
      const saved = await createProfile({ id: uid, role: 'customer', full_name: name.trim(), phone: toE164(mobile) });
      useSession.getState().saveSession({ userId: uid, name: name.trim(), phone: toE164(mobile) });
      useSession.getState().updateProfileInfo(saved);
      onDone();
    } catch (e) {
      setError(errorMessage(e, 'Could not save your name.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sf-card">
      <h3>{step === 'name' ? 'Your name' : 'Sign in with your mobile number'}</h3>
      {step === 'phone' && (
        <>
          <input className="sf-input" inputMode="numeric" placeholder="10-digit mobile number" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} />
          {TURNSTILE_SITE_KEY && <Turnstile onToken={setCaptcha} resetKey={captchaReset} />}
          <button className="sf-btn" disabled={busy} onClick={send}>
            {busy ? <Spinner size={18} light /> : 'Send OTP'}
          </button>
        </>
      )}
      {step === 'otp' && (
        <>
          <p className="sf-muted">OTP sent to {toE164(mobile)}</p>
          <input className="sf-input" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          <button className="sf-btn" disabled={busy} onClick={verify}>
            {busy ? <Spinner size={18} light /> : 'Verify'}
          </button>
          <button className="sf-link-btn" disabled={cooldown > 0 || busy} onClick={() => setStep('phone')}>
            {cooldown > 0 ? `Change number or resend in ${cooldown}s` : 'Change number or resend'}
          </button>
        </>
      )}
      {step === 'name' && (
        <>
          <input className="sf-input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="sf-btn" disabled={busy} onClick={saveName}>
            {busy ? <Spinner size={18} light /> : 'Continue'}
          </button>
        </>
      )}
      {error && <p className="sf-error">{error}</p>}
      <p className="sf-muted sf-small">You sign in with your Sndmart account. {sf.delivery_by === 'vendor' ? `${sf.vendor.name} sees your name, number and address, because it delivers the order itself.` : `The ${sellerWord(sf)} sees only your name; your number goes to the Sndmart rider who brings the order.`}</p>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { PageHeader, Spinner } from '../components/ui';
import { deleteMyAccount, signOut } from '../lib/repository';
import { useSession } from '../store/session';

/**
 * sndmart.in/delete-account: how to delete a Sndmart account, and the delete button for a
 * signed-in customer. Public, because Play Store asks for a web address that anyone can open.
 */
export default function DeleteAccountPage() {
  const navigate = useNavigate();
  const isLoggedIn = useSession((s) => s.isLoggedIn);
  const logout = useSession((s) => s.logout);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const onDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount();
      // The server has already ended every session; clear this browser.
      logout();
      await signOut('local').catch(() => undefined);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not delete your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Delete account" back={isLoggedIn && !done} />
      <div className="content-pad narrow stack">
        {done ? (
          <div className="card pad stack">
            <strong className="big">Your account is deleted</strong>
            <p className="muted">
              Your name, phone number and saved addresses have been removed and you are logged out. You can sign up again
              with the same number at any time.
            </p>
            <button className="btn btn-primary" onClick={() => navigate('/auth', { replace: true })}>
              Go to Sndmart
            </button>
          </div>
        ) : (
          <>
            <div className="card pad stack">
              <strong className="big">Delete your Sndmart account</strong>
              <p>This removes your name, phone number, saved addresses, cart and notifications, and logs you out on every device.</p>
              <ul className="muted small" style={{ paddingLeft: 18, margin: 0 }}>
                <li>Past orders stay in our records without your name, because we need them for payments and taxes.</li>
                <li>Any wallet cashback is lost. Your marketplace posts are hidden.</li>
                <li>You can&apos;t delete your account while an order is on its way.</li>
              </ul>
            </div>

            {isLoggedIn ? (
              <div className="card pad stack">
                <label className="offers-check">
                  <input type="checkbox" checked={understood} disabled={busy} onChange={(e) => setUnderstood(e.target.checked)} />
                  <span>
                    <strong className="block">I understand this can&apos;t be undone</strong>
                  </span>
                </label>
                {error && <p className="text-danger small">{error}</p>}
                <button className="btn btn-danger btn-lg w-full" disabled={!understood || busy} onClick={onDelete}>
                  {busy ? <Spinner size={18} light /> : <Trash2 size={18} />} {busy ? 'Deleting…' : 'Delete my account'}
                </button>
              </div>
            ) : (
              <div className="card pad stack">
                <strong>How to delete your account</strong>
                <ol className="small" style={{ paddingLeft: 18, margin: 0 }}>
                  <li>Log in to Sndmart with your mobile number.</li>
                  <li>Open My Account and tap Delete my account (in the app or on this website).</li>
                  <li>Tick the box and confirm.</li>
                </ol>
                <button className="btn btn-primary" onClick={() => navigate('/auth')}>
                  Log in
                </button>
                <p className="muted small">Can&apos;t log in? Use Help &amp; Support in the app and we&apos;ll delete it for you.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

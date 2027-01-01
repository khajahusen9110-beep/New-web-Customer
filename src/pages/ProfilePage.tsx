import { useEffect, useState } from 'react';
import { WhatsAppOffersCheck } from '../components/WhatsAppOffersCheck';
import { fetchOffersChoice, saveOffersChoice } from '../lib/offersChoice';
import { OPEN_TOUR_EVENT } from '../components/AppTour';
import { useNavigate } from 'react-router-dom';
import { Bell, Briefcase, Building2, ChevronRight, CircleHelp, Gift, LogOut, MapPin, ReceiptText, Star, Tag, User, UserRound, Sparkles, Trash2, Wallet } from 'lucide-react';
import { useSections } from '../lib/useSections';
import { ConfirmDialog, PageHeader } from '../components/ui';
import { openCityPicker } from '../components/CityPicker';
import { signOut } from '../lib/repository';
import { useSession } from '../store/session';
import { rupees } from '../lib/utils';
import { useMyWallet } from '../lib/hooks';
import { WalletChip } from '../components/WalletChip';

export default function ProfilePage() {
  const wallet = useMyWallet();
  const navigate = useNavigate();
  const { userName, userEmail, userPhone, selectedCity, unreadNotificationCount, logout } = useSession();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [offersOn, setOffersOn] = useState(true);
  // City Admin's Food and Stores switches: both off = no talk of delivery, and orders move here from the tab bar
  const { shopping } = useSections();
  useEffect(() => { void fetchOffersChoice().then((c) => setOffersOn(c.checked)); }, []);

  const items = [
    { Icon: User, title: 'Edit Profile', sub: 'Update your name and phone number', go: () => navigate('/profile/edit') },
    ...(shopping ? [] : [
      { Icon: Tag, title: 'My Ads', sub: 'Your property and second-hand posts', go: () => navigate('/market/sell') },
      { Icon: ReceiptText, title: 'Past Orders', sub: 'Orders you placed before', go: () => navigate('/orders') },
    ]),
    {
      Icon: Building2,
      title: shopping ? 'Delivery City' : 'Your City',
      sub: selectedCity ? `${selectedCity.name}${selectedCity.state ? `, ${selectedCity.state}` : ''}` : 'Not selected',
      go: openCityPicker,
    },
    {
      Icon: Bell,
      title: 'Notifications & Alerts',
      sub: unreadNotificationCount > 0 ? `${unreadNotificationCount} unread updates` : shopping ? 'Order status & city updates' : 'Updates on your ads',
      go: () => navigate('/notifications'),
    },
    { Icon: Sparkles, title: 'App tour', sub: shopping ? 'See what is new in Sndmart' : 'How to post and stay safe', go: () => window.dispatchEvent(new Event(OPEN_TOUR_EVENT)) },
    { Icon: MapPin, title: 'Saved Addresses', sub: shopping ? 'Manage delivery addresses' : 'Your home and places', go: () => navigate('/addresses') },
    {
      Icon: Wallet,
      title: 'Sndmart Wallet',
      sub: wallet ? `Balance ${rupees(wallet.balance, 2)} · cashback & history` : 'Cashback balance & history',
      go: () => navigate('/wallet'),
    },
    {
      Icon: Gift,
      title: 'Refer & Earn',
      sub: 'Share your code, earn wallet cash',
      go: () => navigate('/refer'),
    },
    {
      Icon: Briefcase,
      title: 'Agent Code',
      sub: 'Referred by a Sndmart Agent? Enter their code',
      go: () => navigate('/agent-code'),
    },
    { Icon: Star, title: 'My Reviews', sub: 'Reviews you have submitted', go: () => navigate('/reviews') },
    { Icon: CircleHelp, title: 'Help & Support', sub: 'Call, WhatsApp or email us', go: () => navigate('/help') },
  ];

  return (
    <div className="page">
      <PageHeader title="My Account" back={false} />
      <div className="content-pad narrow stack">
        <div className="card pad row gap-16">
          <span className="avatar">
            <UserRound size={32} />
          </span>
          <span>
            <strong className="block big">{userName?.trim() || 'Sndmart Customer'}</strong>
            {userEmail && <span className="muted small block">{userEmail}</span>}
            {userPhone && <span className="muted small block">{userPhone}</span>}
          </span>
          <span className="grow" />
          <WalletChip always />
        </div>
        <div className="card menu-list">
          {items.map(({ Icon, title, sub, go }) => (
            <button key={title} className="menu-row" onClick={go}>
              <Icon size={22} className="text-primary" />
              <span className="grow">
                <strong className="block">{title}</strong>
                <span className="muted small">{sub}</span>
              </span>
              <ChevronRight size={18} className="muted" />
            </button>
          ))}
        </div>
        {shopping && (
          <div className="card pad">
            <WhatsAppOffersCheck checked={offersOn} onChange={(on) => { setOffersOn(on); void saveOffersChoice(on, 'profile_web'); }} />
          </div>
        )}
        <button className="btn btn-danger-soft btn-lg w-full" onClick={() => setConfirmLogout(true)}>
          <LogOut size={20} /> Log Out
        </button>
        <button className="btn btn-text w-full muted" onClick={() => navigate('/delete-account')}>
          <Trash2 size={16} /> Delete my account
        </button>
      </div>
      <ConfirmDialog
        open={confirmLogout}
        title="Log Out"
        text="Are you sure you want to log out of your Sndmart account?"
        confirmLabel="Log Out"
        danger
        onCancel={() => setConfirmLogout(false)}
        onConfirm={async () => {
          setConfirmLogout(false);
          logout();
          await signOut('local');
          navigate('/auth', { replace: true });
        }}
      />
    </div>
  );
}

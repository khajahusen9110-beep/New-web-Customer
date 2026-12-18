import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useSession } from '../../store/session';
import { EmptyState, ErrorCard, ListSkeleton, PageHeader, toast } from '../../components/ui';
import { deleteSavedSearch, savedListings, savedSearches, setFavorite, type MarketListing, type SavedSearch } from '../../lib/market';
import { errorMessage } from '../../lib/utils';
import { ListingCard } from './MarketPage';

export default function MarketSavedPage() {
  const navigate = useNavigate();
  const userId = useSession((s) => s.userId);
  const [posts, setPosts] = useState<MarketListing[] | null>(null);
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!userId) { navigate('/auth'); return; }
    savedListings().then(setPosts).catch((e) => setError(errorMessage(e, 'Could not load your saved posts.')));
    void savedSearches().then(setSearches);
  }, [userId, navigate]);
  useEffect(load, [load]);

  return (
    <div className="mk-page">
      <PageHeader title="Saved" />
      <div className="content-pad narrow stack">
        <h3>Saved searches</h3>
        {searches.length === 0 && <p className="muted small">Search on the Marketplace home and tap "Alert me". We will notify you when a new post matches.</p>}
        {searches.map((s) => (
          <div key={s.id} className="mk-box">
            <b>🔔 {s.label}</b>
            <button className="mk-link danger" onClick={() => void deleteSavedSearch(s.id).then(load)}>Remove</button>
          </div>
        ))}
        <h3>Saved posts</h3>
        {error ? <ErrorCard message={error} onRetry={() => { setError(null); load(); }} />
          : !posts ? <ListSkeleton count={2} height={220} />
          : posts.length === 0 ? <EmptyState icon={<Heart size={30} />} title="Nothing saved yet" text="Tap the heart on a post to keep it here." />
          : posts.map((l) => (
            <ListingCard key={l.id} l={l} fav onOpen={() => navigate(`/market/${l.id}`)}
              onFav={() => void setFavorite(l.id, false).then(load).catch((e) => toast(errorMessage(e, 'Could not save.')))} />
          ))}
      </div>
    </div>
  );
}

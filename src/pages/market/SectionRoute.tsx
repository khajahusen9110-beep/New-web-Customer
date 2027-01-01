// /market/s/:section: Property and Second-hand open their own pages; any other section keeps the Marketplace page.
import { useParams } from 'react-router-dom';
import MarketHomePage from './MarketHomePage';
import { PropertyPage, SecondHandPage } from './SectionPages';

export default function SectionRoute() {
  const section = useParams().section;
  if (section === 'item') return <SecondHandPage />;
  if (section === 'property') return <PropertyPage />;
  return <MarketHomePage />;
}

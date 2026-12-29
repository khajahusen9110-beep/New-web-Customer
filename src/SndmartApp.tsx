import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { captureAgentCodeFromUrl } from './lib/agentCode';
import { armFoodSounds } from './lib/foodSounds';
import './styles.css';
import './food.css';
import './stores.css';

// Must run before the router sees the URL: an agent's shared link (?agent=CODE) is stashed
// for apply after signup/login, then the ?agent= param is otherwise ignored by routing.
captureAgentCodeFromUrl();
// Browsers allow audio only after a tap: food sounds unlock on the first one.
armFoodSounds();

/** The Sndmart web app (sndmart.in). A vendor's own website never loads this file. */
export default function SndmartApp() {
  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  );
}

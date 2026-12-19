import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { captureAgentCodeFromUrl } from './lib/agentCode';
import { installTapFeedback } from './lib/feedback';
import { probeImageResizing } from './lib/images';
import './styles.css';
import './food.css';
import { armFoodSounds } from './lib/foodSounds';

// Must run before the router sees the URL: an agent's shared link (?agent=CODE) is stashed
// for apply after signup/login, then the ?agent= param is otherwise ignored by routing.
captureAgentCodeFromUrl();
installTapFeedback();
probeImageResizing();
// Browsers allow audio only after a tap: food sounds unlock on the first one.
armFoodSounds();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

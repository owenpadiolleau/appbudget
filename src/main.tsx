import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './index.css';
import { App } from './App';
import { LaunchIntro } from './features/launch/LaunchIntro';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LaunchIntro>
      <App />
    </LaunchIntro>
  </StrictMode>,
);

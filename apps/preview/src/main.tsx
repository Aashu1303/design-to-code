import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.js';
import { bundled } from './sources.js';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App sources={bundled} />
  </StrictMode>,
);

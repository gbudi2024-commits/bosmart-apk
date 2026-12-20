import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { ArbApp } from './ArbApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ArbApp />
  </StrictMode>
);

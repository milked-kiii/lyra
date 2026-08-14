import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { InkWashDemo } from './InkWashDemo';
import './styles.css';

const Root = window.location.pathname === '/ink-wash' ? InkWashDemo : App;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);

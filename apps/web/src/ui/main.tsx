import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createServices } from '@/infrastructure/create-services';
import { createApp } from './app';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element.');

// Composition root: the only place the UI meets the infrastructure.
const app = createApp({ createServices });

createRoot(root).render(<StrictMode>{app.element}</StrictMode>);

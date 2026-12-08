import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { installClickSound } from './sound.js';
import './tokens.css';
import './base.css';
import './components.css';
import './layout.css';
import './results.css'; // exam results page
import './navigation.css'; // sidebar, tablet rail, mobile bottom bar
import './pages.css';
import './motion.css'; // keyframes + entrance utilities
import './welcome.css'; // dashboard welcome section
import './statistics.css'; // dashboard statistics cards
import './streak.css'; // daily learning streak
import './achievements.css'; // achievements section
import './celebrate.css'; // confetti, trophy, badge-unlock popup
import './sound.css'; // optional sound effects controls
import './kit.css';    // UI kit component styles (src/kit)
import './mascot.css'; // owl mascot illustrations (calm, short-lived motion)
import './interactions.css'; // hover / click / scale / colour transitions + card & dashboard animation — last

installClickSound(); // every button gets the (optional) click sound
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);

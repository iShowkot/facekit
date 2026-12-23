import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '@fontsource-variable/noto-sans-bengali';
import './styles.css';
import { CaseProvider, useCase } from './store';
import { Build } from './modes/Build';
import { Witness } from './modes/Witness';
import { CaseRecord } from './modes/Case';

function App() {
  const [s] = useCase();
  // Witness mode keeps its own calm look whatever the officer's theme is.
  return (
    <div className={`app ${s.mode === 'witness' ? 'dusk' : s.theme}`}>
      {s.mode === 'build' ? <Build /> : s.mode === 'witness' ? <Witness /> : <CaseRecord />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><CaseProvider><App /></CaseProvider></StrictMode>);

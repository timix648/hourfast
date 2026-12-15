import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/fraunces';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './styles.css';
import Home from './pages/Home';
import PostShift from './pages/PostShift';
import FirmShift from './pages/FirmShift';
import WorkerShift from './pages/WorkerShift';
import Proof from './pages/Proof';
import Break from './pages/Break';
import Restore from './pages/Restore';
import { Page } from './ui';

function NotFound() {
  return (
    <Page title="Not found">
      <h1 className="title">There is nothing at this address.</h1>
      <p><Link to="/">Go to the start</Link></p>
    </Page>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/firm/new" element={<PostShift />} />
        <Route path="/firm/s/:id" element={<FirmShift />} />
        <Route path="/s/:id" element={<WorkerShift />} />
        <Route path="/proof" element={<Proof />} />
        <Route path="/break" element={<Break />} />
        <Route path="/restore" element={<Restore />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

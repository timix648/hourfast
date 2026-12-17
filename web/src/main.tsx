import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles.css';
import Home from './pages/Home';
import PostShift from './pages/PostShift';
import FirmShift from './pages/FirmShift';
import WorkerShift from './pages/WorkerShift';
import Proof from './pages/Proof';
import Break from './pages/Break';
import FirmShifts from './pages/FirmShifts';
import FirmMove from './pages/FirmMove';
import ReceiptPage from './pages/ReceiptPage';
import MyWallet from './pages/MyWallet';
import Restore from './pages/Restore';
import Team from './pages/Team';
import { Page } from './ui';

function NotFound() {
  return (
    <Page wide title="Not found">
      <h1 className="title">Nothing <span className="it">here.</span></h1>
      <p className="lede" style={{ marginTop: 8 }}>This link may be old or mistyped. If someone sent you a shift, ask them for the link again.</p>
      <div className="row">
        <Link className="btn go" to="/">Go to the start</Link>
        <Link className="btn ghost" to="/firm/new">Post a shift</Link>
        <Link className="btn ghost" to="/proof">Every run</Link>
      </div>
    </Page>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/firm" element={<FirmShifts />} />
        <Route path="/firm/move" element={<FirmMove />} />
        <Route path="/receipt/:id" element={<ReceiptPage />} />
        <Route path="/firm/new" element={<PostShift />} />
        <Route path="/firm/s/:id" element={<FirmShift />} />
        <Route path="/firm/t/:id" element={<Team />} />
        <Route path="/s/:id" element={<WorkerShift />} />
        <Route path="/proof" element={<Proof />} />
        <Route path="/break" element={<Break />} />
        <Route path="/restore" element={<Restore />} />
        <Route path="/my-wallet" element={<MyWallet />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
